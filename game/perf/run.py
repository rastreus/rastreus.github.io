"""Run from any directory. Use a new label for each measurement."""
import argparse
import gzip
import json
import os
import platform
import shutil
import subprocess
import tempfile
import time
from pathlib import Path
from statistics import median

HERE = Path(__file__).resolve().parent
os.chdir(HERE.parent)
# Agent shells often start without the toolchains the docs assume.
HOME = Path.home()
os.environ["PATH"] = os.pathsep.join([os.environ["PATH"], f"{HOME}/.cargo/bin", f"{HOME}/.blood/bin"])
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("label", type=str)
parser.add_argument("--native", default="release", help="Cargo profile for CLI")
parser.add_argument("--slice", action="store_true", help="also check and time the Blood ports")
args = parser.parse_args()
if not args.label.replace("-", "").isalnum():
    parser.error("use letters, digits and hyphens")
if missing := [t for t in ("cargo", "node", "git") if not shutil.which(t)]:
    parser.error(f"not on PATH or in ~/.cargo/bin: {', '.join(missing)}")
dest = HERE / (args.label + ".json")
if dest.exists():
    parser.error("choose a fresh label")


def read(*cmd):
    return subprocess.check_output(cmd, text=True).strip()


def timed(*cmd):
    start = time.perf_counter()
    output = read(*cmd)
    return time.perf_counter() - start, output


def measure(target):
    build = ["cargo", "build", "--locked", "--target-dir", target / "wasm"]
    triple = "wasm32-unknown-unknown"
    wasm_s, _ = timed(*build, "--release", "-p", "strata-wasm", "--target", triple)
    wasm = (target / "wasm" / triple / "release/strata_wasm.wasm").read_bytes()
    # A directory of its own. Sharing one lets release reuse the Wasm build's proc macros.
    build[-1] = target / "cli"
    native = [*build, "-p", "strata-cli", "--profile", args.native]
    cli_s, _ = timed(*native)
    cli = target / "cli" / args.native / "strata-cli"
    read(*native, "--example", "steps")
    # One process replays for some 10 ms, and a single slow one once moved this by 40%.
    replays = [json.loads(read(cli.parent / "examples/steps")) for _ in range(9)]
    assert all(r["commands"] == 3763 for r in replays)
    step = dict(commands=3763, **{k: [median(r[k]) for r in replays] for k in ("ns", "new_run_ns")})
    data = dict(wasm=len(wasm), gzip=len(gzip.compress(wasm, 9, mtime=0)),
                shipped_match=wasm == Path("web/strata.wasm").read_bytes(),
                wasm_s=wasm_s, cli_s=cli_s, steps=step)
    for name, flags in [("walk", ["--walkthrough", "--seed", "42"]),
                        ("matrix", ["--matrix", "42", "7", "1234"]),
                        ("heed", ["--matrix", "42", "7", "1234", "--heed"])]:
        samples = []
        for i in range(8 if name == "walk" else 4):
            seconds, output = timed(cli, *flags)
            lines = output.splitlines()
            if name == "walk":
                w = json.loads(lines[-1])
                assert (w["seed"], w["turns"], w["beats_visited"], w["mode"]) == (42, 1138, 12, "victory")
                data["victory"] = w
            else:
                rows = [line.split(None, 13) for line in lines[1:]]
                assert len(rows) == 18 and all(len(r) == 14 and r[3] == "12" for r in rows)
                data[name + "_endings"] = sorted({r[-1] for r in rows})
                if name == "matrix":
                    assert len(data["matrix_endings"]) == 5
            if i:
                assert output == warm
                samples.append(seconds)
            warm = output
        data[name] = samples
    # What a browser waits for after each command: the step, the view and its JSON.
    trace = target / "trace.json"
    read(cli, "--run", "befriend", "--seed", "42", "--trace", trace)
    bundle = target / "wasm" / triple / "release/strata_wasm.wasm"
    rounds = [json.loads(read("node", "perf/view.mjs", bundle, trace)) for _ in range(3)]
    data["browser_us"] = {k: [r[k]["median"] for r in rounds] for k in ("init", "step")}
    # Compare the same opening, including the prompt, without interactive input.
    if "--describe" in read(cli, "--help"):
        data["opening_bytes"] = [
            len(subprocess.check_output([cli, "--seed", "42", *flags], input=b""))
            for flags in ([], ["--describe"])
        ]
        assert data["opening_bytes"][1] < data["opening_bytes"][0]
    return data


if not __debug__:
    parser.error("enable Python assertions")
with tempfile.TemporaryDirectory() as tmp:
    d = measure(Path(tmp))
d.update(label=args.label, revision=read("git", "rev-parse", "HEAD"),
         host=platform.platform(), rust=read("rustc", "-V"), native=args.native,
         python=platform.python_version(), cargo=Path("Cargo.toml").read_text())
slice_result = "—"
if args.slice:
    s = d["slice"] = json.loads(read("sh", "blood/diff.sh"))
    b = d["paths"] = json.loads(read("sh", "blood/diff.sh", "paths"))
    slice_result = (f'{s["matched"]} matches, +{s["bytes"]} B, {s["ns"]:.2f} ns/call; '
                    f'paths {b["matched"]} matches, +{b["bytes"]} B, batch of 1 / 256 '
                    f'{b["ns"]["1"]:.0f} / {b["ns"]["256"]:.0f} ns, packing {b["pack_ns"]:.0f}, '
                    f'Rust {b["rust_ns"]:.0f}, Rust packed {b["packed_ns"]:.0f}')
browser = f'browser step {median(d["browser_us"]["step"]):.1f} µs, opening {median(d["browser_us"]["init"]):.0f}'
slice_result = browser if slice_result == "—" else f"{browser}; {slice_result}"
opening = " → ".join(map(str, d.get("opening_bytes", []))) or "—"
new_run = median(d["steps"]["new_run_ns"])
play = (median(d["steps"]["ns"]) * 3763 - new_run) / 3762
row = (f'| [{args.label}]({dest.name}) | {args.native} | {d["wasm"]} | {d["gzip"]} | '
       f'{d["wasm_s"]:.3f} | {d["cli_s"]:.3f} | {median(d["walk"])*1000:.3f} | '
       f'{d["victory"]["turns"]} | {median(d["matrix"]):.3f} | {median(d["heed"]):.3f} | '
       f'{median(d["steps"]["ns"]):.1f} ({play:.1f} + {new_run/1000:.0f} µs) | {slice_result} | {opening} |')
with dest.open("x") as f:
    print(json.dumps(d, indent=2), file=f)
with (HERE / "LEDGER.md").open("a") as f:
    print(row, file=f)
print(row)
