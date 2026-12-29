#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
root=$(find build/intermediates -path '*release*' -name PinVerifier.class -print -quit)
test -n "$root"
cp="${root%/hu/*}:$(find "${GRADLE_USER_HOME:-$HOME/.gradle}"/caches/modules-2 -name kotlin-stdlib-2.4.21.jar -print -quit)"
java -ea -cp "$cp" tests/SecurityChecks.java
