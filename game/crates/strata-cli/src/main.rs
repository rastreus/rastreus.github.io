use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::env;
use std::io::{self, BufRead, Write};

use strata_core::species::species_by_id;
use strata_core::{BattleAction, Command, Dir, Game, ItemKind, Mode, StoryBeat};

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.iter().any(|a| a == "--walkthrough") {
        let seed = args
            .windows(2)
            .find(|w| w[0] == "--seed")
            .and_then(|w| w[1].parse::<u64>().ok())
            .unwrap_or(42);
        run_walkthrough(seed);
        return;
    }
    if args.iter().any(|a| a == "--dump-json") {
        let g = Game::new(42);
        println!("{}", g.view_json());
        return;
    }

    let mut g = Game::new(42);
    g.step(Command::Confirm);
    println!("{}", g.render_ascii());
    let stdin = io::stdin();
    let mut stdout = io::stdout();
    loop {
        print!("strata> ");
        let _ = stdout.flush();
        let mut line = String::new();
        if stdin.lock().read_line(&mut line).unwrap_or(0) == 0 {
            break;
        }
        let cmd = match line.trim() {
            "n" | "u" | "up" => Command::Move(Dir::Up),
            "s" | "d" | "down" => Command::Move(Dir::Down),
            "w" | "l" | "left" => Command::Move(Dir::Left),
            "e" | "r" | "right" => Command::Move(Dir::Right),
            "a" | "ok" | "enter" => Command::Confirm,
            "b" | "cancel" => Command::Cancel,
            "m" | "menu" => Command::OpenMenu,
            "json" => {
                println!("{}", g.view_json());
                continue;
            }
            "quit" | "q" => break,
            _ => {
                println!("Commands: n/s/e/w, a (confirm), b (cancel), m (menu), json, quit");
                continue;
            }
        };
        g.step(cmd);
        println!("{}", g.render_ascii());
        if let Some(t) = &g.state.toast {
            println!("* {t}");
        }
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
        if v.hp < 18 && g.state.item_count(ItemKind::PrismBiscuit) > 0 {
            g.step(Command::BattleAction(BattleAction::Item(
                ItemKind::PrismBiscuit,
            )));
        } else if v.hp < 18 && g.state.item_count(ItemKind::SaltBiscuit) > 0 {
            g.step(Command::BattleAction(BattleAction::Item(
                ItemKind::SaltBiscuit,
            )));
        } else if b.trust >= b.trust_needed {
            g.step(Command::BattleAction(BattleAction::Befriend));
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

fn warp(g: &mut Game, target: &str) {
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

fn run_walkthrough(seed: u64) {
    let mut g = Game::new(seed);
    g.step(Command::Confirm);
    let mut last_beats = 0;
    let mut report = |g: &Game| {
        if g.state.visited_beats.len() > last_beats {
            for b in StoryBeat::ALL {
                if g.state.visited_beats.contains(&b) && b.index() as usize > last_beats {
                    println!("Beat {:2}/12: {}", b.index(), b.label());
                    last_beats = b.index() as usize;
                }
            }
        }
    };
    report(&g);
    talk(&mut g, "roundel_shrine", None);
    report(&g);
    warp(&mut g, "cottage");
    talk(&mut g, "cottage_bed", Some(0));
    report(&g);
    warp(&mut g, "shallows");
    warp(&mut g, "cairn_study");
    talk(&mut g, "nautilus_mentor", None);
    report(&g);
    warp(&mut g, "shallows");
    talk(&mut g, "strix_npc", None);
    talk(&mut g, "limen_npc", None);
    report(&g);
    warp(&mut g, "grown");
    warp(&mut g, "conservatory");
    talk(&mut g, "spore_pickup", None);
    warp(&mut g, "grown");
    talk(&mut g, "radix_boss", None);
    warp(&mut g, "shallows");
    talk(&mut g, "corvus_npc", None);
    warp(&mut g, "grown");
    talk(&mut g, "agaricus_npc", None);
    warp(&mut g, "shallows");
    warp(&mut g, "stone");
    warp(&mut g, "loom_vault");
    talk(&mut g, "textrix_npc", None);
    talk(&mut g, "tessera_npc", Some(0));
    warp(&mut g, "stone");
    talk(&mut g, "chorus_boss", None);
    warp(&mut g, "shallows");
    warp(&mut g, "deep");
    talk(&mut g, "cetus_boss", None);
    talk(&mut g, "sopor_npc", None);
    talk(&mut g, "portitor_deep", None);
    warp(&mut g, "shallows");
    talk(&mut g, "strix_npc", None);
    warp(&mut g, "sky");
    talk(&mut g, "claviger_npc", None);
    talk(&mut g, "custos_boss", None);
    talk(&mut g, "excubitor_npc", None);
    report(&g);
    warp(&mut g, "quiet_rim");
    talk(&mut g, "reticulum_boss", None);
    report(&g);
    talk(&mut g, "cervus_npc", None);
    report(&g);
    talk(&mut g, "mola_crown", None);
    report(&g);
    warp(&mut g, "shallows");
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
}
