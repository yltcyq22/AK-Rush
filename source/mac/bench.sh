#!/bin/zsh
set -eu
cd "$(dirname "$0")/.."
mkdir -p shots
if [[ ! -e mac/text.coverage || mac/Glyph.swift -nt mac/text.coverage ]]; then swift mac/Glyph.swift; fi
node nativebuild.mjs
clang -O3 -target arm64-apple-macosx13.3 -c mac/SoundMix.c -o mac/mix.o
swiftc -O -target arm64-apple-macosx13.3 -import-objc-header mac/SoundMix.h mac/{Core,Renderer,Bench}.swift mac/mix.o -D BENCH -o mac/bench
mac/bench
