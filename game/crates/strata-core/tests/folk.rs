//! The day and the people in it. They may be missed, and they may never be in the way.

use std::collections::BTreeSet;

use strata_core::folk::{self, HOUR, PLANKS};
use strata_core::graph::seed::mark_ground;
use strata_core::view::ViewWriter;
use strata_core::{species_by_slug, Ability, Command, Dir, Game, Mode, TileKind, World};

const WEDDING: u32 = HOUR;
const PLATES: u32 = 2 * HOUR;
const DAY: u32 = 3 * HOUR;

fn at(seed: u64, map: &str, clock: u32) -> Game {
    let mut g = Game::ashore(seed);
    let m = g.world.map(map);
    (g.state.player.x, g.state.player.y) = (m.spawn_x, m.spawn_y);
    g.state.player.map_id = map.into();
    g.state.run.clock = Some(clock);
    g
}

fn who(g: &Game) -> Vec<String> {
    let map = g.world.map(&g.state.player.map_id);
    folk::people(&g.state, map).map(|p| p.id.to_string()).collect()
}

/// Everything said to somebody who walks up to `id` and takes answer `pick`.
fn hear(g: &mut Game, id: &str, pick: usize) -> Vec<String> {
    let map = g.world.map(&g.state.player.map_id);
    let p = folk::people(&g.state, map).find(|p| p.id == id).unwrap_or_else(|| panic!("no {id}"));
    let (dir, x, y) = [(Dir::Down, 0, -1), (Dir::Up, 0, 1), (Dir::Right, -1, 0), (Dir::Left, 1, 0)]
        .into_iter()
        .map(|(d, dx, dy)| (d, p.x + dx, p.y + dy))
        .find(|&(_, x, y)| map.tile(x, y).is_walkable(&g.state.player) && folk::person_at(&g.state, map, x, y).is_none())
        .unwrap();
    (g.state.player.x, g.state.player.y) = (x, y);
    g.step(Command::Move(dir));
    let mut said = vec![];
    while g.state.mode == Mode::Dialogue {
        let d = g.view().dialogue.unwrap();
        said.push(d.text);
        g.step(if d.choices.is_empty() { Command::Confirm } else { Command::Select(pick.min(d.choices.len() - 1)) });
    }
    said
}

/// Three special days, then the full six-day cycle of market and contest.
fn hours() -> impl Iterator<Item = u32> {
    (0..27).map(|h| h * HOUR)
}

#[test]
fn nobody_stands_where_a_mark_a_door_or_a_traveller_could_be() {
    let world = World::load();
    for map in world.maps.values() {
        // No mark is ever laid on the Doorstep.
        let island = map.id.starts_with("doorstep");
        let marks: BTreeSet<_> = if island { BTreeSet::new() } else { mark_ground(map).into_iter().collect() };
        for (x, y) in folk::spots(&map.id) {
            let here = format!("{} at {x},{y}", map.id);
            assert!(!marks.contains(&(x, y)), "a mark could be laid under {here}");
            assert!(map.npc_at(x, y).is_none() && map.chest_at(x, y).is_none(), "{here}");
            assert!(map.sign_at(x, y).is_none() && map.portal_at(x, y).is_none(), "{here}");
            assert_ne!((x, y), (map.spawn_x, map.spawn_y), "{here}");
            assert!(map.id != "shallows" || (x, y) != (12, 12), "{here}");
            for p in world.maps.values().flat_map(|m| &m.portals).filter(|p| p.target_map == map.id) {
                assert_ne!((x, y), (p.target_x, p.target_y), "{here}");
            }
        }
    }
}

#[test]
fn at_every_hour_every_way_is_open_and_everybody_can_be_reached() {
    let reach = |g: &Game, folk_too: bool| {
        let map = g.world.map(&g.state.player.map_id);
        let mut seen = BTreeSet::from([(map.spawn_x, map.spawn_y)]);
        let mut next = vec![(map.spawn_x, map.spawn_y)];
        while let Some((x, y)) = next.pop() {
            for at @ (u, v) in [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)] {
                let taken = if folk_too { folk::person_at(&g.state, map, u, v).is_some() } else { map.npc_at(u, v).is_some() };
                if map.portal_at(u, v).is_some() || map.chest_at(u, v).is_some() {
                    continue;
                }
                if map.id == "shallows" && !g.state.has_flag("threshold_crossed") && u >= 28 {
                    continue;
                }
                if !taken && folk::tile(&g.state, map, u, v).is_walkable(&g.state.player) && seen.insert(at) {
                    next.push(at);
                }
            }
        }
        seen
    };
    for map in ["shallows", "grown", "stone", "deep", "sky"] {
        for clock in hours() {
            for (crossed, gifted) in [(false, false), (true, false), (true, true)] {
                let mut g = at(42, map, clock);
                if crossed { g.state.set_flag("threshold_crossed"); }
                if gifted {
                    g.state.player.abilities.extend([Ability::VineStep, Ability::ResonantTap, Ability::LanternLure, Ability::AetherStep]);
                }
                let m = g.world.map(map);
                let (free, busy) = (reach(&g, false), reach(&g, true));
                let folk: Vec<_> = folk::people(&g.state, m).map(|p| (p.x, p.y)).collect();
                assert_eq!(folk.iter().collect::<BTreeSet<_>>().len(), folk.len(), "two in one place on {map} at {clock}");
                for at in free.iter().filter(|at| !folk.contains(at)) {
                    assert!(busy.contains(at), "{map} at {clock}: someone is in the way of {at:?}");
                }
                for p in &m.portals {
                    let beside = [(p.x + 1, p.y), (p.x - 1, p.y), (p.x, p.y + 1), (p.x, p.y - 1)];
                    if beside.iter().any(|b| free.contains(b)) {
                        assert!(beside.iter().any(|b| busy.contains(b)), "{map} at {clock}: blocked {}", p.target_map);
                    }
                }
                for (x, y) in folk {
                    let beside = [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)];
                    let normally_reachable = beside.iter().any(|b| free.contains(b));
                    assert!(beside.iter().any(|b| busy.contains(b)) || (!normally_reachable && m.npc_at(x, y).is_some()),
                        "{map} at {clock}: nobody can get to {x},{y}");
                }
            }
        }
    }
}

#[test]
fn time_passes_as_you_walk_and_never_as_you_read() {
    let mut g = at(42, "shallows", 0);
    g.step(Command::Move(Dir::Right));
    assert_eq!(g.state.run.clock, Some(1));
    g.step(Command::OpenMenu);
    g.step(Command::MenuTab(3));
    g.step(Command::Cancel);
    hear(&mut g, "roundel_shrine", 0);
    g.step(Command::Move(Dir::Left)); // Into somebody, or a wall
    assert!(g.state.run.clock.unwrap() <= 2);
}

#[test]
fn a_long_walk_cannot_restart_the_wedding_or_stop_the_clock() {
    let mut g = at(42, "shallows", u32::MAX);
    let before = folk::now(&g.state).unwrap();
    let mut g = Game::from_save_json(&g.to_save_json()).unwrap();
    g.step(Command::Move(Dir::Right));
    assert_eq!(g.state.player.x, 8);
    let after = folk::now(&g.state).unwrap();
    assert!(after.wed());
    assert_eq!((after.hour, after.market(), after.contest()), (before.hour, before.market(), before.contest()));
    assert_eq!(g.state.run.clock.unwrap() % HOUR, (u32::MAX % HOUR) + 1);
    g.state.step_counter = u32::MAX;
    g.step(Command::Move(Dir::Left));
    assert_eq!(g.state.player.x, 7);
}

#[test]
fn the_wedding_happens_whether_or_not_anybody_comes() {
    let mut g = at(42, "shallows", WEDDING - 1);
    assert!(who(&g).contains(&"oniscus".to_string()));
    (g.state.player.x, g.state.player.y) = (7, 11);
    let r = g.step(Command::Move(Dir::Right));
    assert!(r.events.contains(&"hour".to_string()));
    assert!(g.state.toast.as_deref().unwrap().contains("starting"));
    let map = g.world.map("shallows");
    let spot = |g: &Game, id: &str| folk::people(&g.state, map).find(|p| p.id == id).map(|p| (p.x, p.y));
    assert_eq!((spot(&g, "nodus"), spot(&g, "anulus")), (Some((14, 8)), Some((15, 8))));
    // The neighbours have come too, and are home again by the evening.
    assert_eq!((spot(&g, "corvus_npc"), spot(&g, "strix_npc")), (Some((13, 9)), Some((17, 9))));
    g.state.run.clock = Some(PLATES - 1);
    g.step(Command::Move(Dir::Right));
    assert_eq!((spot(&g, "corvus_npc"), spot(&g, "strix_npc")), (Some((15, 17)), Some((20, 10))));
    assert_eq!(spot(&g, "nodus"), None);
    assert!(!g.state.has_flag("wedding_seen"));
    let told = hear(&mut g, "hydra", 0).join(" ");
    assert!(told.contains("You missed it"), "{told}");
}

#[test]
fn whoever_comes_is_remembered_for_the_wrong_thing() {
    for (pick, flag, wrong) in [(0, "wedding_spoon", "brought the stone"), (1, "wedding_stone", "brought the spoon"), (2, "wedding_seen", "brought the spoon")] {
        let mut g = at(42, "shallows", WEDDING);
        let vows = hear(&mut g, "anulus", pick).join(" ");
        assert!(vows.contains("BYOS") || vows.contains("your S?"));
        assert!(vows.contains("cake") && g.state.has_flag(flag) && g.state.has_flag("wedding_seen"));
        assert!(!hear(&mut g, "nodus", 0).join(" ").contains("your S?"), "once is enough");
        let mut later = at(42, "sky", DAY);
        later.state.flags = g.state.flags.clone();
        assert!(hear(&mut later, "nodus", 0).join(" ").contains(wrong));
    }
}

/// The village was there. Everybody else has it from somebody.
#[test]
fn the_wedding_is_told_truly_at_home_and_wrongly_abroad() {
    for seed in 0..30 {
        let mut home = at(seed, "shallows", PLATES);
        let truth = [hear(&mut home, "hydra", 0), hear(&mut home, "catena", 0)].concat();
        for (map, id) in [("grown", "filix"), ("stone", "rota"), ("deep", "polypus")] {
            let mut away = at(seed, map, PLATES);
            let told = hear(&mut away, id, 0);
            assert!(!truth.contains(told.last().unwrap()), "{id} has it right: {told:?}");
        }
    }
}

#[test]
fn what_nobody_explains_is_said_by_several_people_who_disagree() {
    let mut said: Vec<(String, String)> = vec![];
    for map in ["shallows", "grown", "stone", "deep", "sky"] {
        for clock in hours() {
            for id in who(&at(42, map, clock)) {
                let mut g = at(42, map, clock);
                if ["mola", "table", "stall"].contains(&id.as_str()) || map == "sky" && id == "excubitor_npc" { continue }
                if g.world.map(map).npcs.iter().any(|n| n.id == id) { continue }
                said.push((id.clone(), hear(&mut g, &id, 0).join(" ")));
            }
        }
    }
    let mouths = |term: &str| said.iter().filter(|(_, t)| t.contains(term)).map(|(id, _)| id.clone()).collect::<BTreeSet<_>>();
    assert!(mouths("OTT").len() + mouths("On The Tide").len() >= 3, "{:?}", mouths("OTT"));
    assert!(mouths("W.C.A.").len() >= 3, "{:?}", mouths("W.C.A."));
    assert!(mouths("four").len() >= 4 && mouths("third").len() >= 1, "{:?}", mouths("four"));
    let any = |t: &str| said.iter().any(|(_, s)| s.contains(t));
    assert!(any("Bring Your Own Stone") && any("Bring Your Own Seat") && any("\"Spoon,\""));
    assert!(any("On The Tide") && any("Over The Top") && any("On The Turn"));
    assert!(any("Welcome Committee") && any("Whoever, something, After"));
}

#[test]
fn news_is_only_ever_of_somewhere_else() {
    let g = at(42, "grown", DAY);
    assert_eq!(folk::gossip(&g.state, "filix"), None, "there is no news of somebody who has done nothing");
    for teller in 0..40 {
        let teller = format!("t{teller}");
        let mut g = at(42, "grown", DAY);
        g.state.set_flag("chime_growth");
        assert_eq!(folk::gossip(&g.state, &teller), None, "they were there");
        g.state.player.map_id = "deep".into();
        let kind = folk::gossip(&g.state, &teller).unwrap();
        g.state.mark_defeated(species_by_slug("radix-peat").unwrap().id);
        let hard = folk::gossip(&g.state, &teller).unwrap();
        assert_ne!(kind, hard, "how it was done travels too");
    }
}

#[test]
fn one_plank_for_each_time_home_and_nobody_needs_any_of_them() {
    let mut g = at(42, "shallows", DAY);
    g.state.set_flag("threshold_crossed");
    let map = g.world.map("shallows");
    let row = |g: &Game| -> String { g.view().map.tiles[15].chars().skip(28).take(4).collect() };
    assert_eq!(row(&g), "~~~~");
    for n in 1..=6u8 {
        g.state.player.map_id = "grown".into();
        (g.state.player.x, g.state.player.y) = (3, 11);
        g.step(Command::Move(Dir::Up));
        assert_eq!(g.state.player.map_id, "shallows");
        assert_eq!(g.state.run.planks, n.min(PLANKS));
        assert_eq!(row(&g).matches('=').count(), n.min(PLANKS) as usize);
    }
    // It bears a person, and a save made in the middle of it.
    (g.state.player.x, g.state.player.y) = (27, 15);
    for _ in 0..3 {
        g.step(Command::Move(Dir::Right));
    }
    assert_eq!((g.state.player.x, folk::tile(&g.state, map, 30, 15)), (30, TileKind::Bridge));
    assert!(Game::from_save_json(&g.to_save_json()).is_ok());
    // In and out of the house is not a homecoming.
    let mut h = at(42, "cottage", DAY);
    (h.state.player.x, h.state.player.y) = (5, 7);
    h.step(Command::Move(Dir::Down));
    assert_eq!((h.state.player.map_id.as_str(), h.state.run.planks), ("shallows", 0));
}

#[test]
fn the_market_and_contest_leave_without_a_visit() {
    for (map, id, start, end) in [("stone", "stall", DAY, DAY + PLATES), ("grown", "arum", 2 * DAY + HOUR, 2 * DAY + PLATES)] {
        let mut g = at(42, map, start - 1);
        for t in [start - 1, start, end - 1, end, start + 6 * DAY] {
            g.state.run.clock = Some(t);
            assert_eq!(who(&g).iter().any(|p| p == id), t == start || t == end - 1 || t > end);
        }
    }
}

#[test]
fn the_market_sells_and_the_bag_and_the_purse_agree() {
    let mut g = at(42, "stone", DAY);
    let (salt, pebbles) = (strata_core::ItemKind::SaltBiscuit, g.state.player.pebbles);
    let had = g.state.item_count(salt);
    hear(&mut g, "stall", 0);
    assert_eq!((g.state.item_count(salt), g.state.player.pebbles), (had, pebbles));
    hear(&mut g, "stall", 1);
    assert_eq!((g.state.item_count(salt), g.state.player.pebbles), (had + 1, pebbles - 4));
    g.state.player.pebbles = 3;
    hear(&mut g, "stall", 1);
    assert_eq!((g.state.item_count(salt), g.state.player.pebbles), (had + 1, 3));
}

/// An older save has no hours. It is as it was until its next crossing, and then a day begins.
#[test]
fn a_save_from_before_the_day_wakes_into_one() {
    let mut raw: serde_json::Value = serde_json::from_str(&Game::ashore(42).to_save_json()).unwrap();
    let run = raw["run"].as_object_mut().unwrap();
    for new in ["clock", "planks", "spoke"] {
        assert!(run.remove(new).is_some());
    }
    let mut g = Game::from_save_json(&raw.to_string()).unwrap();
    let map = g.world.map("shallows");
    assert_eq!(folk::people(&g.state, map).count(), map.npcs.len());
    assert_eq!(g.view().when, None);
    (g.state.player.x, g.state.player.y) = (13, 4);
    g.step(Command::Move(Dir::Up));
    assert_eq!(g.state.player.map_id, "cottage");
    assert_eq!(g.view().when.as_deref(), Some("Day 1 · Morning"));
}

#[test]
fn a_kept_view_notices_the_hour_and_the_bridge() {
    let mut kept = ViewWriter::default();
    for map in ["shallows", "stone", "grown"] {
        for clock in hours() {
            for planks in 0..=PLANKS {
                for spot in [None, Some((14, 8)), Some((20, 10))] {
                    let mut g = at(42, map, clock);
                    g.state.run.planks = planks;
                    if let Some((x, y)) = spot {
                        (g.state.player.x, g.state.player.y) = (x, y);
                    }
                    assert_eq!(kept.json(&g.state, g.world), g.view_json(), "{map} {clock} {planks} {spot:?}");
                }
            }
        }
    }
}

/// The house style, for every line anybody can say at any hour with anything behind them.
#[test]
fn every_line_fits_the_box_and_the_house_style() {
    let fits = |l: &str, whence: &str| {
        assert!(l.chars().count() <= 215, "{whence} is {} long: {l}", l.chars().count());
        assert!(l.chars().all(|ch| (ch as u32) < 0x2100 && !"{}[]*<>&_".contains(ch)), "{whence}: {l}");
    };
    let flags = ["threshold_crossed", "chime_growth", "chime_stone", "chime_deep", "chime_sky", "trade_2_done",
        "trade_3_done", "strix_quest_done", "g:root_shut", "g:root_open", "g:letter_sworn", "ordeal_won"];
    for done in 0..=flags.len() {
        for (seed, extra) in [(1, "x"), (2, "wedding_seen"), (3, "elixir_returned")] {
            for clock in hours() {
                for map in ["shallows", "grown", "stone", "deep", "sky"] {
                    let mut g = at(seed + done as u64, map, clock);
                    g.state.set_flag(extra);
                    if let Some(f) = flags.get(done) {
                        g.state.set_flag(f);
                    }
                    g.state.run.planks = (done % 5) as u8;
                    for id in who(&g) {
                        fits(folk::doing(&g.state, &id).unwrap_or(""), &id);
                        let Some(d) = folk::talk(&g.state, &id) else { continue };
                        for l in &d.lines {
                            fits(l, &d.id);
                        }
                        folk::heard(&mut g.state, &id);
                        for l in folk::talk(&g.state, &id).unwrap().lines {
                            fits(&l, "again");
                        }
                        for c in &d.choices {
                            assert!(c.label.chars().count() <= 60);
                        }
                    }
                }
            }
        }
    }
}
