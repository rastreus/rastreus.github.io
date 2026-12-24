use std::process::Command;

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
    let map = opening(&[]);
    let nearby = opening(&["--describe"]);
    for direction in ["North ", "East ", "South ", "West "] {
        assert!(nearby.lines().any(|line| line.starts_with(direction)));
    }
    assert!(nearby.len() < map.len());
}
