use serde::{Deserialize, Serialize};

use crate::battle::{begin_battle, close_finished_battle, execute_battle_action, BattleAction};
use crate::dialogue::{
    apply_after_action, close_dialogue, make_dialogue, open_dialogue, resolve_choice, start_npc_dialogue,
};
use crate::folk;
use crate::graph;
use crate::raising;
use crate::species::species_by_id;
use crate::state::{
    Ability, BattleOutcome, GameState, ItemKind, Mode, Mood, TendKind,
};
use crate::world::{TileKind, World};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum Command {
    NewGame,
    Move(crate::state::Dir),
    Confirm,
    /// Reach in this direction without changing the last step saved by the game.
    Interact(crate::state::Dir),
    Cancel,
    OpenMenu,
    MenuTab(usize),
    Select(usize),
    BattleAction(BattleAction),
    TendCompanion { index: usize, kind: TendKind },
    SwapParty { party_idx: usize, sanctuary_idx: usize },
    /// Put a party creature in front, where it strikes and is struck.
    Lead(usize),
    UseFieldItem(ItemKind),
    ContinueAfterVictory,
    /// A new run on a chosen seed. `echo` names how the last one ended.
    NewRun { seed: u64, echo: Option<String> },
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct StepResult {
    pub sounds: Vec<String>,
    pub events: Vec<String>,
}

pub fn step_game(state: &mut GameState, world: &World, cmd: Command) -> StepResult {
    let mut res = StepResult::default();
    let in_combat = state.battle.as_ref().is_some_and(|b| b.outcome == BattleOutcome::Ongoing);
    state.turn += 1;
    state.toast = None;

    match cmd {
        Command::NewGame | Command::NewRun { .. } => {
            let (seed, echo) = match cmd {
                Command::NewRun { seed, echo } => (seed, echo),
                _ => (state.seed, None),
            };
            *state = GameState::new(seed);
            state.run.echo = echo;
            graph::seed::plant(state, world);
            crate::doorstep::begin(state);
            res.sounds.push("chime".to_string());
            res.events.push("new_game".to_string());
            return res;
        }
        Command::ContinueAfterVictory => {
            if state.mode == Mode::Victory {
                state.mode = Mode::Overworld;
                res.sounds.push("confirm".to_string());
            }
            return res;
        }
        _ => {}
    }

    match state.mode {
        Mode::Title => {
            if matches!(cmd, Command::Confirm | Command::Select(_)) {
                crate::doorstep::begin(state);
                res.sounds.push("confirm".to_string());
            }
        }
        Mode::Victory => {
            if matches!(cmd, Command::Confirm | Command::Cancel | Command::OpenMenu) {
                state.mode = Mode::Overworld;
                res.sounds.push("confirm".to_string());
            }
        }
        Mode::Overworld => match cmd {
            Command::Move(dir) => handle_move(state, world, dir, &mut res),
            Command::Confirm => handle_interact(state, world, None, &mut res),
            Command::Interact(dir) => handle_interact(state, world, Some(dir), &mut res),
            Command::OpenMenu => {
                state.mode = Mode::Menu;
                state.menu_tab = 0;
                state.menu_cursor = 0;
                res.sounds.push("blip".to_string());
            }
            Command::MenuTab(tab) => {
                state.mode = Mode::Menu;
                state.menu_tab = tab.min(3);
                state.menu_cursor = 0;
                res.sounds.push("blip".to_string());
            }
            Command::UseFieldItem(item) => {
                apply_field_item(state, item, &mut res);
            }
            Command::TendCompanion { index, kind } => {
                apply_tend(state, index, kind, &mut res);
            }
            Command::SwapParty {
                party_idx,
                sanctuary_idx,
            } => {
                apply_swap_party(state, party_idx, sanctuary_idx, &mut res);
            }
            Command::Lead(index) => apply_lead(state, index, &mut res),
            _ => {}
        },
        Mode::Dialogue => handle_dialogue_cmd(state, world, cmd, &mut res),
        Mode::Battle => handle_battle_cmd(state, cmd, &mut res),
        Mode::Menu => match cmd {
            Command::Cancel | Command::OpenMenu => {
                state.mode = Mode::Overworld;
                res.sounds.push("cancel".to_string());
            }
            Command::MenuTab(tab) => {
                state.menu_tab = tab.min(3);
                state.menu_cursor = 0;
                res.sounds.push("blip".to_string());
            }
            Command::Move(crate::state::Dir::Left) => {
                state.menu_tab = (state.menu_tab + 3) % 4;
                state.menu_cursor = 0;
                res.sounds.push("blip".to_string());
            }
            Command::Move(crate::state::Dir::Right) => {
                state.menu_tab = (state.menu_tab + 1) % 4;
                state.menu_cursor = 0;
                res.sounds.push("blip".to_string());
            }
            Command::Move(crate::state::Dir::Up) => {
                state.menu_cursor = state.menu_cursor.saturating_sub(1);
                res.sounds.push("blip".to_string());
            }
            Command::Move(crate::state::Dir::Down) => {
                state.menu_cursor = state.menu_cursor.saturating_add(1).min(63);
                res.sounds.push("blip".to_string());
            }
            Command::TendCompanion { index, kind } => {
                apply_tend(state, index, kind, &mut res);
            }
            Command::SwapParty {
                party_idx,
                sanctuary_idx,
            } => {
                apply_swap_party(state, party_idx, sanctuary_idx, &mut res);
            }
            Command::Lead(index) => apply_lead(state, index, &mut res),
            Command::UseFieldItem(item) => {
                apply_field_item(state, item, &mut res);
            }
            _ => {}
        },
    }

    raising::after_rest(state);
    name_the_act(state);

    // Speak can finish a battle from dialogue, too.
    if in_combat {
        if let Some(b) = &state.battle {
            if b.outcome != BattleOutcome::Ongoing {
                res.events.push(format!("battle_end:{:?}", b.outcome));
            }
        }
    }
    res
}

/// An act is named once, over the open country, when the scene that turned it has closed.
fn name_the_act(state: &mut GameState) {
    let act = state.current_beat.act_number();
    if state.mode != Mode::Overworld || state.run.act_told >= act {
        return;
    }
    state.run.act_told = act;
    let name = state.current_beat.act();
    state.toast = Some(match state.toast.take() {
        Some(t) => format!("{name}. {t}"),
        None => name.to_string(),
    });
}

fn handle_move(
    state: &mut GameState,
    world: &World,
    dir: crate::state::Dir,
    res: &mut StepResult,
) {
    state.player.facing = dir;
    let map = world.map(&state.player.map_id);
    let (dx, dy) = dir.delta();
    let nx = state.player.x + dx;
    let ny = state.player.y + dy;

    // Check NPC collision (bumping into an NPC opens their dialogue if facing)
    if let Some(npc_id) = folk::person_at(state, map, nx, ny).map(|p| p.id.to_string()) {
        if let Some(s) = start_npc_dialogue(state, &npc_id) {
            res.sounds.push(s.to_string());
            res.events.push(format!("talk:{npc_id}"));
        }
        return;
    }

    // Check closed chest bump
    if let Some(chest) = map.chest_at(nx, ny) {
        if !state.has_flag(&chest.id) {
            open_chest(state, &chest.id.clone(), &chest.item_spec.clone(), chest.qty, res);
            return;
        }
    }

    let tile = folk::tile(state, map, nx, ny);
    // Special guard: Limen Travertine stops crossing east until threshold battle is resolved
    if nx >= 28 && state.player.map_id == "shallows" && !state.has_flag("threshold_crossed") {
        if let Some(s) = start_npc_dialogue(state, "limen_npc") {
            res.sounds.push(s.to_string());
        }
        return;
    }

    if !tile.is_walkable(&state.player) {
        if let Some(msg) = tile.blocked_message() {
            state.toast = Some(msg.to_string());
        }
        res.sounds.push("cancel".to_string());
        return;
    }

    // Check portal tile
    if let Some(portal) = map.portal_at(nx, ny) {
        cross(state, world, portal, res);
        return;
    }

    state.player.x = nx;
    state.player.y = ny;
    state.step_counter = state.step_counter.saturating_add(1);
    res.sounds.push("step".to_string());

    if tile == TileKind::Shrine {
        state.heal_all();
        state.toast = Some(if state.lesson_due && !state.party.is_empty() {
            "The basin hums. Rested. Stop here a while, and somebody could learn something."
        } else {
            "The basin hums. Rested."
        }.to_string());
        res.sounds.push("heal".to_string());
    }
    if folk::tick(state) {
        res.events.push("hour".to_string());
    }
    if tile == TileKind::Shrine {
        return;
    }

    if let Some(hub) = graph::mark_at(state, nx, ny) {
        state.toast = Some(hub.title.clone());
    }

    // Wild encounters in wild tiles
    if tile == TileKind::Wild && map.wild_rate > 0 && !map.wild_pool.is_empty() && !folk::hushed(state) {
        // Guarantee steady deterministic spacing (never two steps back-to-back)
        if state.step_counter >= 3 && state.rng.chance(map.wild_rate) {
            state.step_counter = 0;
            if let Some(&sp_id) = state.rng.pick(&map.wild_pool) {
                let level = raising::wild_level(state);
                let sp_id = graph::seed::vary_encounter(state, world, &map.id, sp_id);
                begin_battle(
                    state,
                    sp_id,
                    level,
                    false,
                    None,
                    map.region.clone(),
                );
                res.sounds.push("blip".to_string());
                res.events.push(format!("encounter:{}", species_by_id(sp_id).slug));
            }
        }
    }
}

fn handle_interact(state: &mut GameState, world: &World, aim: Option<crate::state::Dir>, res: &mut StepResult) {
    let map = world.map(&state.player.map_id);
    let (dx, dy) = aim.unwrap_or(state.player.facing).delta();
    let fx = state.player.x + dx;
    let fy = state.player.y + dy;

    let rest_at_basin = |state: &mut GameState, res: &mut StepResult| {
        raising::rest(state);
        state.toast = Some("Rested.".to_string());
        res.sounds.push("heal".to_string());
    };
    // At the basin itself, resting takes precedence over nearby conversation.
    if map.tile(state.player.x, state.player.y) == TileKind::Shrine {
        rest_at_basin(state, res);
        return;
    }

    // Standing on a decision mark
    if let Some(hub) = graph::mark_at(state, state.player.x, state.player.y) {
        open_mark(state, hub, res);
        return;
    }

    // Facing NPC
    if let Some(npc_id) = folk::person_at(state, map, fx, fy).map(|p| p.id.to_string()) {
        if let Some(s) = start_npc_dialogue(state, &npc_id) {
            res.sounds.push(s.to_string());
            res.events.push(format!("talk:{npc_id}"));
        }
        return;
    }

    // Only undirected Confirm may pick a neighbour outside the traveller's view.
    if aim.is_none() {
        for (ax, ay) in [(0, -1), (0, 1), (-1, 0), (1, 0)] {
            let beside = folk::person_at(state, map, state.player.x + ax, state.player.y + ay);
            if let Some(npc_id) = beside.map(|p| p.id.to_string()) {
                if let Some(s) = start_npc_dialogue(state, &npc_id) {
                    res.sounds.push(s.to_string());
                    res.events.push(format!("talk:{npc_id}"));
                }
                return;
            }
        }
    }

    // Facing or standing on chest
    for (cx, cy) in [(fx, fy), (state.player.x, state.player.y)] {
        if let Some(chest) = map.chest_at(cx, cy) {
            if !state.has_flag(&chest.id) {
                open_chest(state, &chest.id.clone(), &chest.item_spec.clone(), chest.qty, res);
                return;
            }
        }
    }

    // Facing a decision mark
    if let Some(hub) = graph::mark_at(state, fx, fy) {
        open_mark(state, hub, res);
        return;
    }

    // Facing or standing on sign
    for (sx, sy) in [(fx, fy), (state.player.x, state.player.y)] {
        if let Some(sign) = map.sign_at(sx, sy) {
            open_dialogue(
                state,
                make_dialogue("sign", "Sign", None, vec![&sign.text], vec![], None),
            );
            res.sounds.push("blip".to_string());
            return;
        }
    }

    // Facing/standing on shrine or bed
    let ft = map.tile(fx, fy);
    let st = map.tile(state.player.x, state.player.y);
    if ft == TileKind::Shrine {
        rest_at_basin(state, res);
        return;
    }
    if ft == TileKind::Bed || st == TileKind::Bed {
        if let Some(s) = start_npc_dialogue(state, "cottage_bed") {
            res.sounds.push(s.to_string());
        }
        return;
    }

    // Standing on a portal lets A step through too
    if let Some(portal) = map.portal_at(state.player.x, state.player.y) {
        cross(state, world, portal, res);
        return;
    }

    res.sounds.push("blip".to_string());
}

fn cross(state: &mut GameState, world: &World, portal: &crate::world::PortalDef, res: &mut StepResult) {
    if crate::roads::ready(state, portal) {
        crate::roads::arrive(state, world, portal);
        res.sounds.push("door".into());
        res.events.push(format!("warp:{}", portal.target_map));
    } else {
        crate::roads::blocked(state, portal);
        res.sounds.push("blip".into());
    }
}

fn open_mark(state: &mut GameState, hub: &'static graph::Hub, res: &mut StepResult) {
    graph::open_node(state, hub, "start");
    res.sounds.push("blip".to_string());
    res.events.push(format!("mark:{}", hub.id));
}

/// Takes answer `idx` of the open conversation, wherever it was declared.
fn answer(
    state: &mut GameState,
    world: &World,
    d: crate::state::DialogueState,
    idx: usize,
    active: Option<(String, String)>,
    res: &mut StepResult,
) {
    let next_id = d.choices[idx].next_id.clone();
    if let Some(sound) = crate::roads::answer(state, world, &next_id) {
        close_dialogue(state);
        res.sounds.push(sound);
        return;
    }
    if next_id == graph::KEEP {
        finish_dialogue(state, world, d.after_action, res);
        return;
    }
    let eff = match next_id.strip_prefix("graph:").and_then(|n| n.parse().ok()) {
        Some(n) => {
            state.run.active = active;
            let region = world.map(&state.player.map_id).region.clone();
            res.events.push(format!("decide:{}", d.id));
            graph::choose(state, n, &region, d.after_action.as_deref())
        }
        None => resolve_choice(state, &next_id),
    };
    apply_dialogue_effect(state, world, eff, res);
}

fn finish_dialogue(
    state: &mut GameState,
    world: &World,
    after: Option<String>,
    res: &mut StepResult,
) {
    close_dialogue(state);
    res.sounds.push("confirm".to_string());
    if let Some(act) = after {
        let eff = apply_after_action(state, &act);
        apply_dialogue_effect(state, world, eff, res);
    }
}

fn open_chest(state: &mut GameState, chest_id: &str, item_spec: &str, qty: u32, res: &mut StepResult) {
    state.set_flag(chest_id);
    let item = match item_spec {
        "salt_biscuit" => ItemKind::SaltBiscuit,
        "prism_biscuit" => ItemKind::PrismBiscuit,
        "tidestone" => ItemKind::Tidestone,
        "strata_tonic" => ItemKind::StrataTonic,
        _ => ItemKind::SaltBiscuit,
    };
    state.add_item(item, qty);
    open_dialogue(
        state,
        make_dialogue(
            chest_id,
            "Cache",
            None,
            vec![&format!("{} ×{qty}.", item.name())],
            vec![],
            None,
        ),
    );
    res.sounds.push("chime".to_string());
    res.events.push(format!("chest:{chest_id}"));
}

fn handle_dialogue_cmd(state: &mut GameState, world: &World, cmd: Command, res: &mut StepResult) {
    let Some(mut d) = state.dialogue.take() else {
        close_dialogue(state);
        return;
    };

    let active = state.run.active.clone();
    let at_last_line = d.line_idx + 1 >= d.lines.len();
    match cmd {
        Command::Move(crate::state::Dir::Up) | Command::Move(crate::state::Dir::Left) => {
            if at_last_line && !d.choices.is_empty() {
                d.choice_idx = d.choice_idx.saturating_sub(1);
                res.sounds.push("blip".to_string());
            }
            state.dialogue = Some(d);
        }
        Command::Move(crate::state::Dir::Down) | Command::Move(crate::state::Dir::Right) => {
            if at_last_line && !d.choices.is_empty() {
                d.choice_idx = (d.choice_idx + 1).min(d.choices.len() - 1);
                res.sounds.push("blip".to_string());
            }
            state.dialogue = Some(d);
        }
        Command::Select(idx) => {
            if at_last_line && idx < d.choices.len() {
                answer(state, world, d, idx, active, res);
            } else {
                state.dialogue = Some(d);
            }
        }
        Command::Cancel => {
            res.sounds.push("cancel".to_string());
            // Past its first page a decision wants an answer; every node has
            // at least one that is always open, so this can never trap anyone.
            let committed = d.id.starts_with("graph:")
                && active.as_ref().is_some_and(|(_, node)| node != "start");
            if committed {
                d.line_idx = d.lines.len().saturating_sub(1);
                state.dialogue = Some(d);
            } else {
                close_dialogue(state);
            }
        }
        Command::Confirm => {
            if !at_last_line {
                d.line_idx += 1;
                res.sounds.push("blip".to_string());
                state.dialogue = Some(d);
            } else if !d.choices.is_empty() {
                let idx = d.choice_idx;
                answer(state, world, d, idx, active, res);
            } else {
                finish_dialogue(state, world, d.after_action, res);
            }
        }
        _ => {
            state.dialogue = Some(d);
        }
    }
}

fn apply_dialogue_effect(
    state: &mut GameState,
    world: &World,
    eff: crate::dialogue::DialogueEffect,
    res: &mut StepResult,
) {
    if let Some(s) = eff.sound {
        res.sounds.push(s.to_string());
    }
    if let Some((sp_id, lvl, is_boss, tag)) = eff.start_battle {
        let region = world.map(&state.player.map_id).region.clone();
        begin_battle(state, sp_id, raising::woken(state, lvl), is_boss, Some(tag.to_string()), region);
        // What the player was told on the way in is said again where they can use it
        if tag == crate::doorstep::FERN {
            if let Some(b) = &mut state.battle {
                b.log.extend(state.toast.take());
            }
        }
        res.events.push(if is_boss {
            format!("boss_battle:{tag}")
        } else {
            format!("encounter:{}", species_by_id(sp_id).slug)
        });
    }
    if let Some((m, x, y)) = eff.warp {
        state.player.map_id = m.to_string();
        state.player.x = x;
        state.player.y = y;
    }
    if eff.trigger_victory {
        state.mode = Mode::Victory;
        res.events.push("victory".to_string());
    }
}

fn handle_battle_cmd(state: &mut GameState, cmd: Command, res: &mut StepResult) {
    let outcome = state
        .battle
        .as_ref()
        .map(|b| b.outcome.clone())
        .unwrap_or(BattleOutcome::Ongoing);

    if outcome != BattleOutcome::Ongoing {
        if matches!(cmd, Command::Confirm | Command::Cancel | Command::Select(_) | Command::BattleAction(_)) {
            close_finished_battle(state);
            res.sounds.push("confirm".to_string());
        }
        return;
    }

    let action = match cmd {
        Command::BattleAction(action) => action,
        Command::Confirm => BattleAction::Fight,
        Command::Cancel => BattleAction::Flee,
        _ => return,
    };
    if let Some(sound) = execute_battle_action(state, action) {
        res.sounds.push(sound.to_string());
    }
}

fn apply_field_item(state: &mut GameState, item: ItemKind, res: &mut StepResult) {
    if !state.take_item(item) {
        state.toast = Some(format!("No {} left.", item.name()));
        res.sounds.push("cancel".to_string());
        return;
    }
    match item {
        ItemKind::SaltBiscuit => {
            state.player.hp = (state.player.hp + 22).min(state.player.max_hp);
            state.toast = Some("Salt Biscuit · +22 HP.".to_string());
            res.sounds.push("heal".to_string());
        }
        ItemKind::PrismBiscuit => {
            state.player.hp = (state.player.hp + 48).min(state.player.max_hp);
            for c in &mut state.party {
                c.hp = c.max_hp;
                c.mood = Mood::Eager;
            }
            state.toast = Some("Prism Biscuit · +48 HP.".to_string());
            res.sounds.push("heal".to_string());
        }
        ItemKind::StrataTonic => {
            state.player.sp = (state.player.sp + 16).min(state.player.max_sp);
            state.toast = Some("Strata Tonic · +16 SP.".to_string());
            res.sounds.push("heal".to_string());
        }
        ItemKind::Tidestone => {
            // Refund since Tidestones are meant for battle gifts
            state.add_item(ItemKind::Tidestone, 1);
            state.toast = Some("For an encounter.".to_string());
            res.sounds.push("blip".to_string());
        }
    }
}

fn apply_tend(state: &mut GameState, index: usize, kind: TendKind, res: &mut StepResult) {
    if index >= state.party.len() {
        state.toast = Some("No companion in that slot.".to_string());
        res.sounds.push("cancel".to_string());
        return;
    }
    match kind {
        TendKind::Feed => {
            if !state.take_item(ItemKind::SaltBiscuit) {
                state.toast = Some("Need a Salt Biscuit to feed.".to_string());
                res.sounds.push("cancel".to_string());
                return;
            }
            let c = &mut state.party[index];
            let name = species_by_id(c.species_id).name;
            c.mood = Mood::Eager;
            c.hp = c.max_hp;
            let grew = c.gain_bond(15);
            let fed = format!("{name} · Eager, +15 Bond.");
            state.toast = Some(grew.map_or(fed.clone(), |g| format!("{fed} {g}")));
            res.sounds.push("trust".to_string());
        }
    }
}

fn apply_swap_party(
    state: &mut GameState,
    party_idx: usize,
    sanctuary_idx: usize,
    res: &mut StepResult,
) {
    if party_idx < state.party.len() && sanctuary_idx < state.sanctuary.len() {
        std::mem::swap(&mut state.party[party_idx], &mut state.sanctuary[sanctuary_idx]);
        let name = species_by_id(state.party[party_idx].species_id).name;
        state.toast = Some(format!("{name} steps in."));
        res.sounds.push("confirm".to_string());
    }
}

fn apply_lead(state: &mut GameState, index: usize, res: &mut StepResult) {
    if index == 0 || index >= state.party.len() {
        return;
    }
    let name = species_by_id(state.party[index].species_id).name;
    if state.party[index].hp == 0 {
        state.toast = Some(format!("{name} is worn out."));
        res.sounds.push("cancel".to_string());
        return;
    }
    state.party.swap(0, index);
    state.toast = Some(format!("{name} leads."));
    res.sounds.push("confirm".to_string());
}

pub fn abilities_list(state: &GameState) -> Vec<Ability> {
    state.player.abilities.iter().copied().collect()
}
