#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
sdk="${ANDROID_HOME:?Android SDK required}"
build="$sdk/build-tools/35.0.0"
platform="$sdk/platforms/android-35/android.jar"
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
mkdir -p "$out/classes" "$out/dex" build
"$build/aapt2" link -I "$platform" --manifest AndroidManifest.xml -o "$out/base.apk"
javac --release 8 -classpath "$platform" -d "$out/classes" src/com/oarkie/pos/RegisterActivity.java
jar cf "$out/code.jar" -C "$out/classes" .
"$build/d8" --lib "$platform" --min-api 24 --output "$out/dex" "$out/code.jar"
(cd "$out/dex" && zip -q "$out/base.apk" classes.dex)
"$build/zipalign" -f 4 "$out/base.apk" "$out/aligned.apk"
keytool -genkeypair -keystore "$out/beta.jks" -storepass android -keypass android -alias beta -keyalg RSA -keysize 2048 -validity 365 -dname "CN=OarkiePOS Test Build"
"$build/apksigner" sign --ks "$out/beta.jks" --ks-pass pass:android --out build/OarkiePOS-beta.apk "$out/aligned.apk"
"$build/apksigner" verify --verbose build/OarkiePOS-beta.apk
