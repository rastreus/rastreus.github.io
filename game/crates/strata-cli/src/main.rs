use std::collections::BTreeMap;
use std::env;
use std::io::{self, BufRead, Write};

use strata_core::folk;
use strata_core::graph::{self, Anchor};
use strata_core::pilot::{find_path, Pilot, Profile};
use strata_core::species::species_by_id;
use strata_core::view::{GameView, MapEntityView};
use strata_core::{
    ActKind, BattleAction, BattleOutcome, Command, Dir, Game, ItemKind, Mode, StoryBeat, TendKind,
    TileKind,
};

const HELP: &str = "\
strata-cli                              play here, by typing (--seed N)
  --describe                            read nearby tiles instead of the ASCII map;
                                        type look for everything on it, nearest first
  --ashore                              begin in Tide Village, past the Doorstep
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
        play(seed, has("--describe"), has("--ashore"));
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

fn play(seed: u64, describe: bool, ashore: bool) {
    let mut g = if ashore { Game::ashore(seed) } else { Game::new(seed) };
    if !ashore {
        g.step(Command::Confirm);
    }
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
        let trimmed = line.trim();
        let parts: Vec<&str> = trimmed.split_whitespace().collect();
        let cmd = match parts.as_slice() {
            ["n" | "u" | "up"] => Command::Move(Dir::Up),
            ["s" | "d" | "down"] => Command::Move(Dir::Down),
            ["w" | "l" | "left"] => Command::Move(Dir::Left),
            ["e" | "r" | "right"] => Command::Move(Dir::Right),
            ["a" | "ok" | "enter" | "confirm"] => Command::Confirm,
            ["b" | "cancel"] => Command::Cancel,
            ["m" | "menu"] => Command::OpenMenu,
            ["fight"] => Command::BattleAction(BattleAction::Fight),
            ["speak"] => Command::BattleAction(BattleAction::Speak),
            ["befriend"] => Command::BattleAction(BattleAction::Befriend),
            ["skill"] => Command::BattleAction(BattleAction::Skill),
            ["flee"] => Command::BattleAction(BattleAction::Flee),
            ["inspect"] => act(ActKind::Inspect),
            ["listen"] => act(ActKind::Listen),
            ["offer"] => act(ActKind::Offer),
            ["mirror"] => act(ActKind::Mirror),
            ["soothe"] => act(ActKind::Soothe),
            ["use" | "item", rest @ ..] => {
                let query = rest.join(" ");
                let Some(kind) = parse_item(&query) else {
                    println!("Items: salt (Salt Biscuit), prism (Prism Biscuit), tidestone, tonic (Strata Tonic)");
                    continue;
                };
                if g.state.mode == Mode::Battle {
                    Command::BattleAction(BattleAction::Item(kind))
                } else {
                    Command::UseFieldItem(kind)
                }
            }
            ["lead", slot] => match slot.parse::<usize>() {
                Ok(n) if n >= 1 => {
                    if g.state.mode == Mode::Battle {
                        Command::BattleAction(BattleAction::SwapCompanion(n - 1))
                    } else {
                        Command::Lead(n - 1)
                    }
                }
                _ => {
                    println!("Usage: lead <party slot 1-3>");
                    continue;
                }
            },
            ["feed"] => Command::TendCompanion {
                index: 0,
                kind: TendKind::Feed,
            },
            ["feed", slot] => match slot.parse::<usize>() {
                Ok(n) if n >= 1 => Command::TendCompanion {
                    index: n - 1,
                    kind: TendKind::Feed,
                },
                _ => {
                    println!("Usage: feed [party slot 1-3]");
                    continue;
                }
            },
            ["swap", p, s] => match (p.parse::<usize>(), s.parse::<usize>()) {
                (Ok(pi), Ok(si)) if pi >= 1 && si >= 1 => Command::SwapParty {
                    party_idx: pi - 1,
                    sanctuary_idx: si - 1,
                },
                _ => {
                    println!("Usage: swap <party slot> <sanctuary slot>");
                    continue;
                }
            },
            ["party"] => {
                show_party(&g.view());
                continue;
            }
            ["bag"] => {
                show_bag(&g.view());
                continue;
            }
            ["journal"] => {
                show_journal(&g.view());
                continue;
            }
            ["json"] => {
                println!("{}", g.view_json());
                continue;
            }
            ["look"] => {
                look(&g);
                continue;
            }
            ["quit" | "q"] => break,
            _ => match trimmed.parse::<usize>() {
                Ok(n) if n >= 1 => Command::Select(n - 1),
                _ => {
                    println!(
                        "Commands: n/s/e/w, a (confirm), b (cancel), m (menu), 1-9 (answer), \
                         look (what is on this map, nearest first), party, bag, journal, \
                         use <item>, lead <slot>, feed [slot], swap <party> <sanctuary>, json, quit\n\
                         In battle: fight, speak, inspect, listen, offer, mirror, soothe, \
                         befriend, skill, item <name>, lead <slot>, flee"
                    );
                    continue;
                }
            },
        };
        g.step(cmd);
        show(&g, describe);
    }
}

fn parse_item(query: &str) -> Option<ItemKind> {
    let q = query.trim().to_ascii_lowercase();
    if q.is_empty() {
        return None;
    }
    match q.as_str() {
        "salt" | "salt biscuit" | "salt_biscuit" => Some(ItemKind::SaltBiscuit),
        "prism" | "prism biscuit" | "prism_biscuit" => Some(ItemKind::PrismBiscuit),
        "tide" | "tidestone" => Some(ItemKind::Tidestone),
        "tonic" | "strata tonic" | "strata_tonic" => Some(ItemKind::StrataTonic),
        _ => ItemKind::ALL
            .into_iter()
            .find(|it| it.name().to_ascii_lowercase().starts_with(&q)),
    }
}

fn show_party(v: &GameView) {
    if v.party.is_empty() {
        println!("Party: none");
    } else {
        println!("Party:");
        for (i, c) in v.party.iter().enumerate() {
            let lead = if i == 0 { " [lead]" } else { "" };
            let roads = if c.roads.is_empty() {
                String::new()
            } else {
                format!(" | roads: {}", c.roads.join(", "))
            };
            println!(
                "  {}. {} ({}) Lv {} HP {}/{} {} ({}/{} lessons){lead}{roads}",
                i + 1,
                c.name,
                c.distinctive,
                c.level,
                c.hp,
                c.max_hp,
                c.mood,
                c.lessons,
                c.lessons_max
            );
        }
    }
    if !v.sanctuary.is_empty() {
        println!("Sanctuary:");
        for (i, c) in v.sanctuary.iter().enumerate() {
            println!(
                "  {}. {} ({}) Lv {} HP {}/{}",
                i + 1,
                c.name,
                c.distinctive,
                c.level,
                c.hp,
                c.max_hp
            );
        }
    }
}

fn show_bag(v: &GameView) {
    println!("Bag ({} pebbles):", v.pebbles);
    for it in &v.items {
        println!("  {} ×{} — {}", it.name, it.qty, it.desc);
    }
    if !v.key_items.is_empty() {
        println!(
            "Key items: {}",
            v.key_items
                .iter()
                .map(|k| k.name)
                .collect::<Vec<_>>()
                .join(", ")
        );
    }
    if !v.abilities.is_empty() {
        println!("Abilities: {}", v.abilities.join(", "));
    }
    if !v.chimes.is_empty() {
        println!("Chimes: {}", v.chimes.join(", "));
    }
}

fn show_journal(v: &GameView) {
    println!(
        "Beat {}/12: {} ({})",
        v.current_beat_index, v.current_beat_label, v.act
    );
    if let Some(when) = &v.when {
        println!("{when}");
    }
    println!("{}", v.hum);
    for d in &v.decisions {
        let note = if d.unpicked { " (unpicked)" } else { "" };
        println!("  {} — {}{note}", d.place, d.choice);
    }
}

fn show_menu(v: &GameView) {
    let tabs = ["Party", "Bag", "Bestiary", "Journal"];
    let bar: Vec<String> = tabs
        .iter()
        .enumerate()
        .map(|(i, name)| {
            if i == v.menu_tab {
                format!("[{name}]")
            } else {
                (*name).to_string()
            }
        })
        .collect();
    println!("Menu: {} (e/w tab, b close)", bar.join(" · "));
    match v.menu_tab {
        0 => show_party(v),
        1 => show_bag(v),
        2 => {
            println!(
                "Bestiary: seen {}/{}, befriended {}/{}",
                v.seen_count, v.total_species, v.befriend_count, v.total_species
            );
            let seen: Vec<String> = v
                .bestiary
                .iter()
                .filter(|b| b.seen)
                .map(|b| {
                    if b.befriended {
                        format!("{}*", b.name)
                    } else {
                        b.name.to_string()
                    }
                })
                .collect();
            if !seen.is_empty() {
                println!("  {}", seen.join(", "));
            }
        }
        _ => show_journal(v),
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
        let lead_str = v.party.first().map_or_else(
            || String::new(),
            |c| format!(" | Lead: {} ({}) HP {}/{}", c.name, c.distinctive, c.hp, c.max_hp),
        );
        println!(
            "{} ({}) HP {}/{} Trust {}/{} | You HP {}/{} SP {}{lead_str}",
            b.enemy_name,
            b.distinctive,
            b.enemy_hp,
            b.enemy_max_hp,
            b.trust,
            b.trust_needed,
            v.hp,
            v.max_hp,
            v.sp
        );
        let mut hints = Vec::new();
        if b.strikes != "even" || b.struck != "even" {
            hints.push(format!("strikes {}, struck {}", b.strikes, b.struck));
        }
        if !b.preferred_acts.is_empty() {
            hints.push(format!("prefers {}", b.preferred_acts.join(", ")));
        }
        if b.can_speak {
            hints.push("speak available".to_string());
        }
        if !hints.is_empty() {
            println!("  [{}]", hints.join(" | "));
        }
        for l in &b.log {
            println!("  {l}");
        }
    } else if g.state.mode == Mode::Menu {
        show_menu(&v);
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
            let tile = folk::tile(&g.state, map, x, y);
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
    match (e.active, e.kind) {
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

fn finish_dialogue(g: &mut Game, choice: Option<usize>) {
    while g.state.mode == Mode::Dialogue {
        let d = g.state.dialogue.as_ref().unwrap();
        let at_last = d.line_idx + 1 >= d.lines.len();
        if at_last && !d.choices.is_empty() {
            g.step(Command::Select(choice.unwrap_or(0).min(d.choices.len() - 1)));
        } else {
            g.step(Command::Confirm);
        }
    }
}

fn finish_battle(g: &mut Game) {
    while g.state.mode == Mode::Battle {
        let b = g.state.battle.as_ref().unwrap();
        if b.outcome != BattleOutcome::Ongoing {
            g.step(Command::Confirm);
            break;
        }
        let hp = g.state.player.hp;
        let sp = g.state.player.sp;
        let trust = b.trust;
        let trust_needed = b.trust_needed();
        let is_boss = b.is_boss;
        let tidestone_used = b.tidestone_used;
        let enemy_id = b.enemy_id;
        if hp < 26 && g.state.item_count(ItemKind::PrismBiscuit) > 0 {
            g.step(Command::BattleAction(BattleAction::Item(
                ItemKind::PrismBiscuit,
            )));
        } else if hp < 26 && g.state.item_count(ItemKind::SaltBiscuit) > 0 {
            g.step(Command::BattleAction(BattleAction::Item(
                ItemKind::SaltBiscuit,
            )));
        } else if hp < 26 && sp >= 4 && !g.state.party.is_empty() {
            g.step(Command::BattleAction(BattleAction::Skill));
        } else if trust >= trust_needed {
            g.step(Command::BattleAction(BattleAction::Befriend));
        } else if is_boss
            && !tidestone_used
            && g.state.item_count(ItemKind::Tidestone) > 0
        {
            g.step(Command::BattleAction(BattleAction::Item(
                ItemKind::Tidestone,
            )));
        } else {
            let sp = species_by_id(enemy_id);
            let act = sp.preferred_acts[(trust as usize / 10) % 2];
            g.step(Command::BattleAction(BattleAction::Act(act)));
        }
    }
}

fn walk(g: &mut Game, tx: i32, ty: i32, adj: bool) {
    let mut steps: Vec<Dir> = Vec::new();
    loop {
        let cur = (g.state.player.x, g.state.player.y);
        if (adj && (cur.0 - tx).abs() + (cur.1 - ty).abs() == 1) || (!adj && cur == (tx, ty)) {
            return;
        }
        if let Some(cmd) = strata_core::pilot::prepare(g, tx, ty) {
            steps.clear();
            g.step(cmd);
            if g.state.mode == Mode::Battle {
                finish_battle(g);
            }
            continue;
        }
        if steps.is_empty() {
            steps = find_path(g, |x, y, door| {
                if adj {
                    !door && (x - tx).abs() + (y - ty).abs() == 1
                } else {
                    (x, y) == (tx, ty)
                }
            })
            .unwrap_or_else(|| {
                panic!(
                    "no path on {} from {:?} to ({},{})",
                    g.state.player.map_id, cur, tx, ty
                )
            });
        }
        let dir = steps.pop().unwrap();
        let (dx, dy) = dir.delta();
        let expect = (cur.0 + dx, cur.1 + dy);
        let before = g.state.player.map_id.clone();
        g.step(Command::Move(dir));
        if g.state.mode != Mode::Overworld || (g.state.player.x, g.state.player.y) != expect {
            steps.clear();
        }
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
    // The hour can turn on the way, and take them somewhere else.
    loop {
        let map = g.world.map(&g.state.player.map_id);
        let (x, y) = folk::people(&g.state, map).find(|n| n.id == npc_id).map(|n| (n.x, n.y)).unwrap();
        walk(g, x, y, true);
        let dir = match (x - g.state.player.x, y - g.state.player.y) {
            (1, 0) => Dir::Right,
            (-1, 0) => Dir::Left,
            (0, 1) => Dir::Down,
            _ => Dir::Up,
        };
        g.step(Command::Move(dir));
        if g.state.mode != Mode::Overworld {
            break;
        }
    }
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
    finish_dialogue(&mut g, None);
    talk(&mut g, "door_lophius", None);
    talk(&mut g, "door_fern", Some(0));
    talk(&mut g, "door_furca", None);
    go_to(&mut g, "doorstep_pier");
    talk(&mut g, "door_portitor", Some(0));
    g.step(Command::Cancel); // Close the journal.
    go_to(&mut g, "shallows");
    finish_dialogue(&mut g, None);
    println!("Ashore after {} turns", g.state.turn);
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
    fn seed_42_walkthrough_takes_1128_turns() {
        assert_eq!(super::run_walkthrough(42), 1128);
    }
}
