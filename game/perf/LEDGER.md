# Strata performance

Run `python3 game/perf/run.py new-label` on an idle host. Each link holds raw
samples. Clean locked release Wasm and CLI builds each get an empty target
directory, with warm Cargo registry. Build seconds are single shots. Rows above
the first correction shared one directory. Gzip level 9. CLI process wall times include startup and output capture.
Discard one warmup, report medians of seven walkthroughs and three matrices per
mode (six profiles × seeds 42, 7, 1234). Require victory, twelve beats and five
distinct ordinary matrix endings. Step time is the median of nine in-process
replays after warmup (from the final rows on, of nine processes), 3,763 commands each (Befriend 42 including NewRun).
In brackets, from the controls on: play alone, plus the one NewRun.
Check final save equality outside the timer. Recheck small deltas across runs.
Use `--native speed` for the optimized CLI and `--slice` for the Blood
ports (see ../blood/README.md). A shell without Cargo on its PATH is fine. Opening bytes compare the ASCII map
and `--describe` at seed 42 including the prompt. A dash means unmeasured.
`dense` keeps the floods' visited tiles in a flat grid, not a tree set. `flood`
also marks people and caches as visited up front. The final rows are the same code.

| Run | Native | Wasm B | gzip B | Wasm build s | CLI build s | Walk ms | Turns | Matrix s | Heed s | ns/step | Isolated Blood | Opening B |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---:|
| [baseline](baseline.json) | release | 606571 | 212590 | 6.524 | 6.938 | 70.964 | 1138 | 2.800 | 2.753 | 562.5 | — | — |
| [native-speed](native-speed.json) | speed | 606571 | 212590 | 6.536 | 13.133 | 50.764 | 1138 | 1.927 | 1.897 | 362.0 | — | — |
| [walkable](walkable.json) | speed | 606571 | 212590 | 6.569 | 13.145 | 51.008 | 1138 | 1.933 | 1.901 | 365.3 | 544 matches, +2555 B, 2.68 ns/call | — |
| [describe](describe.json) | speed | 606571 | 212590 | 7.155 | 13.294 | 51.404 | 1138 | 1.928 | 1.904 | 359.5 | 544 matches, +2555 B, 2.70 ns/call | 1454 → 155 |
| [audit-release-1](audit-release-1.json) | release | 606571 | 213385 | 6.780 | 7.107 | 71.461 | 1138 | 2.832 | 2.788 | 563.7 | — | 1454 → 155 |
| [audit-speed-1](audit-speed-1.json) | speed | 606571 | 213385 | 6.660 | 13.179 | 51.405 | 1138 | 1.934 | 1.901 | 363.3 | 544 matches, +2555 B, 2.78 ns/call | 1454 → 155 |
| [audit-release-2](audit-release-2.json) | release | 606571 | 213385 | 6.604 | 7.110 | 75.656 | 1138 | 2.915 | 2.874 | 635.6 | — | 1454 → 155 |
| [audit-speed-2](audit-speed-2.json) | speed | 606571 | 213385 | 6.581 | 13.197 | 51.189 | 1138 | 1.925 | 1.904 | 361.5 | 544 matches, +2555 B, 2.72 ns/call | 1454 → 155 |
| correction: Round 0 CLI build | release → speed | — | — | — | 8.33 → 13.28 | — | — | — | — | — | +4.95 s, not +6.20. Release was reusing the Wasm build's proc macros (two isolated builds each) | — |
| correction: audit gzip | both | 606571 | 212590 | — | — | — | — | — | — | — | 213385 above is level 6, the Python 3.15 default. Same Wasm bytes. Round 0 was right | — |
| correction: Round 0 ns/step | speed | — | — | — | — | — | — | — | — | — | Over half is the single NewRun. The replay runs no pathfinding, which is all in the pilot and so in the matrix | — |
| [control-release](control-release.json) | release | 606571 | 212590 | 6.604 | 8.282 | 76.970 | 1138 | 3.054 | 3.043 | 596.9 (301.4 + 1112 µs) | — | 1454 → 155 |
| [control-speed](control-speed.json) | speed | 606571 | 212590 | 6.694 | 13.495 | 52.977 | 1138 | 1.967 | 1.938 | 368.6 (167.1 + 759 µs) | — | 1454 → 155 |
| [dense-release](dense-release.json) | release | 604197 | 211804 | 6.570 | 8.630 | 68.273 | 1138 | 0.811 | 0.802 | 439.0 (300.6 + 521 µs) | — | 1454 → 155 |
| [dense-speed](dense-speed.json) | speed | 604197 | 211804 | 6.743 | 13.493 | 44.889 | 1138 | 0.432 | 0.428 | 227.2 (171.8 + 209 µs) | — | 1454 → 155 |
| [flood-release](flood-release.json) | release | 604339 | 211941 | 6.666 | 8.472 | 61.478 | 1138 | 0.425 | 0.420 | 454.2 (327.8 + 476 µs) | — | 1454 → 155 |
| [flood-speed](flood-speed.json) | speed | 604339 | 211941 | 6.614 | 13.385 | 43.380 | 1138 | 0.260 | 0.258 | 291.5 (234.9 + 213 µs) | 544 matches, +2555 B, 2.69 ns/call; paths 241665 matches, +6028 B, batch of 1 / 256 1531 / 1506 ns, packing 3444, Rust 4191, Rust packed 1872 | 1454 → 155 |
| correction: flood-speed ns/step | speed | — | — | — | — | — | — | — | — | 201.6 (163.3 + 144 µs) | One noisy process. Eight alternated with the parent commit: play 164.9 → 163.3, so unchanged, and only NewRun fell | — |
| [final-release](final-release.json) | release | 604339 | 211941 | 6.677 | 8.444 | 63.788 | 1138 | 0.427 | 0.422 | 413.7 (297.8 + 436 µs) | — | 1454 → 155 |
| [final-speed](final-speed.json) | speed | 604339 | 211941 | 6.613 | 13.409 | 43.224 | 1138 | 0.260 | 0.258 | 198.8 (160.0 + 146 µs) | 544 matches, +2555 B, 2.72 ns/call; paths 241665 matches, +6028 B, batch of 1 / 256 1531 / 1500 ns, packing 3455, Rust 4201, Rust packed 1863 | 1454 → 155 |
| experiment: Blood linked into the pilot | speed | — | — | — | — | — | — | — | — | — | Whole runs, six profiles × three seeds, three alternations: Rust 14.1 ms, Blood 18.2. Slower by 29%, not adopted. The kernel leads Rust's by 18%, but a live walk asks one search at a time and must pack the map (3455 ns) for each | — |
