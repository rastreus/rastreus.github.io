//! Headless players. Each profile walks the real maps, one command at a time,
//! from the title to an ending. Used by the CLI and the tests; nothing in the
//! game calls it, so it is stripped from the WASM build.

use std::collections::{BTreeMap, BTreeSet, VecDeque};

use crate::battle::BattleAction;
use crate::dialogue::preview_npc_dialogue;
use crate::folk;
use crate::graph::{self, Anchor, Choice, Effect, Hub, Lean, Target, KEEP};
use crate::rng::Rng;
use crate::distinctive::{Distinctive, Force};
use crate::raising;
use crate::species::species_by_id;
use crate::state::{BattleOutcome, Companion, Dir, ItemKind, Mode};
use crate::world::{TileKind, Visited};
use crate::step::Command;
use crate::Game;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Profile {
    /// Befriends everything and listens first.
    Befriend,
    /// Settles things by force where it can.
    Fight,
    /// Takes whatever looks like a good deal.
    Opportunist,
    /// Leaves things be.
    Quiet,
    /// Sits down wherever sitting is offered.
    Idler,
    /// Presses anything, for fuzzing.
    Random,
}

impl Profile {
    pub const ALL: [Profile; 6] = [
        Profile::Befriend,
        Profile::Fight,
        Profile::Opportunist,
        Profile::Quiet,
        Profile::Idler,
        Profile::Random,
    ];

    pub fn key(self) -> &'static str {
        match self {
            Profile::Befriend => "befriend",
            Profile::Fight => "fight",
            Profile::Opportunist => "opportunist",
            Profile::Quiet => "quiet",
            Profile::Idler => "idler",
            Profile::Random => "random",
        }
    }

    pub fn from_key(s: &str) -> Option<Self> {
        Profile::ALL.into_iter().find(|p| p.key() == s)
    }

    fn weight(self, lean: Lean) -> i32 {
        let favourite = match self {
            Profile::Befriend => Lean::Listen,
            Profile::Fight => Lean::Strike,
            Profile::Opportunist => Lean::Bargain,
            Profile::Quiet => Lean::Hush,
            Profile::Idler => Lean::Rest,
            Profile::Random => return 0,
        };
        if lean == favourite {
            6
        } else {
            -1
        }
    }
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct Report {
    pub profile: String,
    pub seed: u64,
    pub turns: u64,
    pub ending: String,
    pub title: String,
    pub beats: usize,
    pub level: u32,
    pub decisions: usize,
    pub befriended: u32,
    pub fought: u32,
    pub left_free: usize,
    pub defeats: u32,
    /// Battles come through with a quarter of HP or less, and the least that was left.
    pub close_calls: u32,
    pub lowest: i32,
    /// Lessons given, and companions worn out in battle.
    pub lessons: u32,
    pub worn_out: u32,
    pub tallies: BTreeMap<String, u32>,
}

#[derive(Default)]
struct BfsScratch {
    seen: Vec<u32>,
    gen: u32,
    parent: Vec<u16>,
    via: Vec<Dir>,
    queue: Vec<u16>,
}

pub struct Pilot {
    pub game: Game,
    pub profile: Profile,
    pub trace: Vec<Command>,
    pub nodes_seen: BTreeSet<String>,
    dice: Rng,
    heard: BTreeSet<String>,
    skipped: BTreeSet<String>,
    defeats: u32,
    close_calls: u32,
    lowest: i32,
    worn_out: u32,
    /// Heeds the chart, rests before a guardian, and eats when hurt. Without it a
    /// pilot walks in with whoever happens to be in front, and rests only for the roads.
    pub heeds: bool,
    limit: usize,
    bfs: BfsScratch,
}

type Res<T> = Result<T, String>;

const PASTURES: [&str; 4] = ["grown", "stone", "deep", "sky"];

impl Pilot {
    pub fn new(seed: u64, profile: Profile) -> Self {
        Self {
            game: Game::new(seed),
            profile,
            trace: Vec::new(),
            nodes_seen: BTreeSet::new(),
            dice: Rng::new(seed ^ 0x57A7_A000 ^ profile as u64),
            heard: BTreeSet::new(),
            skipped: BTreeSet::new(),
            defeats: 0,
            close_calls: 0,
            lowest: i32::MAX,
            worn_out: 0,
            heeds: false,
            limit: 12_000,
            bfs: BfsScratch::default(),
        }
    }

    pub fn heeding(mut self) -> Self {
        self.heeds = true;
        self
    }

    fn step(&mut self, cmd: Command) -> Res<()> {
        if self.trace.len() >= self.limit {
            return Err(self.stuck("ran out of patience"));
        }
        self.trace.push(cmd.clone());
        self.game.step(cmd);
        if let Some((h, n)) = &self.game.state.run.active {
            self.nodes_seen.insert(format!("{h}/{n}"));
        }
        Ok(())
    }

    fn stuck(&self, why: &str) -> String {
        let s = &self.game.state;
        format!(
            "{why}: {} seed {} at {} ({},{}) mode {:?} beat {} active {:?}",
            self.profile.key(),
            s.seed,
            s.player.map_id,
            s.player.x,
            s.player.y,
            s.mode,
            s.current_beat.label(),
            s.run.active
        )
    }

    /// Plays one whole run.
    pub fn run(&mut self) -> Res<Report> {
        let seed = self.game.state.seed;
        self.step(Command::NewRun { seed, echo: None })?;
        self.carry_on()
    }

    /// Plays on to an ending from wherever the game stands, as after opening a save.
    pub fn carry_on(&mut self) -> Res<Report> {
        self.settle()?;
        if self.game.state.mode == Mode::Victory {
            return self.report();
        }
        self.doorstep()?;
        self.story("called_to_adventure", "shallows", "roundel_shrine")?;
        self.story("refusal_seen", "cottage", "cottage_bed")?;
        self.explore()?;
        self.story("mentor_met", "cairn_study", "nautilus_mentor")?;
        self.explore()?;
        self.visit("shallows")?;
        self.story("threshold_crossed", "shallows", "limen_npc")?;

        let mut order = PASTURES;
        for i in (1..order.len()).rev() {
            order.swap(i, self.dice.range(0, i as u32) as usize);
        }
        for map in order {
            self.visit(map)?;
            let (flag, npc) = match map {
                "grown" => ("chime_growth", "radix_boss"),
                "stone" => ("chime_stone", "chorus_boss"),
                "deep" => ("chime_deep", "cetus_boss"),
                _ => ("chime_sky", "custos_boss"),
            };
            self.story(flag, map, npc)?;
            self.explore()?;
        }
        // Two slower laps, for whatever the first lap set in motion.
        if self.profile != Profile::Random || self.dice.chance(60) {
            for map in ["shallows", "grown", "stone", "deep", "sky"].repeat(2) {
                self.visit(map)?;
            }
        }
        // The free laps may have carried the parcel part or all of the way.
        for (flag, map, npc) in [
            ("spore_taken", "conservatory", "spore_pickup"),
            ("trade_1_done", "shallows", "corvus_npc"),
            ("trade_2_done", "grown", "agaricus_npc"),
            ("trade_3_done", "loom_vault", "textrix_npc"),
            ("trade_4_done", "deep", "portitor_deep"),
            ("trading_complete", "sky", "claviger_npc"),
        ] {
            self.story(flag, map, npc)?;
        }
        self.story("excubitor_open", "sky", "excubitor_npc")?;
        self.visit("quiet_rim")?;
        self.story("ordeal_won", "quiet_rim", "reticulum_boss")?;
        self.story("road_back_cleared", "quiet_rim", "cervus_npc")?;
        self.explore()?;
        self.story("mola_awake", "quiet_rim", "mola_crown")?;
        self.explore()?;
        self.story("elixir_returned", "shallows", "roundel_shrine")?;
        self.report()
    }

    /// Across the island, if that is where the run is.
    pub fn doorstep(&mut self) -> Res<()> {
        if self.game.state.player.map_id == "doorstep" {
            self.story("door_met", "doorstep", "door_lophius")?;
            self.story("door_fern", "doorstep", "door_fern")?;
            self.story("door_note", "doorstep", "door_furca")?;
            self.travel("doorstep_pier")?;
        }
        if folk::on_doorstep(&self.game.state) {
            self.story("door_journal", "doorstep_pier", "door_portitor")?;
            self.travel("shallows")?;
            self.settle()?;
        }
        Ok(())
    }

    pub fn report(&self) -> Res<Report> {
        let s = &self.game.state;
        let e = s
            .run
            .ending
            .as_deref()
            .and_then(|id| graph::graph().ending(id))
            .ok_or_else(|| self.stuck("no ending"))?;
        if s.mode != Mode::Victory {
            return Err(self.stuck("not at the ending screen"));
        }
        Ok(Report {
            profile: self.profile.key().to_string(),
            seed: s.seed,
            turns: s.turn,
            ending: e.id.clone(),
            title: e.title.clone(),
            beats: s.visited_beats.len(),
            level: s.player.level,
            decisions: graph::journal(s).len(),
            befriended: s.battles_won_befriend,
            fought: s.battles_won_fight,
            left_free: s.run.kith.len(),
            defeats: self.defeats,
            close_calls: self.close_calls,
            lowest: self.lowest,
            lessons: s.party.iter().chain(&s.sanctuary).map(Companion::lessons_taken).sum(),
            worn_out: self.worn_out,
            tallies: s.run.tallies.clone(),
        })
    }

    /// Goes to a story character until the story has moved.
    fn story(&mut self, flag: &str, map: &str, npc: &str) -> Res<()> {
        for _ in 0..40 {
            if self.game.state.has_flag(flag) {
                return Ok(());
            }
            self.travel(map)?;
            if self.heeds {
                self.rest()?;
            }
            self.talk(npc)?;
        }
        Err(self.stuck(&format!("story never reached {flag}")))
    }

    fn visit(&mut self, map: &str) -> Res<()> {
        self.travel(map)?;
        self.explore()?;
        let inside = match map {
            "shallows" => vec!["cottage", "cairn_study"],
            "grown" => vec!["conservatory"],
            "stone" => vec!["loom_vault"],
            _ => vec![],
        };
        for room in inside {
            self.travel(room)?;
            self.explore()?;
        }
        self.travel(map)
    }

    /// Everything on this map worth walking to: caches, marks, and people with
    /// something new to say.
    fn explore(&mut self) -> Res<()> {
        for _ in 0..80 {
            let Some((name, x, y, on)) = self.next_errand() else {
                return Ok(());
            };
            let map = self.game.state.player.map_id.clone();
            let arrived = self.walk(x, y, !on)?;
            if self.game.state.player.map_id != map {
                self.travel(&map)?;
                continue;
            }
            if !arrived {
                self.skipped.insert(name);
                continue;
            }
            if on {
                self.step(Command::Confirm)?;
                // Marks left undecided are not tried again.
                self.skipped.insert(name);
            } else {
                self.face(x, y)?;
            }
            self.settle()?;
        }
        Err(self.stuck("never finished exploring"))
    }

    fn next_errand(&mut self) -> Option<(String, i32, i32, bool)> {
        let s = &self.game.state;
        let map = self.game.world.map(&s.player.map_id);
        for c in &map.chests {
            if !s.has_flag(&c.id) && !self.skipped.contains(&c.id) {
                return Some((c.id.clone(), c.x, c.y, false));
            }
        }
        for (hub, x, y) in graph::open_marks(s) {
            if !self.skipped.contains(&hub.id) {
                if self.profile == Profile::Random && self.dice.chance(25) {
                    self.skipped.insert(hub.id.clone());
                    continue;
                }
                return Some((hub.id.clone(), x, y, true));
            }
        }
        for n in folk::people(s, map) {
            let Some((d, _)) = preview_npc_dialogue(s, n.id) else { continue };
            let story_fight = d
                .after_action
                .as_deref()
                .is_some_and(|a| a.ends_with("_battle") && a != "start_libra_battle");
            let topic = format!("{}:{}:{}", n.id, d.id, d.choices.len() > 1);
            if story_fight || d.id == "roundel_return" || d.id.ends_with("_again") || self.heard.contains(&topic) {
                continue;
            }
            self.heard.insert(topic.clone());
            return Some((topic, n.x, n.y, false));
        }
        None
    }

    fn talk(&mut self, npc: &str) -> Res<()> {
        let s = &self.game.state;
        let at = folk::people(s, self.game.world.map(&s.player.map_id))
            .find(|n| n.id == npc)
            .map(|n| (n.x, n.y))
            .ok_or_else(|| self.stuck(&format!("no {npc} here")))?;
        if self.walk(at.0, at.1, true)? {
            self.face(at.0, at.1)?;
            self.settle()?;
        }
        Ok(())
    }

    fn face(&mut self, x: i32, y: i32) -> Res<()> {
        let p = &self.game.state.player;
        let dir = match (x - p.x, y - p.y) {
            (1, 0) => Dir::Right,
            (-1, 0) => Dir::Left,
            (0, 1) => Dir::Down,
            _ => Dir::Up,
        };
        self.step(Command::Move(dir))
    }

    /// Finishes whatever conversation or battle is going on.
    fn settle(&mut self) -> Res<()> {
        loop {
            match self.game.state.mode {
                Mode::Dialogue => self.converse()?,
                Mode::Battle => self.fight()?,
                // Opened for the player, once, on the Doorstep.
                Mode::Menu => self.step(Command::Cancel)?,
                _ => return Ok(()),
            }
        }
    }

    fn travel(&mut self, target: &str) -> Res<()> {
        for _ in 0..60 {
            let here = self.game.state.player.map_id.clone();
            if here == target {
                return Ok(());
            }
            let (x, y) = self
                .route(&here, target)
                .ok_or_else(|| self.stuck(&format!("no way to {target}")))?;
            self.walk(x, y, false)?;
        }
        Err(self.stuck(&format!("never arrived at {target}")))
    }

    /// The first doorway on the shortest way from one map to another.
    fn route(&self, from: &str, to: &str) -> Option<(i32, i32)> {
        let s = &self.game.state;
        let mut q = VecDeque::from([(from.to_string(), None)]);
        let mut seen = BTreeSet::from([from.to_string()]);
        while let Some((m, first)) = q.pop_front() {
            if m == to {
                return first;
            }
            for p in &self.game.world.map(&m).portals {
                let open = p.req_flag.as_deref().is_none_or(|f| s.has_flag(f));
                if open && seen.insert(p.target_map.clone()) {
                    q.push_back((p.target_map.clone(), first.or(Some((p.x, p.y)))));
                }
            }
        }
        None
    }

    /// Walks to a tile (or beside it). False if it cannot be reached, or if
    /// something carried the player to another map on the way.
    fn walk(&mut self, x: i32, y: i32, beside: bool) -> Res<bool> {
        let map = self.game.state.player.map_id.clone();
        let mut steps: Vec<Dir> = Vec::new();
        let mut prep_steps: Vec<Dir> = Vec::new();
        let mut prep_goal: Option<TileKind> = None;
        loop {
            let p = &self.game.state.player;
            if p.map_id != map {
                return Ok(false);
            }
            let there = if beside {
                (p.x - x).abs() + (p.y - y).abs() == 1
            } else {
                (p.x, p.y) == (x, y)
            };
            if there {
                return Ok(true);
            }
            if !beside {
                match prepare_action(&self.game, x, y) {
                    Prep::Ready => {
                        prep_steps.clear();
                        prep_goal = None;
                    }
                    Prep::Cmd(cmd) => {
                        steps.clear();
                        prep_steps.clear();
                        prep_goal = None;
                        self.step(cmd)?;
                        if self.game.state.mode == Mode::Battle {
                            self.fight()?;
                        }
                        continue;
                    }
                    Prep::Walk(goal) => {
                        steps.clear();
                        if prep_goal != Some(goal) || prep_steps.is_empty() {
                            let m = self.game.world.map(&self.game.state.player.map_id);
                            prep_steps = find_path_with(&mut self.bfs, &self.game, |u, v, door| {
                                !door && m.tile(u, v) == goal
                            })
                            .expect("reachable wild ground and basin before the crossing");
                            prep_goal = Some(goal);
                        }
                        let dir = prep_steps.pop().expect("non-empty prep path");
                        let (dx, dy) = dir.delta();
                        let expect =
                            (self.game.state.player.x + dx, self.game.state.player.y + dy);
                        self.step(Command::Move(dir))?;
                        if self.game.state.mode != Mode::Overworld
                            || (self.game.state.player.x, self.game.state.player.y) != expect
                        {
                            prep_steps.clear();
                        }
                        if self.game.state.mode == Mode::Battle {
                            self.fight()?;
                        }
                        continue;
                    }
                }
            }
            if steps.is_empty() {
                let Some(path) = find_path_with(&mut self.bfs, &self.game, |u, v, door| {
                    if beside {
                        !door && (u - x).abs() + (v - y).abs() == 1
                    } else {
                        (u, v) == (x, y)
                    }
                }) else {
                    return Ok(false);
                };
                steps = path;
            }
            let dir = steps.pop().expect("non-empty planned path");
            let (dx, dy) = dir.delta();
            let expect = (self.game.state.player.x + dx, self.game.state.player.y + dy);
            self.step(Command::Move(dir))?;
            if self.game.state.mode != Mode::Overworld
                || (self.game.state.player.x, self.game.state.player.y) != expect
            {
                steps.clear();
            }
            self.settle()?;
        }
    }

    fn converse(&mut self) -> Res<()> {
        while self.game.state.mode == Mode::Dialogue {
            let Some(d) = self.game.state.dialogue.clone() else {
                return Err(self.stuck("dialogue mode without a dialogue"));
            };
            let last = d.line_idx + 1 >= d.lines.len();
            if !last || d.choices.is_empty() {
                self.step(Command::Confirm)?;
                continue;
            }
            let pick = if self.profile == Profile::Random {
                self.dice.range(0, d.choices.len() as u32 - 1) as usize
            } else if matches!(d.id.as_str(), "road" | "cottage_desk") {
                0
            } else {
                let ids: Vec<&str> = d.choices.iter().map(|c| c.next_id.as_str()).collect();
                self.best(&ids)
            };
            self.step(Command::Select(pick))?;
        }
        Ok(())
    }

    fn best(&self, ids: &[&str]) -> usize {
        let Some((hub, node)) = graph::active_node(&self.game.state) else {
            return 0;
        };
        let score = |id: &str| -> i32 {
            if id == KEEP {
                // Meeting a guardian plainly is worth a point to those two.
                return match self.profile {
                    Profile::Befriend | Profile::Fight => 5,
                    _ => -1,
                };
            }
            id.strip_prefix("graph:")
                .and_then(|n| n.parse::<usize>().ok())
                .and_then(|n| node.choices.get(n))
                .map_or(0, |c| self.worth(hub, c, 4))
        };
        let mut top = (i32::MIN, 0);
        for (i, id) in ids.iter().enumerate() {
            let s = score(id);
            if s > top.0 {
                top = (s, i);
            }
        }
        top.1
    }

    fn worth(&self, hub: &Hub, c: &Choice, depth: u32) -> i32 {
        let own: i32 = c
            .effects
            .iter()
            .map(|e| match e {
                Effect::Tally(l, n) => self.profile.weight(*l) * *n as i32,
                Effect::Join(_) | Effect::JoinFoe if self.profile == Profile::Befriend => 4,
                Effect::Kith if self.profile == Profile::Quiet => 2,
                Effect::Fight(_) if self.profile == Profile::Fight => 6,
                Effect::Item(_, n) if self.profile == Profile::Opportunist => *n,
                _ => 0,
            })
            .sum();
        if depth == 0 {
            return own;
        }
        // Guess the best that can follow; the player cannot see rolls either.
        let ahead = c
            .target
            .nodes()
            .iter()
            .filter_map(|n| hub.node(n))
            .map(|n| {
                n.choices
                    .iter()
                    .filter(|c| graph::holds(&self.game.state, &c.cond))
                    .map(|c| self.worth(hub, c, depth - 1))
                    .max()
                    .unwrap_or(0)
            })
            .max()
            .unwrap_or(0);
        own + ahead - matches!(c.target, Target::Leave) as i32
    }

    fn fight(&mut self) -> Res<()> {
        let mut rounds = 0;
        while self.game.state.mode == Mode::Battle {
            rounds += 1;
            let s = &self.game.state;
            let Some(b) = &s.battle else {
                return Err(self.stuck("battle mode without a battle"));
            };
            if b.outcome != BattleOutcome::Ongoing {
                if b.outcome == BattleOutcome::Defeated {
                    self.defeats += 1;
                }
                let (hp, max) = (s.player.hp, s.player.max_hp);
                self.lowest = self.lowest.min(hp);
                self.close_calls += (hp > 0 && hp * 4 <= max) as u32;
                self.step(Command::Confirm)?;
                return if self.heeds { self.mend() } else { Ok(()) };
            }
            let standing = s.party.iter().filter(|c| c.hp > 0).count();
            let action = self.battle_action(rounds);
            self.step(Command::BattleAction(action))?;
            let left = self.game.state.party.iter().filter(|c| c.hp > 0).count();
            self.worn_out += standing.saturating_sub(left) as u32;
            if self.game.state.mode == Mode::Dialogue {
                self.converse()?;
            }
        }
        Ok(())
    }

    /// Somebody in the party who would do better against this than whoever leads.
    fn better_lead(&self, them: Distinctive) -> Option<usize> {
        let party = &self.game.state.party;
        let worth = |c: &Companion| {
            let ours = species_by_id(c.species_id).distinctive;
            let felt = |f: Force| f.quarters();
            // Nobody nearly worn out is asked to stand in front.
            felt(ours.against(them)) - felt(them.against(ours)) - 9 * (c.hp * 3 < c.max_hp) as i32
        };
        let now = party.first().map(worth)?;
        let best = (1..party.len()).filter(|&i| party[i].hp > 0).max_by_key(|&i| worth(&party[i]))?;
        (worth(&party[best]) >= now + 3).then_some(best)
    }

    /// Lies down at the nearest shrine on this map, if there is a need and a way.
    fn rest(&mut self) -> Res<()> {
        let s = &self.game.state;
        let hurt = s.player.hp * 5 < s.player.max_hp * 4 || s.party.iter().any(|c| c.hp * 2 < c.max_hp);
        let owed = s.lesson_due && s.party.iter().any(|c| c.lessons_taken() < raising::LESSONS);
        let map = self.game.world.map(&s.player.map_id);
        let (px, py) = (s.player.x, s.player.y);
        let basin = (0..map.height)
            .flat_map(|y| (0..map.width).map(move |x| (x, y)))
            .filter(|&(x, y)| map.tile(x, y) == TileKind::Shrine)
            .min_by_key(|(x, y)| (x - px).abs() + (y - py).abs());
        let Some((x, y)) = basin else { return Ok(()) };
        if (hurt || owed) && self.walk(x, y, false)? {
            self.step(Command::Confirm)?;
            self.settle()?;
        }
        Ok(())
    }

    /// Eats, after a battle that went badly.
    fn mend(&mut self) -> Res<()> {
        while self.game.state.mode == Mode::Overworld {
            let s = &self.game.state;
            if s.player.hp * 2 > s.player.max_hp || s.item_count(ItemKind::SaltBiscuit) == 0 {
                break;
            }
            self.step(Command::UseFieldItem(ItemKind::SaltBiscuit))?;
        }
        Ok(())
    }

    fn battle_action(&mut self, rounds: u32) -> BattleAction {
        let s = &self.game.state;
        let b = s.battle.as_ref().expect("checked by the caller");
        let kind = |s: &crate::GameState| {
            let sp = species_by_id(b.enemy_id);
            if b.trust >= b.trust_needed() {
                BattleAction::Befriend
            } else if b.is_boss && s.item_count(ItemKind::Tidestone) > 1 && !b.tidestone_used {
                BattleAction::Item(ItemKind::Tidestone)
            } else {
                BattleAction::Act(sp.preferred_acts[(rounds % 2) as usize])
            }
        };
        if self.profile == Profile::Random && rounds < 30 {
            let gentle = kind(s);
            return match self.dice.range(0, 9) {
                0..=2 => BattleAction::Fight,
                3 | 4 => BattleAction::Speak,
                5 => BattleAction::Skill,
                6 => BattleAction::Item(ItemKind::ALL[self.dice.range(0, 3) as usize]),
                7 => BattleAction::Flee,
                _ => gentle,
            };
        }
        if self.heeds && rounds == 1 {
            if let Some(i) = self.better_lead(species_by_id(b.enemy_id).distinctive) {
                return BattleAction::SwapCompanion(i);
            }
        }
        if s.player.hp < 18.max(s.player.max_hp / 3) {
            for i in [ItemKind::PrismBiscuit, ItemKind::SaltBiscuit] {
                if s.item_count(i) > 0 {
                    return BattleAction::Item(i);
                }
            }
        }
        match self.profile {
            Profile::Fight => BattleAction::Fight,
            Profile::Befriend => kind(s),
            _ if graph::can_speak(s) => BattleAction::Speak,
            _ => kind(s),
        }
    }
}

/// The hub's kind, for reporting.
pub fn anchor_name(hub: &Hub) -> &'static str {
    match hub.anchor {
        Anchor::Mark { .. } => "mark",
        Anchor::Graft { .. } => "graft",
        Anchor::Creature(_) => "creature",
    }
}

enum Prep {
    Ready,
    Cmd(Command),
    Walk(TileKind),
}

fn prepare_action(g: &Game, x: i32, y: i32) -> Prep {
    let s = &g.state;
    let map = g.world.map(&s.player.map_id);
    let Some(portal) = map.portal_at(x, y) else {
        return Prep::Ready;
    };
    let Some(gift) = crate::roads::asks(s, portal) else {
        return Prep::Ready;
    };
    if let Some(i) = s.party.iter().position(|c| c.hp > 0 && c.roads.contains(&gift)) {
        return Prep::Cmd(Command::Lead(i));
    }
    let pupil = s.party.iter().find(|c| species_by_id(c.species_id).distinctive == gift)
        .or_else(|| s.party.first()).expect("a companion before the roads");
    if let Some(d) = &s.dialogue {
        let id = format!("lesson:{}", pupil.species_id);
        let wanted = [id.clone(), format!("{id}:road:{}", gift.name()), format!("{id}:roads")];
        let choice = d.choices.iter().position(|c| wanted.contains(&c.next_id)).expect("earned lesson");
        return Prep::Cmd(Command::Select(choice));
    }
    // Stepping onto the basin heals a worn-out guide before the next command.
    let rest = s.party.iter().any(|c| c.roads.contains(&gift))
        || (s.lesson_due && raising::can_study(s, pupil, gift));
    let goal = if rest { TileKind::Shrine } else { TileKind::Wild };
    if rest && map.tile(s.player.x, s.player.y) == goal {
        return Prep::Cmd(Command::Confirm);
    }
    Prep::Walk(goal)
}

/// Next ordinary command to get a lead ready for a crossing. Shared by the
/// walkthroughs and profiles. The caller handles encounters as on any walk.
pub fn prepare(g: &Game, x: i32, y: i32) -> Option<Command> {
    match prepare_action(g, x, y) {
        Prep::Ready => None,
        Prep::Cmd(cmd) => Some(cmd),
        Prep::Walk(goal) => {
            let map = g.world.map(&g.state.player.map_id);
            let dir = first_step(g, |x, y, door| !door && map.tile(x, y) == goal)
                .expect("reachable wild ground and basin before the crossing");
            Some(Command::Move(dir))
        }
    }
}

fn find_path_with(
    bfs: &mut BfsScratch,
    game: &Game,
    hit: impl Fn(i32, i32, bool) -> bool,
) -> Option<Vec<Dir>> {
    let s = &game.state;
    let map = game.world.map(&s.player.map_id);
    let w = map.width as usize;
    let size = map.tiles.len();
    let limen = s.player.map_id == "shallows" && !s.has_flag("threshold_crossed");
    let start = (s.player.y * map.width + s.player.x) as usize;
    if bfs.seen.len() < size {
        bfs.seen.resize(size, 0);
        bfs.parent.resize(size, 0);
        bfs.via.resize(size, Dir::Up);
    }
    bfs.gen = bfs.gen.wrapping_add(1);
    if bfs.gen == 0 {
        bfs.seen.fill(0);
        bfs.gen = 1;
    }
    let gen = bfs.gen;
    bfs.seen[start] = gen;
    for n in folk::people(s, map) {
        bfs.seen[(n.y * map.width + n.x) as usize] = gen;
    }
    let laid = s.run.planks > 0 && map.id == "shallows";
    for c in map.chests.iter().filter(|c| !s.has_flag(&c.id)) {
        bfs.seen[(c.y * map.width + c.x) as usize] = gen;
    }
    // What the player can cross does not change on the way, so each kind of tile is asked once.
    let (mut asked, mut open) = (0u32, 0u32);
    let mut walkable = |t: TileKind| {
        let bit = 1 << t as u32;
        if asked & bit == 0 {
            asked |= bit;
            open |= bit * t.is_walkable(&s.player) as u32;
        }
        open & bit != 0
    };
    bfs.queue.clear();
    bfs.queue.push(start as u16);
    let mut head = 0usize;
    while head < bfs.queue.len() {
        let cur = bfs.queue[head] as usize;
        head += 1;
        let x = (cur % w) as i32;
        let y = (cur / w) as i32;
        for d in [Dir::Up, Dir::Down, Dir::Left, Dir::Right] {
            let (dx, dy) = d.delta();
            let (nx, ny) = (x + dx, y + dy);
            if nx < 0 || ny < 0 || nx >= map.width || ny >= map.height {
                continue;
            }
            let ni = (ny * map.width + nx) as usize;
            let ground = if laid { folk::tile(s, map, nx, ny) } else { map.tiles[ni] };
            if bfs.seen[ni] == gen || (limen && nx >= 28) || !walkable(ground) {
                continue;
            }
            bfs.seen[ni] = gen;
            bfs.parent[ni] = cur as u16;
            bfs.via[ni] = d;
            let door = map.has_portal_idx(ni);
            if hit(nx, ny, door) {
                let mut path = Vec::new();
                let mut at = ni;
                while at != start {
                    path.push(bfs.via[at]);
                    at = bfs.parent[at] as usize;
                }
                return Some(path);
            }
            if !door {
                bfs.queue.push(ni as u16);
            }
        }
    }
    None
}

/// The shortest walk to a tile that `hit` accepts, returned in reverse order so the caller
/// can `pop()` each step. Follows the exact tie-breaking of `first_step` (Up, Down, Left, Right).
pub fn find_path(game: &Game, hit: impl Fn(i32, i32, bool) -> bool) -> Option<Vec<Dir>> {
    let mut bfs = BfsScratch::default();
    find_path_with(&mut bfs, game, hit)
}

/// The first move of the shortest walk to a tile that `hit` accepts, given its place and
/// whether it is a doorway. Public so that `examples/paths.rs` can hold a port to it.
pub fn first_step(game: &Game, hit: impl Fn(i32, i32, bool) -> bool) -> Option<Dir> {
    let s = &game.state;
    let map = game.world.map(&s.player.map_id);
    let limen = s.player.map_id == "shallows" && !s.has_flag("threshold_crossed");
    let start = (s.player.x, s.player.y);
    let mut seen = Visited::new(map);
    seen.insert(start.0, start.1);
    // Nobody walks through people or closed caches, so they need no second look.
    for n in folk::people(s, map) {
        seen.insert(n.x, n.y);
    }
    for c in map.chests.iter().filter(|c| !s.has_flag(&c.id)) {
        seen.insert(c.x, c.y);
    }
    let mut q: VecDeque<((i32, i32), Option<Dir>)> = VecDeque::from([(start, None)]);
    while let Some(((x, y), first)) = q.pop_front() {
        for d in [Dir::Up, Dir::Down, Dir::Left, Dir::Right] {
            let (dx, dy) = d.delta();
            let n = (x + dx, y + dy);
            if seen.contains(n.0, n.1)
                || limen && n.0 >= 28
                || !folk::tile(s, map, n.0, n.1).is_walkable(&s.player)
            {
                continue;
            }
            seen.insert(n.0, n.1);
            let step = first.or(Some(d));
            let door = map.portal_at(n.0, n.1).is_some();
            if hit(n.0, n.1, door) {
                return step;
            }
            if !door {
                q.push_back((n, step));
            }
        }
    }
    None
}
