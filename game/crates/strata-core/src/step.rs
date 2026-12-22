use serde::{Deserialize, Serialize};

use crate::battle::{begin_battle, close_finished_battle, execute_battle_action, BattleAction};
use crate::dialogue::{
    apply_after_action, close_dialogue, make_dialogue, open_dialogue, resolve_choice, start_npc_dialogue,
};
use crate::graph;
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
    Cancel,
    OpenMenu,
    MenuTab(usize),
    Select(usize),
    BattleAction(BattleAction),
    TendCompanion { index: usize, kind: TendKind },
    SwapParty { party_idx: usize, sanctuary_idx: usize },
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
            state.mode = Mode::Overworld;
            state.toast = Some("Welcome to Tide Village. Visit the Roundel Shrine east of here.".to_string());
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
                state.mode = Mode::Overworld;
                state.toast = Some("Visit the Roundel Shrine in Tide Village to begin.".to_string());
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
            Command::Confirm => handle_interact(state, world, &mut res),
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
            Command::UseFieldItem(item) => {
                apply_field_item(state, item, &mut res);
            }
            _ => {}
        },
    }

    res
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
    if let Some(npc) = map.npc_at(nx, ny) {
        let npc_id = npc.id.clone();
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

    let tile = map.tile(nx, ny);
    // Special guard: Limen Travertine stops crossing east until threshold battle is resolved
    if state.player.map_id == "shallows" && !state.has_flag("threshold_crossed") && nx >= 28 {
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
        if let Some(req) = &portal.req_flag {
            if !state.has_flag(req) {
                let msg = match req.as_str() {
                    "excubitor_open" => "Excubitor Porphyry's stair waits for all four chimes.",
                    "mola_awake" => "A quiet tide holds this basin until Mola Strata wakes.",
                    _ => "This passage isn't open yet.",
                };
                state.toast = Some(msg.to_string());
                res.sounds.push("cancel".to_string());
                return;
            }
        }
        let target_map = portal.target_map.clone();
        let tx = portal.target_x;
        let ty = portal.target_y;
        state.player.map_id = target_map.clone();
        state.player.x = tx;
        state.player.y = ty;
        let dest = world.map(&target_map);
        state.toast = Some(format!("Entered {}", dest.name));
        res.sounds.push("door".to_string());
        res.events.push(format!("warp:{target_map}"));
        return;
    }

    state.player.x = nx;
    state.player.y = ny;
    state.step_counter += 1;
    res.sounds.push("step".to_string());

    if tile == TileKind::Shrine {
        state.heal_all();
        state.toast = Some("The basin hums softly. HP, SP, and party restored.".to_string());
        res.sounds.push("heal".to_string());
        return;
    }

    if let Some(hub) = graph::mark_at(state, nx, ny) {
        state.toast = Some(format!("{}. Interact to look closer.", hub.title));
    }

    // Wild encounters in wild tiles
    if tile == TileKind::Wild && map.wild_rate > 0 && !map.wild_pool.is_empty() {
        // Guarantee steady deterministic spacing (never two steps back-to-back)
        if state.step_counter >= 3 && state.rng.chance(map.wild_rate) {
            state.step_counter = 0;
            if let Some(&sp_id) = state.rng.pick(&map.wild_pool) {
                let level = match map.id.as_str() {
                    "shallows" => 1,
                    "grown" => 2,
                    "stone" | "loom_vault" => 3,
                    "deep" => 4,
                    "sky" => 5,
                    "quiet_rim" => 6,
                    _ => 1,
                };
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

fn handle_interact(state: &mut GameState, world: &World, res: &mut StepResult) {
    let map = world.map(&state.player.map_id);
    let (dx, dy) = state.player.facing.delta();
    let fx = state.player.x + dx;
    let fy = state.player.y + dy;

    // Standing on a decision mark
    if let Some(hub) = graph::mark_at(state, state.player.x, state.player.y) {
        open_mark(state, hub, res);
        return;
    }

    // Facing NPC
    if let Some(npc) = map.npc_at(fx, fy) {
        let npc_id = npc.id.clone();
        if let Some(s) = start_npc_dialogue(state, &npc_id) {
            res.sounds.push(s.to_string());
            res.events.push(format!("talk:{npc_id}"));
        }
        return;
    }

    // Standing next to any NPC (forgiving touch UX)
    for (ax, ay) in [(0, -1), (0, 1), (-1, 0), (1, 0)] {
        if let Some(npc) = map.npc_at(state.player.x + ax, state.player.y + ay) {
            let npc_id = npc.id.clone();
            if let Some(s) = start_npc_dialogue(state, &npc_id) {
                res.sounds.push(s.to_string());
                res.events.push(format!("talk:{npc_id}"));
            }
            return;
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
    if ft == TileKind::Shrine || st == TileKind::Shrine {
        state.heal_all();
        state.toast = Some("The shrine restores HP, SP, and party spirits.".to_string());
        res.sounds.push("heal".to_string());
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
        if portal
            .req_flag
            .as_deref()
            .map(|f| state.has_flag(f))
            .unwrap_or(true)
        {
            let target_map = portal.target_map.clone();
            let tx = portal.target_x;
            let ty = portal.target_y;
            state.player.map_id = target_map;
            state.player.x = tx;
            state.player.y = ty;
            res.sounds.push("door".to_string());
            return;
        }
    }

    res.sounds.push("blip".to_string());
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
            vec![&format!("Found {} x{}!", item.name(), qty)],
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
        begin_battle(state, sp_id, lvl, is_boss, Some(tag.to_string()), region);
        res.events.push(format!("boss_battle:{tag}"));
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

    match cmd {
        Command::BattleAction(action) => {
            if let Some(s) = execute_battle_action(state, action) {
                res.sounds.push(s.to_string());
            }
            if let Some(b) = &state.battle {
                if b.outcome != BattleOutcome::Ongoing {
                    res.events.push(format!("battle_end:{:?}", b.outcome));
                }
            }
        }
        Command::Confirm => {
            // Default quick confirm performs Fight
            if let Some(s) = execute_battle_action(state, BattleAction::Fight) {
                res.sounds.push(s.to_string());
            }
        }
        Command::Cancel => {
            if let Some(s) = execute_battle_action(state, BattleAction::Flee) {
                res.sounds.push(s.to_string());
            }
        }
        _ => {}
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
            state.toast = Some("Ate a Salt Biscuit (+22 HP).".to_string());
            res.sounds.push("heal".to_string());
        }
        ItemKind::PrismBiscuit => {
            state.player.hp = (state.player.hp + 48).min(state.player.max_hp);
            for c in &mut state.party {
                c.hp = c.max_hp;
                c.mood = Mood::Eager;
            }
            state.toast = Some("Shared a Prism Biscuit (+48 HP, party Eager).".to_string());
            res.sounds.push("heal".to_string());
        }
        ItemKind::StrataTonic => {
            state.player.sp = (state.player.sp + 16).min(state.player.max_sp);
            state.toast = Some("Drank a Strata Tonic (+16 SP).".to_string());
            res.sounds.push("heal".to_string());
        }
        ItemKind::Tidestone => {
            // Refund since Tidestones are meant for battle gifts
            state.add_item(ItemKind::Tidestone, 1);
            state.toast = Some("Offer Tidestones in battle to build Trust.".to_string());
            res.sounds.push("blip".to_string());
        }
    }
}

fn apply_tend(state: &mut GameState, index: usize, kind: TendKind, res: &mut StepResult) {
    let has_biscuit = if kind == TendKind::Feed {
        state.take_item(ItemKind::SaltBiscuit)
    } else {
        true
    };
    if !has_biscuit {
        state.toast = Some("Need a Salt Biscuit to feed.".to_string());
        res.sounds.push("cancel".to_string());
        return;
    }
    let Some(c) = state.party.get_mut(index) else {
        state.toast = Some("No companion in that slot.".to_string());
        res.sounds.push("cancel".to_string());
        return;
    };
    let name = species_by_id(c.species_id).name;
    match kind {
        TendKind::Feed => {
            c.mood = Mood::Eager;
            c.hp = c.max_hp;
            c.bond_xp += 15;
            state.toast = Some(format!("Fed {name}. Mood: Eager (+15 Bond)."));
            res.sounds.push("trust".to_string());
        }
        TendKind::Train => {
            c.bond_xp += 12;
            c.mood = if c.mood == Mood::Eager {
                Mood::Calm
            } else {
                Mood::Tired
            };
            state.toast = Some(format!("Practiced chords with {name} (+12 Bond)."));
            res.sounds.push("blip".to_string());
        }
        TendKind::Rest => {
            c.mood = Mood::Calm;
            c.hp = c.max_hp;
            state.toast = Some(format!("{name} takes a quiet rest."));
            res.sounds.push("heal".to_string());
        }
    }
    if c.bond_xp >= c.level * 25 {
        c.bond_xp -= c.level * 25;
        c.level += 1;
        c.max_hp += 4;
        c.hp = c.max_hp;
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
        state.toast = Some(format!("{name} joined your active party."));
        res.sounds.push("confirm".to_string());
    }
}

pub fn abilities_list(state: &GameState) -> Vec<Ability> {
    state.player.abilities.iter().copied().collect()
}
