use serde::{Deserialize, Serialize};

use crate::dialogue::grant_boss_victory_rewards;
use crate::graph::{self, Lean};
use crate::species::{species_by_id, SkillKind};
use crate::state::{
    ActKind, BattleOutcome, BattleState, Companion, GameState, ItemKind, KeyItem, Memory, Mode,
    Mood,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum BattleAction {
    Fight,
    Act(ActKind),
    Befriend,
    Skill,
    Item(ItemKind),
    SwapCompanion(usize),
    Flee,
    /// Open the creature's decision subgraph.
    Speak,
}

impl BattleState {
    pub fn trust_needed(&self) -> i32 {
        if self.tidestone_used { 75 } else { 100 }
    }
}

pub fn begin_battle(
    state: &mut GameState,
    species_id: u8,
    level: u32,
    is_boss: bool,
    boss_tag: Option<String>,
    region_name: String,
) {
    let sp = species_by_id(species_id);
    state.mark_seen(species_id);
    let hp_scale = (level.saturating_sub(1)) as i32 * 8;
    let stat_scale = (level.saturating_sub(1)) as i32 * 2;
    let max_hp = sp.base_hp + hp_scale + if is_boss { 10 } else { 0 };
    let battle = BattleState {
        enemy_id: sp.id,
        enemy_name: sp.name.to_string(),
        enemy_hp: max_hp,
        enemy_max_hp: max_hp,
        enemy_atk: sp.base_atk + stat_scale,
        enemy_def: sp.base_def + (stat_scale / 2),
        enemy_level: level,
        trust: 0,
        tidestone_used: false,
        inspected: false,
        ward_turns: 0,
        soften_turns: 0,
        is_boss,
        boss_tag,
        can_flee: !is_boss,
        region_name,
        log: vec![format!(
            "{} appears! ({})",
            sp.name,
            sp.temperament.name()
        )],
        turn_in_battle: 1,
        outcome: BattleOutcome::Ongoing,
        acted_history: Vec::new(),
        spoken: false,
    };
    let battle = colour_battle(state, battle);
    state.battle = Some(battle);
    state.mode = Mode::Battle;
}

/// Lets earlier decisions reach into this battle: omens on story battles, and
/// whatever this species remembers of you.
fn colour_battle(state: &GameState, mut b: BattleState) -> BattleState {
    if let Some(o) = b.boss_tag.as_ref().and_then(|t| state.run.omens.get(t)) {
        b.trust = (b.trust + o.trust).clamp(0, 70);
        b.enemy_max_hp = (b.enemy_max_hp + o.hp).max(24);
        b.enemy_hp = b.enemy_max_hp;
        b.enemy_atk = (b.enemy_atk + o.atk).max(1);
        if o.trust > 0 || o.hp < 0 || o.atk < 0 {
            b.log.push("Word of you has arrived ahead of you.".to_string());
        } else if o.trust < 0 || o.hp > 0 || o.atk > 0 {
            b.log.push("It has already heard about you, and not kindly.".to_string());
        }
    }
    match state.run.memories.get(&b.enemy_id) {
        Some(Memory::LeftFree) => {
            b.trust = (b.trust + 40).min(100);
            b.log.push("It remembers being left free. (+40 Trust)".to_string());
        }
        Some(Memory::Dealt) => {
            b.trust = (b.trust + 15).min(100);
            b.log.push("It remembers a fair deal. (+15 Trust)".to_string());
        }
        Some(Memory::Pressed) => {
            b.enemy_atk += 1;
            b.log.push("It remembers being pushed.".to_string());
        }
        None => {}
    }
    b
}

pub fn execute_battle_action(state: &mut GameState, action: BattleAction) -> Option<&'static str> {
    let Some(mut battle) = state.battle.take() else {
        return None;
    };

    if battle.outcome != BattleOutcome::Ongoing {
        // Any confirmation after outcome closes battle back to overworld
        state.mode = Mode::Overworld;
        return Some("confirm");
    }

    if action == BattleAction::Speak {
        state.battle = Some(battle);
        if graph::speak(state) {
            return Some("blip");
        }
        if let Some(b) = state.battle.as_mut() {
            b.log = vec![format!("{} has heard all you have to say.", b.enemy_name)];
        }
        return Some("cancel");
    }

    let sp = species_by_id(battle.enemy_id);
    let mut sound;
    let mut end_turn = true;
    battle.log.clear();

    match action {
        BattleAction::Fight => {
            let lead_bonus = state
                .party
                .first()
                .map(|c| {
                    let cs = species_by_id(c.species_id);
                    let mood_bonus = if c.mood == Mood::Eager { 2 } else { 0 };
                    2 + (cs.base_atk / 4) + (c.level as i32) + mood_bonus
                })
                .unwrap_or(0);
            let variance = state.rng.range(0, 3) as i32;
            let raw = state.player.atk() + lead_bonus + variance - (battle.enemy_def / 2);
            let dmg = raw.max(4);
            battle.enemy_hp = (battle.enemy_hp - dmg).max(0);
            battle
                .log
                .push(format!("You strike {} for {} damage.", sp.name, dmg));
            sound = Some("hit");
            if battle.enemy_hp == 0 {
                finish_battle_fight(state, &mut battle);
                sound = Some("chime");
                end_turn = false;
            }
        }
        BattleAction::Act(act) => {
            battle.acted_history.push(act);
            match act {
                ActKind::Inspect => {
                    battle.inspected = true;
                    let gain = if state.has_key(KeyItem::FieldGlass) {
                        18
                    } else {
                        12
                    };
                    battle.trust = (battle.trust + gain).min(100);
                    battle.log.push(format!(
                        "{} — {}. {}",
                        sp.name,
                        sp.temperament.name(),
                        sp.inspect_hint
                    ));
                    battle.log.push(format!(
                        "Try {} or {}. (+{} Trust)",
                        sp.preferred_acts[0].name(),
                        sp.preferred_acts[1].name(),
                        gain
                    ));
                    sound = Some("trust");
                }
                other => {
                    let preferred = sp.preferred_acts.contains(&other);
                    let eager_bonus = state
                        .party
                        .first()
                        .map(|c| if c.mood == Mood::Eager { 5 } else { 0 })
                        .unwrap_or(0);
                    let charm_bonus = if state.has_key(KeyItem::StrataCharm) {
                        10
                    } else {
                        0
                    };
                    let feather_bonus = if state.has_key(KeyItem::OwlFeather) {
                        5
                    } else {
                        0
                    };
                    if preferred {
                        let gain = 45 + charm_bonus + feather_bonus + eager_bonus;
                        battle.trust = (battle.trust + gain).min(100);
                        battle.log.push(format!(
                            "You {} {}. {}",
                            other.name().to_lowercase(),
                            sp.name,
                            sp.happy_line
                        ));
                        battle.log.push(format!("Trust +{}! ({}/100)", gain, battle.trust));
                        sound = Some("trust");
                    } else if graph::seed::appetite(state.seed, sp.slug).act() == other {
                        // Not its usual taste, but the run's seed says today it is.
                        let gain = 35 + feather_bonus;
                        battle.trust = (battle.trust + gain).min(100);
                        battle.log.push(format!(
                            "You {} {}. Today, of all days, that helps. (+{} Trust)",
                            other.name().to_lowercase(),
                            sp.name,
                            gain
                        ));
                        sound = Some("trust");
                    } else {
                        let gain = 20 + feather_bonus;
                        battle.trust = (battle.trust + gain).min(100);
                        battle.log.push(format!(
                            "You {} {}. It listens politely, though it prefers {} or {}. (+{} Trust)",
                            other.name().to_lowercase(),
                            sp.name,
                            sp.preferred_acts[0].name(),
                            sp.preferred_acts[1].name(),
                            gain
                        ));
                        sound = Some("blip");
                    }
                }
            }
        }
        BattleAction::Befriend => {
            let threshold = battle.trust_needed();
            if battle.trust >= threshold {
                finish_battle_befriend(state, &mut battle);
                sound = Some("tame");
                end_turn = false;
            } else {
                battle.log.push(format!(
                    "{} isn't quite ready yet ({}/{} Trust). Use Act or a Tidestone!",
                    sp.name, battle.trust, threshold
                ));
                sound = Some("cancel");
            }
        }
        BattleAction::Skill => {
            if state.player.sp < 4 {
                battle.log.push("Not enough SP (need 4).".to_string());
                sound = Some("cancel");
                end_turn = false;
            } else {
                state.player.sp -= 4;
                let (skill_name, skill_kind) = state
                    .party
                    .first()
                    .map(|c| {
                        let cs = species_by_id(c.species_id);
                        (cs.skill_name, cs.skill_kind)
                    })
                    .unwrap_or(("Steady Hum", SkillKind::HealTrust));

                match skill_kind {
                    SkillKind::HealTrust => {
                        let heal = 12 + state.player.level as i32 * 2;
                        state.player.hp = (state.player.hp + heal).min(state.player.max_hp);
                        battle.trust = (battle.trust + 25).min(100);
                        battle.log.push(format!(
                            "{} heals {} HP and lifts Trust by 25!",
                            skill_name, heal
                        ));
                        sound = Some("heal");
                    }
                    SkillKind::Strike => {
                        let dmg = state.player.atk() + 8 + state.rng.range(0, 4) as i32;
                        battle.enemy_hp = (battle.enemy_hp - dmg).max(0);
                        battle.log.push(format!("{} hits for {} damage!", skill_name, dmg));
                        sound = Some("hit");
                        if battle.enemy_hp == 0 {
                            finish_battle_fight(state, &mut battle);
                            sound = Some("chime");
                            end_turn = false;
                        }
                    }
                    SkillKind::Ward => {
                        battle.ward_turns = 3;
                        battle.trust = (battle.trust + 18).min(100);
                        battle.log.push(format!(
                            "{} raises a calm stone ward (3 turns, +18 Trust).",
                            skill_name
                        ));
                        sound = Some("trust");
                    }
                    SkillKind::RevealTrust => {
                        battle.inspected = true;
                        battle.trust = (battle.trust + 35).min(100);
                        battle.log.push(format!(
                            "{} resonates! Prefers {} / {}. (+35 Trust)",
                            skill_name,
                            sp.preferred_acts[0].name(),
                            sp.preferred_acts[1].name()
                        ));
                        sound = Some("trust");
                    }
                    SkillKind::Soften => {
                        battle.soften_turns = 3;
                        battle.trust = (battle.trust + 28).min(100);
                        battle.log.push(format!(
                            "{} softens {}'s attack (3 turns, +28 Trust).",
                            skill_name, sp.name
                        ));
                        sound = Some("trust");
                    }
                }
            }
        }
        BattleAction::Item(item) => {
            if !state.take_item(item) {
                battle
                    .log
                    .push(format!("You don't have any {} left.", item.name()));
                sound = Some("cancel");
                end_turn = false;
            } else {
                match item {
                    ItemKind::SaltBiscuit => {
                        state.player.hp = (state.player.hp + 22).min(state.player.max_hp);
                        battle
                            .log
                            .push("You crunch a Salt Biscuit (+22 HP).".to_string());
                        sound = Some("heal");
                    }
                    ItemKind::PrismBiscuit => {
                        state.player.hp = (state.player.hp + 48).min(state.player.max_hp);
                        for c in &mut state.party {
                            c.hp = c.max_hp;
                            c.mood = Mood::Eager;
                        }
                        battle
                            .log
                            .push("Prism Biscuit! (+48 HP, party feels Eager.)".to_string());
                        sound = Some("heal");
                    }
                    ItemKind::Tidestone => {
                        battle.tidestone_used = true;
                        battle.trust = (battle.trust + 50).min(100);
                        battle.log.push(format!(
                            "You offer a warm Tidestone. {} brightens! (+50 Trust)",
                            sp.name
                        ));
                        sound = Some("trust");
                    }
                    ItemKind::StrataTonic => {
                        state.player.sp = (state.player.sp + 16).min(state.player.max_sp);
                        battle
                            .log
                            .push("Strata Tonic restores 16 SP.".to_string());
                        sound = Some("heal");
                    }
                }
            }
        }
        BattleAction::SwapCompanion(idx) => {
            if idx < state.party.len() && idx > 0 {
                state.party.swap(0, idx);
                let name = species_by_id(state.party[0].species_id).name;
                battle.log.push(format!("{} steps forward to lead.", name));
                sound = Some("blip");
                end_turn = false;
            } else {
                battle.log.push("No other companion in that slot.".to_string());
                sound = Some("cancel");
                end_turn = false;
            }
        }
        BattleAction::Flee => {
            if !battle.can_flee {
                battle.log.push("You can't step away from this threshold!".to_string());
                sound = Some("cancel");
                end_turn = false;
            } else if state.rng.chance(85) {
                battle.outcome = BattleOutcome::Fled;
                battle.log.push("You slip quietly back into the reeds.".to_string());
                sound = Some("cancel");
                end_turn = false;
            } else {
                battle.log.push(format!("{} blocks your footing politely!", sp.name));
                sound = Some("cancel");
            }
        }
        BattleAction::Speak => unreachable!("handled above"),
    }

    if end_turn && battle.outcome == BattleOutcome::Ongoing {
        enemy_turn(state, &mut battle);
        battle.turn_in_battle += 1;
    }

    state.battle = Some(battle);
    sound
}

fn enemy_turn(state: &mut GameState, battle: &mut BattleState) {
    let sp = species_by_id(battle.enemy_id);
    // Preserve the historical damage roll below 100, even when a
    // Tidestone now prevents the hit. Later encounters share this stream.
    let roll = (battle.trust < 100).then(|| state.rng.range(0, 2) as i32);
    if battle.trust >= battle.trust_needed() {
        battle.log.push(format!(
            "{} pauses and watches you warmly—ready to Befriend!",
            sp.name
        ));
        return;
    }

    let soft = if battle.soften_turns > 0 { 3 } else { 0 };
    let ward = if battle.ward_turns > 0 { 3 } else { 0 };
    let roll = roll.unwrap_or_default();
    let raw = battle.enemy_atk + roll - state.player.def() - soft - ward;
    let dmg = raw.max(1);
    state.player.hp = (state.player.hp - dmg).max(0);
    battle
        .log
        .push(format!("{} ({} dmg)", sp.attack_line, dmg));

    if battle.ward_turns > 0 {
        battle.ward_turns -= 1;
    }
    if battle.soften_turns > 0 {
        battle.soften_turns -= 1;
    }

    if state.player.hp == 0 {
        battle.outcome = BattleOutcome::Defeated;
        battle
            .log
            .push("You tumble softly back toward Tide Village to catch your breath.".to_string());
    }
}

fn finish_battle_fight(state: &mut GameState, battle: &mut BattleState) {
    let sp = species_by_id(battle.enemy_id);
    battle.outcome = BattleOutcome::WonFight;
    state.battles_won_fight += 1;
    state.mark_defeated(sp.id);
    if battle.is_boss {
        graph::add_tally(state, Lean::Strike, 1);
    }
    let xp_gain = 16 + battle.enemy_level * 8 + if battle.is_boss { 20 } else { 0 };
    let pebble_gain = 5 + battle.enemy_level * 3;
    grant_xp_and_loot(state, battle, xp_gain, pebble_gain);
    battle
        .log
        .push(format!("{} yields peacefully. (+{} XP, +{} pebbles)", sp.name, xp_gain, pebble_gain));
    if let Some(tag) = battle.boss_tag.clone() {
        for note in grant_boss_victory_rewards(state, &tag) {
            battle.log.push(note);
        }
    }
}

fn finish_battle_befriend(state: &mut GameState, battle: &mut BattleState) {
    let sp = species_by_id(battle.enemy_id);
    battle.outcome = BattleOutcome::WonBefriend;
    state.battles_won_befriend += 1;
    state.mark_befriended(sp.id);
    if battle.is_boss {
        graph::add_tally(state, Lean::Listen, 1);
    }

    let already_owned = state.party.iter().any(|c| c.species_id == sp.id)
        || state.sanctuary.iter().any(|c| c.species_id == sp.id);
    if !already_owned {
        let companion = Companion {
            species_id: sp.id,
            level: battle.enemy_level.max(1),
            bond_xp: 10,
            hp: sp.base_hp,
            max_hp: sp.base_hp,
            mood: Mood::Calm,
            met_in: battle.region_name.clone(),
        };
        if state.party.len() < 3 {
            state.party.push(companion);
            battle.log.push(format!("{} joined your party!", sp.name));
        } else {
            state.sanctuary.push(companion);
            battle
                .log
                .push(format!("{} went to wait happily in your Sanctuary!", sp.name));
        }
    }

    state.player.sp = (state.player.sp + 4).min(state.player.max_sp);
    let xp_gain = 18 + battle.enemy_level * 9 + if battle.is_boss { 22 } else { 0 };
    let pebble_gain = 6 + battle.enemy_level * 3;
    battle.log.push(sp.befriend_line.to_string());
    grant_xp_and_loot(state, battle, xp_gain, pebble_gain);
    if let Some(tag) = battle.boss_tag.clone() {
        for note in grant_boss_victory_rewards(state, &tag) {
            battle.log.push(note);
        }
    }
}

/// The creature being spoken with joins, by agreement rather than by Trust.
pub fn settle_befriend(state: &mut GameState) {
    if let Some(mut b) = state.battle.take() {
        finish_battle_befriend(state, &mut b);
        state.battle = Some(b);
    }
}

/// The creature being spoken with goes its own way. Story battles still count.
pub fn settle_part(state: &mut GameState) {
    let Some(mut b) = state.battle.take() else {
        return;
    };
    let name = species_by_id(b.enemy_id).name;
    b.outcome = BattleOutcome::Parted;
    b.log.push(format!("{name} goes its own way, on good terms."));
    let xp = 18 + b.enemy_level * 9 + if b.is_boss { 22 } else { 0 };
    let pebbles = 6 + b.enemy_level * 3;
    grant_xp_and_loot(state, &mut b, xp, pebbles);
    if let Some(tag) = b.boss_tag.clone() {
        b.log.extend(grant_boss_victory_rewards(state, &tag));
    }
    state.battle = Some(b);
}

/// Adds experience and returns a line for each level gained.
pub fn gain_xp(state: &mut GameState, xp: u32) -> Vec<String> {
    let mut lines = Vec::new();
    state.player.xp += xp;
    while state.player.xp >= state.player.xp_for_next_level() {
        state.player.xp -= state.player.xp_for_next_level();
        state.player.level += 1;
        state.player.max_hp += 7;
        state.player.max_sp += 3;
        state.player.hp = state.player.max_hp;
        state.player.sp = state.player.max_sp;
        lines.push(format!("Level up! You reached Lv. {}!", state.player.level));
    }
    lines
}

fn grant_xp_and_loot(state: &mut GameState, battle: &mut BattleState, xp: u32, pebbles: u32) {
    state.player.pebbles += pebbles;
    battle.log.extend(gain_xp(state, xp));
    for c in &mut state.party {
        c.gain_bond(10);
    }
}

pub fn close_finished_battle(state: &mut GameState) {
    let outcome = state
        .battle
        .as_ref()
        .map(|b| b.outcome.clone())
        .unwrap_or(BattleOutcome::Fled);
    state.battle = None;
    state.mode = Mode::Overworld;
    if outcome == BattleOutcome::Defeated {
        state.heal_all();
        state.player.map_id = "shallows".to_string();
        state.player.x = 12;
        state.player.y = 12;
        state.toast = Some("Back by the Roundel Shrine, rested and ready to try again.".to_string());
    }
}
