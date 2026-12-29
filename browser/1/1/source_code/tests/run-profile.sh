#!/usr/bin/env bash
# JVM-only Android substitutes for the numeric address/parser API.
set -eu
cd "$(dirname "$0")/.."
dest=build/profile-test
mkdir -p "$dest/android/os" "$dest/android/net"
echo 'package android.os; public class Build {public static class VERSION {public static int SDK_INT=35;}}' >"$dest/android/os/Build.java"
cat >"$dest/android/net/InetAddresses.java" <<'JAVA'
package android.net;
public class InetAddresses {
    public static java.net.InetAddress parseNumericAddress(String text) {
        try {
            if(!text.matches("[a-fA-F0-9:.]+")) throw new IllegalArgumentException();
            return java.net.InetAddress.getByName(text);
        } catch(Exception e) { throw new IllegalArgumentException(); }
    }
}
JAVA
deps="${GRADLE_USER_HOME:-$HOME/.gradle}/caches/modules-2/files-2.1"
unzip -p "$(find "$deps" -name tunnel-1.0.20260102.aar -print -quit)" classes.jar > "$dest/wg.jar"
root=$(find build/intermediates -path '*release*' -name GuardKt.class -print -quit)
cp="$dest:${root%/hu/*}:$dest/wg.jar:$(find "$deps" -name kotlin-stdlib-2.4.21.jar -print -quit)"
javac -cp "$cp" -d "$dest" "$dest"/android/*/*.java tests/ProfileTest.java
java -ea -cp "$cp" ProfileTest
