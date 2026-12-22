#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")"
cargo build --target wasm32-unknown-unknown --release -p strata-wasm
mkdir -p web
cp target/wasm32-unknown-unknown/release/strata_wasm.wasm web/strata.wasm
ls -lh web/strata.wasm
