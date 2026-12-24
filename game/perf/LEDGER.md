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
Round 2 (`walk-plan`, `plant-cache`, `preview-dialogue`, `step-fast`, `prep-scratch`,
`round2`): plan walks once instead of per step (and drop `view()` from walkthrough),
cache static map mark ground and setting subsets, preview NPC dialogue without
cloning `GameState`, index map entities in a per-tile bitmask with zero-alloc graph
flag checks, and plan `prepare` walks with reusable BFS scratch buffers.
Round 3 (`r3-kept`, `r3-borrow`, `r3-ask-once`, `round3`): keep the Bestiary's JSON between
browser steps, borrow the view's fixed names, and ask once per search what a walker can
cross. From `r3-kept` on, `browser step` is one command, the view and its JSON in the release
Wasm under Node (view.mjs, median of three processes), without the page's own JSON.parse.
Round 4 (`r4-audit-*`, `r4-shared-world`, `r4-kept-view`, `round4`): audit Round 3, share the
static `World` maps via `OnceLock`, keep all nine rarely-changing view JSON sections by value
with reused output buffer, and batch 1-bit stipple runs + skip unchanged HUD DOM rebuilds in
`strata-app.js`.
Round 5 (`r5-audit-*`): audit Round 4, count the drawing the canvas had queued, and paint the
country in a typed array laid on the canvas once. The frame path now has harnesses of its own.
`frame.mjs` times checkouts in turn in headless Chrome, and `pixels.mjs` compares their pictures.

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
| [walk-plan-speed](walk-plan-speed.json) | speed | 604339 | 211941 | 6.587 | 13.198 | 6.472 | 1138 | 0.083 | 0.081 | 201.3 (162.4 + 147 µs) | — | 1454 → 155 |
| [plant-cache-speed](plant-cache-speed.json) | speed | 604619 | 211969 | 6.590 | 13.343 | 6.226 | 1138 | 0.079 | 0.076 | 174.1 (165.2 + 34 µs) | — | 1454 → 155 |
| [preview-dialogue-speed](preview-dialogue-speed.json) | speed | 595857 | 209369 | 6.812 | 13.445 | 6.073 | 1138 | 0.052 | 0.050 | 176.3 (167.7 + 32 µs) | — | 1454 → 155 |
| [step-fast-speed](step-fast-speed.json) | speed | 597126 | 210009 | 6.809 | 13.697 | 5.030 | 1138 | 0.050 | 0.048 | 152.4 (143.4 + 34 µs) | — | 1454 → 155 |
| [prep-scratch-speed](prep-scratch-speed.json) | speed | 597126 | 210006 | 6.620 | 13.288 | 6.223 | 1138 | 0.044 | 0.044 | 154.6 (145.6 + 34 µs) | — | 1454 → 155 |
| [round2-release](round2-release.json) | release | 597126 | 210006 | 6.774 | 8.384 | 8.155 | 1138 | 0.073 | 0.074 | 241.3 (227.2 + 53 µs) | — | 1454 → 155 |
| [round2-speed](round2-speed.json) | speed | 597126 | 210006 | 6.590 | 13.431 | 6.322 | 1138 | 0.043 | 0.044 | 150.6 (141.7 + 34 µs) | 544 matches, +2555 B, 2.71 ns/call; paths 241665 matches, +6028 B, batch of 1 / 256 1543 / 1517 ns, packing 3766, Rust 3750, Rust packed 1872 | 1454 → 155 |
| experiment: Blood step_field & NewRun | speed | — | — | — | — | — | — | — | — | — | NewRun runs 1 flood per static map (10 maps, seed-independent), not a batch over one map; caching static ground beats any runtime flood (NewRun 146 → 34 µs). Reverse-BFS distance field in Blood matches 237,689 non-goal searches across 418 layouts (+5676 B Wasm, 3749 ns/layout = 6.59 ns/search), but native Blood staticlib (--opt 3) is 3288 ns/layout vs native Rust 3122 (+5.3% slower) before map packing; not adopted | — |
| [r3-control](r3-control.json) | speed | 597126 | 210006 | 7.401 | 13.354 | 4.746 | 1138 | 0.043 | 0.043 | 155.3 (146.1 + 35 µs) | — | 1454 → 155 |
| [r3-cues](r3-cues.json) | speed | 598061 | 210320 | 6.665 | 13.455 | 6.139 | 1138 | 0.043 | 0.044 | 146.8 (137.7 + 34 µs) | — | 1454 → 155 |
| [r3-cache](r3-cache.json) | speed | 609036 | 213536 | 6.797 | 13.407 | 6.291 | 1138 | 0.043 | 0.044 | 155.8 (146.8 + 34 µs) | — | 1454 → 155 |
| [r3-kept](r3-kept.json) | speed | 599957 | 210961 | 6.766 | 13.638 | 6.227 | 1138 | 0.044 | 0.044 | 161.5 (152.1 + 36 µs) | browser step 66.9 µs, opening 173 | 1454 → 155 |
| [r3-borrow](r3-borrow.json) | speed | 598165 | 210464 | 6.535 | 13.322 | 6.033 | 1138 | 0.043 | 0.044 | 153.4 (144.1 + 35 µs) | browser step 58.4 µs, opening 172 | 1454 → 155 |
| [r3-ask-once](r3-ask-once.json) | speed | 598165 | 210464 | 6.528 | 13.333 | 6.175 | 1138 | 0.040 | 0.041 | 153.2 (144.2 + 34 µs) | browser step 58.1 µs, opening 172 | 1454 → 155 |
| [round3-speed](round3-speed.json) | speed | 598165 | 210464 | 6.965 | 13.335 | 5.981 | 1138 | 0.041 | 0.041 | 154.0 (144.9 + 34 µs) | browser step 58.0 µs, opening 171; 544 matches, +2555 B, 2.72 ns/call; paths 241665 matches, +6028 B, batch of 1 / 256 1535 / 1504 ns, packing 3715, Rust 3769, Rust packed 1875 | 1454 → 155 |
| [round3-release](round3-release.json) | release | 598165 | 210464 | 6.534 | 8.311 | 7.995 | 1138 | 0.074 | 0.074 | 242.8 (228.4 + 54 µs) | browser step 58.2 µs, opening 171 | 1454 → 155 |
| correction: r3-cues | speed | — | — | — | — | — | — | — | — | — | Not adopted, and the row did not say so. Its play time (137.7) is 4 ns under the lowest reading of unchanged code, whose own readings span 10 (141.7 in round 2, 144 to 152 in this one), so one run proves no gain, and the bundle grew 935 B | — |
| correction: r3-cache | speed | — | — | — | — | — | — | — | — | — | Not adopted. Measured on an uncommitted tree, so the revision in its JSON (0bc5aea) lacks the code. Its behaviour was sound: oracle, 139039 views and events, 1440 loads. Of its +11910 B, 5951 come from serde_json’s `raw_value` feature alone, which puts a second arm in every struct serializer | — |
| experiment: [browser step](r3-view.json) | release | — | — | — | — | — | — | — | — | — | Twelve bundles alternated, µs a step and bytes over round 2: round 2 120.4; r3-cache 58.2, +11910; r3-kept 66.9, +2831; names borrowed 58.3, +999. Not adopted: opt-level 3 53.1, +284402; opt-level 2 56.0, +268686; opt-level s 91.4, +65743; browser crate alone at 3 62.3, +198723; serde at 3 90.8, +3180 | — |
| correction: round 2 browser step | release | — | — | — | — | — | — | — | — | — | 90.8 µs came from a harness that was not kept. view.mjs gives the same bundle 120.4 here, so compare only within r3-view.json | — |
| correction: the matrix floor | speed | — | — | — | — | — | — | — | — | — | Round 2 called it near the native floor. It is not: before r3-ask-once, 43.7 ms wall was 2.6 of process startup, 11.1 of replaying the commands and some 26 of the pilot deciding and searching (4861 searches, 947134 tiles opened, none in vain). The walkthrough is nearer: 4.5 ms over 25 runs, 2.6 of it startup. Seven samples a run do not settle it, hence 4.7 to 6.3 above for the same work | — |
| [r4-audit-speed](r4-audit-speed.json) | speed | 598165 | 210464 | 6.648 | 13.254 | 5.456 | 1138 | 0.040 | 0.041 | 149.7 (140.9 + 33 µs) | browser step 58.4 µs, opening 172; 544 matches, +2555 B, 2.75 ns/call; paths 241665 matches, +6028 B, batch of 1 / 256 1532 / 1491 ns, packing 3658, Rust 3724, Rust packed 1859 | 1454 → 155 |
| [r4-audit-release](r4-audit-release.json) | release | 598165 | 210464 | 6.542 | 8.356 | 7.307 | 1138 | 0.073 | 0.073 | 243.0 (228.5 + 55 µs) | browser step 58.0 µs, opening 172 | 1454 → 155 |
| [r4-shared-world](r4-shared-world.json) | speed | 597769 | 210359 | 6.585 | 13.301 | 5.242 | 1138 | 0.039 | 0.040 | 152.6 (143.8 + 33 µs) | browser step 58.6 µs, opening 64 | 1454 → 155 |
| [r4-kept-view](r4-kept-view.json) | speed | 604383 | 213187 | 6.569 | 13.473 | 6.194 | 1138 | 0.039 | 0.040 | 156.5 (147.4 + 34 µs) | browser step 10.7 µs, opening 37 | 1454 → 155 |
| [round4-speed](round4-speed.json) | speed | 604383 | 213187 | 7.352 | 13.342 | 6.285 | 1138 | 0.040 | 0.040 | 152.4 (143.6 + 33 µs) | browser step 10.7 µs, opening 37; 544 matches, +2555 B, 2.69 ns/call; paths 241665 matches, +6028 B, batch of 1 / 256 1596 / 1508 ns, packing 3575, Rust 3902, Rust packed 1870 | 1454 → 155 |
| [round4-release](round4-release.json) | release | 604383 | 213187 | 6.627 | 8.382 | 7.866 | 1138 | 0.071 | 0.072 | 241.7 (227.6 + 53 µs) | browser step 10.7 µs, opening 37 | 1454 → 155 |
| audit: Round 3 verification | both | 598165 | 210464 | — | — | — | 1138 | 0.040 | 0.041 | 149.7 (140.9 + 33 µs) | Confirmed Round 3 rows: browser step 58.4 / 58.0 µs (vs 58.0 / 58.2), opening 172 µs (vs 171), matrix 0.040 s (vs 0.041). Direct view.mjs alternation of R2 (ea82314) vs R3 (0834edd): R2 120.9 µs / init 223.9 µs, R3 57.9 µs / init 173.5 µs (confirms R3's 120.4 µs correction; 3,763 matching views and events). No numeric corrections needed | — |
| experiment: Round 4 browser frame path | release | — | — | — | — | — | — | — | — | — | Headless Chrome overworld step+render+syncUI (3 alternating rounds, 7×200 steps each, reduced motion): 1567.5 → 1236.5 µs/step (-21.1%, adopted). Horizontal fillRect run-merging in toned/tree/block cut fillRect calls 9755 → 6521/frame (0 pixel mismatches across 1170 exhaustive checks) and metaKey caching cut 7 DOM creates/step to 0. Rejected GPU regressions: beginPath()+rect()+fill() 54.6 ms/step and CanvasPattern.setTransform() 57.2 ms/step (Skia GPU tessellation / render-pass flush) | — |
| experiment: Round 4 rejected Wasm candidates | release | — | — | — | — | — | — | — | — | — | Not adopted: serde_json::to_writer(&mut buf) added +1431 B Wasm (second Serializer<&mut Vec<u8>> monomorphization); KeyBuf canonical byte keys slowed browser step 10.7 → 18.1 µs in opt-level z (-2243 B Wasm); panic=abort gave +0 B (already default on wasm32-unknown-unknown); seed::plant taken.is_empty() fast path cut game_init 37.20 → 36.15 µs (-1.05 µs) for +265 B Wasm. Final shipped Wasm (604383 B) matched Round 3 oracle (0834edd) across all 18 runs (6 profiles × 3 seeds): 68,827 matching views and events | — |
| [r5-audit-release](r5-audit-release.json) | release | 604383 | 213187 | 7.324 | 8.340 | 8.306 | 1138 | 0.069 | 0.069 | 236.2 (222.5 + 52 µs) | browser step 10.7 µs, opening 37 | 1454 → 155 |
| [r5-audit-speed](r5-audit-speed.json) | speed | 604383 | 213187 | 6.617 | 13.489 | 5.396 | 1138 | 0.041 | 0.041 | 156.7 (147.7 + 34 µs) | browser step 10.7 µs, opening 37; 544 matches, +2555 B, 2.74 ns/call; paths 241665 matches, +6028 B, batch of 1 / 256 1542 / 1504 ns, packing 3585, Rust 3910, Rust packed 1869 | 1454 → 155 |
| audit: Round 4 verification | both | — | — | — | — | — | — | — | — | — | Confirmed: browser step 10.7 / 10.7 µs, opening 37, 604383 B shipped, matrix 0.041 s, 1138 turns, five endings, and 68827 matching views and events over 18 runs against Round 3's Wasm (0834edd) | — |
| correction: Round 4 frame path | — | — | — | — | — | — | — | — | — | — | 1236.5 µs/step came from a harness that was not kept, and stopped its clock before the canvas had drawn. The same measure in frame.mjs gives 1367 (1361 to 1380), and Round 3 1929, so the gain was real (-29% here). With the queued drawing counted, an overworld step was 2668 µs, and Round 3's 3160 (-16%). Use only `drawn` and `walk` for a frame's cost | — |
| correction: Round 4 GPU regressions | — | — | — | — | — | — | — | — | — | — | #strata-canvas was not GPU-accelerated: it already asked for `willReadFrequently`, which Chrome keeps in software. The 54.6 and 57.2 ms/step stand as measured and rejected, not re-run, but Skia's GPU was not shown to be the cause | — |
| profile: a step at 2fec37b | — | — | — | — | — | — | — | — | — | — | First 900 commands of befriend 42, still, 2596 µs each: 1865 the software canvas drawing 7423 queued rectangles (72%), 311 recording them, some 390 our own script, 10 layout, 32 the Wasm view and its parse. HUD DOM and style are under 5 µs a walking frame | — |
| experiment: Round 5 country as pixels | — | — | — | — | — | — | — | — | — | — | Adopted (0ed26c7). frame.mjs, 3 alternating rounds, 2fec37b → new, µs. Drawn step: overworld 2668 → 1296 (-51%), dialogue 2689 → 1561, all 2596 → 1316. Walking, a step every frame: main thread 2439 → 1743 a frame (-29%), 399 → 572 frames/s. Crossing: 1567 → 1004 (-36%), 597 → 943 frames/s. Rectangles a step 7423 → 72. Battle, not touched: 1046 → 1164 in the few battle steps of that trace, but 949 → 947 over 1500 commands of fight 1234. pixels.mjs: 0 of 11851 pictures differ (befriend 42; light, dark, 1440, 390, still, moving, crossings), nor any of 2348 with the canvas at 3 | — |
| experiment: Round 5 rejected canvas candidates | — | — | — | — | — | — | — | — | — | — | GPU-backed canvas: 546 → 875 frames/s until a crossing reads the picture back, then 853 to 864 against 831 to 885 in software, and battle 3713 → 2838. Doubling the pixels in script and one putImageData: walking 1774 → 1658 a frame, but script 493 → 766 and a drawn step 1211 → 1499. One sheet of paper for the whole ground in place of one a tile: not the same picture, since a tile's paper trims its neighbour's shade | — |
