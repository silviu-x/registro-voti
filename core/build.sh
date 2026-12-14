#!/bin/sh
# Rebuild wasm/registro_core.wasm. Needs: rustup target add wasm32-unknown-unknown
set -e
cd "$(dirname "$0")"
# Keep the builder's home folder (and user name) out of the published file.
cargo_home="${CARGO_HOME:-$HOME/.cargo}"
if command -v cygpath >/dev/null; then cargo_home=$(cygpath -w "$cargo_home"); fi
CARGO_ENCODED_RUSTFLAGS="--remap-path-prefix=$cargo_home=cargo" \
  cargo build --release --locked --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/registro_core.wasm ../wasm/
