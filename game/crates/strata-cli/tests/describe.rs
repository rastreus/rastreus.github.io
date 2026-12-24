use std::io::Write;
use std::process::{Command, Stdio};

#[test]
fn describe_reads_the_four_neighbours_and_shortens_the_opening() {
    let opening = |args: &[&str]| {
        let out = Command::new(env!("CARGO_BIN_EXE_strata-cli"))
            .args(args)
            .output()
            .unwrap();
        assert!(out.status.success());
        String::from_utf8(out.stdout).unwrap()
    };
    let map = opening(&["--ashore"]);
    let nearby = opening(&["--describe", "--ashore"]);
    for direction in ["North ", "East ", "South ", "West "] {
        assert!(nearby.lines().any(|line| line.starts_with(direction)));
    }
    assert!(nearby.len() < map.len());
}

/// `look` says in words what the ASCII map draws: every person, mark, cache, shrine and door,
/// each at the way it really lies, nearest first.
#[test]
fn look_finds_everything_the_map_draws() {
    let mut child = Command::new(env!("CARGO_BIN_EXE_strata-cli"))
        .arg("--ashore")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    child.stdin.take().unwrap().write_all(b"look\nconfirm\nquit\n").unwrap();
    let out = String::from_utf8(child.wait_with_output().unwrap().stdout).unwrap();
    assert!(!out.contains("Commands:"), "confirm is a command, as the help says");

    let rows: Vec<&str> = out.lines().skip(1).take_while(|l| !l.is_empty()).collect();
    let tiles = || rows.iter().enumerate().flat_map(|(y, r)| r.chars().enumerate().map(move |(x, c)| (x as i32, y as i32, c)));
    let (px, py, _) = tiles().find(|t| t.2 == '@').unwrap();

    let said: Vec<(i32, i32)> = out
        .lines()
        .filter(|l| l.starts_with("  "))
        .map(|l| {
            let mut at = (0, 0);
            for way in l.rsplit_once(": ").unwrap().1.split(", ") {
                let (n, to) = way.split_once(' ').unwrap();
                let n: i32 = n.parse().unwrap();
                match to {
                    "north" => at.1 -= n,
                    "south" => at.1 += n,
                    "east" => at.0 += n,
                    "west" => at.0 -= n,
                    _ => panic!("{l}"),
                }
            }
            at
        })
        .collect();
    let drawn: Vec<_> = tiles().filter(|t| "N?CHd".contains(t.2)).map(|(x, y, _)| (x - px, y - py)).collect();
    assert!(drawn.len() > 10);
    for at in &drawn {
        assert!(said.contains(at), "nothing said of {at:?} in {out}");
    }
    assert!(said.is_sorted_by_key(|(dx, dy)| dx.abs() + dy.abs()), "{said:?}");
}

/// Menu tabs, party/bag inspection, and item use work interactively in the CLI.
#[test]
fn menu_party_bag_and_items_work_in_cli() {
    let mut child = Command::new(env!("CARGO_BIN_EXE_strata-cli"))
        .args(["--describe", "--ashore", "--seed", "42"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    child
        .stdin
        .take()
        .unwrap()
        .write_all(b"m\ne\ne\ne\nb\nbag\nparty\nuse salt\nbag\nquit\n")
        .unwrap();
    let out = String::from_utf8(child.wait_with_output().unwrap().stdout).unwrap();
    assert!(!out.contains("Commands:"), "unexpected help output:\n{out}");
    assert!(out.contains("Menu: [Party]"), "menu tab 0 missing:\n{out}");
    assert!(out.contains("Menu: Party · [Bag]"), "menu tab 1 missing:\n{out}");
    assert!(out.contains("Menu: Party · Bag · [Bestiary]"), "menu tab 2 missing:\n{out}");
    assert!(out.contains("Menu: Party · Bag · Bestiary · [Journal]"), "menu tab 3 missing:\n{out}");
    assert!(out.contains("Salt Biscuit ×2"), "initial salt biscuit count missing:\n{out}");
    assert!(out.contains("* Salt Biscuit · +22 HP."), "use salt toast missing:\n{out}");
    assert!(out.contains("Salt Biscuit ×1"), "decremented salt biscuit count missing:\n{out}");
}
