use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::env;
use std::io::{self, BufRead, Write};

use strata_core::graph::{self, Anchor};
use strata_core::pilot::{Pilot, Profile};
use strata_core::species::species_by_id;
use strata_core::view::MapEntityView;
use strata_core::{ActKind, BattleAction, Command, Dir, Game, ItemKind, Mode, StoryBeat, TileKind};

const HELP: &str = "\
strata-cli                              play here, by typing (--seed N)
  --describe                            read nearby tiles instead of the ASCII map;
                                        type look for everything on it, nearest first
  --walkthrough [--seed N]              the original scripted run
  --census                              node and edge counts of the decision graph
  --graph                               the whole graph as Graphviz source
  --run PROFILE --seed N [--trace FILE] one headless run; PROFILE is befriend,
                                        fight, opportunist, quiet, idler, random
  --matrix [N...]                       every profile on every seed given
  --heed                                with --run or --matrix: a player who minds the
                                        chart of distinctives, rests, and trains
  --world --seed N                      what the seed decided
  --dump-json                           the opening view";

fn main() {
    let args: Vec<String> = env::args().collect();
    let has = |f: &str| args.iter().any(|a| a == f);
    let after = |f: &str| {
        args.windows(2)
            .find(|w| w[0] == f)
            .map(|w| w[1].as_str())
    };
    let seed = after("--seed")
        .and_then(|s| s.parse::<u64>().ok())
        .unwrap_or(42);
    if has("--help") {
        println!("{HELP}");
    } else if has("--walkthrough") {
        let _ = run_walkthrough(seed);
    } else if has("--dump-json") {
        println!("{}", Game::new(seed).view_json());
    } else if has("--census") {
        census();
    } else if has("--graph") {
        print!("{}", graph::graph().to_dot());
    } else if has("--world") {
        world(seed);
    } else if has("--matrix") {
        let seeds: Vec<u64> = args.iter().filter_map(|a| a.parse().ok()).collect();
        matrix(if seeds.is_empty() { &[42, 7, 1234] } else { &seeds }, has("--heed"));
    } else if let Some(p) = after("--run") {
        let Some(profile) = Profile::from_key(p) else {
            eprintln!("no such profile: {p}\n\n{HELP}");
            std::process::exit(2);
        };
        let mut pilot = Pilot::new(seed, profile);
        pilot.heeds = has("--heed");
        match pilot.run() {
            Ok(r) => println!("{}", serde_json::to_string(&r).unwrap()),
            Err(e) => {
                eprintln!("{e}");
                std::process::exit(1);
            }
        }
        if let Some(path) = after("--trace") {
            let raw = serde_json::to_string(&pilot.trace).unwrap();
            std::fs::write(path, raw).expect("write the trace");
        }
    } else {
        play(seed, has("--describe"));
    }
}

fn census() {
    let g = graph::graph();
    println!("{}", serde_json::to_string_pretty(&g.census()).unwrap());
    let mut by: BTreeMap<String, (usize, usize, usize)> = BTreeMap::new();
    for h in &g.hubs {
        let place = match &h.anchor {
            Anchor::Mark { map } => format!("mark  {map}"),
            Anchor::Graft { .. } => "graft (conversations)".to_string(),
            Anchor::Creature(_) => "creature (battle)".to_string(),
        };
        let e = by.entry(place).or_default();
        e.0 += 1;
        e.1 += h.nodes.len();
        e.2 += h.nodes.iter().map(|n| n.choices.len()).sum::<usize>();
    }
    println!("{:24} {:>5} {:>6} {:>6}", "where", "hubs", "nodes", "edges");
    for (k, (h, n, e)) in by {
        println!("{k:24} {h:>5} {n:>6} {e:>6}");
    }
}

fn world(seed: u64) {
    let g = Game::new(seed);
    println!("Seed {seed}");
    for m in &g.state.run.marks {
        let title = graph::graph().hub(&m.hub).map_or("", |h| h.title.as_str());
        println!("  mark  {:13} ({:2},{:2})  {title}", m.map, m.x, m.y);
    }
    for h in &graph::graph().hubs {
        if matches!(h.anchor, Anchor::Graft { .. }) && !graph::seed::present(seed, h) {
            println!("  not this time  {}", h.title);
        }
    }
    for map in ["shallows", "grown", "stone", "deep", "sky", "quiet_rim"] {
        if let Some(v) = graph::seed::visitor(seed, &g.world, map) {
            println!("  visitor  {map:10} {}", species_by_id(v).name);
        }
    }
}

fn matrix(seeds: &[u64], heeds: bool) {
    println!(
        "{:12} {:>6} {:>6} {:>5} {:>4} {:>5} {:>6} {:>5} {:>5} {:>5} {:>6} {:>5} {:>7}  ending",
        "profile", "seed", "turns", "beats", "lvl", "chose", "friend", "fight", "falls", "close",
        "lowest", "worn", "lessons"
    );
    for p in Profile::ALL {
        for &s in seeds {
            let mut pilot = Pilot::new(s, p);
            pilot.heeds = heeds;
            match pilot.run() {
                Ok(r) => println!(
                    "{:12} {:>6} {:>6} {:>5} {:>4} {:>5} {:>6} {:>5} {:>5} {:>5} {:>6} {:>5} {:>7}  {}",
                    r.profile, r.seed, r.turns, r.beats, r.level, r.decisions, r.befriended,
                    r.fought, r.defeats, r.close_calls, r.lowest, r.worn_out, r.lessons, r.title
                ),
                Err(e) => println!("{:12} {s:>6}  FAILED {e}", p.key()),
            }
        }
    }
}

fn play(seed: u64, describe: bool) {
    let mut g = Game::new(seed);
    g.step(Command::Confirm);
    show(&g, describe);
    let stdin = io::stdin();
    let mut stdout = io::stdout();
    loop {
        print!("strata> ");
        let _ = stdout.flush();
        let mut line = String::new();
        if stdin.lock().read_line(&mut line).unwrap_or(0) == 0 {
            break;
        }
        let act = |a| Command::BattleAction(BattleAction::Act(a));
        let cmd = match line.trim() {
            "n" | "u" | "up" => Command::Move(Dir::Up),
            "s" | "d" | "down" => Command::Move(Dir::Down),
            "w" | "l" | "left" => Command::Move(Dir::Left),
            "e" | "r" | "right" => Command::Move(Dir::Right),
            "a" | "ok" | "enter" | "confirm" => Command::Confirm,
            "b" | "cancel" => Command::Cancel,
            "m" | "menu" => Command::OpenMenu,
            "fight" => Command::BattleAction(BattleAction::Fight),
            "speak" => Command::BattleAction(BattleAction::Speak),
            "befriend" => Command::BattleAction(BattleAction::Befriend),
            "skill" => Command::BattleAction(BattleAction::Skill),
            "flee" => Command::BattleAction(BattleAction::Flee),
            "inspect" => act(ActKind::Inspect),
            "listen" => act(ActKind::Listen),
            "offer" => act(ActKind::Offer),
            "mirror" => act(ActKind::Mirror),
            "soothe" => act(ActKind::Soothe),
            "journal" => {
                let v = g.view();
                println!("{}", v.hum);
                for d in v.decisions {
                    let note = if d.unpicked { " (unpicked)" } else { "" };
                    println!("  {} — {}{note}", d.place, d.choice);
                }
                continue;
            }
            "json" => {
                println!("{}", g.view_json());
                continue;
            }
            "look" => {
                look(&g);
                continue;
            }
            "quit" | "q" => break,
            other => match other.parse::<usize>() {
                Ok(n) if n >= 1 => Command::Select(n - 1),
                _ => {
                    println!(
                        "Commands: n/s/e/w, a (confirm), b (cancel), m (menu), 1-9 (answer), \
                         look (what is on this map, nearest first), journal, json, quit\nIn battle: fight, speak, inspect, listen, offer, \
                         mirror, soothe, befriend, skill, flee"
                    );
                    continue;
                }
            },
        };
        g.step(cmd);
        show(&g, describe);
    }
}

fn show(g: &Game, describe: bool) {
    let v = g.view();
    if let Some(d) = &v.dialogue {
        println!("{}: {}", d.speaker, d.text);
        for (i, c) in d.choices.iter().enumerate() {
            println!("  {}. {c}", i + 1);
        }
    } else if let Some(b) = &v.battle {
        println!(
            "{} HP {}/{} Trust {}/{} | You HP {}/{} SP {}",
            b.enemy_name, b.enemy_hp, b.enemy_max_hp, b.trust, b.trust_needed, v.hp, v.max_hp, v.sp
        );
        for l in &b.log {
            println!("  {l}");
        }
    } else if let (Mode::Victory, Some(e)) = (g.state.mode, &v.ending) {
        println!("{}", e.title);
        for l in &e.lines {
            println!("  {l}");
        }
        println!("  Seed {}, {} turns", v.seed, v.turn);
    } else if describe {
        let map = g.world.map(&v.map.id);
        println!("{} ({}, {}), facing {}. HP {}/{} SP {}/{} Lv {} | Beat {}/12: {}",
            v.map.name, v.player_x, v.player_y, v.facing, v.hp, v.max_hp,
            v.sp, v.max_sp, v.level, v.current_beat_index, v.current_beat_label);
        for (direction, dx, dy) in [
            ("North", 0, -1), ("East", 1, 0), ("South", 0, 1), ("West", -1, 0),
        ] {
            let (x, y) = (v.player_x + dx, v.player_y + dy);
            let tile = map.tile(x, y);
            let mut detail = tile.as_str().replace('_', " ");
            if !tile.is_walkable(&g.state.player) {
                detail.push_str(" (blocked)");
            }
            for e in v.map.entities.iter().filter(|e| e.x == x && e.y == y) {
                if let Some(name) = label(e) {
                    detail.push_str(&format!(", {name}"));
                }
            }
            println!("{direction} {detail}");
        }
    } else {
        println!("{}", g.render_ascii());
    }
    if let Some(t) = &v.toast {
        println!("* {t}");
    }
}

/// What to call something on the map. An opened cache or a creature that has gone is nothing.
fn label(e: &MapEntityView) -> Option<String> {
    match (e.active, e.kind.as_str()) {
        (true, _) => Some(e.name.clone()),
        (false, "portal") => Some(format!("{} (locked)", e.name)),
        _ => None,
    }
}

/// The ASCII map in words: people, caches, marks, doors and shrines, each by its way from here.
fn look(g: &Game) {
    let v = g.view();
    let map = g.world.map(&v.map.id);
    let mut found: Vec<(i32, i32, String)> = v
        .map
        .entities
        .iter()
        .filter_map(|e| Some((e.x - v.player_x, e.y - v.player_y, label(e)?)))
        .collect();
    for (i, tile) in map.tiles.iter().enumerate() {
        if *tile == TileKind::Shrine {
            let (x, y) = (i as i32 % map.width, i as i32 / map.width);
            found.push((x - v.player_x, y - v.player_y, "Shrine".to_string()));
        }
    }
    found.sort_by_key(|(dx, dy, _)| dx.abs() + dy.abs());
    println!("{}, {} to find", v.map.name, found.len());
    for (dx, dy, name) in found {
        let ways = [(-dy, "north"), (dy, "south"), (dx, "east"), (-dx, "west")];
        let way: Vec<String> =
            ways.iter().filter(|(n, _)| *n > 0).map(|(n, d)| format!("{n} {d}")).collect();
        println!("  {name}: {}", if way.is_empty() { "here".to_string() } else { way.join(", ") });
    }
}

fn walkable(g: &Game, x: i32, y: i32) -> bool {
    let map = g.world.map(&g.state.player.map_id);
    if !map.tile(x, y).is_walkable(&g.state.player) || map.npc_at(x, y).is_some() {
        return false;
    }
    if let Some(c) = map.chest_at(x, y) {
        if !g.state.has_flag(&c.id) {
            return false;
        }
    }
    if map.portal_at(x, y).is_some() {
        return false;
    }
    if g.state.player.map_id == "shallows" && !g.state.has_flag("threshold_crossed") && x >= 28 {
        return false;
    }
    true
}

fn path_to(g: &Game, tx: i32, ty: i32, adj: bool) -> Vec<Dir> {
    let start = (g.state.player.x, g.state.player.y);
    let goal = |x: i32, y: i32| {
        if adj {
            (x - tx).abs() + (y - ty).abs() == 1
        } else {
            x == tx && y == ty
        }
    };
    if goal(start.0, start.1) {
        return Vec::new();
    }
    let mut q = VecDeque::new();
    let mut seen = BTreeSet::new();
    let mut prev: BTreeMap<(i32, i32), ((i32, i32), Dir)> = BTreeMap::new();
    q.push_back(start);
    seen.insert(start);
    while let Some((cx, cy)) = q.pop_front() {
        for dir in [Dir::Up, Dir::Down, Dir::Left, Dir::Right] {
            let (dx, dy) = dir.delta();
            let (nx, ny) = (cx + dx, cy + dy);
            if seen.contains(&(nx, ny)) {
                continue;
            }
            let is_goal = goal(nx, ny);
            if !is_goal && !walkable(g, nx, ny) {
                continue;
            }
            if is_goal && adj && !walkable(g, nx, ny) {
                continue;
            }
            if is_goal
                && !adj
                && !g
                    .world
                    .map(&g.state.player.map_id)
                    .tile(nx, ny)
                    .is_walkable(&g.state.player)
            {
                continue;
            }
            prev.insert((nx, ny), ((cx, cy), dir));
            if is_goal {
                let mut p = Vec::new();
                let mut cur = (nx, ny);
                while let Some(&(par, d)) = prev.get(&cur) {
                    p.push(d);
                    cur = par;
                }
                p.reverse();
                return p;
            }
            seen.insert((nx, ny));
            q.push_back((nx, ny));
        }
    }
    panic!(
        "no path on {} from {:?} to ({},{})",
        g.state.player.map_id, start, tx, ty
    );
}

fn finish_dialogue(g: &mut Game, choice: Option<usize>) {
    while g.state.mode == Mode::Dialogue {
        let v = g.view();
        let d = v.dialogue.unwrap();
        if !d.choices.is_empty() {
            g.step(Command::Select(choice.unwrap_or(0).min(d.choices.len() - 1)));
        } else {
            g.step(Command::Confirm);
        }
    }
}

fn finish_battle(g: &mut Game) {
    while g.state.mode == Mode::Battle {
        let v = g.view();
        let b = v.battle.unwrap();
        if b.outcome != "ongoing" {
            g.step(Command::Confirm);
            break;
        }
        if v.hp < 26 && g.state.item_count(ItemKind::PrismBiscuit) > 0 {
            g.step(Command::BattleAction(BattleAction::Item(
                ItemKind::PrismBiscuit,
            )));
        } else if v.hp < 26 && g.state.item_count(ItemKind::SaltBiscuit) > 0 {
            g.step(Command::BattleAction(BattleAction::Item(
                ItemKind::SaltBiscuit,
            )));
        } else if v.hp < 26 && v.sp >= 4 && !v.party.is_empty() {
            g.step(Command::BattleAction(BattleAction::Skill));
        } else if b.trust >= b.trust_needed {
            g.step(Command::BattleAction(BattleAction::Befriend));
        } else if g.state.battle.as_ref().is_some_and(|st| st.is_boss && !st.tidestone_used)
            && g.state.item_count(ItemKind::Tidestone) > 0
        {
            g.step(Command::BattleAction(BattleAction::Item(
                ItemKind::Tidestone,
            )));
        } else {
            let sp = species_by_id(b.enemy_id);
            let act = sp.preferred_acts[(b.trust as usize / 10) % 2];
            g.step(Command::BattleAction(BattleAction::Act(act)));
        }
    }
}

fn walk(g: &mut Game, tx: i32, ty: i32, adj: bool) {
    loop {
        let cur = (g.state.player.x, g.state.player.y);
        if (adj && (cur.0 - tx).abs() + (cur.1 - ty).abs() == 1) || (!adj && cur == (tx, ty)) {
            return;
        }
        if let Some(cmd) = strata_core::pilot::prepare(g, tx, ty) {
            g.step(cmd);
            if g.state.mode == Mode::Battle {
                finish_battle(g);
            }
            continue;
        }
        let dir = path_to(g, tx, ty, adj)[0];
        let before = g.state.player.map_id.clone();
        g.step(Command::Move(dir));
        if g.state.mode == Mode::Battle {
            finish_battle(g);
        } else if g.state.mode == Mode::Dialogue {
            finish_dialogue(g, Some(0));
        }
        if g.state.player.map_id != before {
            return;
        }
    }
}

fn talk(g: &mut Game, npc_id: &str, choice: Option<usize>) {
    let npc = g
        .world
        .map(&g.state.player.map_id)
        .npcs
        .iter()
        .find(|n| n.id == npc_id)
        .unwrap()
        .clone();
    walk(g, npc.x, npc.y, true);
    let dir = match (npc.x - g.state.player.x, npc.y - g.state.player.y) {
        (1, 0) => Dir::Right,
        (-1, 0) => Dir::Left,
        (0, 1) => Dir::Down,
        _ => Dir::Up,
    };
    g.step(Command::Move(dir));
    finish_dialogue(g, choice);
    if g.state.mode == Mode::Battle {
        finish_battle(g);
    }
}

/// Walks to the way out and through it, meeting whatever is on the road.
fn go_to(g: &mut Game, target: &str) {
    let p = g
        .world
        .map(&g.state.player.map_id)
        .portals
        .iter()
        .find(|p| p.target_map == target)
        .unwrap()
        .clone();
    walk(g, p.x, p.y, false);
}

fn run_walkthrough(seed: u64) -> u64 {
    let mut g = Game::new(seed);
    g.step(Command::Confirm);
    let mut last_beats = 0;
    let mut report = |g: &Game| {
        if g.state.visited_beats.len() > last_beats {
            for b in StoryBeat::ALL {
                if g.state.visited_beats.contains(&b) && b.index() as usize > last_beats {
                    assert_eq!(b.index() as usize, last_beats + 1);
                    println!("Beat {:2}/12: {}", b.index(), b.label());
                    last_beats = b.index() as usize;
                }
            }
        }
    };
    report(&g);
    talk(&mut g, "roundel_shrine", None);
    report(&g);
    go_to(&mut g, "cottage");
    talk(&mut g, "cottage_bed", Some(0));
    report(&g);
    go_to(&mut g, "shallows");
    go_to(&mut g, "cairn_study");
    talk(&mut g, "nautilus_mentor", None);
    report(&g);
    go_to(&mut g, "shallows");
    talk(&mut g, "strix_npc", None);
    talk(&mut g, "limen_npc", None);
    report(&g);
    go_to(&mut g, "grown");
    go_to(&mut g, "conservatory");
    talk(&mut g, "spore_pickup", None);
    go_to(&mut g, "grown");
    talk(&mut g, "radix_boss", None);
    go_to(&mut g, "shallows");
    talk(&mut g, "corvus_npc", None);
    go_to(&mut g, "grown");
    talk(&mut g, "agaricus_npc", None);
    go_to(&mut g, "shallows");
    go_to(&mut g, "stone");
    go_to(&mut g, "loom_vault");
    talk(&mut g, "textrix_npc", None);
    talk(&mut g, "tessera_npc", Some(0));
    go_to(&mut g, "stone");
    talk(&mut g, "chorus_boss", None);
    go_to(&mut g, "shallows");
    go_to(&mut g, "deep");
    talk(&mut g, "cetus_boss", None);
    talk(&mut g, "sopor_npc", None);
    talk(&mut g, "portitor_deep", None);
    go_to(&mut g, "shallows");
    talk(&mut g, "strix_npc", None);
    go_to(&mut g, "sky");
    talk(&mut g, "claviger_npc", None);
    talk(&mut g, "custos_boss", None);
    talk(&mut g, "excubitor_npc", None);
    report(&g);
    go_to(&mut g, "quiet_rim");
    talk(&mut g, "reticulum_boss", None);
    report(&g);
    walk(&mut g, 16, 4, false);
    talk(&mut g, "cervus_npc", None);
    report(&g);
    walk(&mut g, 16, 4, false); // Rest at Crown Basin.
    talk(&mut g, "mola_crown", None);
    report(&g);
    go_to(&mut g, "shallows");
    talk(&mut g, "roundel_shrine", None);
    report(&g);
    let summary = serde_json::json!({
        "mode": g.view().mode,
        "seed": g.state.seed,
        "turns": g.state.turn,
        "beats_visited": g.state.visited_beats.len(),
        "level": g.state.player.level,
        "seen": g.state.seen_count(),
        "befriended": g.state.befriend_count(),
        "battles_won_befriend": g.state.battles_won_befriend,
        "battles_won_fight": g.state.battles_won_fight,
        "trading_complete": g.state.has_flag("trading_complete"),
        "party_size": g.state.party.len(),
    });
    println!("{summary}");
    assert_eq!(g.state.mode, Mode::Victory);
    assert_eq!(last_beats, 12);
    assert!(g.state.has_flag("trading_complete"));
    g.state.turn
}

#[cfg(test)]
mod tests {
    #[test]
    fn seed_42_walkthrough_takes_1138_turns() {
        assert_eq!(super::run_walkthrough(42), 1138);
    }
}
