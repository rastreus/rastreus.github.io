# Strata performance

Run `python3 game/perf/run.py new-label` on an idle host. Each link holds raw
samples. Clean locked release Wasm then CLI builds share one empty target
directory per run, with warm Cargo registry. Build seconds are single shots.
Gzip level 9. CLI process wall times include startup and output capture.
Discard one warmup, report medians of seven walkthroughs and three matrices per
mode (six profiles × seeds 42, 7, 1234). Require victory, twelve beats and five
distinct ordinary matrix endings. Step time is the median of nine in-process
replays after warmup, 3,763 commands each (Befriend 42 including NewRun).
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
