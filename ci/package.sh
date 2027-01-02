#!/bin/bash
# 按上游 9f65632 的布局打包：module/ + bin/<KMI>/*.ko
set -euxo pipefail

KMI=${KMI:-android15-6.6}
VER=$(awk -F= '$1=="version"{print $2; exit}' module/module.prop)
OUT="$(pwd)/dist/phDroid-${VER}.zip"
STAGE="$(pwd)/build/stage"

rm -rf "$STAGE"
mkdir -p "$STAGE/bin/$KMI" "$(dirname "$OUT")"
cp -a module/. "$STAGE/"
cp out/"$KMI"/*.ko "$STAGE/bin/$KMI/"

# Upstream ships service.sh/customize.sh with @@PHDROID_*_VARIANTS@@ placeholders
# filled per flavor (standard / native / both). Every fork workflow builds both
# PID backends, so default to "both" unless PID_VARIANT overrides it.
PID_VARIANT=${PID_VARIANT:-both}
case "$PID_VARIANT" in
  both|standard|native) ;;
  *) echo "::error::invalid PID_VARIANT=$PID_VARIANT"; exit 1 ;;
esac
for pair in "service.sh:service_${PID_VARIANT}.sh" "customize.sh:customize_${PID_VARIANT}.sh"; do
  file=${pair%%:*}
  snippet="$STAGE/variants/${pair##*:}"
  test -s "$snippet"
  awk -v snip="$snippet" '
    /^[[:space:]]*# @@PHDROID_(SERVICE|CUSTOMIZE)_VARIANTS@@[[:space:]]*$/ {
      while ((getline line < snip) > 0) print line
      close(snip)
      next
    }
    { print }
  ' "$STAGE/$file" > "$STAGE/$file.tmp"
  mv -f "$STAGE/$file.tmp" "$STAGE/$file"
done
rm -rf "$STAGE/variants"
if grep -q '@@PHDROID_' "$STAGE/service.sh" "$STAGE/customize.sh"; then
  echo "::error::variant placeholder substitution failed"
  exit 1
fi

test -s "$STAGE/bin/$KMI/droid_lkm.ko"
test -s "$STAGE/module.prop"
test -s "$STAGE/config.conf"
test -s "$STAGE/service.sh"
test -s "$STAGE/build-id.txt"

(cd "$STAGE" && zip -qr9 "$OUT" .)
ls -lh "$OUT"
unzip -l "$OUT" | sed -n '1,60p'
