# Strata performance

Run `python3 game/perf/run.py new-label` on an idle host. Each link holds raw
samples. Clean locked release Wasm and CLI builds each get an empty target
directory, with warm Cargo registry. Build seconds are single shots. Rows above
the first correction shared one directory. Gzip level 9. CLI process wall times include startup and output capture.
Discard one warmup, report medians of seven walkthroughs and three matrices per
mode (six profiles × seeds 42, 7, 1234). Require victory, twelve beats and five
distinct ordinary matrix endings. Step time is the median of nine in-process
replays after warmup, 3,763 commands each (Befriend 42 including NewRun).
In brackets, from the controls on: play alone, plus the one NewRun.
Check final save equality outside the timer. Recheck small deltas across runs.
Use `--native speed` for the optimized CLI and `--slice` for the standalone
predicate (see ../blood/README.md). Opening bytes compare the ASCII map
and `--describe` at seed 42 including the prompt. A dash means unmeasured.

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
