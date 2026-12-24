#!/bin/sh
set -eu
cd "$(dirname "$0")"
export PATH="$HOME/.blood/bin:$PATH"
if ! command -v wasm-ld >/dev/null && [ -z "${BLOOD_WASM_LD:-}" ]; then
    host=$(rustc -vV | sed -n 's/^host: //p')
    export BLOOD_WASM_LD="$(rustc --print sysroot)/lib/rustlib/$host/bin/gcc-ld/wasm-ld"
fi
mkdir -p ../target/blood
out=../target/blood
blood build replay.walkable --target wasm32-unknown-unknown --emit cdylib -o "$out/port.wasm" >&2
cargo run --locked -q -p strata-cli --example walkable > "$out/oracle"
node diff.mjs "$out/port.wasm" "$out/oracle"
