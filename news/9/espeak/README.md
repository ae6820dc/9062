# eSpeak NG for the Latin news generator

This directory distributes eSpeak NG 1.52.0 under the GNU General Public
License, version 3 or later. See [COPYING](COPYING) and the accompanying
[Apache](COPYING.APACHE), [BSD](COPYING.BSD2), [Unicode](COPYING.UCD),
[Emscripten](EMSCRIPTEN-LICENSE) and [musl](MUSL-LICENSE) notices.

The [corresponding source archive](espeak-ng-1.52.0-source.tar.xz) contains
the unmodified eSpeak NG tree at commit
[4870adfa25b1a32b4361592f1be8a40337c58d6c](https://github.com/espeak-ng/espeak-ng/tree/4870adfa25b1a32b4361592f1be8a40337c58d6c),
including the input files for the phoneme tables and Latin dictionary.
The [build script](build.sh), [C binding](synthesize.c) and
[browser worker](worker.js) are also provided under GPL-3.0-or-later.

Run `./build.sh` from this directory with Bash, a native C/C++ toolchain,
CMake, Ninja, tar with xz support and Emscripten on PATH. The checked-in
`espeak.js` and `espeak.wasm` were built using Emscripten 3.1.69.
The build compiles the speech data natively, then embeds the shared phoneme
and intonation tables, the Latin dictionary and the `la` voice in the Wasm.

The worker receives a plain text string and returns mono 16-bit PCM and its
sample rate. It loads both runtime files from this directory. The page
handles playback with Web Audio.
