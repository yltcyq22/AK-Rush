#!/bin/zsh
set -eu
cd "$(dirname "$0")/.."
out="${1:-mac/Testing.app}"
target="$out/Contents"
mkdir -p "$target/MacOS" "$target/Resources"
buildtype=()
if [[ "$out" = mac/Testing.app ]]; then
  buildtype=(-D VERIFY)
fi
if [[ ! -e mac/text.coverage || mac/Glyph.swift -nt mac/text.coverage ]];then swift mac/Glyph.swift;fi
node nativebuild.mjs
clang -O3 -target arm64-apple-macosx13.3 -c mac/SoundMix.c -o mac/mix.o
swiftc -O -whole-module-optimization -target arm64-apple-macosx13.3 "${buildtype[@]}" -import-objc-header mac/SoundMix.h mac/{App,Host,Core,Renderer,Synth,Bench}.swift mac/mix.o -o mac/AKRush
if [[ ! -e mac/Rush.icns ]]; then
  swift mac/Icon.swift
  iconutil -c icns mac/Rush.iconset -o mac/Rush.icns
fi
cp mac/{core.js,Shaders.metal,clips.raw,text.coverage} "$target/Resources/"
cp mac/Info.plist "$target/"
cp mac/AKRush "$target/MacOS/"
cp mac/Rush.icns "$target/Resources/"
cp "../outputs/AK Rush.html" "$target/Resources/arena.html"
chmod +x "$target/MacOS/AKRush"
plutil -lint "$target/Info.plist"
codesign --force --sign - --timestamp=none "$out"
codesign --verify --deep --strict --verbose=2 "$out"
du -sh "$out"
