# Port a CLI or local HTTP app

Use the Node CLI for composed workspaces and `app export`. Keep the same frontend for the whole recording.

Write the Blood program against the observed contract. The CLI automates recording, compilation and comparisons. It does not synthesize an application. Inspect the original's code, startup, configuration, state, errors and side effects. Use isolated synthetic fixtures and a trusted local original. Keep credentials and personal data out of manifests and responses. Recording, gating, drift checks and replay execute commands or HTTP requests. When those operations can write state, obtain authorization for the exact fixture and side effects before running them. Use disposable state and reset it between checks.

## Inspect and recheck

For a private offline inventory use `app inspect DIR --json`. Filter by `--exit 1` or `--method GET --status 404`. Share counts and lengths without request or response content. For a trusted live original use `app drift DIR`. It runs every command or request once, including writes. Verify fixture isolation first. A failed or interrupted live recheck blocks export until a new package gate. It cannot recall an existing export.

## Command-line program

Save a manifest next to the original. Paths in the command are relative to the manifest directory. Each case runs the argument vector directly without a shell.

```json
{
  "kind": "cli",
  "command": ["python3", "greeter.py"],
  "cases": [
    {"args": []},
    {"args": ["猫"]},
    {"args": [""], "stdin": "hello\n"}
  ]
}
```

```sh
blood-anything app record cli.json .ports/greeter
blood-anything app gate .ports/greeter --package greeter-blood --json
blood-anything app replay .ports/greeter --binary .ports/greeter/.blood/app --json
```

After a passing package gate, use `blood-anything app export .ports/greeter NEW_DIR` and replay the exported `NEW_DIR/app`. A binary-only or port-only comparison cannot authorize package export.

Use a self-contained package with `package.blood` and top-level `.blood` files. Start with `blood-anything toolchain guide` and `blood-anything toolchain guide effects`. Cover success, empty input, nonzero exits and stderr. Each case compares exit code and exact stdout and stderr bytes, including whitespace. Signals and timeouts block comparison. Inspect the first differing stream and byte offset. Reset mutable state yourself between checks.

## Loopback HTTP

Use a running original on the recorded loopback port. Requests stay on IPv4 loopback and redirects are not followed. Specify headers whose values matter to the contract.

```json
{
  "kind": "http",
  "port": 8080,
  "compare_headers": ["content-type", "location"],
  "cases": [
    {"path": "/health"},
    {"path": "/missing"},
    {"path": "/echo", "method": "POST", "headers": {"Content-Type": "text/plain"}, "body": "hello"}
  ]
}
```

```sh
blood-anything app record requests.json .ports/api
blood-anything app gate .ports/api --package server-blood --json
blood-anything app replay .ports/api --binary .ports/api/.blood/app --json
```

For `--package` or `--binary` the candidate must bind an ephemeral IPv4 loopback port and print just the decimal port and a newline on stdout within ten seconds. The driver stops the candidate it starts. For an existing candidate listening on another loopback port, use `--port 8081` instead. Check status, selected response headers and exact body bytes. No other headers or network behavior are covered.

## Interpret results

`app gate` rechecks the original, tests the candidate against the recording and writes `app-gate.json`. A passing package gate retains the executable at `.blood/app`. `app replay` works with the original offline. Replay alone cannot establish a current source match. An older binary may remain after a failed gate. Inspect the latest receipt. Report covered cases and missing behaviors such as state, files, concurrency, timing and external services. Do not deploy or redirect traffic as part of verification.
