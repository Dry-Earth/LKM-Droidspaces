#!/bin/bash
# Build the exact KDIR on the runner, using only the tool projects pinned by the
# OTA build-manifest.xml (placed under $TOOLS by ci/fetch-manifest-tools.sh).
set -euxo pipefail

ROOT=${ROOT:-$PWD}
TOOLS=${TOOLS:-$ROOT/tools}

export PATH="$TOOLS/clang/bin:$PATH"
if [ -d "$TOOLS/build-tools/bin" ]; then
	export PATH="$TOOLS/build-tools/bin:$PATH"
fi
if [ -d "$TOOLS/kernel-build-tools/bin" ]; then
	export PATH="$TOOLS/kernel-build-tools/bin:$PATH"
fi
ld_path=""
for d in "$TOOLS/build-tools/lib64" "$TOOLS/kernel-build-tools/lib64"; do
	if [ -d "$d" ]; then
		ld_path="${ld_path:+$ld_path:}$d"
	fi
done
if [ -n "$ld_path" ]; then
	export LD_LIBRARY_PATH="$ld_path:${LD_LIBRARY_PATH:-}"
fi
if [ -d "$TOOLS/build-tools/common/bison" ]; then
	export BISON_PKGDATADIR="$TOOLS/build-tools/common/bison"
fi
export ARCH=arm64
export LLVM=1
export LLVM_IAS=1
export CROSS_COMPILE=aarch64-linux-gnu-

EXPECTED_CLANG=${EXPECTED_CLANG:-r596125}
KERNELRELEASE=${KERNELRELEASE:-${EXPECTED_RELEASE:?KERNELRELEASE or EXPECTED_RELEASE required}}
clang --version | head -n1
clang --version | grep -q "$EXPECTED_CLANG" || {
	echo "::error::clang does not match $EXPECTED_CLANG"
	exit 1
}

cd "$ROOT"
# hummer's modules source includes ../../sm8750/..., others pass KERNEL_ALIAS=none
ALIAS=${KERNEL_ALIAS-sm8750}
if [ -n "$ALIAS" ] && [ "$ALIAS" != "none" ] && [ ! -e "$ALIAS" ]; then
	ln -s kernel "$ALIAS"
fi

cd kernel
mkdir -p out

if [ -s "$ROOT/build-config/stock.config" ]; then
	echo "==> baseline config: extracted from boot.img"
	cp "$ROOT/build-config/stock.config" out/.config
elif [ -n "${CONFIG_GZ:-}" ] && [ -s "$ROOT/$CONFIG_GZ" ]; then
	echo "==> baseline config: $CONFIG_GZ"
	zcat "$ROOT/$CONFIG_GZ" > out/.config
elif [ -s "$ROOT/config/hummer_config.gz" ]; then
	echo "==> baseline config: config/hummer_config.gz"
	zcat "$ROOT/config/hummer_config.gz" > out/.config
else
	echo "::error::no config (build-config/stock.config, CONFIG_GZ or config/hummer_config.gz)"
	exit 1
fi
echo "==> baseline config: $(grep -c '^CONFIG_' out/.config) lines"

# stock GKI-derived configs trim exports against a buildbot whitelist file that
# is not in any source tree; disable the trim so the build can proceed. CRC
# values of exported symbols are unaffected, and the LKM still only resolves
# symbols the running stock kernel actually exports.
if grep -q '^CONFIG_TRIM_UNUSED_KSYMS=y' out/.config; then
	echo "==> disable CONFIG_TRIM_UNUSED_KSYMS (whitelist file not available)"
	scripts/config --file out/.config -d TRIM_UNUSED_KSYMS
fi

# Full LTO on a debug-info kernel needs more than a 16 GB runner has; debug info
# is not part of genksyms CRCs, so the KDIR can be built without it.
if [ "${KDIR_NO_DEBUG_INFO:-0}" = "1" ] && grep -q '^CONFIG_DEBUG_INFO=y' out/.config; then
	echo "==> disable CONFIG_DEBUG_INFO for the KDIR build (CRC unaffected)"
	scripts/config --file out/.config -d DEBUG_INFO
fi

make O=out olddefconfig

echo "==> key config"
grep -E '^CONFIG_(LOCALVERSION|LOCALVERSION_AUTO|CFI_CLANG|MODVERSIONS|MODULES|MODULE_SIG_FORCE|SMP|PREEMPT)' out/.config || true

ccache_arg=()
if command -v ccache >/dev/null 2>&1; then
	echo "==> ccache: $(ccache --version | head -n1)"
	ccache_arg=(CC="ccache clang")
fi

make O=out -j"$(nproc)" KERNELRELEASE="$KERNELRELEASE" "${ccache_arg[@]}" Image modules

test -s out/Module.symvers
test -s out/System.map
test -s out/arch/arm64/boot/Image
grep -q "$KERNELRELEASE" out/include/generated/utsrelease.h
grep -a -q "Linux version $KERNELRELEASE" out/arch/arm64/boot/Image

echo "==> KDIR ready: $ROOT/kernel/out"
