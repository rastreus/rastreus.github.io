//! How creatures grow: by level, from battles, and by lessons, at a rest.

use crate::Distinctive;
use crate::dialogue::{close_dialogue, make_dialogue, open_dialogue};
use crate::species::{species_by_id, SpeciesDef};
use crate::state::{Companion, GameState, Mode, Mood};

/// The one formula, for wild creatures and companions alike: each level past the
/// first adds an eighth of the base number. Rounded down.
pub const fn grown(base: i32, level: u32) -> i32 {
    base * (7 + level as i32) / 8
}

/// The level of whatever lives here. The layers wake a little with each chime.
pub fn wild_level(state: &GameState) -> u32 {
    let layer = match state.player.map_id.as_str() {
        "grown" | "conservatory" => 2,
        "stone" | "loom_vault" => 3,
        "deep" => 4,
        "sky" => 5,
        "quiet_rim" => 6,
        _ => 1,
    };
    woken(state, layer)
}

/// A level, and one more for each chime that has been heard.
pub fn woken(state: &GameState, level: u32) -> u32 {
    level + state.player.chimes.len() as u32
}

/// What a lesson can be in. There are only these three numbers.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Focus {
    Hp,
    Attack,
    Defence,
}

/// As many as one creature will sit still for.
pub const LESSONS: u32 = 5;

impl Focus {
    pub const ALL: [Focus; 3] = [Focus::Hp, Focus::Attack, Focus::Defence];

    pub fn name(self) -> &'static str {
        match self {
            Focus::Hp => "HP",
            Focus::Attack => "Attack",
            Focus::Defence => "Defence",
        }
    }

    /// What one lesson adds, for good.
    pub const fn gain(self) -> i32 {
        match self {
            Focus::Hp => 5,
            Focus::Attack => 2,
            Focus::Defence => 2,
        }
    }

    fn base(self, sp: &SpeciesDef) -> i32 {
        match self {
            Focus::Hp => sp.base_hp,
            Focus::Attack => sp.base_atk,
            Focus::Defence => sp.base_def,
        }
    }
}

impl Companion {
    pub fn new(species_id: u8, level: u32, bond_xp: u32, met_in: &str) -> Self {
        let mut c = Self {
            species_id,
            level: level.max(1),
            bond_xp,
            hp: 0,
            max_hp: 0,
            mood: Mood::Calm,
            met_in: met_in.to_string(),
            lessons: [0; 3],
            roads: Default::default(),
        };
        c.max_hp = c.stat(Focus::Hp);
        c.hp = c.max_hp;
        c
    }

    /// Base numbers grown by level, plus every lesson.
    pub fn stat(&self, focus: Focus) -> i32 {
        grown(focus.base(species_by_id(self.species_id)), self.level)
            + self.lessons[focus as usize] as i32 * focus.gain()
    }

    pub fn attack(&self) -> i32 {
        self.stat(Focus::Attack)
    }

    pub fn defence(&self) -> i32 {
        self.stat(Focus::Defence)
    }

    pub fn lessons_taken(&self) -> u32 {
        self.lessons.iter().sum()
    }

    pub fn bond_next(&self) -> u32 {
        self.level * 25
    }

    /// Brings HP up to what the numbers say, keeping any hurt. A save from before
    /// creatures grew by this formula is put right by it too.
    pub fn refit(&mut self) {
        let max = self.stat(Focus::Hp);
        if self.hp > 0 {
            self.hp = (self.hp + max - self.max_hp).clamp(1, max);
        }
        self.max_hp = max;
    }

    /// Bond is a creature's experience. Says what moved, if anything did.
    pub fn gain_bond(&mut self, bond: u32) -> Option<String> {
        let before = self.clone();
        self.bond_xp += bond;
        while self.bond_xp >= self.bond_next() {
            self.bond_xp -= self.bond_next();
            self.level += 1;
        }
        if self.level == before.level {
            return None;
        }
        self.refit();
        let moved: Vec<String> = Focus::ALL
            .into_iter()
            .filter(|f| self.stat(*f) != before.stat(*f))
            .map(|f| format!("{} {} to {}", f.name(), before.stat(f), self.stat(f)))
            .collect();
        let name = species_by_id(self.species_id).name;
        Some(format!("{name} grows to Lv. {}. {}.", self.level, moved.join(", ")))
    }
}

/// The first of the party still standing. Whoever leads has been moved to the front.
pub fn lead(state: &GameState) -> Option<&Companion> {
    state.party.first().filter(|c| c.hp > 0)
}

/// If the one in front is worn out, the next who is not steps forward. Their name, if so.
pub fn step_forward(state: &mut GameState) -> Option<&'static str> {
    if lead(state).is_some() {
        return None;
    }
    let next = state.party.iter().position(|c| c.hp > 0)?;
    state.party.swap(0, next);
    Some(species_by_id(state.party[0].species_id).name)
}

/* ---------- Lessons ----------
   One to a rest, and only if something has happened since the last. */

/// The player lay down somewhere, or sat with somebody.
pub fn rest(state: &mut GameState) {
    state.heal_all();
    state.rested = true;
}

/// A native road is always within reach. Others need a finished meeting.
pub fn can_study(s: &GameState, c: &Companion, gift: Distinctive) -> bool {
    !c.roads.contains(&gift) && (species_by_id(c.species_id).distinctive == gift
        // The one lesson to be had on the Doorstep must not be spent on another road.
        || !crate::folk::on_doorstep(s) && s.bestiary.iter().any(|(&id, entry)| (entry.befriended || entry.defeated)
            && species_by_id(id).distinctive == gift))
}

fn has_lesson(s: &GameState, c: &Companion) -> bool {
    c.lessons_taken() < LESSONS || Distinctive::ALL.into_iter().any(|g| can_study(s, c, g))
}

/// Once the resting is over and the player is on their feet, asks who will practise.
pub fn after_rest(state: &mut GameState) {
    if !state.rested || state.mode != Mode::Overworld {
        return;
    }
    state.rested = false;
    if state.lesson_due && state.party.iter().any(|c| has_lesson(state, c)) {
        ask_who(state);
    }
}

fn ask_who(state: &mut GameState) {
    let ready: Vec<(String, String)> = state
        .party
        .iter()
        .filter(|c| has_lesson(state, c))
        .map(|c| {
            let sp = species_by_id(c.species_id);
            (format!("{}, Lv. {}", sp.name, c.level), format!("lesson:{}", c.species_id))
        })
        .collect();
    let mut choices: Vec<(&str, &str)> = ready.iter().map(|(a, b)| (a.as_str(), b.as_str())).collect();
    choices.push(("Let them sleep", "lesson:none"));
    let d = make_dialogue(
        "lesson_who",
        "A Spare Hour",
        None,
        vec!["A quiet hour. Who stays awake to learn?"],
        choices,
        None,
    );
    open_dialogue(state, d);
}

/// Spend one earned hour on a stat or on a particular road.
pub fn answer(state: &mut GameState, said: &str) -> Option<&'static str> {
    close_dialogue(state);
    if !state.lesson_due { return None; }
    if said == "who" {
        ask_who(state);
        return Some("blip");
    }
    let mut parts = said.split(':');
    let id = parts.next()?.parse::<u8>().ok()?;
    let i = state.party.iter().position(|c| c.species_id == id)?;
    let c = &state.party[i];
    let sp = species_by_id(id);
    let roads: Vec<_> = Distinctive::ALL.into_iter().filter(|&g| can_study(state, c, g)).collect();
    let stat = c.lessons_taken() < LESSONS;
    let action = parts.next();
    if action == Some("road") {
        let name = parts.next()?;
        let gift = roads.into_iter().find(|g| g.name() == name)?;
        state.party[i].roads.insert(gift);
        state.lesson_due = false;
        state.toast = Some(format!("{} learned {name}.", sp.name));
        return Some("trust");
    }
    if action.is_none() || action == Some("roads") {
        let mut offers = Vec::new();
        if stat && action.is_none() {
            for f in Focus::ALL {
                offers.push((format!("{}, {} to {}", f.name(), c.stat(f), c.stat(f) + f.gain()),
                    format!("lesson:{id}:{}", f as usize)));
            }
            if !roads.is_empty() {
                offers.push(("Learn a road".into(), format!("lesson:{id}:roads")));
            }
        } else {
            for g in roads {
                offers.push((g.name().to_string(), format!("lesson:{id}:road:{}", g.name())));
            }
        }
        let mut choices: Vec<_> = offers.iter().map(|(a, b)| (a.as_str(), b.as_str())).collect();
        choices.push(("Somebody else", "lesson:who"));
        let line = format!("{} rises and waits.", sp.name);
        let d = make_dialogue("lesson_what", sp.name, Some(sp.slug), vec![&line], choices, None);
        open_dialogue(state, d);
        return Some("blip");
    }
    if !stat { return None; }
    let focus = *Focus::ALL.get(action?.parse::<usize>().ok()?)?;
    let c = &mut state.party[i];
    let before = c.stat(focus);
    c.lessons[focus as usize] += 1;
    let taught = c.roads.insert(sp.distinctive);
    c.refit();
    let road = if taught {
        format!(" Learned {}.", sp.distinctive.name())
    } else {
        String::new()
    };
    state.toast = Some(format!(
        "{}: {} {before}→{} ({}/{LESSONS}).{road}",
        sp.name,
        focus.name(),
        c.stat(focus),
        c.lessons_taken()
    ));
    state.lesson_due = false;
    Some("trust")
}
