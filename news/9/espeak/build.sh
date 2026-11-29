#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
tar -xf "$here/espeak-ng-1.52.0-source.tar.xz" -C "$scratch"
source_dir=$scratch/espeak-ng-1.52.0
native=$scratch/native
wasm=$scratch/wasm
options=(
  -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=OFF
  -DUSE_ASYNC=OFF -DUSE_MBROLA=OFF -DUSE_LIBSONIC=OFF
  -DUSE_LIBPCAUDIO=OFF -DUSE_KLATT=OFF -DUSE_SPEECHPLAYER=OFF
  -DSONIC_LIB=unused -DSONIC_INC=unused
)
cmake -S "$source_dir" -B "$native" -G Ninja "${options[@]}"
cmake --build "$native" --target espeak-ng-data/la_dict

data=$scratch/espeak-ng-data
mkdir -p "$data/lang/itc"
for file in intonations phondata phonindex phontab la_dict; do
  cp "$native/espeak-ng-data/$file" "$data/"
done
cp "$source_dir/espeak-ng-data/lang/itc/la" "$data/lang/itc/"

# Load libc's wide-character declarations before eSpeak's compatibility macros.
emcmake cmake -S "$source_dir" -B "$wasm" -G Ninja "${options[@]}" \
  -DCMAKE_C_FLAGS="-include wchar.h"
cmake --build "$wasm" --target espeak-ng
emcc -O2 -I"$source_dir/src/include" "$here/synthesize.c" \
  "$wasm/src/libespeak-ng/libespeak-ng.a" "$wasm/src/ucd-tools/libucd.a" \
  --embed-file "$data@/espeak-ng-data" -s MODULARIZE=1 -s EXPORT_NAME=createEspeak \
  -s ENVIRONMENT=worker -s ALLOW_MEMORY_GROWTH=1 \
  -s EXPORTED_FUNCTIONS=_init_latin,_speak_latin,_get_samples \
  -s EXPORTED_RUNTIME_METHODS=ccall \
  -o "$here/espeak.js"
# Normalize whitespace emitted by the Emscripten JavaScript generator.
sed -i 's/[[:blank:]]\+$//' "$here/espeak.js"
chmod a-x "$here/espeak.wasm"
