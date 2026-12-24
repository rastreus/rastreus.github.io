# Check the verifier and diagnose a port

Use these commands with a Node CLI workspace. Commands that replay code require a trusted source, implementation and toolchain. Trust does not authorize side effects. If a workload or replay can write state, confirm that execution is in scope and use an isolated fixture before running it.

## Calibrate

- Run `blood-anything selftest` when setting up a new machine or diagnosing a suspicious pass. It exercises a correct implementation, planted faults and a repaired implementation. `--all` requires the supported source runtimes.
- Run `blood-anything verifier --json` to identify the installed checks and grammars. Recheck an approval if the verifier changes.
- Run `blood-anything canary DIR` on an approved port. The correct answers must match, and every deliberately changed answer must be rejected.

## Monitor a revision

`blood-anything drift DIR --source FILE --json` executes the trusted revision with the recorded name and contract. Without a different path it checks the current original. It compares historical answers and reports changes to source, path, dependencies and runtime. It reruns captured calls. The original test workload stays idle. When no passing gate is available, identify the smaller recording and regression sample. Historical agreement grants no approval. A failed or interrupted live check suspends delivery until a fresh gate. Record changed inputs in a new workspace.

`blood-anything fuzz DIR --seed 123 --count 100 --json` requires an approved port. It rechecks old probes and tries new calls outside the gate. Report `added` separately from `total` and the actual gate count. Two fuzz runs can overlap. An exhausted finite domain exits 2 without running an extra comparison. Respect failed challenges and preserve the regression history.

## Challenge

1. Review `coverage DIR` and `confidence DIR`. Look for constant outputs, missing branches, boundary conditions, input restrictions and unresolved dependencies.
2. Put additional real calls in a private JSON file. Run `blood-anything challenge DIR EXTRA.json --json`. A failure revokes approval. The first mismatching input becomes a regression even if a subsequent gate uses a new seed. Preserve the original recording.
3. On a return-value mismatch run `blood-anything shrink DIR --budget 128 --json` **before** editing the port. Report a smaller reproducer if one was found. A budget limit is not a minimality guarantee. Fix the implementation, rerun the original seed and count, then try another seed.
4. For an approved port, run `blood-anything mutate DIR --limit 8 --json`. Distinguish variants caught by recordings from those only caught by additional cases. A surviving edit might be equivalent. Inconclusive means the variant failed to build or run. Neither result counts as a detection. Review uncovered behavior and test a new case.
5. For a shareable result use `blood-anything report DIR --markdown NEW.md --junit NEW.xml`. Check the exit code. Never attach raw workspace files, test inputs, source paths, compiler stderr or full gate JSON without reviewing their contents and authorization first.

For offline replay, apply any required `--require-gate` and `--require-full-range` flags in the checking job. A job can require a gate sample while allowing a restricted interval. Confirm that every caller fits it. A full input range still allows sampled coverage.

A strong result combines verified source behavior, meaningful test coverage and a reviewed implementation. Do not describe sampled comparison as a proof. Preserve the distinction between passed function checks, a checked app contract and an actual deployment.
