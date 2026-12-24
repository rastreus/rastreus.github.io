//! Proofs about the decision graph: that it is well formed, that all of it can
//! be reached, and that no part of it can strand a player.

use std::collections::{BTreeMap, BTreeSet, VecDeque};

use strata_core::dialogue::{battle_action_for, start_npc_dialogue};
use strata_core::graph::{self, graph, Anchor, Choice, Effect, Hub, Lean, Node, Target, Term};
use strata_core::pilot::{Pilot, Profile};
use strata_core::rng::Rng;
use strata_core::step::step_game;
use strata_core::{
    battle, species_by_slug, BattleAction, BattleOutcome, Command, Game, GameState, KeyItem, Mode,
    TileKind, World, ALL_SPECIES,
};

fn choices() -> impl Iterator<Item = (&'static Hub, &'static Node, usize, &'static Choice)> {
    graph().hubs.iter().flat_map(|h| {
        h.nodes.iter().flat_map(move |n| {
            n.choices
                .iter()
                .enumerate()
                .map(move |(i, c)| (h, n, i, c))
        })
    })
}

fn at(h: &Hub, n: &Node, i: usize) -> String {
    format!("{}/{}#{i}", h.id, n.id)
}

// ---------- shape ----------

#[test]
fn census_is_massive() {
    let c = graph().census();
    println!("{c:?}");
    assert!(c.nodes >= 150, "{c:?}");
    assert!(c.edges > c.nodes, "{c:?}");
    assert!(c.endings >= 3, "{c:?}");
    // The short-form creature blocks are not what carries the count.
    let authored: usize = graph()
        .hubs
        .iter()
        .filter(|h| !matches!(h.anchor, Anchor::Creature(_)))
        .map(|h| h.nodes.len())
        .sum();
    assert!(authored >= 150, "only {authored} nodes outside battle");
}

#[test]
fn every_name_in_the_data_resolves() {
    let world = World::load();
    let mut ids = BTreeSet::new();
    let map_ok = |m: &str| world.maps.contains_key(m);
    for h in &graph().hubs {
        assert!(ids.insert(&h.id), "duplicate hub {}", h.id);
        assert!(!h.title.is_empty(), "{} has no title", h.id);
        if let Anchor::Mark { map } = &h.anchor {
            assert!(map_ok(map), "{} is on no map", h.id);
        }
        if let Anchor::Graft { keep, .. } = &h.anchor {
            assert!(!keep.is_empty(), "{} has no keep", h.id);
            assert!(h.who.is_some(), "{} has no speaker", h.id);
        }
        let mut nodes = BTreeSet::new();
        for n in &h.nodes {
            assert!(nodes.insert(&n.id), "duplicate node {}/{}", h.id, n.id);
        }
        assert_eq!(h.nodes[0].id, "start", "{}", h.id);
    }
    for (h, n, i, c) in choices() {
        for t in c.target.nodes() {
            assert!(h.node(t).is_some(), "{} leads to missing {t}", at(h, n, i));
        }
        for e in &c.effects {
            match e {
                Effect::Win(t) | Effect::Fight(t) | Effect::Omen(t, _, _) => {
                    assert!(battle_action_for(t).is_some(), "{}: {t}", at(h, n, i))
                }
                Effect::Standing(m, _) | Effect::Stray(m, _) => {
                    assert!(map_ok(m), "{}: {m}", at(h, n, i))
                }
                Effect::Shut(o) => assert!(graph().hub(o).is_some(), "{}: {o}", at(h, n, i)),
                _ => {}
            }
            // Anything that starts or ends a scene must be the last word.
            assert!(
                !e.ends_scene() || c.target == Target::End,
                "{} goes on after its scene ends",
                at(h, n, i)
            );
        }
        let bad = c.effects.iter().any(|e| {
            matches!(
                e,
                Effect::JoinFoe
                    | Effect::PartFoe
                    | Effect::Kith
                    | Effect::Trust(_)
                    | Effect::Ire(_)
                    | Effect::Hurt(_)
            )
        });
        assert!(
            !bad || matches!(h.anchor, Anchor::Creature(_)),
            "{} needs a battle",
            at(h, n, i)
        );
    }
}

#[test]
fn every_flag_is_both_set_and_read() {
    let mut set = BTreeSet::new();
    let mut read = BTreeSet::new();
    for (_, _, _, c) in choices() {
        for e in &c.effects {
            if let Effect::Flag(f) = e {
                set.insert(f.clone());
            }
        }
        for l in c.cond.literals() {
            if let Term::Flag(f) = &l.term {
                read.insert(f.clone());
            }
        }
    }
    for h in &graph().hubs {
        for l in h.when.literals() {
            if let Term::Flag(f) = &l.term {
                read.insert(f.clone());
            }
        }
    }
    assert_eq!(set, read, "a decision with no consequence, or the reverse");
}

#[test]
fn text_fits_the_box_and_the_house_style() {
    let fits = |s: &str, max: usize, whence: &str| {
        assert!(!s.is_empty(), "empty text at {whence}");
        assert!(s.chars().count() <= max, "too long at {whence}: {s}");
        for ch in s.chars() {
            assert!(
                (ch as u32) < 0x2100 && !"{}[]*<>&_".contains(ch),
                "odd character {ch:?} at {whence}"
            );
        }
    };
    for h in &graph().hubs {
        fits(&h.title, 44, &h.id);
        for n in &h.nodes {
            for l in &n.lines {
                fits(l, 215, &format!("{}/{}", h.id, n.id));
            }
        }
    }
    for (h, n, i, c) in choices() {
        fits(&c.label, 56, &at(h, n, i));
    }
    for e in &graph().endings {
        for l in e.homecoming.iter().chain(&e.close).chain([&e.hum]) {
            fits(l, 215, &e.id);
        }
    }
}

/// Every node always offers at least one answer, whatever the player has done,
/// and conversations never loop. Together: every hub, once opened, closes.
#[test]
fn no_node_can_trap_a_player() {
    fn depth(h: &Hub, id: &str, path: &mut Vec<String>) {
        assert!(
            !path.iter().any(|p| p == id),
            "{} loops: {path:?} -> {id}",
            h.id
        );
        path.push(id.to_string());
        for c in &h.node(id).unwrap().choices {
            for t in c.target.nodes() {
                depth(h, t, path);
            }
        }
        path.pop();
    }
    for h in &graph().hubs {
        for n in &h.nodes {
            let always = n.choices.iter().any(|c| c.cond.is_always());
            assert!(always, "{}/{} can run out of answers", h.id, n.id);
        }
        depth(h, "start", &mut Vec::new());
    }
}

/// Only conversations that already belong to the story may advance it, so an
/// optional hub can never change where the story stands.
#[test]
fn only_story_conversations_move_the_story() {
    for (h, n, i, c) in choices() {
        for e in c.effects.iter().filter(|e| e.advances_spine()) {
            let (Effect::Win(tag) | Effect::Fight(tag)) = e else {
                unreachable!()
            };
            let mine = match &h.anchor {
                Anchor::Graft { dialogue, .. } => match dialogue.as_str() {
                    "limen_ready" => "threshold",
                    "radix_intro" => "chime_growth",
                    "chorus_intro" => "chime_stone",
                    "libra_intro" => "libra_vault",
                    "cetus_intro" => "chime_deep",
                    "custos_intro" => "chime_sky",
                    "reticulum_intro" => "ordeal",
                    "cervus_roadback" => "road_back",
                    "mola_wake_intro" => "resurrection",
                    _ => "",
                },
                _ => "",
            };
            assert_eq!(tag, mine, "{}", at(h, n, i));
        }
    }
}

#[test]
fn all_64_can_be_befriended() {
    let world = World::load();
    let mut can: BTreeSet<u8> = world
        .maps
        .values()
        .flat_map(|m| m.wild_pool.iter().copied())
        .collect();
    for slug in [
        "persona-mica",
        "radix-peat",
        "chorus-tufa",
        "libra-zircon",
        "cetus-marl",
        "custos-pallasite",
        "reticulum-perovskite",
        "eclipsis-tektite",
        "mola-strata",
    ] {
        can.insert(species_by_slug(slug).unwrap().id);
    }
    for (_, _, _, c) in choices() {
        for e in &c.effects {
            if let Effect::Join(id) = e {
                can.insert(*id);
            }
        }
    }
    let never: Vec<&str> = ALL_SPECIES
        .iter()
        .filter(|s| !can.contains(&s.id))
        .map(|s| s.slug)
        .collect();
    assert!(never.is_empty(), "no way to befriend {never:?}");

    // And every species that can be met in the wild can be spoken to.
    for m in world.maps.values() {
        for id in &m.wild_pool {
            assert!(
                graph().hubs.iter().any(|h| h.anchor == Anchor::Creature(*id)),
                "species {id} has nothing to say"
            );
        }
    }
}

// ---------- the softlock search ----------

const SPINE: [&str; 20] = [
    "called_to_adventure",
    "refusal_seen",
    "mentor_met",
    "threshold_crossed",
    "spore_taken", "trade_1_done", "trade_2_done", "trade_3_done", "trade_4_done", "trading_complete",
    "chime_growth",
    "chime_stone",
    "chime_deep",
    "chime_sky",
    "excubitor_open",
    "ordeal_won",
    "road_back_seen",
    "road_back_cleared",
    "mola_awake",
    "elixir_returned",
];

const CHAIN: [(&str, &str, &str); 6] = [
    ("spore_taken", "conservatory", "spore_pickup"),
    ("trade_1_done", "shallows", "corvus_npc"),
    ("trade_2_done", "grown", "agaricus_npc"),
    ("trade_3_done", "loom_vault", "textrix_npc"),
    ("trade_4_done", "deep", "portitor_deep"),
    ("trading_complete", "sky", "claviger_npc"),
];

const SPINE_FOLK: [(&str, Option<&str>); 12] = [
    ("roundel_shrine", None),
    ("cottage_bed", None),
    ("nautilus_mentor", None),
    ("limen_npc", None),
    ("radix_boss", Some("threshold_crossed")),
    ("chorus_boss", Some("threshold_crossed")),
    ("cetus_boss", Some("threshold_crossed")),
    ("custos_boss", Some("threshold_crossed")),
    ("excubitor_npc", Some("threshold_crossed")),
    ("reticulum_boss", Some("excubitor_open")),
    ("cervus_npc", Some("excubitor_open")),
    ("mola_crown", Some("excubitor_open")),
];

/// The story conversations with a fork that can advance the story, and the
/// flag after which that conversation never comes up again.
const STORY_FORKS: [(&str, &str); 8] = [
    ("limen_test", "threshold_crossed"),
    ("radix_parley", "chime_growth"),
    ("chorus_parley", "chime_stone"),
    ("cetus_parley", "chime_deep"),
    ("custos_parley", "chime_sky"),
    ("ordeal_knot", "ordeal_won"),
    ("road_shadow", "road_back_seen"),
    ("waking", "mola_awake"),
];

/// Forgets every decided hub the story does not depend on. A forgotten hub
/// counts as still open, so the search only ever explores too much. (Side
/// hubs cannot move the story and always close: see the two tests above.)
fn forget(s: &mut GameState) {
    let keep: BTreeSet<&str> = STORY_FORKS
        .into_iter()
        .filter(|(_, over)| !s.has_flag(over))
        .map(|(h, _)| h)
        .collect();
    s.run.closed.retain(|h| keep.contains(h.as_str()));
    s.run.decisions.clear();
}

/// Where the player stands: story flags, story forks already used up, and the
/// open conversation or battle.
fn stand(s: &GameState) -> String {
    let flags: Vec<&str> = SPINE.into_iter().filter(|f| s.has_flag(f)).collect();
    format!(
        "{flags:?} {:?} {:?} {:?} {:?} {:?}",
        s.run.closed,
        s.mode,
        s.run.active,
        s.dialogue.as_ref().map(|d| &d.id),
        s.battle.as_ref().and_then(|b| b.boss_tag.clone())
    )
}

/// One thing that can happen, and every way it can come out. `sure` means it
/// is always offered, whatever the player's tallies, items, flags, or seed.
struct Move {
    sure: bool,
    outcomes: Vec<GameState>,
}

fn take(s: &GameState, world: &World, hub: &'static Hub, node: &str, i: usize) -> Vec<GameState> {
    let c = &hub.node(node).unwrap().choices[i];
    let run = || {
        let mut n = s.clone();
        let after = n.dialogue.as_ref().and_then(|d| d.after_action.clone());
        n.run.active = Some((hub.id.clone(), node.to_string()));
        let eff = graph::choose(&mut n, i, "", after.as_deref());
        if let Some((id, lvl, boss, tag)) = eff.start_battle {
            let region = world.map(&n.player.map_id).region.clone();
            battle::begin_battle(&mut n, id, lvl, boss, Some(tag.to_string()), region);
        }
        n
    };
    match &c.target {
        // The seed picks one; the proof has to hold for all of them.
        Target::Roll(of) => of
            .iter()
            .map(|t| {
                let mut n = run();
                graph::open_node(&mut n, hub, t);
                n
            })
            .collect(),
        _ => vec![run()],
    }
}

fn moves(s: &GameState, world: &World) -> Vec<Move> {
    let mut out = Vec::new();
    let one = |sure, n| Move {
        sure,
        outcomes: vec![n],
    };
    match s.mode {
        Mode::Overworld => {
            if s.has_flag("threshold_crossed") {
                if let Some((_, map, npc)) = CHAIN.iter().find(|(done, _, _)| !s.has_flag(done)) {
                    let mut n = s.clone();
                    n.player.map_id = map.to_string();
                    start_npc_dialogue(&mut n, npc);
                    out.push(one(true, n));
                }
            }
            for (npc, gate) in SPINE_FOLK {
                if gate.is_none_or(|g| s.has_flag(g)) {
                    let mut n = s.clone();
                    start_npc_dialogue(&mut n, npc);
                    out.push(one(true, n));
                }
            }
        }
        Mode::Dialogue => {
            if let Some((hub, node)) = graph::active_node(s) {
                let grafted = matches!(&hub.anchor, Anchor::Graft { keep, .. } if keep != "-") && node.id == "start";
                for (i, c) in node.choices.iter().enumerate() {
                    out.push(Move {
                        // A graft may be missing, so never lean on one.
                        sure: c.cond.is_always() && !grafted,
                        outcomes: take(s, world, hub, &node.id, i),
                    });
                }
                if !grafted {
                    return out;
                }
            }
            let mut n = s.clone();
            let d = n.dialogue.as_mut().unwrap();
            d.line_idx = d.lines.len() - 1;
            let plain = if s.run.active.is_some() { 1 } else { d.choices.len() };
            for i in 0..plain.max(1) {
                let mut n = n.clone();
                step_game(
                    &mut n,
                    world,
                    if plain == 0 { Command::Confirm } else { Command::Select(i) },
                );
                out.push(one(true, n));
            }
        }
        Mode::Battle => {
            let mut won = s.clone();
            won.battle.as_mut().unwrap().enemy_hp = 1;
            step_game(&mut won, world, Command::BattleAction(BattleAction::Fight));
            step_game(&mut won, world, Command::Confirm);
            out.push(one(true, won));
            let mut lost = s.clone();
            lost.battle.as_mut().unwrap().outcome = BattleOutcome::Defeated;
            step_game(&mut lost, world, Command::Confirm);
            out.push(one(false, lost));
        }
        _ => {}
    }
    out
}

/// From every state the graph can put the story in, the ending can still be
/// reached using only moves that are always on offer. Conditions are ignored
/// going forward (any answer might be available) and never relied on going
/// back (only unconditional answers count), so the result holds for every
/// seed, every tally, and every combination of decisions.
#[test]
fn no_softlocks_from_any_reachable_state() {
    let world = World::load();
    let g = Game::ashore(5);
    let mut ids: BTreeMap<String, usize> = BTreeMap::new();
    let mut sure: Vec<Vec<Vec<usize>>> = Vec::new();
    let mut done: BTreeSet<usize> = BTreeSet::new();
    let mut q = VecDeque::from([g.state.clone()]);
    ids.insert(stand(&g.state), 0);
    sure.push(Vec::new());
    while let Some(s) = q.pop_front() {
        let me = ids[&stand(&s)];
        if s.mode == Mode::Victory {
            done.insert(me);
            continue;
        }
        for m in moves(&s, &world) {
            let mut to = Vec::new();
            for mut n in m.outcomes {
                forget(&mut n);
                for f in SPINE {
                    assert!(!s.has_flag(f) || n.has_flag(f), "{f} was taken away");
                }
                assert!(n.player.chimes.len() >= s.player.chimes.len());
                assert!(n.player.abilities.len() >= s.player.abilities.len());
                let key = stand(&n);
                let next = ids.len();
                let id = *ids.entry(key).or_insert_with(|| {
                    q.push_back(n);
                    sure.push(Vec::new());
                    next
                });
                to.push(id);
            }
            if m.sure {
                sure[me].push(to);
            }
        }
    }
    assert!(!done.is_empty());
    // Work back from the ending.
    loop {
        let before = done.len();
        for (id, ms) in sure.iter().enumerate() {
            if !done.contains(&id) && ms.iter().any(|to| to.iter().all(|t| done.contains(t))) {
                done.insert(id);
            }
        }
        if done.len() == before {
            break;
        }
    }
    let stuck: Vec<&String> = ids
        .iter()
        .filter(|(_, id)| !done.contains(id))
        .map(|(k, _)| k)
        .collect();
    println!("{} story states, all able to finish", ids.len());
    assert!(ids.len() > 1000, "the search barely moved: {}", ids.len());
    assert!(stuck.is_empty(), "{} stuck, e.g. {:?}", stuck.len(), stuck[0]);
}

// ---------- coverage by playing ----------

/// Plays a run at the level of the graph alone, standing the player wherever
/// a decision is and letting the real engine do the rest.
struct Tour<'a> {
    s: GameState,
    world: &'a World,
    dice: Rng,
    bent: Option<Lean>,
    nodes: BTreeSet<String>,
    edges: BTreeSet<String>,
}

impl Tour<'_> {
    fn go(&mut self, cmd: Command) {
        step_game(&mut self.s, self.world, cmd);
    }

    fn settle(&mut self) {
        for _ in 0..400 {
            match self.s.mode {
                Mode::Dialogue => {
                    let d = self.s.dialogue.clone().unwrap();
                    if let Some((h, n)) = graph::active_node(&self.s) {
                        self.nodes.insert(format!("{}/{}", h.id, n.id));
                    }
                    if d.line_idx + 1 < d.lines.len() || d.choices.is_empty() {
                        self.go(Command::Confirm);
                        continue;
                    }
                    if d.id == "lesson_who" || d.id == "lesson_what" {
                        self.go(Command::Select(d.choices.len() - 1));
                        continue;
                    }
                    let mut pick = self.dice.range(0, d.choices.len() as u32 - 1) as usize;
                    if let (Some(lean), Some((_, n))) = (self.bent, graph::active_node(&self.s)) {
                        let toward = d.choices.iter().position(|c| {
                            c.next_id
                                .strip_prefix("graph:")
                                .and_then(|i| i.parse::<usize>().ok())
                                .is_some_and(|i| {
                                    n.choices[i]
                                        .effects
                                        .iter()
                                        .any(|e| matches!(e, Effect::Tally(l, _) if *l == lean))
                                })
                        });
                        if let (Some(t), true) = (toward, self.dice.chance(75)) {
                            pick = t;
                        }
                    }
                    if let (Some((h, n)), Some(i)) = (
                        graph::active_node(&self.s),
                        d.choices[pick]
                            .next_id
                            .strip_prefix("graph:")
                            .filter(|i| *i != "keep"),
                    ) {
                        self.edges.insert(format!("{}/{}#{i}", h.id, n.id));
                    }
                    self.go(Command::Select(pick));
                }
                Mode::Battle => {
                    if self.s.battle.as_ref().unwrap().outcome != BattleOutcome::Ongoing {
                        self.go(Command::Confirm);
                    } else if graph::can_speak(&self.s) && self.dice.chance(80) {
                        self.go(Command::BattleAction(BattleAction::Speak));
                    } else if self.dice.chance(50) {
                        self.s.battle.as_mut().unwrap().trust = 100;
                        self.go(Command::BattleAction(BattleAction::Befriend));
                    } else {
                        self.s.battle.as_mut().unwrap().enemy_hp = 1;
                        self.go(Command::BattleAction(BattleAction::Fight));
                    }
                }
                _ => return,
            }
        }
        panic!("never settled: {:?}", self.s.run.active);
    }

    fn visit(&mut self, map: &str, skip: &[&str]) {
        for _ in 0..3 {
            let mut marks: Vec<_> = {
                self.s.player.map_id = map.to_string();
                graph::open_marks(&self.s)
            };
            while !marks.is_empty() {
                let i = self.dice.range(0, marks.len() as u32 - 1) as usize;
                let (_, x, y) = marks.swap_remove(i);
                self.s.player.map_id = map.to_string();
                self.s.player.x = x;
                self.s.player.y = y;
                self.go(Command::Confirm);
                self.settle();
            }
            for n in &self.world.map(map).npcs {
                if skip.contains(&n.id.as_str()) || self.dice.chance(15) {
                    continue;
                }
                self.s.player.map_id = map.to_string();
                start_npc_dialogue(&mut self.s, &n.id);
                self.settle();
            }
        }
        for _ in 0..3 {
            if let Some(&id) = self.dice.pick(&self.world.map(map).wild_pool) {
                let region = self.world.map(map).region.clone();
                battle::begin_battle(&mut self.s, id, 1, false, None, region);
                self.settle();
            }
        }
    }

    fn until(&mut self, flag: &str, map: &str, npc: &str) {
        for _ in 0..30 {
            if self.s.has_flag(flag) {
                return;
            }
            self.s.player.map_id = map.to_string();
            start_npc_dialogue(&mut self.s, npc);
            self.settle();
        }
        panic!("{flag} never came");
    }

    fn run(&mut self) -> String {
        let bosses = [
            "limen_npc",
            "radix_boss",
            "chorus_boss",
            "cetus_boss",
            "custos_boss",
            "reticulum_boss",
            "cervus_npc",
            "mola_crown",
        ];
        self.until("called_to_adventure", "shallows", "roundel_shrine");
        self.until("refusal_seen", "cottage", "cottage_bed");
        self.until("mentor_met", "cairn_study", "nautilus_mentor");
        // Sometimes knock on the floor before meeting Baiulus underneath it.
        let mut shore = ["shallows", "cottage", "cairn_study"];
        if self.dice.chance(50) {
            shore.swap(0, 1);
        }
        for m in shore {
            self.visit(m, &bosses);
        }
        self.until("threshold_crossed", "shallows", "limen_npc");
        for (m, room, flag, npc) in [
            ("grown", Some("conservatory"), "chime_growth", "radix_boss"),
            ("stone", Some("loom_vault"), "chime_stone", "chorus_boss"),
            ("deep", None, "chime_deep", "cetus_boss"),
            ("sky", None, "chime_sky", "custos_boss"),
        ] {
            self.visit(m, &bosses);
            if let Some(r) = room {
                self.visit(r, &bosses);
            }
            self.until(flag, m, npc);
            self.visit("shallows", &[]);
        }
        for m in ["grown", "conservatory", "stone", "loom_vault", "deep", "sky", "cairn_study"] {
            self.visit(m, &[]);
        }
        for (flag, map, npc) in CHAIN {
            self.until(flag, map, npc);
        }
        self.until("excubitor_open", "sky", "excubitor_npc");
        self.visit("quiet_rim", &bosses);
        self.until("ordeal_won", "quiet_rim", "reticulum_boss");
        self.until("road_back_cleared", "quiet_rim", "cervus_npc");
        self.visit("quiet_rim", &["mola_crown"]);
        self.until("mola_awake", "quiet_rim", "mola_crown");
        self.visit("quiet_rim", &[]);
        self.until("elixir_returned", "shallows", "roundel_shrine");
        assert_eq!(self.s.mode, Mode::Victory);
        assert_eq!(self.s.visited_beats.len(), 12);
        let ending = self.s.run.ending.clone().unwrap();
        self.go(Command::ContinueAfterVictory);
        self.visit("shallows", &[]);
        ending
    }
}

#[test]
fn every_node_every_answer_and_every_ending_is_reached_in_play() {
    let world = World::load();
    let mut nodes = BTreeSet::new();
    let mut edges = BTreeSet::new();
    let mut endings: BTreeMap<String, u32> = BTreeMap::new();
    let all_nodes: BTreeSet<String> = graph()
        .hubs
        .iter()
        .flat_map(|h| h.nodes.iter().map(move |n| format!("{}/{}", h.id, n.id)))
        .collect();
    let all_edges: BTreeSet<String> = choices().map(|(h, n, i, _)| at(h, n, i)).collect();
    let mut runs = 0;
    for seed in 0..1500u64 {
        let g = Game::ashore(seed);
        let mut t = Tour {
            s: g.state,
            world: &world,
            dice: Rng::new(seed ^ 0xF00D),
            bent: match seed % 6 {
                0 => None,
                n => Some(Lean::ALL[n as usize - 1]),
            },
            nodes: BTreeSet::new(),
            edges: BTreeSet::new(),
        };
        *endings.entry(t.run()).or_default() += 1;
        nodes.append(&mut t.nodes);
        edges.append(&mut t.edges);
        runs += 1;
        if edges.len() == all_edges.len()
            && nodes.len() == all_nodes.len()
            && endings.len() == graph().endings.len()
        {
            break;
        }
    }
    println!(
        "{runs} runs: {}/{} nodes, {}/{} answers, endings {endings:?}",
        nodes.len(),
        all_nodes.len(),
        edges.len(),
        all_edges.len()
    );
    let missed: Vec<_> = all_nodes.difference(&nodes).collect();
    assert!(missed.is_empty(), "never reached {missed:?}");
    let missed: Vec<_> = all_edges.difference(&edges).collect();
    assert!(missed.is_empty(), "never offered {missed:?}");
    assert_eq!(endings.len(), graph().endings.len(), "{endings:?}");
}

// ---------- whole runs, walked ----------

#[test]
fn walkthrough_matrix() {
    let mut by_profile: BTreeMap<&str, BTreeSet<String>> = BTreeMap::new();
    let mut all = BTreeSet::new();
    for p in [
        Profile::Befriend,
        Profile::Fight,
        Profile::Opportunist,
        Profile::Quiet,
        Profile::Idler,
    ] {
        for seed in [42, 7, 1234] {
            let r = Pilot::new(seed, p).run().unwrap_or_else(|e| panic!("{e}"));
            println!(
                "{:12} seed {:5}  {:5} turns  {}",
                r.profile, r.seed, r.turns, r.title
            );
            assert_eq!(r.beats, 12);
            by_profile.entry(p.key()).or_default().insert(r.ending.clone());
            all.insert(r.ending);
        }
    }
    assert_eq!(all.len(), graph().endings.len(), "{by_profile:?}");
    assert_ne!(by_profile["befriend"], by_profile["fight"]);
    assert_ne!(by_profile["befriend"], by_profile["opportunist"]);
    assert_ne!(by_profile["fight"], by_profile["opportunist"]);
}

#[test]
fn fuzzed_players_always_finish() {
    let mut endings: BTreeMap<String, u32> = BTreeMap::new();
    for seed in 1000..1060u64 {
        let r = Pilot::new(seed, Profile::Random)
            .run()
            .unwrap_or_else(|e| panic!("{e}"));
        assert_eq!(r.beats, 12, "seed {seed}");
        *endings.entry(r.ending).or_default() += 1;
    }
    println!("random players: {endings:?}");
    assert!(endings.len() >= 3, "{endings:?}");
}

// ---------- the seed ----------

#[test]
fn same_seed_same_world_new_seed_new_world() {
    let play = |seed| {
        let mut p = Pilot::new(seed, Profile::Opportunist);
        p.run().unwrap();
        p.game.to_save_json()
    };
    assert_eq!(play(77), play(77));

    let layout = |seed| {
        let g = Game::new(seed);
        let marks: Vec<_> = g
            .state
            .run
            .marks
            .iter()
            .map(|m| (m.hub.clone(), m.x, m.y))
            .collect();
        let temper: Vec<_> = ALL_SPECIES
            .iter()
            .map(|s| graph::seed::appetite(seed, s.slug).key())
            .collect();
        (marks, temper)
    };
    let mut hubs_seen = BTreeSet::new();
    let mut sets = BTreeSet::new();
    for seed in 0..100 {
        assert_eq!(layout(seed), layout(seed));
        assert_ne!(layout(seed), layout(seed + 1));
        let here: BTreeSet<String> = layout(seed).0.into_iter().map(|m| m.0).collect();
        hubs_seen.extend(here.clone());
        sets.insert(here);
    }
    let marks = graph().census().marks;
    assert_eq!(hubs_seen.len(), marks, "some mark never appears");
    assert!(sets.len() > 90, "only {} sets of marks in 100 seeds", sets.len());
}

#[test]
fn marks_always_land_on_open_reachable_ground() {
    let world = World::load();
    for seed in 0..200 {
        let g = Game::new(seed);
        let mut at = BTreeSet::new();
        for m in &g.state.run.marks {
            let map = world.map(&m.map);
            assert!(graph::seed::mark_ground(map).contains(&(m.x, m.y)));
            assert_ne!(map.tile(m.x, m.y), TileKind::Wild);
            assert!(at.insert((m.map.clone(), m.x, m.y)), "two marks on one tile");
        }
        for h in &graph().hubs {
            let planted = g.state.run.marks.iter().any(|m| m.hub == h.id);
            let should = matches!(h.anchor, Anchor::Mark { .. }) && graph::seed::present(seed, h);
            assert_eq!(planted, should, "{} on seed {seed}", h.id);
        }
    }
}

/// The people the story needs can all be walked to without any ability.
#[test]
fn story_people_need_no_abilities_to_reach() {
    let world = World::load();
    for (npc, _) in SPINE_FOLK {
        let map = world
            .maps
            .values()
            .find(|m| m.npcs.iter().any(|n| n.id == npc))
            .unwrap();
        let n = map.npcs.iter().find(|n| n.id == npc).unwrap();
        // Ground excludes tiles beside people, so look two steps out.
        let ground = graph::seed::mark_ground(map);
        let near = ground
            .iter()
            .any(|(x, y)| (x - n.x).abs() + (y - n.y).abs() <= 3);
        assert!(near, "{npc} is out of reach on {}", map.id);
    }
}

// ---------- consequences ----------

fn fresh(seed: u64) -> Game {
    Game::ashore(seed)
}

/// Stands on a mark and answers by label, node after node.
fn decide(g: &mut Game, hub: &str, answers: &[&str]) {
    let m = g
        .state
        .run
        .marks
        .iter()
        .find(|m| m.hub == hub)
        .unwrap_or_else(|| panic!("{hub} is not in this run"))
        .clone();
    g.state.player.map_id = m.map;
    g.state.player.x = m.x;
    g.state.player.y = m.y;
    g.step(Command::Confirm);
    for a in answers {
        while g.view().dialogue.unwrap().has_more {
            g.step(Command::Confirm);
        }
        let d = g.view().dialogue.unwrap();
        let i = d
            .choices
            .iter()
            .position(|c| c == a)
            .unwrap_or_else(|| panic!("no '{a}' in {:?}", d.choices));
        g.step(Command::Select(i));
    }
    assert_eq!(g.state.mode, Mode::Overworld);
}

#[test]
fn a_door_opened_in_the_grown_country_changes_the_deep() {
    let cetus = species_by_slug("cetus-marl").unwrap().id;
    let meet = |g: &mut Game| {
        battle::begin_battle(&mut g.state, cetus, 4, true, Some("chime_deep".into()), "".into());
        let b = g.state.battle.clone().unwrap();
        (b.trust, b.enemy_atk)
    };
    let plain = meet(&mut fresh(3));

    let mut open = fresh(3);
    decide(&mut open, "root_door", &["Pull the roots apart", "Hold the way open"]);
    assert!(open.state.run.strays.contains_key("grown"));
    assert_eq!(meet(&mut open), (plain.0 + 25, plain.1));

    let mut shut = fresh(3);
    decide(&mut shut, "root_door", &["Weave the roots tighter", "Pat it flat"]);
    assert_eq!(meet(&mut shut), (plain.0, plain.1 + 2));
    // And Cetus has something different to say about each.
    shut.state.battle = None;
    start_npc_dialogue(&mut shut.state, "cetus_boss");
    let labels = |s: &GameState| -> Vec<String> {
        s.dialogue.as_ref().unwrap().choices.iter().map(|c| c.label.clone()).collect()
    };
    assert!(labels(&shut.state).contains(&"Tell him who shut out the light".to_string()));
    open.state.battle = None;
    start_npc_dialogue(&mut open.state, "cetus_boss");
    assert!(labels(&open.state).contains(&"Tell him there is a way up now".to_string()));
    assert!(!labels(&open.state).contains(&"Tell him who shut out the light".to_string()));
}

#[test]
fn planting_the_door_grows_a_garden_below() {
    let mut g = fresh(3);
    g.state.player.map_id = "deep".into();
    let has = |g: &Game| graph::open_marks(&g.state).iter().any(|(h, _, _)| h.id == "root_grove");
    assert!(!has(&g));
    decide(&mut g, "root_door", &["Plant something in the gap", "Let it find out"]);
    g.state.player.map_id = "deep".into();
    assert!(has(&g));
}

#[test]
fn the_weaver_can_unpick_the_last_decision() {
    let mut g = fresh(3);
    decide(&mut g, "root_door", &["Weave the roots tighter", "Feel bad about it"]);
    assert!(g.state.has_flag("g:root_shut"));
    g.state.set_flag("trade_3_done");
    g.state.player.map_id = "loom_vault".into();
    start_npc_dialogue(&mut g.state, "textrix_npc");
    let pick = |g: &mut Game, label: &str| {
        let d = g.view().dialogue.unwrap();
        let i = d.choices.iter().position(|c| c == label).unwrap();
        g.step(Command::Select(i));
    };
    pick(&mut g, "Ask if she can undo a thing you did");
    pick(&mut g, "Let her unpick it");
    assert!(!g.state.has_flag("g:root_shut"));
    assert!(!g.state.run.closed.contains("root_door"));
    assert!(g.state.run.closed.contains("textrix_unpick"));
    assert!(g.view().decisions[0].unpicked);
    // The mark is there again, to be decided differently.
    decide(&mut g, "root_door", &["Plant something in the gap", "Let it find out"]);
    assert!(g.state.has_flag("g:root_planted"));
}

#[test]
fn speaking_well_depends_on_the_run_and_is_remembered() {
    let sp = species_by_slug("filix-malachite").unwrap();
    let mut seen = BTreeSet::new();
    for seed in 0..30 {
        let mut g = fresh(seed);
        battle::begin_battle(&mut g.state, sp.id, 2, false, None, "Grown Country".into());
        assert!(!graph::can_speak(&g.state), "nobody has said yet that they talk");
        g.state.battle = None;
        g.state.set_flag("mentor_met");
        battle::begin_battle(&mut g.state, sp.id, 2, false, None, "Grown Country".into());
        g.step(Command::BattleAction(BattleAction::Speak));
        assert_eq!(g.state.mode, Mode::Dialogue);
        g.step(Command::Confirm);
        let want = graph::seed::appetite(seed, sp.slug);
        seen.insert(want.key());
        let right = ["hungry", "lonely", "wary"].iter().position(|k| *k == want.key()).unwrap();
        g.step(Command::Select(right));
        assert_eq!(g.state.run.active.as_ref().unwrap().1, "near");
        g.step(Command::Select(1)); // left free
        assert_eq!(g.state.mode, Mode::Battle);
        assert_eq!(g.view().battle.unwrap().outcome, "parted");
        g.step(Command::Confirm);
        assert_eq!(g.state.mode, Mode::Overworld);
        assert_eq!(g.state.run.kith, vec![sp.id]);
        assert!(g.state.party.is_empty());

        battle::begin_battle(&mut g.state, sp.id, 2, false, None, "Grown Country".into());
        assert_eq!(g.state.battle.as_ref().unwrap().trust, 40);
        assert!(!graph::can_speak(&g.state));
    }
    assert_eq!(seen.len(), 3);
}

#[test]
fn a_decision_once_opened_wants_an_answer() {
    let mut g = fresh(3);
    let m = g.state.run.marks.iter().find(|m| m.hub == "root_door").unwrap().clone();
    g.state.player.map_id = m.map;
    (g.state.player.x, g.state.player.y) = (m.x, m.y);
    g.step(Command::Confirm);
    g.step(Command::Cancel);
    assert_eq!(g.state.mode, Mode::Overworld);
    assert!(g.state.run.decisions.is_empty());
    g.step(Command::Confirm);
    g.step(Command::Select(0));
    g.step(Command::Cancel);
    assert_eq!(g.state.mode, Mode::Dialogue);
}

#[test]
fn saves_carry_a_half_made_decision_and_old_saves_still_load() {
    let mut g = fresh(9);
    let m = g.state.run.marks.iter().find(|m| m.hub == "pier_letter").unwrap().clone();
    (g.state.player.x, g.state.player.y) = (m.x, m.y);
    g.step(Command::Confirm);
    g.step(Command::Select(1));
    let mut h = Game::from_save_json(&g.to_save_json()).unwrap();
    g.step(Command::Select(0));
    h.step(Command::Select(0));
    assert_eq!(g.to_save_json(), h.to_save_json());
    assert!(h.state.has_flag("g:letter_sworn"));

    // A save from before the graph has no `run` at all.
    let mut raw: serde_json::Value = serde_json::from_str(&fresh(9).to_save_json()).unwrap();
    raw.as_object_mut().unwrap().remove("run");
    let old = Game::from_save_json(&raw.to_string()).unwrap();
    assert_eq!(old.state.run.marks.len(), fresh(9).state.run.marks.len());
    assert!(!old.state.has_key(KeyItem::WakingChord));
}

#[test]
fn the_last_ending_is_only_an_echo() {
    let run = |echo: Option<String>| {
        let mut g = Game::new(1);
        g.step(Command::NewRun { seed: 8, echo });
        g.state.player.map_id = "cottage".into();
        start_npc_dialogue(&mut g.state, "cottage_desk");
        g
    };
    let (mut a, mut b) = (run(None), run(Some("loan".into())));
    let lines = |g: &Game| g.state.dialogue.as_ref().unwrap().lines.len();
    assert_eq!(lines(&a), 2);
    assert_eq!(lines(&b), 4);
    // Apart from that page the two worlds are the same.
    a.state.dialogue = None;
    b.state.dialogue = None;
    b.state.run.echo = None;
    assert_eq!(a.to_save_json(), b.to_save_json());
}
