# Deliver and operate a verified port

Read `blood-anything confidence DIR --json` before handing off. Preserve its domain, integer range, missing evidence and current route. Rebuild and recheck after edits. Use `blood-anything status ROOT` to inspect immediate child workspaces.

## Choose the artifact

- **Editable source.** Keep `DIR/port.blood` for review. It expects the runner's namespace.
- **Native Blood dependency.** Run `blood-anything library DIR packages/fees --name fees` into a new directory. It rebuilds a separate consumer and compares its outputs to the approved binary on all approved inputs. A changed compiler or unreproducible input sequence needs a fresh gate. Include both packages in `workspace.blood`. From a sibling package, add `Dep { name: "fees", source: .Path { path: "../fees" }, caps: [] }` in `deps`. Call `fees.port(5000, false)`. The consumer enforces the documented argument domain. Inspect `lib.blood` for private comments before sharing.
- **Standalone executable and Node client.** Run `blood-anything export DIR NEW_DIR`. It copies the approved runner for this platform, its public contract and `index.mjs`. Call `port(5000, false)` or `batch([[4999, false]])` from the module. The direct executable reads a JSON array of objects keyed by `a0`, `a1` and so on, and returns one JSON value per line. Direct callers enforce the domain themselves.
- **Local validation.** `blood-anything call DIR cases.json` accepts argument arrays and checks the workspace before executing. No caller switch is required.

Exports are independent copies. Disabling a live wrapper does not revoke a copied executable or source library. Keep a rollback copy of the previous deployment for an authorized rollout.

## Check a pinned sample

Use `contract save DIR NEW_FILE --json` on a trusted Node workspace. The status must be `SAVED`. Keep the sample private. It includes arguments, answers, native tests and properties. Send the digest through a separate trusted job output. The `recording` scope covers captured rows and retained failures. A current passing gate saves `gate` scope with all probes and exact client pins.

In the checking job, inspect with `contract inspect FILE --sha256 HASH`. For trusted code, run `contract check FILE PORT_BLOOD --sha256 HASH` to compile and test a candidate. For the exported Node bundle, use `contract client FILE EXPORT_DIR --sha256 HASH` on the export's OS and architecture. This requires a gate sample and checks the existing files without rebuilding. Report `scope`, `candidate`, `matched`, `total`, any mismatch group, and `approval: false`. Recheck the live gate before delivery. If the trusted digest is missing, obtain it from the source job before executing the sample.

## Evaluate cost

Use `blood-anything worth-it ROOT SCRIPT` on a trusted representative Python or ESM workload before optimizing. Inclusive times overlap. Do not add speedup ceilings. `blood-anything bench DIR --rounds 5 --cases cases.json` compares paired, verified batches including startup and transport. The Node CLI builds Rust and Go observers outside timed regions. It alternates which side goes first, checks every answer and omits a warm-up pair. Without `--cases` the full approved sequence is timed. A bad custom case can invalidate a sampled pass. The separate Python SDK includes Go compilation. Report the measured workload and cost scope. Measure the actual application before claiming an end-to-end speedup.

For plausible batch boundaries run `bench DIR --batch-sizes 1,16,128,1024 --rounds 7 --json`. Review `repeated_positions`, both medians and paired wins. A null `sustained_from` means the run did not establish a consistent lead. Report that outcome even if one size looks fast. The CLI uses a fresh process per batch.

## Explicit JS or TypeScript routing

Use an installed local package, a Node workspace and a named ESM export. Only edit the consumer with authorization. Load the trusted module once at startup.

```js
import { bind } from "@vincentkoc/blood-anything";
const shipping = await bind(
  new URL("./pricing.mjs", import.meta.url),
  "shipping",
  new URL("./.ports/fees/", import.meta.url),
);
```

Exercise the wrapper on the original first. If authorized, use `blood-anything shadow DIR` on pure functions. The wrapper returns the original answer, rethrows original exceptions and reports warnings without call data. Only pass `--keep` with permission to retain input and result values privately as regressions. A mismatch or in-domain execution failure blocks the implementation. Report the mismatch and use an already authorized rollback, or obtain permission before disabling the route. Repair and gate again. Investigate every warning.

`blood-anything route DIR` distinguishes the active mode and the selected gate. Use `blood-anything enable DIR` only with explicit permission after reviewing the exact gate. Native errors fail the call. An authorized rollback uses `blood-anything disable DIR`, followed by a wrapper check. A fresh gate requires a new selection. Restart clients after changing source modules.

## Explicit Python routing

Use `python3 -m blood_anything` for the entire Python SDK workspace.

Install the Python package in the application's environment. Wrap the function in the consumer, leaving the original source intact. Use an absolute workspace path when the working directory varies.

```python
from blood_anything import bind
from pricing import shipping as original

shipping = bind(original, ".ports/fees")
```

1. With authorization to change routing, run `python3 -m blood_anything shadow .ports/fees` only on a pure function. Exercise real wrapped calls. The wrapper returns original answers and warns on differences or errors.
2. After reviewing warnings and receiving permission to cut over, use `python3 -m blood_anything enable .ports/fees`. Check the caller again, including out-of-domain behavior. A native error fails the call.
3. For an authorized rollback, revert with `python3 -m blood_anything disable .ports/fees` and verify the original path. Disable before rechecking a live port only within that routing authorization. Every gate has a new identity and requires a new explicit switch.
