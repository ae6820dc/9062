#!/usr/bin/env bash
set -euo pipefail
tools="$ANDROID_HOME/build-tools/37.0.0"
apk=../browser.apk
input=$(find build/outputs/apk/release -name '*unsigned.apk' -print -quit)
"$tools/zipalign" -c -P 16 4 "$input"
"$tools/apksigner" sign --ks "$KEYSTORE" --ks-pass env:STORE_PASSWORD --out "$apk" "$input"
"$tools/apksigner" verify --verbose --print-certs "$apk"
"$tools/apksigner" verify --print-certs "$apk" | grep -F 'certificate SHA-256 digest: 25a47939aaa16fe92c49e19737e468600cfefcef043990d1998a4bf57bd09c1d'
"$tools/aapt" dump badging "$apk" >build/badging.txt
grep -E "^package:|^native-code:|^application-label:" build/badging.txt
grep -q "^application-label:'6590B'" build/badging.txt
grep -q "name='hu.b6590.app' versionCode='${BUILD_NUMBER:-1}'" build/badging.txt
cd ..
sha256sum browser.apk >browser.apk.sha256
sha256sum -c browser.apk.sha256
printf '{"code":%d,"size":%d,"sha256":"%s"}\n' "${BUILD_NUMBER:-1}" "$(stat -c%s browser.apk)" "$(cut -d' ' -f1 browser.apk.sha256)" >release.json
