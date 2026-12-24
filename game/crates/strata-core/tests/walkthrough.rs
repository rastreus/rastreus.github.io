use std::collections::{BTreeMap, BTreeSet, VecDeque};

use strata_core::species::species_by_id;
use strata_core::{folk, BattleAction, Command, Dir, Game, ItemKind, Mode, StoryBeat, TendKind, TileKind};

fn walkable_on_view(g: &Game, x: i32, y: i32) -> bool {
    let map = g.world.map(&g.state.player.map_id);
    if !map.tile(x, y).is_walkable(&g.state.player) {
        return false;
    }
    if folk::person_at(&g.state, map, x, y).is_some() {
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

fn find_path(g: &Game, target_x: i32, target_y: i32, stop_adjacent: bool) -> Vec<Dir> {
    let start = (g.state.player.x, g.state.player.y);
    let goal = |x: i32, y: i32| {
        if stop_adjacent {
            (x - target_x).abs() + (y - target_y).abs() == 1
        } else {
            x == target_x && y == target_y
        }
    };
    if goal(start.0, start.1) {
        return Vec::new();
    }
    let mut q = VecDeque::new();
    let mut visited = BTreeSet::new();
    let mut prev: BTreeMap<(i32, i32), ((i32, i32), Dir)> = BTreeMap::new();
    q.push_back(start);
    visited.insert(start);

    while let Some((cx, cy)) = q.pop_front() {
        for dir in [Dir::Up, Dir::Down, Dir::Left, Dir::Right] {
            let (dx, dy) = dir.delta();
            let nx = cx + dx;
            let ny = cy + dy;
            if visited.contains(&(nx, ny)) {
                continue;
            }
            let is_goal = goal(nx, ny);
            if !is_goal && !walkable_on_view(g, nx, ny) {
                continue;
            }
            if is_goal && !stop_adjacent {
                let map = g.world.map(&g.state.player.map_id);
                if !map.tile(nx, ny).is_walkable(&g.state.player) {
                    continue;
                }
            }
            if is_goal && stop_adjacent && !walkable_on_view(g, nx, ny) {
                continue;
            }
            prev.insert((nx, ny), ((cx, cy), dir));
            if is_goal {
                let mut path = Vec::new();
                let mut cur = (nx, ny);
                while let Some(&(p, d)) = prev.get(&cur) {
                    path.push(d);
                    cur = p;
                }
                path.reverse();
                return path;
            }
            visited.insert((nx, ny));
            q.push_back((nx, ny));
        }
    }
    panic!(
        "No BFS path on map '{}' from ({},{}) to ({},{}) stop_adjacent={} (flags={:?}, abilities={:?})",
        g.state.player.map_id,
        start.0,
        start.1,
        target_x,
        target_y,
        stop_adjacent,
        g.state.flags,
        g.state.player.abilities
    );
}

fn finish_dialogue(g: &mut Game, pick_choice: Option<usize>) {
    let mut guard = 0;
    while g.state.mode == Mode::Dialogue {
        guard += 1;
        assert!(guard < 40, "dialogue loop stuck: {:?}", g.state.dialogue);
        let v = g.view();
        let d = v.dialogue.unwrap();
        if !d.choices.is_empty() {
            let idx = pick_choice.unwrap_or(0).min(d.choices.len() - 1);
            g.step(Command::Select(idx));
        } else {
            g.step(Command::Confirm);
        }
    }
}

fn resolve_battle(g: &mut Game, befriend: bool) {
    let mut guard = 0;
    while g.state.mode == Mode::Battle {
        guard += 1;
        assert!(guard < 60, "battle loop stuck: {:?}", g.state.battle);
        let v = g.view();
        let b = v.battle.unwrap();
        if b.outcome != "ongoing" {
            g.step(Command::Confirm);
            break;
        }
        // Keep HP healthy during tough fights
        if v.hp < 26 {
            if g.state.item_count(ItemKind::PrismBiscuit) > 0 {
                g.step(Command::BattleAction(BattleAction::Item(
                    ItemKind::PrismBiscuit,
                )));
                continue;
            } else if g.state.item_count(ItemKind::SaltBiscuit) > 0 {
                g.step(Command::BattleAction(BattleAction::Item(
                    ItemKind::SaltBiscuit,
                )));
                continue;
            } else if v.sp >= 4 && !v.party.is_empty() {
                g.step(Command::BattleAction(BattleAction::Skill));
                continue;
            }
        }
        if befriend {
            if b.trust >= b.trust_needed {
                g.step(Command::BattleAction(BattleAction::Befriend));
            } else if g.state.battle.as_ref().is_some_and(|st| st.is_boss && !st.tidestone_used)
                && g.state.item_count(ItemKind::Tidestone) > 0
            {
                g.step(Command::BattleAction(BattleAction::Item(
                    ItemKind::Tidestone,
                )));
            } else {
                let sp = species_by_id(b.enemy_id);
                let act = if b.turn_in_battle_or_zero() % 2 == 0 {
                    sp.preferred_acts[0]
                } else {
                    sp.preferred_acts[1]
                };
                g.step(Command::BattleAction(BattleAction::Act(act)));
            }
        } else {
            g.step(Command::BattleAction(BattleAction::Fight));
        }
    }
}

trait BattleViewExt {
    fn turn_in_battle_or_zero(&self) -> usize;
}
impl BattleViewExt for strata_core::view::BattleView {
    fn turn_in_battle_or_zero(&self) -> usize {
        self.trust as usize / 10
    }
}

fn walk_to(g: &mut Game, target_x: i32, target_y: i32, stop_adjacent: bool, befriend_wild: bool) {
    let mut safety = 0;
    loop {
        safety += 1;
        assert!(safety < 400, "walk_to loop stuck");
        let cur = (g.state.player.x, g.state.player.y);
        let done = if stop_adjacent {
            (cur.0 - target_x).abs() + (cur.1 - target_y).abs() == 1
        } else {
            cur == (target_x, target_y)
        };
        if done {
            return;
        }
        if let Some(cmd) = strata_core::pilot::prepare(g, target_x, target_y) {
            g.step(cmd);
            if g.state.mode == Mode::Battle {
                resolve_battle(g, befriend_wild);
            }
            continue;
        }
        let path = find_path(g, target_x, target_y, stop_adjacent);
        let step_dir = path[0];
        let map_before = g.state.player.map_id.clone();
        let result = g.step(Command::Move(step_dir));
        assert!(!result.events.iter().any(|e| e.starts_with("talk:")), "unexpected meeting: {result:?}");
        if g.state.mode == Mode::Battle {
            resolve_battle(g, befriend_wild);
        } else if g.state.mode == Mode::Dialogue {
            finish_dialogue(g, Some(0));
        }
        if g.state.player.map_id != map_before {
            return;
        }
    }
}

fn talk_npc(g: &mut Game, npc_id: &str, pick_choice: Option<usize>, befriend: bool) {
    // The hour can turn on the way, and take them somewhere else.
    let find = |g: &Game| {
        let map = g.world.map(&g.state.player.map_id);
        let npc = folk::people(&g.state, map)
            .find(|n| n.id == npc_id)
            .unwrap_or_else(|| panic!("npc {} not on map {}", npc_id, map.id));
        (npc.x, npc.y)
    };
    let (mut nx, mut ny) = find(g);
    walk_to(g, nx, ny, true, befriend);
    while find(g) != (nx, ny) {
        (nx, ny) = find(g);
        walk_to(g, nx, ny, true, befriend);
    }
    let dx = nx - g.state.player.x;
    let dy = ny - g.state.player.y;
    let dir = match (dx, dy) {
        (1, 0) => Dir::Right,
        (-1, 0) => Dir::Left,
        (0, 1) => Dir::Down,
        (0, -1) => Dir::Up,
        _ => panic!("not adjacent to npc {npc_id}"),
    };
    g.step(Command::Move(dir));
    finish_dialogue(g, pick_choice);
    if g.state.mode == Mode::Battle {
        resolve_battle(g, befriend);
    }
}

fn take_portal(g: &mut Game, target_map: &str, befriend_wild: bool) {
    let (px, py) = {
        let map = g.world.map(&g.state.player.map_id);
        let p = map
            .portals
            .iter()
            .find(|p| p.target_map == target_map)
            .unwrap_or_else(|| panic!("portal to {target_map} not found on {}", map.id));
        (p.x, p.y)
    };
    walk_to(g, px, py, false, befriend_wild);
    assert_eq!(
        g.state.player.map_id, target_map,
        "expected warp to {target_map}, still on {}",
        g.state.player.map_id
    );
}

#[test]
fn full_walkthrough_befriend_path() {
    let mut g = Game::new(42);
    assert_eq!(g.state.mode, Mode::Title);
    g.step(Command::Confirm);
    assert_eq!(g.state.current_beat, StoryBeat::OrdinaryWorld);

    // The boat, and the Doorstep
    finish_dialogue(&mut g, None);
    talk_npc(&mut g, "door_lophius", None, true);
    talk_npc(&mut g, "door_fern", Some(0), true);
    talk_npc(&mut g, "door_furca", None, true);
    take_portal(&mut g, "doorstep_pier", true);
    talk_npc(&mut g, "door_portitor", None, true);
    assert_eq!((g.state.mode, g.state.menu_tab), (Mode::Menu, 3));
    g.step(Command::Cancel);
    take_portal(&mut g, "shallows", true);
    finish_dialogue(&mut g, None);

    // Beat 2: Call to Adventure — Roundel Shrine
    talk_npc(&mut g, "roundel_shrine", None, true);
    assert!(g.state.visited_beats.contains(&StoryBeat::CallToAdventure));

    // Beat 3: Refusal — playable hesitation at Cottage bed
    take_portal(&mut g, "cottage", true);
    talk_npc(&mut g, "cottage_bed", Some(0), true);
    assert!(g.state.visited_beats.contains(&StoryBeat::Refusal));
    take_portal(&mut g, "shallows", true);

    // Beat 4: Meeting the Mentor — Nautilus Cairn in Study
    take_portal(&mut g, "cairn_study", true);
    talk_npc(&mut g, "nautilus_mentor", None, true);
    assert!(g.state.visited_beats.contains(&StoryBeat::MeetingMentor));
    assert!(!g.state.party.is_empty());
    take_portal(&mut g, "shallows", true);

    // Bonus secret: Baiulus Dunite
    talk_npc(&mut g, "baiulus_npc", None, true);
    assert!(g.state.has_flag("baiulus_gifted"));

    // Beat 5 & 6: Crossing the Threshold -> Tests, Allies, Enemies (Persona Mica)
    talk_npc(&mut g, "limen_npc", None, true);
    assert!(g.state.has_flag("threshold_crossed"));
    assert!(g.state.visited_beats.contains(&StoryBeat::CrossingThreshold));
    assert!(g.state.visited_beats.contains(&StoryBeat::TestsAlliesEnemies));

    // Side Quest #1 start: Strix Burl, who asks nothing of anyone who cannot get there yet
    talk_npc(&mut g, "strix_npc", None, true);
    assert!(g.state.has_flag("strix_quest_started"));

    // Chime 1 (Grown Country) + Trading #0 (Glimmer Spore)
    take_portal(&mut g, "grown", true);
    take_portal(&mut g, "conservatory", true);
    talk_npc(&mut g, "spore_pickup", None, true);
    assert!(g.state.has_flag("spore_taken"));
    take_portal(&mut g, "grown", true);
    talk_npc(&mut g, "radix_boss", None, true);
    assert!(g.state.has_flag("chime_growth"));

    // Monster Rancher care check mid-journey
    g.step(Command::TendCompanion {
        index: 0,
        kind: TendKind::Feed,
    });

    // Save & reload mid-run to prove exact persistence across regions
    let saved = g.to_save_json();
    g = Game::from_save_json(&saved).expect("mid-run save must reload");

    // Return to Tide Village for Trading #1 (Corvus -> Flint Spark)
    take_portal(&mut g, "shallows", true);
    talk_npc(&mut g, "corvus_npc", None, true);
    assert!(g.state.has_flag("trade_1_done"));

    // Grown Country for Trading #2 (Agaricus -> Amber Bead)
    take_portal(&mut g, "grown", true);
    talk_npc(&mut g, "agaricus_npc", None, true);
    assert!(g.state.has_flag("trade_2_done"));
    take_portal(&mut g, "shallows", true);

    // Chime 2 (Stone Country) + Trading #3 (Textrix -> Woven Oar-Cloth) + Side Quest #2 (Tessera)
    take_portal(&mut g, "stone", true);
    take_portal(&mut g, "loom_vault", true);
    talk_npc(&mut g, "textrix_npc", None, true);
    assert!(g.state.has_flag("trade_3_done"));
    talk_npc(&mut g, "tessera_npc", Some(0), true);
    assert!(g.state.has_flag("tessera_done"));
    take_portal(&mut g, "stone", true);
    talk_npc(&mut g, "chorus_boss", None, true);
    assert!(g.state.has_flag("chime_stone"));
    take_portal(&mut g, "shallows", true);

    // Chime 3 (The Deep) + Trading #4 (Portitor -> Opal Penny) + Sopor Granite visit
    take_portal(&mut g, "deep", true);
    talk_npc(&mut g, "cetus_boss", None, true);
    assert!(g.state.has_flag("chime_deep"));
    talk_npc(&mut g, "sopor_npc", None, true);
    assert!(g.state.has_flag("sopor_visited"));
    talk_npc(&mut g, "portitor_deep", None, true);
    assert!(g.state.has_flag("trade_4_done"));
    take_portal(&mut g, "shallows", true);

    // Complete Side Quest #1 (Strix Burl -> Owl Feather)
    talk_npc(&mut g, "strix_npc", None, true);
    assert!(g.state.has_flag("strix_quest_done"));

    // Chime 4 (The Sky) + Trading #5 (Claviger -> Hematite Key + Strata Charm)
    take_portal(&mut g, "sky", true);
    talk_npc(&mut g, "claviger_npc", None, true);
    assert!(g.state.has_flag("trading_complete"));
    talk_npc(&mut g, "custos_boss", None, true);
    assert!(g.state.has_flag("chime_sky"));
    assert_eq!(g.state.player.chimes.len(), 4);

    // Beat 7: Approach to the Inmost Cave (Excubitor Porphyry)
    talk_npc(&mut g, "excubitor_npc", None, true);
    assert!(g.state.has_flag("excubitor_open"));
    assert!(g.state.visited_beats.contains(&StoryBeat::ApproachInmostCave));

    // Enter Quiet Rim -> Beat 8 & 9: Ordeal & Reward (Reticulum Perovskite -> Waking Chord)
    take_portal(&mut g, "quiet_rim", true);
    talk_npc(&mut g, "reticulum_boss", None, true);
    assert!(g.state.has_flag("ordeal_won"));
    assert!(g.state.visited_beats.contains(&StoryBeat::Ordeal));
    assert!(g.state.visited_beats.contains(&StoryBeat::Reward));

    // Beat 10: Road Back (Cervus Fulgurite + Eclipsis Tektite)
    walk_to(&mut g, 16, 4, false, true);
    talk_npc(&mut g, "cervus_npc", None, true);
    assert!(g.state.visited_beats.contains(&StoryBeat::RoadBack));

    // Beat 11: Resurrection (Mola Strata wakes!)
    walk_to(&mut g, 16, 4, false, true); // Rest at Crown Basin.
    talk_npc(&mut g, "mola_crown", None, true);
    assert!(g.state.has_flag("mola_awake"));
    assert!(g.state.visited_beats.contains(&StoryBeat::Resurrection));

    // Beat 12: Return with the Elixir -> Victory!
    take_portal(&mut g, "shallows", true);
    talk_npc(&mut g, "roundel_shrine", None, true);
    assert_eq!(g.state.mode, Mode::Victory);
    assert_eq!(g.state.visited_beats.len(), 12);
    assert!(g.state.battles_won_befriend >= 6);
    assert!(g.state.has_flag("trading_complete"));
    assert!(g.state.party.len() >= 3);
}

/// Only the required meetings. The walker uses the original ground, so it never
/// takes Oniscus's shortcut. The clock and the crowd stay live throughout.
#[test]
fn the_spine_alone_finishes_without_stopping_for_the_hours() {
    for seed in [42, 7, 1234] {
        let mut g = Game::new(seed);
        g.step(Command::Confirm);
        finish_dialogue(&mut g, None);
        for (map, meetings) in [
            ("doorstep", "door_lophius door_fern door_furca"),
            ("doorstep_pier", "door_portitor"),
            ("shallows", "roundel_shrine"),
            ("cottage", "cottage_bed"),
            ("shallows", ""),
            ("cairn_study", "nautilus_mentor"),
            ("shallows", "limen_npc"),
            ("grown", ""),
            ("conservatory", "spore_pickup"),
            ("grown", "radix_boss"),
            ("shallows", "corvus_npc"),
            ("grown", "agaricus_npc"),
            ("shallows", ""),
            ("stone", ""),
            ("loom_vault", "textrix_npc"),
            ("stone", "chorus_boss"),
            ("shallows", ""),
            ("deep", "cetus_boss portitor_deep"),
            ("shallows", ""),
            ("sky", "claviger_npc custos_boss excubitor_npc"),
            ("quiet_rim", "reticulum_boss cervus_npc mola_crown"),
            ("shallows", "roundel_shrine"),
        ] {
            if g.state.player.map_id != map {
                take_portal(&mut g, map, true);
                finish_dialogue(&mut g, None);
            }
            for id in meetings.split_whitespace() {
                if matches!(id, "cervus_npc" | "mola_crown") {
                    walk_to(&mut g, 16, 4, false, true);
                }
                talk_npc(&mut g, id, None, true);
                if id == "door_portitor" {
                    g.step(Command::Cancel);
                }
            }
        }
        assert_eq!(g.state.mode, Mode::Victory, "seed {seed}");
        assert_eq!(g.state.visited_beats.len(), 12);
        assert!(g.state.run.clock.unwrap() > 7 * folk::HOUR);
        assert!(!g.state.has_flag("wedding_seen"));
    }
}

#[test]
fn combat_path_wins_boss_battle() {
    let mut g = Game::ashore(99);
    g.state.player.level = 4;
    g.state.player.max_hp = 70;
    g.state.player.hp = 70;
    strata_core::battle::begin_battle(
        &mut g.state,
        34, // radix-peat
        2,
        true,
        Some("chime_growth".to_string()),
        "Grown Country".to_string(),
    );
    resolve_battle(&mut g, false);
    assert!(g.state.has_flag("chime_growth"));
    assert_eq!(g.state.battles_won_fight, 1);
}

#[test]
fn trading_sequence_flags_sanity() {
    let g = Game::new(1);
    let world = g.world;
    assert_eq!(world.map("shallows").tile(40, 18), TileKind::Door);
    assert_eq!(world.map("shallows").tile(40, 4), TileKind::Door);
    assert_eq!(world.map("shallows").tile(3, 7), TileKind::Door);
    assert_eq!(world.map("shallows").tile(14, 28), TileKind::Bridge);
}

#[test]
fn every_outdoor_landmark_has_a_route_without_wild_encounters_or_abilities() {
    let g = Game::new(42);
    for map in g.world.maps.values().filter(|m| !m.interior) {
        assert!(map.width <= 46 && map.height <= 32);
        // Start beside the entry door. The eastern fork is tested once
        // Limen has opened it, with every chest still shut.
        let start = (map.spawn_x, map.spawn_y);
        assert!(map.portal_at(start.0, start.1).is_none());
        let mut queue = VecDeque::from([start]);
        let mut seen = BTreeSet::from([start]);
        let mut adjacent = BTreeSet::new();
        while let Some((x, y)) = queue.pop_front() {
            for pos @ (u, v) in [(x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)] {
                adjacent.insert(pos);
                let tile = map.tile(u, v);
                if tile != TileKind::Wild && tile.is_walkable(&g.state.player)
                    && map.npc_at(u, v).is_none()
                    && map.chest_at(u, v).is_none()
                    && map.portal_at(u, v).is_none()
                    && seen.insert(pos)
                {
                    queue.push_back(pos);
                }
            }
        }
        for pos in map.npcs.iter().map(|n| (n.x, n.y))
            .chain(map.signs.iter().map(|s| (s.x, s.y)))
            .chain(map.chests.iter().map(|c| (c.x, c.y)))
            .chain(map.portals.iter().map(|p| (p.x, p.y)))
        {
            assert!(adjacent.contains(&pos), "{} at {pos:?}", map.id);
        }
    }
}

#[test]
fn a_road_runs_up_to_every_gate_and_a_traveller_lands_beside_the_way_back() {
    let g = Game::new(42);
    let is_door = |m: &str, x, y| g.world.map(m).portal_at(x, y);
    for map in g.world.maps.values() {
        for p in &map.portals {
            let there = g.world.map(&p.target_map);
            let (x, y) = (p.target_x, p.target_y);
            let landing = there.tile(x, y);
            assert!(landing.is_walkable(&g.state.player) && landing != TileKind::Wild);
            assert!(is_door(&there.id, x, y).is_none());
            if there.portals.iter().any(|b| b.target_map == map.id) {
                let back = [(x, y - 1), (x, y + 1), (x - 1, y), (x + 1, y)]
                    .iter()
                    .any(|&(u, v)| is_door(&there.id, u, v).is_some_and(|b| b.target_map == map.id));
                assert!(back, "{} to {}", map.id, there.id);
            }
            if !map.interior {
                // The picture shows a gate from the front, so its road meets it end on
                let is_road = |dy| matches!(map.tile(p.x, p.y + dy), TileKind::Path | TileKind::Bridge);
                assert!(is_road(1) || is_road(-1), "{} at {},{}", map.id, p.x, p.y);
            }
        }
    }
}

#[test]
fn no_one_can_stand_on_the_edge_of_a_country() {
    // The picture carries the land on past its edge, as it was there.
    let g = Game::new(42);
    for map in g.world.maps.values().filter(|m| !m.interior) {
        for y in 0..map.height {
            for x in 0..map.width {
                if x == 0 || y == 0 || x == map.width - 1 || y == map.height - 1 {
                    let edge = map.tile(x, y);
                    assert!(
                        matches!(edge, TileKind::Wall | TileKind::Water | TileKind::Tree),
                        "{} at {x},{y}", map.id
                    );
                }
            }
        }
    }
}

#[test]
fn each_crossing_can_be_learned_locally_alone_after_five_stat_lessons() {
    use strata_core::{state::Companion, Distinctive::*};
    for (to, gift) in [("grown", Vigilia), ("stone", Sonus), ("deep", Somnus),
                       ("sky", Gravitas), ("quiet_rim", Silentium)] {
        // Start each act with no meetings to draw on, even for the stair.
        let mut g = Game::ashore(42);
        g.state.set_flag("threshold_crossed");
        let (from, beat, id) = if gift == Silentium {
            g.state.set_flag("excubitor_open");
            ("sky", StoryBeat::ApproachInmostCave, 3)
        } else {
            ("shallows", StoryBeat::TestsAlliesEnemies, 4)
        };
        g.state.advance_beat(beat);
        let map = g.world.map(from);
        let p = &mut g.state.player;
        (p.map_id, p.x, p.y) = (from.into(), map.spawn_x, map.spawn_y);
        let mut lead = Companion::new(id, 1, 0, "Shallows");
        lead.lessons = [0, 5, 0];
        lead.roads.insert(species_by_id(id).distinctive);
        g.state.party = vec![lead];
        assert!(!strata_core::raising::can_study(&g.state, &g.state.party[0], gift));
        take_portal(&mut g, to, false);
        assert_eq!(g.state.party.len(), 1);
        assert_eq!(g.state.party[0].lessons_taken(), 5);
        assert!(g.state.party[0].roads.contains(&gift));
        assert!(g.state.battles_won_fight > 0);
    }
}
