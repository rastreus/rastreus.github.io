//! Evaluates conditions, applies effects, and walks the player through nodes.

use std::sync::OnceLock;

use super::model::*;
use super::{graph, seed};
use crate::battle;
use crate::raising;
use crate::dialogue::{
    apply_after_action, battle_action_for, close_dialogue, grant_boss_victory_rewards,
    open_dialogue, DialogueEffect,
};
use crate::species::species_by_id;
use crate::state::{
    Companion, Decision, DialogueChoice, DialogueState, GameState, Memory, Omen,
};

pub const KEEP: &str = "graph:keep";

// ---------- reading the state ----------

pub fn flag_key(name: &str) -> String {
    format!("g:{name}")
}

fn has_graph_flag(state: &GameState, name: &str) -> bool {
    let mut buf = [0u8; 64];
    if name.len() + 2 <= buf.len() {
        buf[0] = b'g';
        buf[1] = b':';
        buf[2..2 + name.len()].copy_from_slice(name.as_bytes());
        if let Ok(key) = std::str::from_utf8(&buf[..2 + name.len()]) {
            return state.has_flag(key);
        }
    }
    state.has_flag(&flag_key(name))
}

pub fn tally(state: &GameState, lean: Lean) -> i32 {
    state.run.tallies.get(lean.key()).copied().unwrap_or(0) as i32
}

pub fn add_tally(state: &mut GameState, lean: Lean, by: u32) {
    *state.run.tallies.entry(lean.key().to_string()).or_insert(0) += by;
}

/// How much of each lean the whole graph has to give, plus one each for the
/// nine story battles, which are always either won or befriended.
fn supply() -> &'static [u32; 5] {
    static SUPPLY: OnceLock<[u32; 5]> = OnceLock::new();
    SUPPLY.get_or_init(|| {
        let mut n = [9, 9, 0, 0, 0];
        let all = graph().hubs.iter().flat_map(|h| &h.nodes);
        for e in all.flat_map(|n| &n.choices).flat_map(|c| &c.effects) {
            if let Effect::Tally(l, by) = e {
                n[*l as usize] += by;
            }
        }
        n.map(|x| x.max(1))
    })
}

/// Whichever way the player has leaned most, or nothing yet. Each lean is
/// weighed against how often the world offers it, so the ending follows what
/// the player reached for and not what happened to be lying about.
pub fn leaning(state: &GameState) -> Option<Lean> {
    let mut best: Option<(Lean, u64)> = None;
    for l in Lean::ALL {
        let score = tally(state, l) as u64 * 100_000 / supply()[l as usize] as u64;
        if score > best.map_or(0, |b| b.1) {
            best = Some((l, score));
        }
    }
    best.map(|b| b.0)
}

fn holds_literal(state: &GameState, lit: &Literal) -> bool {
    let cmp = |have: i32, want: i32| {
        if lit.at_most {
            have <= want
        } else {
            have >= want
        }
    };
    let holds = match &lit.term {
        Term::Flag(f) => has_graph_flag(state, f),
        Term::Story(f) => state.has_flag(f),
        Term::Tally(l, n) => cmp(tally(state, *l), *n),
        Term::Leaning(l) => leaning(state) == Some(*l),
        Term::Standing(m, n) => cmp(state.run.standing.get(m).copied().unwrap_or(0), *n),
        Term::Chimes(n) => cmp(state.player.chimes.len() as i32, *n),
        Term::Party(n) => cmp(state.party.len() as i32, *n),
        Term::With(id) => state.party.iter().any(|c| c.species_id == *id),
        Term::Friend(id) => state.bestiary.get(id).is_some_and(|b| b.befriended),
        Term::Item(i, n) => cmp(state.item_count(*i) as i32, *n),
        Term::Pebbles(n) => cmp(state.player.pebbles as i32, *n),
        Term::Kith(n) => cmp(state.run.kith.len() as i32, *n),
        Term::Fights(n) => cmp(state.battles_won_fight as i32, *n),
    };
    holds != lit.negated
}

pub fn holds(state: &GameState, cond: &Cond) -> bool {
    cond.clauses
        .iter()
        .all(|c| c.iter().any(|l| holds_literal(state, l)))
}

/// Present this run, not yet decided, and its moment has come.
pub fn is_open(state: &GameState, hub: &Hub) -> bool {
    !state.run.closed.contains(&hub.id)
        && holds(state, &hub.when)
        && seed::present(state.seed, hub)
}

pub fn mark_at(state: &GameState, x: i32, y: i32) -> Option<&'static Hub> {
    state
        .run
        .marks
        .iter()
        .filter(|m| m.x == x && m.y == y && m.map == state.player.map_id)
        .filter_map(|m| graph().hub(&m.hub))
        .find(|h| is_open(state, h))
}

pub fn open_marks(state: &GameState) -> Vec<(&'static Hub, i32, i32)> {
    state
        .run
        .marks
        .iter()
        .filter(|m| m.map == state.player.map_id)
        .filter_map(|m| graph().hub(&m.hub).map(|h| (h, m.x, m.y)))
        .filter(|(h, _, _)| is_open(state, h))
        .collect()
}

pub fn creature_hub(state: &GameState, species_id: u8) -> Option<&'static Hub> {
    graph()
        .hubs
        .iter()
        .find(|h| h.anchor == Anchor::Creature(species_id))
        .filter(|h| is_open(state, h))
}

/// Nautilus is who says that some of them will talk, so nobody is asked before that.
pub fn can_speak(state: &GameState) -> bool {
    state.has_flag("mentor_met") && state
        .battle
        .as_ref()
        .is_some_and(|b| !b.spoken && creature_hub(state, b.enemy_id).is_some())
}

pub fn resolve_ending(state: &GameState) -> &'static Ending {
    graph()
        .endings
        .iter()
        .find(|e| holds(state, &e.when))
        .expect("the last ending is unconditional")
}

/// The Roundel's reading of the run so far, in words.
pub fn hum(state: &GameState) -> &'static str {
    if leaning(state).is_none() {
        "The Roundel hums nothing in particular. It has not made up its mind about you."
    } else {
        &resolve_ending(state).hum
    }
}

// ---------- opening ----------

/// Answers open to the player at a node, with their places in the data.
pub fn available(state: &GameState, node: &'static Node) -> Vec<(usize, &'static Choice)> {
    node.choices
        .iter()
        .enumerate()
        .filter(|(_, c)| holds(state, &c.cond))
        .collect()
}

pub fn active_node(state: &GameState) -> Option<(&'static Hub, &'static Node)> {
    let (h, n) = state.run.active.as_ref()?;
    let hub = graph().hub(h)?;
    Some((hub, hub.node(n)?))
}

pub fn open_node(state: &mut GameState, hub: &'static Hub, node_id: &str) {
    let node = hub.node(node_id).expect("validated graph target");
    let speaker = node.who.map(species_by_id);
    let mut lines = node.lines.clone();
    if let (Anchor::Creature(id), "start") = (&hub.anchor, node_id) {
        lines.push(seed::tell(state.seed, species_by_id(*id).slug));
    }
    let d = DialogueState {
        id: format!("graph:{}/{}", hub.id, node.id),
        speaker: speaker.map_or(hub.title.clone(), |s| s.name.to_string()),
        speaker_slug: speaker.map(|s| s.slug.to_string()),
        lines,
        line_idx: 0,
        choices: available(state, node)
            .into_iter()
            .map(|(i, c)| DialogueChoice {
                label: c.label.clone(),
                next_id: format!("graph:{i}"),
            })
            .collect(),
        choice_idx: 0,
        after_action: None,
    };
    open_dialogue(state, d);
    state.run.active = Some((hub.id.clone(), node.id.clone()));
}

fn graft_hubs() -> &'static [&'static Hub] {
    static GRAFTS: OnceLock<Vec<&'static Hub>> = OnceLock::new();
    GRAFTS.get_or_init(|| {
        graph()
            .hubs
            .iter()
            .filter(|h| matches!(h.anchor, Anchor::Graft { .. }))
            .collect()
    })
}

/// Adds the graph's answers to the last line of an ordinary conversation.
/// Returns where the player now stands in the graph, if anywhere.
pub fn graft(state: &GameState, d: &mut DialogueState) -> Option<(String, String)> {
    if !d.choices.is_empty() {
        return None;
    }
    for &hub in graft_hubs() {
        let Anchor::Graft { dialogue, keep } = &hub.anchor else {
            continue;
        };
        if !dialogue.split(',').any(|id| id == d.id) || !is_open(state, hub) {
            continue;
        }
        let answers = available(state, hub.node("start")?);
        if answers.is_empty() {
            continue;
        }
        // A handoff has no unrecorded answer. Cancel still leaves it for later.
        if keep != "-" {
            d.choices.push(DialogueChoice {
                label: keep.clone(),
                next_id: KEEP.to_string(),
            });
        }
        for (i, c) in answers {
            d.choices.push(DialogueChoice {
                label: c.label.clone(),
                next_id: format!("graph:{i}"),
            });
        }
        return Some((hub.id.clone(), "start".to_string()));
    }
    None
}

/// Speak to the creature in front of you. Costs nothing but the one chance.
pub fn speak(state: &mut GameState) -> bool {
    if !can_speak(state) {
        return false;
    }
    let id = state.battle.as_ref().map(|b| b.enemy_id).unwrap_or(0);
    let Some(hub) = creature_hub(state, id) else {
        return false;
    };
    open_node(state, hub, "start");
    true
}

// ---------- choosing ----------

/// Takes the answer at `idx` (its place in the data) from the current node.
/// `after` is what the grafted conversation would have done on its own.
pub fn choose(
    state: &mut GameState,
    idx: usize,
    region: &str,
    after: Option<&str>,
) -> DialogueEffect {
    let mut out = DialogueEffect::default();
    let Some((hub, node)) = active_node(state) else {
        close_dialogue(state);
        return out;
    };
    let Some(choice) = node.choices.get(idx) else {
        close_dialogue(state);
        return out;
    };

    // A grafted answer still collects what the conversation owed the player,
    // unless what it owed was a fight the player has just talked around.
    if let Some(act) = after.filter(|a| !a.ends_with("_battle")) {
        out.sound = apply_after_action(state, act).sound;
    }

    if choice.target != Target::Leave {
        state.run.decisions.push(Decision {
            hub: hub.id.clone(),
            node: node.id.clone(),
            choice: idx,
            unpicked: false,
        });
    }

    let mut battle_next = None;
    if state.battle.is_some() {
        if let Some(b) = state.battle.as_mut() {
            b.log.clear();
        }
    }
    for e in &choice.effects {
        apply(state, e, region, &mut out, &mut battle_next);
    }
    if matches!(hub.anchor, Anchor::Creature(_)) && choice.target == Target::End {
        remember(state, choice);
    }

    let next = match &choice.target {
        Target::Node(n) => Some(n.as_str()),
        Target::Roll(of) => Some(seed::roll(state.seed, &hub.id, &node.id, idx, of)),
        Target::Read(want) => {
            let slug = species_by_id(hub.who.unwrap_or(0)).slug;
            Some(if seed::appetite(state.seed, slug) == *want {
                "near"
            } else {
                "turn"
            })
        }
        Target::End => {
            // Unpicking may just have reopened another hub; this one closes.
            state.run.closed.insert(hub.id.clone());
            None
        }
        Target::Leave => None,
    };

    if out.sound.is_none() {
        out.sound = Some(if next.is_some() { "blip" } else { "confirm" });
    }
    match next {
        Some(n) => open_node(state, hub, n),
        None => {
            close_dialogue(state);
            settle_notes(state);
            match battle_next {
                Some(Next::Story(tag)) => {
                    if let Some(act) = battle_action_for(&tag) {
                        out.start_battle = apply_after_action(state, act).start_battle;
                    }
                }
                Some(Next::Spar(id, lvl)) => {
                    battle::begin_battle(state, id, lvl, false, None, region.to_string());
                }
                None => {}
            }
        }
    }
    out
}

enum Next {
    Story(String),
    Spar(u8, u32),
}

fn remember(state: &mut GameState, choice: &Choice) {
    let Some(id) = state.battle.as_mut().map(|b| {
        b.spoken = true;
        b.enemy_id
    }) else {
        return;
    };
    let m = if choice.effects.contains(&Effect::Kith) {
        Memory::LeftFree
    } else if choice.effects.contains(&Effect::PartFoe) {
        Memory::Dealt
    } else if choice.effects.iter().any(|e| matches!(e, Effect::Ire(_))) {
        Memory::Pressed
    } else {
        return;
    };
    state.run.memories.insert(id, m);
}

/// Notes go to the battle log mid-battle, or to one toast outside it.
fn settle_notes(state: &mut GameState) {
    let notes = std::mem::take(&mut state.run.notes);
    if notes.is_empty() {
        return;
    }
    match state.battle.as_mut() {
        Some(b) => b.log.extend(notes),
        None => state.toast = Some(notes.join(" · ")),
    }
}

fn apply(
    state: &mut GameState,
    e: &Effect,
    region: &str,
    out: &mut DialogueEffect,
    battle_next: &mut Option<Next>,
) {
    let note = |state: &mut GameState, s: String| state.run.notes.push(s);
    match e {
        Effect::Tally(l, n) => add_tally(state, *l, *n),
        Effect::Flag(f) => state.set_flag(&flag_key(f)),
        Effect::Item(item, n) if *n >= 0 => {
            state.add_item(*item, *n as u32);
            note(state, format!("{} +{n}", item.name()));
            out.sound = Some("chime");
        }
        Effect::Item(item, n) => {
            let taken = (0..-n).filter(|_| state.take_item(*item)).count();
            if taken > 0 {
                note(state, format!("{} -{taken}", item.name()));
            }
        }
        Effect::Pebbles(n) => {
            let had = state.player.pebbles;
            state.player.pebbles = had.saturating_add_signed(*n);
            let change = state.player.pebbles as i64 - had as i64;
            if change != 0 {
                note(state, format!("Pebbles {change:+}"));
            }
        }
        Effect::Standing(map, n) => {
            let s = state.run.standing.entry(map.clone()).or_insert(0);
            *s = (*s + n).clamp(-9, 9);
        }
        Effect::Bond(n) => {
            let grew: Vec<String> = state.party.iter_mut().filter_map(|c| c.gain_bond(*n)).collect();
            if !state.party.is_empty() {
                note(state, "Your companions step closer".to_string());
            }
            for g in grew {
                note(state, g);
            }
        }
        Effect::Hp(n) => {
            // The graph can hurt but never fell you.
            state.player.hp = (state.player.hp + n).clamp(1, state.player.max_hp);
            note(state, format!("HP {n:+}"));
        }
        Effect::Heal => {
            raising::rest(state);
            out.sound = Some("heal");
        }
        Effect::Xp(n) => {
            let ups = battle::gain_xp(state, *n);
            note(state, format!("+{n} XP"));
            for u in ups {
                note(state, u);
            }
        }
        Effect::Join(id) => {
            join(state, *id, region);
            out.sound = Some("tame");
        }
        Effect::JoinFoe => {
            battle::settle_befriend(state);
            out.sound = Some("tame");
        }
        Effect::PartFoe => {
            battle::settle_part(state);
            out.sound = Some("chime");
        }
        Effect::Kith => {
            if let Some(id) = state.battle.as_ref().map(|b| b.enemy_id) {
                if !state.run.kith.contains(&id) {
                    state.run.kith.push(id);
                }
            }
            battle::settle_part(state);
            out.sound = Some("chime");
        }
        Effect::Trust(n) => {
            if let Some(b) = state.battle.as_mut() {
                b.trust = (b.trust + n).clamp(0, 100);
                state.run.notes.push(format!("It settles. (+{n} Trust)"));
            }
            out.sound = Some("trust");
        }
        Effect::Ire(n) => {
            if let Some(b) = state.battle.as_mut() {
                b.enemy_atk += n;
                state.run.notes.push(format!("{} squares up.", b.enemy_name));
            }
        }
        Effect::Hurt(n) => {
            if let Some(b) = state.battle.as_mut() {
                b.enemy_hp = (b.enemy_hp - n).max(1);
                state.run.notes.push(format!("It gives ground. ({n} damage)"));
            }
            out.sound = Some("hit");
        }
        Effect::Stray(map, id) => {
            let v = state.run.strays.entry(map.clone()).or_default();
            if !v.contains(id) {
                v.push(*id);
            }
        }
        Effect::Omen(tag, kind, n) => {
            let o: &mut Omen = state.run.omens.entry(tag.clone()).or_default();
            match kind {
                OmenKind::Trust => o.trust += n,
                OmenKind::Hp => o.hp += n,
                OmenKind::Atk => o.atk += n,
            }
        }
        Effect::Win(tag) => {
            for n in grant_boss_victory_rewards(state, tag) {
                note(state, n);
            }
            out.sound = Some("chime");
        }
        Effect::Fight(tag) => *battle_next = Some(Next::Story(tag.clone())),
        Effect::Spar(id, lvl) => *battle_next = Some(Next::Spar(*id, *lvl)),
        Effect::Shut(hub) => {
            let lost = graph()
                .hub(hub)
                .is_some_and(|h| seed::present(state.seed, h));
            if state.run.closed.insert(hub.clone()) && lost {
                note(state, "Somewhere, a door closes".to_string());
            }
        }
        Effect::Unpick => unpick(state),
    }
}

fn join(state: &mut GameState, id: u8, region: &str) {
    let sp = species_by_id(id);
    state.mark_befriended(id);
    let known = state.party.iter().chain(&state.sanctuary).any(|c| c.species_id == id);
    if known {
        return;
    }
    let c = Companion::new(id, raising::wild_level(state), 10, region);
    if state.party.len() < 3 {
        state.party.push(c);
        state.run.notes.push(format!("{} joined your party!", sp.name));
    } else {
        state.sanctuary.push(c);
        state.run.notes.push(format!("{} waits in your Sanctuary", sp.name));
    }
}

/// Takes back the last decision made at a mark: its flags go, the mark opens
/// again. Anything already given or taken stays given or taken.
fn unpick(state: &mut GameState) {
    let g = graph();
    let last = state
        .run
        .decisions
        .iter()
        .rev()
        .filter(|d| !d.unpicked && state.run.closed.contains(&d.hub))
        .find(|d| matches!(g.hub(&d.hub).map(|h| &h.anchor), Some(Anchor::Mark { .. })))
        .map(|d| d.hub.clone());
    let Some(hub_id) = last else {
        state.run.notes.push("Nothing loose enough to unpick".to_string());
        return;
    };
    let mut gone = Vec::new();
    for d in state.run.decisions.iter_mut().filter(|d| d.hub == hub_id) {
        d.unpicked = true;
        if let Some(c) = g
            .hub(&d.hub)
            .and_then(|h| h.node(&d.node))
            .and_then(|n| n.choices.get(d.choice))
        {
            for e in &c.effects {
                if let Effect::Flag(f) = e {
                    gone.push(flag_key(f));
                }
            }
        }
    }
    for f in gone {
        state.flags.remove(&f);
    }
    state.run.closed.remove(&hub_id);
    let title = g.hub(&hub_id).map_or("", |h| h.title.as_str());
    state.run.notes.push(format!("Unpicked: {title}"));
}

/// The decisions worth writing down, oldest first.
pub fn journal(state: &GameState) -> Vec<(&'static str, &'static str, bool)> {
    let g = graph();
    state
        .run
        .decisions
        .iter()
        .filter_map(|d| {
            let hub = g.hub(&d.hub)?;
            let c = hub.node(&d.node)?.choices.get(d.choice)?;
            let weighty = !c.effects.is_empty() || matches!(hub.anchor, Anchor::Mark { .. });
            weighty.then_some((hub.title.as_str(), c.label.as_str(), d.unpicked))
        })
        .collect()
}
