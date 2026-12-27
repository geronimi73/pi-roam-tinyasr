#!/bin/bash
# Builds tinyasr.wasm and tinyasr-relaxed.wasm from source.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/source/wasm"

# Keep this machine's folders out of the files.
PATHS="--remap-path-prefix=$HERE=/engine --remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=/cargo --remap-path-prefix=${RUSTUP_HOME:-$HOME/.rustup}=/rust"

build() {
	RUSTFLAGS="-C target-feature=$2 $PATHS" cargo build --release --target wasm32-unknown-unknown --target-dir "target/$1"
	install -m 644 "target/$1/wasm32-unknown-unknown/release/tinyasr_web.wasm" "$HERE/$1.wasm"
}

build tinyasr +simd128
build tinyasr-relaxed +simd128,+relaxed-simd
