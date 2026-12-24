#!/bin/sh
set -eu
cd "$(dirname "$0")"
export PATH="$HOME/.blood/bin:$PATH:$HOME/.cargo/bin"
if ! command -v wasm-ld >/dev/null && [ -z "${BLOOD_WASM_LD:-}" ]; then
    host=$(rustc -vV | sed -n 's/^host: //p')
    export BLOOD_WASM_LD="$(rustc --print sysroot)/lib/rustlib/$host/bin/gcc-ld/wasm-ld"
fi
mkdir -p ../target/blood
out=../target/blood
build() {
    blood build "$1" --target wasm32-unknown-unknown --emit cdylib -o "$out/$2.wasm" >&2
}
if [ "${1:-}" = paths ]; then
    build paths.first_steps path
    cargo run --locked -q --profile speed -p strata-cli --example paths -- "$out/paths.bin" > "$out/paths.json"
    exec node paths.mjs "$out/path.wasm" "$out/paths.bin" "$out/paths.json"
fi
build replay.walkable port
cargo run --locked -q -p strata-cli --example walkable > "$out/oracle"
node diff.mjs "$out/port.wasm" "$out/oracle"
