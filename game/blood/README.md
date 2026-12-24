# Walkability experiment

From game/blood with ~/.blood/bin on PATH, run `blood test`, then
`blood check && blood lint && sh diff.sh` at the finish gate. Requires
Blood 0.0.22, Clang, Rust with wasm-ld (the script finds Rust’s bundled
linker) and Node. The script builds in game/target/blood. No browser imports
or game routing changes. From the root record a run with
`python3 game/perf/run.py trial-2 --native speed --slice`.

The macOS `sample PID 3 1` profile of the release CLI (strip disabled,
`--matrix 42 7 1234 42 7 1234`) showed BTreeSet insertion and map lookups
such as npc_at (117 leaf samples) and chest_at (95). These depend on
collections. TileKind::is_walkable (63) is the hottest standalone scalar
rule identified. Both movement and the pilot use it.

Manual port from crates/strata-core/src/world.rs. Only the 17 valid tile
characters and masks 0–31 are defined. From low bit to high the mask carries
Vine Step, Resonant Tap, Lantern Lure, Aether Step and the Hematite Key.
Update the Rust example and case count whenever the domain changes.
diff.sh compares every pair with the real Rust method on a player. The
blood-anything CLI was unavailable, so this is a direct differential test,
without a blood-anything gate or confidence verdict.

The isolated column includes the entire extra Wasm file and median Node
loop cost across nine warmed batches of 2,000 sweeps, including JS calls.
Inventory packing, loading and integration are excluded. The other columns
still measure Rust. Never compare the cost of one predicate to a game step.
