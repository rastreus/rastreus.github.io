# Blood experiments

Two ports, each a workspace member with its own tests, held to the live Rust. From
game/blood with ~/.blood/bin on PATH run `blood test`, then at the finish gate
`blood check && blood lint && sh diff.sh && sh diff.sh paths`. Requires Blood 0.0.22,
Clang, Rust with wasm-ld (the script finds Rust’s bundled linker) and Node. The script
builds in game/target/blood. The browser and the pilots do not use either port. From the
root record a run with `python3 game/perf/run.py trial-3 --native speed --slice`.

Each member is a package because a Wasm build exports everything its package does. The
blood-anything CLI was unavailable, so these are direct differential tests, without a
blood-anything gate or confidence verdict.

## walkable

Manual port of `TileKind::is_walkable` in crates/strata-core/src/world.rs. Only the 17
valid tile characters and masks 0–31 are defined. From low bit to high the mask carries
Vine Step, Resonant Tap, Lantern Lure, Aether Step and the Hematite Key. Update the Rust
example and case count whenever the domain changes. diff.sh compares every pair with the
real Rust method on a player.

The time is the median Node loop cost across nine warmed batches of 2,000 sweeps,
including JS calls. Inventory packing, loading and integration are excluded. Never compare
the cost of one predicate to a game step.

## paths

Manual port of `first_step` in crates/strata-core/src/pilot.rs, the search behind every
pilot walk, as `first_steps`: many searches in one call. examples/paths.rs asks the real
Rust from every open tile of all ten maps to every door, person, cache, seed-42 mark,
shrine and wild tile, under each set of gifts, keys, opened caches and the threshold that
changes that map. It packs the same maps, so a packing mistake fails the comparison too.
Marks on other seeds, and tiles nobody can stand on, are outside the contract.

`rust_ns` is the pilot's search. `packed_ns` is path.blood's kernel written in Rust on a
copy of the same bytes, which is the fair rival. `ns` is Blood by batch size, with the
tiles copied in, the call, and the answers copied out. `copy_ns` is the copy and an empty
call. `pack_ns` is the cost of making the tiles, which every new map or goal needs.

Not adopted: see the experiment row in ../perf/LEDGER.md. A walk asks for its next step,
takes it, and asks again, so there is no batch to send.
