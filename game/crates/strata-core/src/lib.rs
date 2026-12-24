pub mod battle;
pub mod dialogue;
pub mod distinctive;
pub mod doorstep;
pub mod folk;
pub mod graph;
pub mod pilot;
pub mod raising;
pub mod rng;
mod roads;
mod save;
pub mod species;
pub mod state;
pub mod step;
pub mod view;
pub mod world;

pub use battle::BattleAction;
pub use distinctive::{Distinctive, Force};
pub use species::{species_by_id, species_by_slug, ALL_SPECIES};
pub use state::{
    Ability, ActKind, BattleOutcome, Chime, Dir, GameState, ItemKind, KeyItem, Mode, Mood,
    StoryBeat, TendKind,
};
pub use step::{step_game, Command, StepResult};
pub use view::{build_view, render_ascii, GameView};
pub use world::{TileKind, World};

pub struct Game {
    pub state: GameState,
    pub world: &'static World,
}

impl Game {
    pub fn new(seed: u64) -> Self {
        let world = World::shared();
        let mut state = GameState::new(seed);
        graph::seed::plant(&mut state, world);
        Self { state, world }
    }

    /// A game already on the mainland, at the hour before there are any: the state of a save
    /// from before the Doorstep. The tests of everything after it begin here.
    pub fn ashore(seed: u64) -> Self {
        let mut g = Self::new(seed);
        g.state.mode = Mode::Overworld;
        g.state.toast = Some("Tide Village.".to_string());
        g
    }

    pub fn step(&mut self, cmd: Command) -> StepResult {
        step_game(&mut self.state, self.world, cmd)
    }

    pub fn view(&self) -> GameView {
        build_view(&self.state, self.world)
    }

    pub fn view_json(&self) -> String {
        serde_json::to_string(&self.view()).unwrap_or_else(|_| "{}".to_string())
    }

    pub fn render_ascii(&self) -> String {
        render_ascii(&self.state, self.world)
    }

    pub fn to_save_json(&self) -> String {
        serde_json::to_string(&self.state).unwrap_or_else(|_| "{}".to_string())
    }

    pub fn from_save_json(raw: &str) -> Result<Self, String> {
        let mut state: GameState =
            serde_json::from_str(raw).map_err(|e| format!("invalid save json: {e}"))?;
        let world = World::shared();
        // Old outdoor coordinates can now be open water or occupied.
        if state.run.map_revision < graph::seed::MAP_REVISION {
            let p = &mut state.player;
            if let Some(map) = world.maps.get(&p.map_id) {
                if !map.interior && (0..map.width).contains(&p.x) && (0..map.height).contains(&p.y) {
                    p.x = map.spawn_x;
                    p.y = map.spawn_y;
                }
            }
        }
        save::validate(&state, world)?;
        // Saves from before the graph existed get this run's marks on load.
        graph::seed::plant(&mut state, world);
        for c in state.party.iter_mut().chain(&mut state.sanctuary) {
            if c.lessons_taken() > 0 {
                c.roads.insert(species_by_id(c.species_id).distinctive);
            }
            c.refit();
        }
        // Honour completed lessons in old saves, never an unanswered gate offer.
        if state.dialogue.as_ref().is_some_and(|d| d.id == "field_lesson") {
            dialogue::close_dialogue(&mut state);
        }
        roads::recall(&mut state);
        // An older journey is not told now of an act it has long been in.
        if state.run.act_told == 0 {
            state.run.act_told = state.current_beat.act_number();
        }
        Ok(Self { state, world })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeSet;
    use std::path::PathBuf;

    #[test]
    fn rng_determinism() {
        let mut a = rng::Rng::new(12345);
        let mut b = rng::Rng::new(12345);
        let seq_a: Vec<u64> = (0..20).map(|_| a.next_u64()).collect();
        let seq_b: Vec<u64> = (0..20).map(|_| b.next_u64()).collect();
        assert_eq!(seq_a, seq_b);

        let mut c = rng::Rng::new(999);
        let seq_c: Vec<u64> = (0..20).map(|_| c.next_u64()).collect();
        assert_ne!(seq_a, seq_c);
    }

    #[test]
    fn all_64_species_valid_and_svgs_exist() {
        assert_eq!(ALL_SPECIES.len(), 64);
        let mut slugs = BTreeSet::new();
        let mut ids = BTreeSet::new();
        let repo_root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("..")
            .join("..");
        for sp in ALL_SPECIES {
            assert!(slugs.insert(sp.slug), "duplicate slug: {}", sp.slug);
            assert!(ids.insert(sp.id), "duplicate id: {}", sp.id);
            let svg_path = repo_root.join(sp.svg_file);
            assert!(
                svg_path.exists(),
                "missing svg for {}: {}",
                sp.slug,
                svg_path.display()
            );
        }
        assert_eq!(ids.len(), 64);
    }

    #[test]
    fn all_maps_parse_and_portals_valid() {
        let world = World::load();
        assert_eq!(world.maps.len(), 12);
        let dummy_player = {
            let mut p = state::Player::new();
            p.abilities.insert(Ability::VineStep);
            p.abilities.insert(Ability::ResonantTap);
            p.abilities.insert(Ability::LanternLure);
            p.abilities.insert(Ability::AetherStep);
            p.key_items.insert(KeyItem::HematiteKey);
            p
        };
        for (id, map) in &world.maps {
            assert!(
                map.tile(map.spawn_x, map.spawn_y).is_walkable(&dummy_player),
                "spawn not walkable in {id}: ({},{})",
                map.spawn_x,
                map.spawn_y
            );
            for p in &map.portals {
                let target = world
                    .maps
                    .get(&p.target_map)
                    .unwrap_or_else(|| panic!("missing target map {} from {id}", p.target_map));
                let tile = target.tile(p.target_x, p.target_y);
                assert!(
                    tile.is_walkable(&dummy_player),
                    "portal in {id} ({},{}) -> {} ({},{}) lands on non-walkable {:?}",
                    p.x,
                    p.y,
                    p.target_map,
                    p.target_x,
                    p.target_y,
                    tile
                );
                assert!(
                    target.npc_at(p.target_x, p.target_y).is_none(),
                    "portal in {id} lands on NPC in {}",
                    p.target_map
                );
                assert!(
                    target.portal_at(p.target_x, p.target_y).is_none(),
                    "portal in {id} lands on another portal in {}",
                    p.target_map
                );
            }
        }
    }

    #[test]
    fn all_64_species_appear_in_world() {
        let world = World::load();
        let mut present = BTreeSet::new();
        for map in world.maps.values() {
            for &id in &map.wild_pool {
                present.insert(id);
            }
            for npc in &map.npcs {
                present.insert(npc.species_id);
            }
        }
        let missing: Vec<&str> = ALL_SPECIES
            .iter()
            .filter(|s| !present.contains(&s.id))
            .map(|s| s.slug)
            .collect();
        assert!(
            missing.is_empty(),
            "species not placed in any map wild_pool or npc: {:?}",
            missing
        );
    }

    #[test]
    fn movement_and_collision() {
        let mut g = Game::ashore(7);
        assert_eq!(g.state.mode, Mode::Overworld);
        let x0 = g.state.player.x;
        g.step(Command::Move(Dir::Right));
        assert_eq!(g.state.player.x, x0 + 1);

        // Move straight up into water/wall/tree should eventually stop
        g.state.player.map_id = "cottage".to_string();
        g.state.player.x = 5;
        g.state.player.y = 3;
        g.step(Command::Move(Dir::Up));
        g.step(Command::Move(Dir::Up));
        assert_eq!(g.state.player.y, 1);
        g.step(Command::Move(Dir::Up));
        assert_eq!(g.state.player.y, 1);

        // Bramble blocked without VineStep, passable with it
        assert!(!TileKind::Bramble.is_walkable(&g.state.player));
        g.state.player.abilities.insert(Ability::VineStep);
        assert!(TileKind::Bramble.is_walkable(&g.state.player));
    }

    #[test]
    fn encounter_determinism() {
        let run = |seed| {
            let mut g = Game::ashore(seed);
            g.state.player.x = 14;
            g.state.player.y = 8;
            for i in 0..40 {
                let dir = if i % 2 == 0 { Dir::Right } else { Dir::Left };
                g.step(Command::Move(dir));
                if g.state.mode == Mode::Battle {
                    return (i, g.state.battle.as_ref().unwrap().enemy_id);
                }
            }
            panic!("expected encounter");
        };
        assert_eq!(run(42), run(42));
    }

    #[test]
    fn battle_fight_and_level_up() {
        let mut g = Game::ashore(10);
        battle::begin_battle(&mut g.state, 4, 1, false, None, "Shallows".to_string());
        for _ in 0..20 {
            if g.state.battle.as_ref().unwrap().outcome != BattleOutcome::Ongoing {
                break;
            }
            g.step(Command::BattleAction(BattleAction::Fight));
        }
        assert_eq!(
            g.state.battle.as_ref().unwrap().outcome,
            BattleOutcome::WonFight
        );
        assert_eq!(g.state.battles_won_fight, 1);
        assert!(g.state.player.xp >= 24);
        assert!(g.state.player.level >= 1);
        g.step(Command::Confirm);
        assert_eq!(g.state.mode, Mode::Overworld);
    }

    #[test]
    fn taming_and_monster_rancher_care() {
        let mut g = Game::ashore(11);
        let target = species_by_slug("saturnia-shale").unwrap();
        battle::begin_battle(&mut g.state, target.id, 1, false, None, "Shallows".to_string());

        // Inspect reveals temperament & preferred acts
        g.step(Command::BattleAction(BattleAction::Act(ActKind::Inspect)));
        assert!(g.state.battle.as_ref().unwrap().inspected);

        // Two preferred acts reach >= 100 trust
        g.step(Command::BattleAction(BattleAction::Act(
            target.preferred_acts[0],
        )));
        g.step(Command::BattleAction(BattleAction::Act(
            target.preferred_acts[1],
        )));
        assert_eq!(g.state.battle.as_ref().unwrap().trust, 100);

        g.step(Command::BattleAction(BattleAction::Befriend));
        assert_eq!(
            g.state.battle.as_ref().unwrap().outcome,
            BattleOutcome::WonBefriend
        );
        assert_eq!(g.state.party.len(), 1);
        assert_eq!(g.state.party[0].species_id, target.id);
        g.step(Command::Confirm);

        // Monster Rancher tend care + rest at a shrine
        g.step(Command::TendCompanion {
            index: 0,
            kind: TendKind::Feed,
        });
        assert_eq!(g.state.party[0].mood, Mood::Eager);
        g.state.party[0].mood = Mood::Tired;
        g.state.party[0].hp = 1;
        raising::rest(&mut g.state);
        assert_eq!(g.state.party[0].mood, Mood::Calm);
        assert_eq!(g.state.party[0].hp, g.state.party[0].max_hp);
    }

    #[test]
    fn save_load_roundtrip() {
        let mut g = Game::ashore(777);
        g.step(Command::Move(Dir::Right));
        g.step(Command::Move(Dir::Right));
        g.state.add_item(ItemKind::PrismBiscuit, 3);
        let saved = g.to_save_json();
        let mut loaded = Game::from_save_json(&saved).expect("load save");
        assert_eq!(g.view_json(), loaded.view_json());
        assert_eq!(g.state.rng.next_u64(), loaded.state.rng.next_u64());
    }

    /// The browser's view keeps the Bestiary's JSON between steps. It must say what a fresh
    /// one says, on a run and when another game takes its place.
    #[test]
    fn the_kept_view_is_the_fresh_view() {
        let mut writer = view::ViewWriter::default();
        let mut same = |g: &Game| assert_eq!(writer.json(&g.state, &g.world), g.view_json());
        let mut pilot = pilot::Pilot::new(7, pilot::Profile::Befriend);
        pilot.run().unwrap();
        let mut g = Game::new(7);
        same(&g);
        for cmd in pilot.trace.clone() {
            g.step(cmd);
            same(&g);
        }
        // From the end of one journey to the start of another, and back by its save.
        let save = g.to_save_json();
        same(&Game::new(8));
        same(&Game::from_save_json(&save).unwrap());
        // Text in a save cannot pass for any kept section's place.
        g.state.party[0].met_in = "\"bestiary\":\"\u{7f}\"".to_string();
        g.state.toast = Some("\"tiles\":\"\u{7f}\",\"entities\":\"\u{7f}\"".to_string());
        g.state.flags.insert("\u{7f}".to_string());
        same(&g);
        // Nor does a single change to any kept section go unseen.
        for id in [0, 1, 63, 64] {
            g.state.bestiary.entry(id).or_default().defeated ^= true;
            same(&g);
        }
        g.state.player.pebbles += 1;
        same(&g);
        g.state.add_item(ItemKind::Tidestone, 1);
        same(&g);
        g.state.party[0].hp = (g.state.party[0].hp - 1).max(1);
        same(&g);
        if let Some(c) = g.state.sanctuary.first_mut() {
            c.mood = Mood::Eager;
            same(&g);
        }
        if let Some(d) = g.state.run.decisions.first_mut() {
            d.unpicked ^= true;
            same(&g);
        }
        g.state.run.marks.pop();
        same(&g);
        g.state.run.closed.insert("baiulus_strap".to_string());
        same(&g);
        g.state.run.echo = Some("The Chord Held".to_string());
        same(&g);
        g.state.current_beat = StoryBeat::OrdinaryWorld;
        same(&g);
    }
}
