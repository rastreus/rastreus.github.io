# Translate and review a function

## Read the contract

`blood-anything plan FILE --function NAME --json` shows the static decision. Inspect the definition and any callees. A parser can recognize syntax without resolving imports, dynamic dispatch, rebinding or platform-specific behavior. Keep a partial function behind a caller that enforces its established preconditions. If the boundary cannot express them, report the gap.

| Source | Eligible entry | Watch closely |
| --- | --- | --- |
| Python 3.11+ | Top-level synchronous `def` with positional arguments | Integer overflow in Blood, negative floor division and modulo, bool vs int, decorators, helpers, exceptions |
| JavaScript | Named ESM export, Node 24+ | `.length` counts UTF-16 code units. Avoid coercion, negative zero, fractional results, NaN and unsafe intermediates |
| TypeScript | Named export with types erasable by Node 24+ | A `number` annotation does not establish integral inputs. Check the real caller |
| Ruby 2.6+ | Top-level method with required positional arguments | Implicit return, truthiness of zero and empty strings, floor division, mutable strings |
| Go 1.19+ | Single self-contained file, named function, one scalar result | `len(s)` counts UTF-8 bytes. Signed division truncates toward zero. Preserve int32 overflow rules where relevant |
| Rust 2021 | Standalone `pub fn` with `rustc` 1.63+ on the Node CLI | Check `.len()` in bytes, `.chars().count()` in Unicode scalars, truncating division, ordered patterns and overflow. No Cargo resolution |

For Rust, inspect private helpers as well as the public function. Inputs can use `i32`, `i64`, `bool`, `String` or `&str`. A result may also use `usize`. Keep integers in the signed 32-bit wire range. The observer enables overflow checks. Review the actual build profile. Exercise both endpoints and neighbors for each range arm, each literal alternative and the wildcard. A panic stops verification. Never suppress it to accept a port.

For Rust `Option<T>` and `Result<T, E>` returns, use a single layer with supported scalar payloads. Include each variant and every failure reason. The wire distinguishes `null` from zero, false and an empty string. Compare `{ok: value}` and `{err: reason}` by tag and exact payload. Inspect `checked.variants` in `confidence --json`. Use `is_some(result)`, `is_none(result)` or `some_is(result, a0)` for options. Use `is_ok(result)`, `is_err(result)`, `ok_is(result, a0)` or `err_is(result, "too heavy")` for results. In Blood, preserve `.Some(x)`, `.None`, `.Ok(x)` and `.Err(e)`. Never turn a panic into a declared error.

Trace each Rust `?` to its enclosing function and preserve the first error. Add a case with two invalid inputs at once. Try both tags of `match`, `if let` and diverging `let … else` (Rust 1.65+). Keep bindings scoped. For `ok_or` and `unwrap_or`, check the fallback even on a present value. If that argument uses `?`, make it fail while the receiver succeeds. Eager evaluation can change the caller's result. Decline automatic conversion for closures, guarded matches and custom error conversions. Prefer the source declaration for inference. If overriding, give the complete Rust spelling or the complete wire signature.

`--types 'str,i64,bool->str'` defines the positional schema. Use explicit types for a manual unannotated bridge. `convert --cases FILE` can infer a missing signature from observed calls. Use `--from-tests` with Python or a named JS or TypeScript ESM import. The workload must call the real function on the main thread. For Node, use a separate script, avoid query strings and make sure it finishes normally. Internal calls in the same module, other exports of the function, worker threads and subprocesses can escape capture. Inspect the recorded rows. Check aliasing and cycles if the tests behave differently with instrumentation. Capture preserves repeats, up to 10,000 calls. Starter samples are a starting point. Inspect `blood-anything coverage DIR` for constant columns and missing outcomes.

## Write the port

Use `blood-anything toolchain guide list` to find the installed compiler’s topics. Read `language`, `std`, `ownership` and `testing` as needed. The CLI inserts the namespace, JSON transport and main. Only put the function and pure helpers in `port.blood`. For a free-shipping threshold in cents, a complete implementation is

```blood
pub fn port(subtotal: i64, member: bool) -> i64 {
    if member || subtotal >= 5000 { 0 } else { 795 }
}
```

Use explicit booleans for conditions. Preserve short-circuit order. Blood arguments are borrowed by default. A branch that returns the incoming string can use `s.clone()`. Concatenate owned strings with `std.text.join([prefix.clone(), s.clone()], "")`. Use `$$` for a literal dollar in a Blood string. Test quotes, newlines, a combining mark and a supplementary character. For `"a🙂"` the expected length is 2 code points, 3 UTF-16 units or 5 bytes.

Blood integer division truncates toward zero. For a Python or Ruby floor quotient with a known nonzero divisor, adjust a nonzero remainder whose sign differs from the divisor.

```blood
priv fn floor_div(n: i64, d: i64) -> i64 {
    let q = n / d
    let r = n % d
    if r != 0 && ((r < 0) != (d < 0)) { q - 1 } else { q }
}
```

Check `-7` divided by `3` and `7` divided by `-3`. Both floor to `-3`. Signed 32-bit limits apply to returned values too. If a held-out result is out of range, explain the incompatibility. Do not silently shrink the input range.

## Add independent checks

Place a test file next to the port as `port_tests.blood`. The gate runs `blood test` on it.

```blood
namespace replay

test "threshold and membership" {
    assert port(4999, false) == 795
    assert port(5000, false) == 0
    assert port(0, true) == 0
}
```

Express a stated requirement in `rules.json`, then use `blood-anything props DIR rules.json`. For a new conversion, `--tests port_tests.blood --props rules.json` provides both files at once.

```json
{
  "known fee": "result in [0, 795]",
  "eligible": "(result == 0) == (a1 or a0 >= 5000)"
}
```

Each predicate must reference `result` and evaluate to a boolean. Use positional names `a0`, `a1`, scalar constants, membership in lists or tuples, comparisons, `len` and boolean operators. All boolean operands are evaluated. The original must satisfy the rules before the port can pass. Stop on a rejected rule and resolve the requirement before proceeding.

## Diagnose failures

- **No draft.** Read the reported source line. For a pure function within the scalar contract, use `bridge` without `--draft` and implement it. If it has effects, move the pure boundary inward or use app fixtures.
- **Build error.** Run `blood-anything build DIR`. Check the signature, ownership and syntax. The port cannot request capabilities, a namespace or FFI.
- **Source drift or inconsistent answers.** Check the source revision, imported helpers and test setup. Keep the old baseline. Record into a fresh directory only when the new baseline is intended.
- **Mismatch.** Check `first_mismatch.group`, arguments, expected and actual in `gate.json` locally. Add a focused native regression test. Recheck recorded calls and both seeds. A changed implementation invalidates the last pass.
- **Gate interrupted.** Verify the previous writer has finished before starting another gate. A stale executable alone has no approval.
