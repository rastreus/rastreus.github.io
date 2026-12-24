---
name: blood-anything
description: Convert Python, JavaScript, TypeScript, Ruby, Go or Rust functions to the Blood programming language. Use for planning a migration, translating or repairing a port, verifying native behavior against the original, checking pinned samples across build jobs, exporting Blood libraries, or comparing CLI and local HTTP apps.
---

# Port code to Blood

Preserve the original as the behavioral reference. Deliver readable Blood source, a reproducible check and an honest account of what remains untested.

## Choose the job

- **Try an installed example.** Use `blood-anything demo NEW_DIR --prepare-only` to inspect a shipping port, or add `--example inventory` for Rust or `--example shop` for a whole command. Read the generated README. Omit `--prepare-only` in a fresh directory to exercise the native checks. Example results apply only to their fixtures.
- **Assess a project.** Start with `blood-anything summary ROOT --json` or the read-only `blood_summary` MCP tool. Use `project` and `plan` for local detail. For a portfolio or multi-package application follow [project planning](references/projects.md). Inspect the source, dependencies, skipped files and risk flags. A static decision says whether a draft can be generated. It does not establish purity, correctness or speed. For an assessment alone, stop before executing project code.
- **Resume a function.** Run `blood-anything brief DIR --json`. Read `PORT.md`, inspect the files, and use the suggested argv for the next check. Review coverage warnings even after a pass. For string lengths, check multibyte and supplementary characters at each threshold. Respect existing work. Check the recorded runtime and local imports. Respect a busy writer and the strongest successful test budget. A changed baseline needs a new recording in a different directory.
- **Verify an artifact in another job.** Read “Check a pinned sample” in [the delivery guide](references/delivery.md). Obtain the expected SHA-256 through a separate trusted channel. Check the requested artifact and report the sample scope. Never promote an offline result to a live gate.
- **Check a revision.** For a trusted replacement, run `blood-anything drift DIR --source FILE`. For a live recheck use `drift DIR`. A changed answer blocks delivery of the live port. Preserve the original recording. Use `fuzz DIR` to challenge an approved port beyond its sample. See [verification](references/verification.md) for how to count and report the extra calls.
- **Convert a function.** Follow the steps below. Read [language semantics](references/semantics.md) when reviewing generated code, writing a manual port or diagnosing a mismatch.
- **Port an entire command or HTTP server.** Follow [app contracts](references/apps.md). Implement the Blood application and check its observable behavior. A passing function alone cannot establish application parity.
- **Test the verifier or reduce a failure.** Follow [verification and counterexamples](references/verification.md) for planted faults, extra cases, shrinking, mutation and redacted CI reports.
- **Package, benchmark or switch callers.** Follow [delivery and rollback](references/delivery.md). Only change routing when explicitly requested. Keep shadow arguments private and require permission for `--keep`.

## Prepare

Use an existing trusted local CLI with Node 24+. Start with `blood-anything plan .` in the selected project and stop after the static assessment unless execution is in scope. If the CLI is missing, report that prerequisite. Do not install tools or change global configuration just because this skill was selected.

When installation is authorized, install only in the selected project. Review the dependency and lockfile changes. This command pins the released CLI source and skips npm lifecycle scripts.

```sh
npm install --ignore-scripts github:vincentkoc/blood-anything#9bbf34370b029a48d453e1b8d23ea01a8e5e07ec
./node_modules/.bin/blood-anything plan .
```

Use `./node_modules/.bin/blood-anything` for the commands below after a local installation. The package identity and SDK import are `@vincentkoc/blood-anything`. The scoped npm package is published and verified. Do not install the unrelated unscoped registry package. Keep each workspace on its original frontend. For an existing Python SDK workspace use `python3 -m blood_anything` with the `convert` extra.

For authorized native work, run `blood-anything doctor --build --language rust --json` with the actual source language. Check for Clang 16+ and Blood 0.0.19. Homebrew bundles Blood with this CLI. For npm, `toolchain info` identifies the matching archive. If compiler installation is authorized, `toolchain install NEW_DIR` checks and extracts it. Use `--archive FILE` for a local copy. When needed, scope the compiler directory to one subprocess, for example `PATH="/path/to/blood-0.0.19:$PATH" ./node_modules/.bin/blood-anything doctor --build --language rust --json`. Leave the shell profile and global PATH unchanged.

`plan` and `bridge` read source without loading it. Execute only trusted modules, scripts, tests, builds and binaries. The CLI has no sandbox. Keep recordings, gate details and real inputs in a private ignored directory. Never publish them as examples.

## Convert one function

1. Identify the exact source file and top-level function. Inspect call sites. Require a deterministic synchronous function with a fixed positive arity, stable scalar types and one result. Support booleans, UTF-8 strings without NUL inputs, and signed 32-bit integers carried as `i64`. For Rust returns, also allow one layer of `Option` or `Result` with these payloads. Check every variant and exact error reason. Keep effects, thrown exceptions, mutable state, floats, collections and unsupported domains outside this boundary.
2. Select reviewed cases as a JSON array of argument arrays, e.g. `[[4999,false],[5000,false],[0,true]]`. Cover both branches, thresholds, negatives, empty strings and Unicode where applicable. For a trusted Python, JS or TypeScript workload, use `--from-tests SCRIPT` in place of `--cases FILE`. To inspect input rows first, run `blood-anything capture SOURCE FUNCTION SCRIPT NEW_CASES` into a private location. Use `--int-range LOW HIGH` only for an established input contract. It constrains every integer argument.
3. Choose a **new** workspace. When the plan says `automatic`, use `convert`. It translates, records, compiles and gates. When it says `needs_types`, add a signature like `--types 'i64,bool->i64'` or let `convert` infer it from real cases. The Node CLI bundles all six grammars. Use this CLI for Rust sources. In the Python SDK, `needs_parser` requires the `convert` extra or a manual port. Review the generated `port.blood` even on success.

```sh
blood-anything plan pricing.py --function shipping --json
blood-anything convert pricing.py shipping .ports/fees --cases cases.json --seed 42 --json
blood-anything confidence .ports/fees --json
```

4. For `manual` or to review before execution, scaffold first. Add `--draft` to `bridge` only when the syntax is supported. For an existing implementation, supply `--port FILE`. If the workspace already exists, resume with `brief` instead.

```sh
blood-anything bridge pricing.py shipping .ports/review --types 'i64,bool->i64' --cases cases.json
# Review the cases and the original before recording.
blood-anything record .ports/review
# Implement port.blood and add focused port_tests.blood checks.
blood-anything diff .ports/review
blood-anything gate .ports/review --seed 42 --count 100 --json
```

5. Implement the exact `pub fn port` signature without a namespace or entry point. Replace the stub entirely. Preserve branch order and edge cases. Never call the original, memorize examples, weaken checks or edit frozen inputs and answers. Add native tests in namespace `replay`. For a stated invariant, check and freeze it with `blood-anything props DIR RULES.json` before the gate. See [examples and diagnostics](references/semantics.md).
6. Treat `diff` as a fast check on recorded calls. Require `gate` for a verdict. Exit 1 means a mismatch or blocked result, 2 a tool or input error, including a failing native test. For a failure, inspect the first local counterexample or failing property. Correct the implementation. Rerun the same seed **and count**, then a fresh seed. If the source itself violates the contract, report the conflict and stop. Never drop a probe to get a pass.
7. Check `blood-anything confidence DIR --json` against the current files. If the user wants a standalone Blood package, run `blood-anything library DIR NEW_PACKAGE --name fees` and test its consumer. Keep caller routing unchanged by default.

## Hand back

Report the source and artifact locations, automatic or manual translation, compiler, actual matched counts by group, seed, restrictions, native tests and properties, and uncovered behavior. Include a safe reproduction command for failures. Distinguish samples from exhaustive coverage of a finite input range. Never present a sample as a proof or a deployment.
