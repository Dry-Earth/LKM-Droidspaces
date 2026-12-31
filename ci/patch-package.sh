#!/bin/bash
# 按目标设备改写 module/，并写入 build-id。
# 设备相关项（KMI / 名称 / 版本后缀 / 描述 / build-id）全部可用环境变量覆盖，
# 默认值保持 hummer。
set -euxo pipefail

SAFE=${SAFE_MODE:-false}
KMI=${KMI:-android15-6.6}
TAG=${VERSION_TAG:-hummer}
MOD_NAME=${MODULE_NAME:-phDroid hummer (LineageOS 24)}
MOD_DESC=${MODULE_DESC:-phDroid for OnePlus Ace 5 Pro (hummer) / LineageOS 24 / 6.6.144. Upstream 87691b3a (v2.1.0, module registry/guard), exact KDIR + stock clang r596125. 默认不自动加载；先手动 load 验证。}

# droid_lkm_misc is only built when the kernel gate allows it; do not name a
# module that is not in the package.
misc=""
if [ -f "out/$KMI/droid_lkm_misc.ko" ]; then
  misc=" droid_lkm_misc"
fi
vendor=""
if [ -f "out/$KMI/droid_lkm_vendor.ko" ]; then
  vendor=" droid_lkm_vendor"
fi
suffix=""
if [ "$SAFE" = "true" ]; then
  suffix="-safe"
  vendor=""
fi
modules="droid_lkm${vendor}${misc}"

cat > module/config.conf <<EOF
modules=${modules}
kmi_override=${KMI}
kmi=${KMI}
oplus=1
EOF
if [ -n "$misc" ]; then
  # userns only: devtmpfs and xt are provided by the separate extras modules
  echo 'droid_lkm_misc=userns=1 devtmpfs=0 xt=0' >> module/config.conf
fi

cfg=${CONFIG_PATH:-config/hummer_config.gz}
cfg_sha=$(sha256sum "$cfg" 2>/dev/null | awk '{print $1}')
cat > module/build-id.txt <<EOF
release=${EXPECTED_RELEASE:-6.6.144-4k-g6350e8af3f4c}
kernel_sha=${KERNEL_SHA:-6350e8af3f4c452d087fbd6fe1aabe03cbc0af75}
modules_sha=${MODULES_SHA:-}
clang=${CLANG_REV:-clang-r596125}
config_sha256=${cfg_sha}
EOF

sed -i \
  -e 's/^id=.*/id=phdroid/' \
  -e "s|^name=.*|name=${MOD_NAME}|" \
  -e "s/^version=.*/version=v2.1.0-${TAG}${suffix}/" \
  -e 's/^versionCode=.*/versionCode=12/' \
  -e 's/^author=.*/author=Dere3046 XiYueSauce/' \
  -e "s|^description=.*|description=${MOD_DESC}|" \
  module/module.prop

echo "==> config.conf"
cat module/config.conf
echo "==> module.prop"
cat module/module.prop
echo "==> build-id"
cat module/build-id.txt
