//! The day, and who is about in it. Strata was busy before anybody new arrived, and none of
//! this waits: hours turn as the player walks, never as they read, and what was missed is
//! heard about afterwards. Everything here is a pure function of the state, so a save, the
//! view, the pilot, and the tests all find the same people in the same places.
//!
//! Ribs, never spine. Nobody here holds a gate, and `tests/folk.rs` walks round all of them.

use crate::dialogue::{make_dialogue, DialogueEffect};
use crate::graph::seed::mix;
use crate::species::{species_by_id, species_by_slug};
use crate::state::{DialogueState, GameState, ItemKind, Mode};
use crate::world::{MapDef, TileKind};

/// Steps to an hour, and hours to a day. A day is about one country long.
pub const HOUR: u32 = 100;
const HOURS: u32 = 3;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Hour {
    Morning,
    Noon,
    Evening,
}

/// Day one is the day the player lands, and the day of the wedding.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct Now {
    pub day: u32,
    pub hour: Hour,
}

impl Now {
    pub fn wedding(self) -> bool {
        self == Now { day: 1, hour: Hour::Noon }
    }
    pub fn wed(self) -> bool {
        self > Now { day: 1, hour: Hour::Noon }
    }
    /// In Stone Country, every other day, until the evening.
    pub fn market(self) -> bool {
        self.day.is_multiple_of(2) && self.hour != Hour::Evening
    }
    /// The Standing-Still, in the Grown Country, at noon every third day.
    pub fn contest(self) -> bool {
        self.day.is_multiple_of(3) && self.hour == Hour::Noon
    }
    pub fn name(self) -> String {
        format!("Day {} · {:?}", self.day, self.hour)
    }
}

/// None until the player has landed. A save from before there were hours starts its first
/// day at the next crossing.
pub fn now(s: &GameState) -> Option<Now> {
    s.run.clock.map(|c| Now {
        day: 1 + c / (HOUR * HOURS),
        hour: [Hour::Morning, Hour::Noon, Hour::Evening][(c / HOUR % HOURS) as usize],
    })
}

/// The tutorial island and its pier, where there is no hour yet.
pub fn on_doorstep(s: &GameState) -> bool {
    s.player.map_id.starts_with("doorstep")
}

/// One step has been walked. Says whether the hour turned on it.
pub fn tick(s: &mut GameState) -> bool {
    let Some(c) = s.run.clock.as_mut() else { return false };
    // At the save counter's limit reuse the last six days. Both periodic
    // schedules keep their phase, and the once-only wedding stays in the past.
    *c = c.checked_add(1).unwrap_or(u32::MAX - 6 * HOURS * HOUR + 1);
    if !c.is_multiple_of(HOUR) {
        return false;
    }
    s.run.spoke.clear();
    let line = now(s).and_then(|n| turning(s, n));
    if let (Some(line), Mode::Overworld, None) = (line, s.mode, &s.toast) {
        s.toast = Some(line.into());
    }
    true
}

/// What can be heard of the hour from where the player stands.
fn turning(s: &GameState, n: Now) -> Option<&'static str> {
    let country = country(&s.player.map_id);
    if n.wedding() {
        return Some(if country == "shallows" {
            "Somebody rings a glass with a spoon, or a stone. It is starting, by the Roundel."
        } else {
            "A long way off, somebody rings a glass."
        });
    }
    if n == (Now { day: 1, hour: Hour::Evening }) {
        return Some(if country == "shallows" { "Clapping, and then plates." } else { "A long way off, a great many people clap." });
    }
    match country {
        "stone" if n.market() && n.hour == Hour::Morning => Some("Shutters go up. It is market day."),
        "grown" if n.contest() => Some("Everybody in the long grass stops moving."),
        _ => None,
    }
}

/// Comes ashore somewhere new. Starts the days, if nothing has, and lays the next plank.
pub fn crossed(s: &mut GameState, from: &str) {
    s.run.clock.get_or_insert(0);
    if s.player.map_id == "shallows" && matches!(from, "grown" | "stone" | "deep" | "sky") {
        s.run.planks = s.run.planks.saturating_add(1).min(PLANKS);
    }
}

/* ---------- The bridge ----------
   One plank for each time the player comes home from another country. It goes from the
   village to the far shore, where Limen's bridge already goes, so nobody ever needs it. */

pub const PLANKS: u8 = 4;
const BRIDGE: (i32, i32) = (28, 15);

/// The ground as it is today.
pub fn tile(s: &GameState, map: &MapDef, x: i32, y: i32) -> TileKind {
    let laid = BRIDGE.0..BRIDGE.0 + s.run.planks.min(PLANKS) as i32;
    if s.run.planks > 0 && y == BRIDGE.1 && laid.contains(&x) && map.id == "shallows" {
        return TileKind::Bridge;
    }
    map.tile(x, y)
}

/* ---------- Who is about ---------- */

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Person<'a> {
    pub id: &'a str,
    /// None for furniture, which can be walked into but has nothing to say for itself.
    pub species_id: Option<u8>,
    pub x: i32,
    pub y: i32,
}

/// Someone who lives here, and when they are at this spot. `slug` is empty for furniture.
/// Every spot is one that no decision mark can be laid on.
struct Post {
    map: &'static str,
    id: &'static str,
    slug: &'static str,
    at: (i32, i32),
    when: fn(&GameState, Now) -> bool,
}

const fn post(map: &'static str, id: &'static str, slug: &'static str, x: i32, y: i32, when: fn(&GameState, Now) -> bool) -> Post {
    Post { map, id, slug, at: (x, y), when }
}

fn morning_of(_: &GameState, n: Now) -> bool { n < Now { day: 1, hour: Hour::Noon } }
fn wedding(_: &GameState, n: Now) -> bool { n.wedding() }
fn after(_: &GameState, n: Now) -> bool { n == Now { day: 1, hour: Hour::Evening } }
fn later(_: &GameState, n: Now) -> bool { n.day > 1 }
fn market(_: &GameState, n: Now) -> bool { n.market() }
fn contest(_: &GameState, n: Now) -> bool { n.contest() }
fn no_contest(_: &GameState, n: Now) -> bool { !n.contest() }
fn at_home(_: &GameState, n: Now) -> bool { n.day > 1 && !n.market() }
fn always(_: &GameState, _: Now) -> bool { true }

const TOWN: &[Post] = &[
    // The landing, mid-sentence
    post("shallows", "hydra", "hydra-halite", 15, 25, morning_of),
    post("shallows", "catena", "catena-opal", 16, 25, morning_of),
    post("shallows", "oniscus", "oniscus-basalt", 17, 9, morning_of),
    post("shallows", "nodus", "nodus-gneiss", 20, 13, morning_of),
    post("shallows", "anulus", "anulus-chondrite", 8, 14, morning_of),
    // The wedding, on the long grass by the Roundel
    post("shallows", "table", "", 14, 7, |_, n| n.day == 1),
    post("shallows", "table", "", 15, 7, |_, n| n.day == 1),
    post("shallows", "nodus", "nodus-gneiss", 14, 8, wedding),
    post("shallows", "anulus", "anulus-chondrite", 15, 8, wedding),
    post("shallows", "hydra", "hydra-halite", 12, 8, wedding),
    post("shallows", "catena", "catena-opal", 18, 8, wedding),
    post("shallows", "oniscus", "oniscus-basalt", 17, 7, wedding),
    // The plates
    post("shallows", "catena", "catena-opal", 16, 8, after),
    post("shallows", "hydra", "hydra-halite", 13, 9, after),
    // From then on
    post("shallows", "oniscus", "oniscus-basalt", 27, 13, |_, n| n.wed()),
    post("shallows", "hydra", "hydra-halite", 15, 25, at_home),
    post("shallows", "catena", "catena-opal", 14, 8, later),
    post("shallows", "nodus", "nodus-gneiss", 20, 12, |_, n| n.day > 3),
    post("shallows", "anulus", "anulus-chondrite", 21, 12, |_, n| n.day > 3),
];

const ABROAD: &[Post] = &[
    // The Grown Country: a queue, and every third day the Standing-Still
    post("grown", "filix", "filix-malachite", 11, 12, no_contest),
    post("grown", "clathrus", "clathrus-cinnabar", 17, 7, no_contest),
    post("grown", "filix", "filix-malachite", 10, 8, contest),
    post("grown", "arum", "arum-onyx", 11, 8, contest),
    post("grown", "clathrus", "clathrus-cinnabar", 13, 8, contest),
    // Stone Country: the market every other day, and otherwise a wheel going somewhere
    post("stone", "stall", "", 6, 6, market),
    post("stone", "stall", "", 9, 6, market),
    post("stone", "lacuna", "lacuna-chert", 7, 6, market),
    post("stone", "rota", "rota-pyrite", 10, 6, market),
    post("stone", "hydra", "hydra-halite", 5, 7, market),
    post("stone", "lacuna", "lacuna-chert", 34, 9, |_, n| !n.market()),
    post("stone", "rota", "rota-pyrite", 26, 11, |_, n| !n.market() && n.hour != Hour::Evening),
    post("stone", "rota", "rota-pyrite", 39, 18, |_, n| !n.market() && n.hour == Hour::Evening),
    // The Deep
    post("deep", "polypus", "polypus-agate", 17, 26, always),
    post("deep", "stilla", "stilla-calcite", 5, 8, always),
    post("deep", "nodus", "nodus-gneiss", 31, 18, |_, n| n.day == 3),
    post("deep", "anulus", "anulus-chondrite", 32, 18, |_, n| n.day == 3),
    // The Sky
    post("sky", "cometes", "cometes-rime", 7, 27, always),
    post("sky", "nodus", "nodus-gneiss", 25, 11, |_, n| n.day == 2),
    post("sky", "anulus", "anulus-chondrite", 26, 11, |_, n| n.day == 2),
];

/// The Doorstep has no hours. People there step aside once they have been met.
const DOORSTEP: &[Post] = &[
    post("doorstep", "door_lophius", "lophius-geode", 9, 13, |s, _| !s.has_flag("door_met")),
    post("doorstep", "door_lophius", "lophius-geode", 11, 15, |s, _| s.has_flag("door_met")),
    post("doorstep", "door_fern", "hippocampus-fern", 9, 9, |s, _| !s.has_flag("door_fern")),
    post("doorstep", "door_furca", "furca-rutile", 13, 6, |s, _| !s.has_flag("door_note")),
    post("doorstep", "door_furca", "furca-rutile", 11, 3, |s, _| s.has_flag("door_note")),
    post("doorstep_pier", "door_portitor", "portitor-lignite", 5, 5, |s, _| !s.has_flag("door_journal")),
    post("doorstep_pier", "door_portitor", "portitor-lignite", 6, 7, |s, _| s.has_flag("door_journal")),
];

const UNLANDED: Now = Now { day: 0, hour: Hour::Morning };

fn posts(map: &str) -> &'static [Post] {
    match map {
        "shallows" => TOWN,
        "grown" | "stone" | "deep" | "sky" => ABROAD,
        "doorstep" | "doorstep_pier" => DOORSTEP,
        _ => &[],
    }
}

/// Where somebody the maps already know has gone for the hour.
fn away(id: &str, n: Option<Now>) -> Option<(i32, i32)> {
    if !n.is_some_and(Now::wedding) {
        return None;
    }
    match id {
        "corvus_npc" => Some((13, 9)),
        "strix_npc" => Some((17, 9)),
        _ => None,
    }
}

/// Everyone on `map` now. Whoever would be standing where the player is waits until they move.
pub fn people<'a>(s: &'a GameState, map: &'a MapDef) -> impl Iterator<Item = Person<'a>> + 'a {
    let n = now(s);
    let here = s.player.map_id == map.id;
    let settled = map.npcs.iter().map(move |p| {
        let (x, y) = away(&p.id, n).unwrap_or((p.x, p.y));
        Person { id: &p.id, species_id: Some(p.species_id), x, y }
    });
    let island = map.id.starts_with("doorstep");
    let about = posts(&map.id)
        .iter()
        .filter(move |p| p.map == map.id && (island || n.is_some()) && (p.when)(s, n.unwrap_or(UNLANDED)))
        .map(|p| Person { id: p.id, species_id: species_by_slug(p.slug).map(|sp| sp.id), x: p.at.0, y: p.at.1 });
    settled.chain(about).filter(move |p| !here || (p.x, p.y) != (s.player.x, s.player.y))
}

pub fn person_at<'a>(s: &'a GameState, map: &'a MapDef, x: i32, y: i32) -> Option<Person<'a>> {
    people(s, map).find(|p| (p.x, p.y) == (x, y))
}

/// Every spot any of them ever takes, for the tests that keep the ways open.
pub fn spots(map: &str) -> Vec<(i32, i32)> {
    let mut at: Vec<_> = posts(map).iter().filter(|p| p.map == map).map(|p| p.at).collect();
    if map == "shallows" {
        at.extend([(13, 9), (17, 9)]);
    }
    at
}

/// All that `people` and `tile` depend on besides the flags, so a kept view knows it is stale.
pub fn scene(s: &GameState) -> (Option<Now>, u8, Option<(i32, i32)>) {
    let at = (s.player.x, s.player.y);
    let taken = posts(&s.player.map_id).iter().any(|p| p.at == at) || matches!(at, (13, 9) | (17, 9) | (15, 17) | (20, 10));
    (now(s), s.run.planks, taken.then_some(at))
}

/// Nothing jumps out at a wedding.
pub fn hushed(s: &GameState) -> bool {
    s.player.map_id == "shallows" && now(s).is_some_and(Now::wedding)
}

/* ---------- What they say ----------
   Nobody explains a joke. BYOS, OTT, the W.C.A., and the third plank are each heard from
   several people who are all quite sure, and no two of whom agree. */

fn country(map: &str) -> &str {
    match map {
        "cottage" | "cairn_study" => "shallows",
        "conservatory" => "grown",
        "loom_vault" => "stone",
        "quiet_rim" => "sky",
        m => m,
    }
}

/// Which of three things really happened at the wedding, for this run.
fn truth(seed: u64, what: &str) -> usize {
    (mix(seed, what) % 3) as usize
}

const CRIED: [&str; 3] = [
    "Baiulus cried, underneath. The whole village went up an inch and came down again. So that was the soup.",
    "Strix cried, one eye and then the other, very slowly. It took up most of the speeches.",
    "Corvus cried, and is telling people it was the salt.",
];
const WRONG: [&str; 3] = [
    "The ring said yes before anybody had asked it anything. After that there was nothing left to do but eat.",
    "The knot came undone. Only for a moment. Nobody looked, and everybody saw.",
    "The cake was round, and nobody had thought about the hill. It is in the sea now.",
];

/// The wedding as told in the village, which was there.
fn witness(s: &GameState) -> [&'static str; 2] {
    [CRIED[truth(s.seed, "wedding:cried")], WRONG[truth(s.seed, "wedding:wrong")]]
}

/// The wedding as told anywhere else. It has come a long way, and lost its footing.
fn hearsay(s: &GameState, teller: &str) -> &'static str {
    if mix(s.seed, teller).is_multiple_of(2) {
        CRIED[(truth(s.seed, "wedding:cried") + 1) % 3]
    } else {
        WRONG[(truth(s.seed, "wedding:wrong") + 1) % 3]
    }
}

/// Something the player did, and how it is told two countries away. `hard` is for whoever
/// was beaten rather than befriended. None of it is quite right.
struct Deed {
    flag: &'static str,
    map: &'static str,
    foe: &'static str,
    kind: [&'static str; 2],
    hard: [&'static str; 2],
}

const DEEDS: &[Deed] = &[
    Deed { flag: "threshold_crossed", map: "shallows", foe: "persona-mica",
        kind: ["Somebody at the village smiled at Persona Mica until it gave up. Took a week, I heard.",
               "They say Limen opened for a very small person and a horse. Is that the horse?"],
        hard: ["Somebody broke a mirror down at the village. Seven years, that is. I hope they have the time.",
               "They say someone fought Limen. The door! Fought a door, and the door said come in."] },
    Deed { flag: "chime_growth", map: "grown", foe: "radix-peat",
        kind: ["Somebody taught Radix Peat to dance. Radix! There is only the one leg.",
               "The brambles have been let off. A tall person did it, with a song. You are not tall."],
        hard: ["Somebody pulled Radix Peat right up and put it back the other way. It says it can think now.",
               "There was a fight in the Grown Country. With a turnip, is what we heard."] },
    Deed { flag: "chime_stone", map: "stone", foe: "chorus-tufa",
        kind: ["Chorus Tufa has all nine pipes going again. Somebody sat and listened to them until they stopped being shy.",
               "They say someone sang to a cliff and the cliff took the low part."],
        hard: ["Somebody shouted at Chorus Tufa and Chorus Tufa shouted back, and now there is a road.",
               "They have knocked a hole in Stone Country. On purpose, apparently, and it is doing well."] },
    Deed { flag: "chime_deep", map: "deep", foe: "cetus-marl",
        kind: ["Somebody went down and read Cetus a story. It was the ending that did it.",
               "The whale is up. Someone brought it a lamp, or it swallowed one. You hear both."],
        hard: ["Somebody has hit a whale. I do not know where you would even start.",
               "They say there was a fight in the Deep, and that the Deep apologised."] },
    Deed { flag: "chime_sky", map: "sky", foe: "custos-pallasite",
        kind: ["Someone has been up and wound the Sky. It was only ever stopped, you see. Not broken.",
               "They say Custos handed over the sun. A small one. It has others."],
        hard: ["Somebody fought the moon. Well. Somebody with a moon for a head.",
               "I heard they threw Custos out of the Sky, and that Custos landed on its feet, and has feet."] },
    Deed { flag: "trade_2_done", map: "grown", foe: "",
        kind: ["The kettle is on again in the Grown Country. Somebody paid a spark for it. A whole spark!",
               "Somebody has been selling fire to mushrooms. You would think they would know better."],
        hard: ["", ""] },
    Deed { flag: "trade_3_done", map: "stone", foe: "",
        kind: ["Textrix has sold the big cloth. To a sailor, or a person carrying a sailor.",
               "Somebody gave Textrix a bead, and she has gone and used it."],
        hard: ["", ""] },
    Deed { flag: "strix_quest_done", map: "shallows", foe: "",
        kind: ["Somebody woke Sopor Granite to ask if it was sleeping well. The nerve.",
               "Strix is missing a feather, and is being very calm about it."],
        hard: ["", ""] },
    Deed { flag: "g:root_shut", map: "grown", foe: "",
        kind: ["Some busybody has sewn up the draught in the Grown Country. It was a good draught.", "They have shut the root door. Who does that? Were they cold?"],
        hard: ["", ""] },
    Deed { flag: "g:root_open", map: "grown", foe: "",
        kind: ["The root door has been left open, and there is an octopus in the orchard.", "Somebody pulled the plug out of the Grown Country. It has not drained yet."],
        hard: ["", ""] },
    Deed { flag: "g:letter_sworn", map: "shallows", foe: "",
        kind: ["Somebody has sworn to deliver a letter. Out loud! To nobody! On a pier!", "There is a postman now, I hear. Nobody has said whose."],
        hard: ["", ""] },
    Deed { flag: "ordeal_won", map: "quiet_rim", foe: "",
        kind: ["Something has let go, up at the Rim. My knees feel different.", "They say somebody undid the big knot at the top. With their teeth."],
        hard: ["", ""] },
];

/// A deed from some other country, told by someone who was not there.
pub fn gossip(s: &GameState, teller: &str) -> Option<&'static str> {
    let here = country(&s.player.map_id);
    let day = now(s)?.day;
    let known: Vec<&Deed> = DEEDS.iter().filter(|d| country(d.map) != here && s.has_flag(d.flag)).collect();
    let h = mix(s.seed, &format!("gossip:{teller}:{day}"));
    let d = known.get((h % known.len().max(1) as u64) as usize)?;
    let beaten = species_by_slug(d.foe)
        .and_then(|sp| s.bestiary.get(&sp.id))
        .is_some_and(|e| e.defeated && !e.befriended);
    Some(if beaten { d.hard } else { d.kind }[(h / 97 % 2) as usize])
}

/// What one of the maps' own people was in the middle of. Said once an hour, before whatever
/// they have to say, and never in the way of it.
pub fn doing(s: &GameState, id: &str) -> Option<&'static str> {
    let n = now(s)?;
    if s.run.spoke.iter().any(|k| k == id) {
        return None;
    }
    Some(match (id, n.hour) {
        ("corvus_npc", _) if n.wedding() => "Corvus is holding a spoon in one foot and a stone in the other, and will not say which it was asked for.",
        ("corvus_npc", Hour::Morning) => "Corvus is sorting buttons by the noise they make. It finishes the row first.",
        ("corvus_npc", _) => "Corvus is telling a post something in confidence. The post, it turns out, can wait.",
        ("strix_npc", _) if n.wedding() => "Strix is up in the middle of the day for this, and wants it noticed.",
        ("strix_npc", Hour::Evening) => "Strix is reading out a list of everyone who is still up. It gets to you.",
        ("strix_npc", _) => "Strix is asleep with its eyes open. One of them comes round to you.",
        ("baiulus_npc", _) if n.day == 1 => "Somewhere under your feet a very deep voice is practising a speech. It stops.",
        ("baiulus_npc", _) => "Baiulus is counting chimneys. You make it lose its place, and it does not seem to mind.",
        ("portitor_shallows", Hour::Evening) => "Portitor is bailing. It is hard to say whether the water is going out or in.",
        ("portitor_shallows", _) => "Portitor is having words with the boat. The boat is winning.",
        ("limen_npc", _) if s.has_flag("threshold_crossed") => "Two snails are going through Limen, and Limen is holding very still for them. You wait your turn.",
        ("agaricus_npc", Hour::Morning) => "Agaricus is laying out eleven cups. There are never eleven people.",
        ("agaricus_npc", _) => "Agaricus is washing up eleven cups.",
        ("drosera_guard", _) => "Drosera is halfway through a letter of complaint, and asks you how to spell flypaper.",
        ("vigil_npc", _) if n.market() => "Vigil has one eye on the stalls, one on the road, and one on its lunch.",
        ("vigil_npc", _) => "Vigil is losing a staring match with the horizon. All three of it.",
        ("arcus_npc", Hour::Morning) => "Arcus is walking the daisies. That is how Arcus puts it.",
        ("arcus_npc", _) => "Arcus has put one foot down and is thinking about the next. You have come at a bad time, or in no time at all.",
        ("textrix_npc", _) => "Textrix does not stop. She talks between one thread and the next.",
        ("claviger_npc", _) => "Claviger is trying every key it has on a biscuit tin.",
        ("grus_npc", _) => "Grus is on one leg, and changes it for company.",
        ("portitor_deep", _) => "Portitor has got here before you, and is drying a sock on the pole.",
        _ => return None,
    })
}

/// A conversation being put together.
pub(crate) struct Said {
    id: String,
    lines: Vec<String>,
    choices: Vec<(&'static str, &'static str)>,
    after: Option<&'static str>,
}

impl Said {
    pub(crate) fn of(id: &str, lines: &[&str]) -> Self {
        Self { id: id.into(), lines: lines.iter().map(|l| l.to_string()).collect(), choices: vec![], after: None }
    }
    fn and(mut self, line: Option<&str>) -> Self {
        self.lines.extend(line.map(str::to_string));
        self
    }
    pub(crate) fn ask(mut self, choices: &[(&'static str, &'static str)]) -> Self {
        self.choices = choices.to_vec();
        self
    }
    pub(crate) fn then(mut self, after: &'static str) -> Self {
        self.after = Some(after);
        self
    }
}

/// An opening line for anybody in the tables above. None if there is no such person.
pub fn talk(s: &GameState, id: &str) -> Option<DialogueState> {
    let slug = [TOWN, ABROAD, DOORSTEP].into_iter().flatten().find(|p| p.id == id)?.slug;
    let name = species_by_slug(slug).map_or("The Table", |sp| sp.name);
    let said = if slug.is_empty() {
        furniture(s, id)
    } else if id.starts_with("door_") {
        crate::doorstep::talk(s, id)?
    } else if s.run.spoke.iter().any(|k| k == id) {
        Said::of(&format!("{id}_again"), &[again(s, id)])
    } else {
        said(s, id, now(s).unwrap_or(UNLANDED))
    };
    let name = if id == "stall" { "The Stall" } else { name };
    Some(make_dialogue(
        &said.id,
        name,
        (!slug.is_empty()).then_some(slug),
        said.lines.iter().map(String::as_str).collect(),
        said.choices,
        said.after,
    ))
}

fn furniture(s: &GameState, id: &str) -> Said {
    if id == "stall" {
        return Said::of("stall", &["One pebble, two pebbles, four pebbles. Everything on the stall is one of the three."]).ask(&[
            ("Only looking", "leave"),
            ("A Salt Biscuit, for four pebbles", "buy:biscuit"),
        ]);
    }
    Said::of("table", &[match now(s) {
        Some(n) if n.wedding() => "Somebody has set a place with your name on it. The name is New.",
        Some(n) if n.wed() => "Eleven cups, a great many spoons, and a surprising number of stones.",
        _ => "A long table with nothing on it yet but a stone, holding down nothing.",
    }])
}

fn again(s: &GameState, id: &str) -> &'static str {
    const BRUSH: [&str; 4] = [
        "You have been told that one already. There is no more of it until later.",
        "A nod. It is a busy sort of nod.",
        "\"Still here? So am I,\" and back to it.",
        "The conversation has gone on without you, and is now about soup.",
    ];
    BRUSH[(mix(s.seed, id) % 4) as usize]
}

fn said(s: &GameState, id: &str, n: Now) -> Said {
    let tide = s.has_flag("elixir_returned");
    let guest = s.has_flag("wedding_seen");
    let news = gossip(s, id);
    match id {
        "hydra" if n.wedding() => Said::of("hydra_wedding", &[
            "\"—I am not crying, he's crying,\" says one head, of the one beside it.",
            "\"Go up and say something nice. They won't know who you are. They don't know who half of us are.\"",
        ]),
        "hydra" if n == (Now { day: 1, hour: Hour::Morning }) => Said::of("hydra_pier", &[
            "\"—stone. It's always been stone. Bring Your Own Stone.\" \"Spoon,\" says the fourth head, which has a spoon.",
            "\"Look, ask anybody,\" all five of them tell you, and go straight back to it.",
        ]),
        "hydra" if n.day == 1 => {
            let [cried, _] = witness(s);
            Said::of("hydra_after", &["Four of the heads are asleep on the grass. The fifth is finishing everybody's cake."]).and(Some(cried)).and(Some(
                if guest { "\"You were good, though. You clapped at the right bit.\" There was no right bit." }
                else { "\"You missed it! It was at noon. It was just here. We kept you a stone.\"" },
            ))
        }
        "hydra" if n.market() => Said::of("hydra_market", &[
            "\"How much is the big one?\" \"Four.\" \"And the bigger one?\" \"There isn't a price for that. It'd be three.\"",
            "\"Everybody knows about three,\" one head tells you, kindly. \"Don't ask Oniscus about it.\"",
        ]).and(news),
        "hydra" => Said::of("hydra_home", &[
            "\"—so I said he could have it back OTT, and he said when's that, and I said, exactly.\"",
            if tide { "They all look at the water. \"It came in,\" says the smallest head. \"I owe people so much.\"" }
            else { "\"On The Tide,\" says one. \"It means yes.\" \"It means no,\" says another. The water, which is not moving, stays out of it." },
        ]).and(news),

        "catena" if n.wedding() => Said::of("catena_wedding", &[
            "Catena Opal is conducting a choir made entirely of Catena Opal. You have walked into the second verse.",
            "It goes: one, two, four. One, two, four. Everybody else seems to know it.",
        ]),
        "catena" if n == (Now { day: 1, hour: Hour::Morning }) => Said::of("catena_pier", &[
            "\"Don't mind them,\" says Catena Opal, and every bead says it after her, down to the last. \"It's the wedding.\"",
            "\"You're the W.C.A., aren't you? You've got the look. They do up that cottage for you every time.\"",
        ]),
        "catena" if n.day == 1 => {
            let [_, wrong] = witness(s);
            Said::of("catena_after", &["\"Thirty-eight, thirty-nine.\" Catena is counting spoons. \"Forty-one spoons. Thirty-eight stones. So it was a draw.\""]).and(Some(wrong))
        }
        "catena" => Said::of("catena_later", &[
            "Catena Opal is practising a rest. She has been holding it since breakfast.",
            if guest { "\"You sang at the wedding, didn't you? No? Somebody did.\"" } else { "\"We were one short at the wedding. We sang round you.\"" },
        ]).and(news),

        "oniscus" if n.wedding() => Said::of("oniscus_wedding", &[
            "\"Lovely legs,\" says Oniscus Basalt, with feeling. It is talking about the table.",
        ]),
        "oniscus" if n.day == 1 && n.hour == Hour::Morning => Said::of("oniscus_table", &[
            "\"—no, that's the sitting-down end,\" Oniscus Basalt is telling a table. It has carried it here on its back.",
            "\"Mind yourself. It's for noon. After that I've a bridge to be getting on with, and I'd rather have the bridge.\"",
        ]),
        "oniscus" => Said::of(&format!("oniscus_bridge{}", s.run.planks.min(PLANKS)), &match s.run.planks {
            0 => ["\"One, two, four, five.\" Oniscus is pacing out the water from the edge of it. \"Four planks. That'll reach.\"",
                  "\"I'll lay one whenever somebody comes home. It isn't a rule. It's just when I look up.\""],
            1 => ["\"One!\" says Oniscus Basalt, and thumps it, and the bridge, which is a plank, holds.",
                  "\"What's it for? It's for the other side. There's a way round already. That isn't the same.\""],
            2 => ["\"One, two.\" Oniscus is walking up and down as much of the bridge as there is.",
                  "\"Next is four. I don't lay the third one. My mother didn't lay it either, and hers are all still standing.\""],
            3 => ["\"One, two, four!\" There is a gap still, about as wide as an opinion.",
                  "\"People will tell you there's a story about the third plank. There isn't. It's just bad luck to say so.\""],
            _ => ["\"One, two, four, five.\" It reaches. Oniscus Basalt is lying in the road beside it with all its feet in the air, very happy.",
                  "\"Five planks, and I only had to make four. That's the trade for you.\""],
        }).and(if s.run.planks >= PLANKS { news } else { None }),

        "nodus" | "anulus" if n.wedding() && !guest => Said::of("wedding", &[
            "The ring and the knot are standing side by side in the long grass, and for once neither of them is turning.",
            "\"Oh good, you came,\" says Anulus Chondrite, who has never seen you before. \"Did you bring your S?\"",
        ]).ask(&[("A spoon", "wed:spoon"), ("A stone", "wed:stone"), ("My what?", "wed:what")]),
        "nodus" | "anulus" if n.wedding() => Said::of("wedding_guest", &["They are still married. They check with each other, and it is still true."]),
        "nodus" if n.day == 1 => Said::of("nodus_nerves", &[
            "\"I'm not nervous, this is how I'm tied,\" Nodus Gneiss is saying, to no one. Then, to you: \"You haven't seen me.\"",
            "\"We're not supposed to look at each other before noon. I've been facing this way since Tuesday, just in case.\"",
        ]),
        "anulus" if n.day == 1 => Said::of("anulus_nerves", &[
            "\"Who's got the ring?\" \"You are the ring,\" says a small stone going round it. \"Oh,\" says Anulus Chondrite. \"Oh, good.\"",
            "\"It's at noon. You're coming, aren't you? It's by the Roundel. Come whether you know us or not.\"",
        ]),
        "nodus" => Said::of("nodus_wed", &[
            if n.day <= 3 { "\"We're away,\" says Nodus Gneiss. \"This is us being away. I think I'm good at it.\"" }
            else { "Nodus is hanging a picture of a knot. It might be a mirror." },
            if s.has_flag("wedding_spoon") { "\"You're the one who brought the stone! We still have it.\" You brought a spoon." }
            else if guest { "\"You're the one who brought the spoon! We use it every day.\" You did not bring a spoon." }
            else { "\"You were at ours, weren't you? You had the hat.\" You were not, and you had not." },
        ]).and(news),
        "anulus" => Said::of("anulus_wed", &[
            "\"—and then we just stayed like that,\" Anulus Chondrite is telling a stone. \"That's all it is. You just stay like that.\"",
            "\"Everyone cried, you know. Well, one did. It went round.\"",
        ]),

        "filix" if n.contest() => Said::of("filix_still", &[
            "Filix Malachite does not answer. One eye moves toward you, and there is a groan from the grass, and Filix is out.",
            "\"Second,\" says Filix. \"No, that's gone. Fourth.\"",
        ]),
        "filix" => Said::of("filix_queue", &[
            "\"This is the queue,\" says Filix Malachite, who is all of it.",
            if s.has_flag("trade_2_done") { "\"Tea's on! It said OTT on the kettle for years. I thought that was the make.\"" }
            else { "\"The kettle's OTT. Over The Top, that is. Any minute, then.\" Behind Filix the kettle is stone cold." },
        ]).and(news.or_else(|| n.wed().then(|| hearsay(s, id)))),
        "arum" => Said::of("arum_judge", &[
            "\"Shh. The Standing-Still,\" says Arum Onyx, out of the side of its hood. \"First, second, and fourth. Sopor Granite's winning.\"",
            "You look for Sopor Granite. \"Not here,\" says Arum. \"Down in the Deep. Has been winning for years. We don't like to wake it and say.\"",
        ]),
        "clathrus" if n.contest() => Said::of("clathrus_still", &[
            "The cage is perfectly still. The small person inside it is waving at you with both hands. Nobody has thought to disallow it.",
        ]),
        "clathrus" => Said::of("clathrus_home", &[
            "Somebody small is passing cups out between the bars of Clathrus Cinnabar, and somebody else, who is nobody, is not taking them.",
            if n.day >= 3 { "\"I came fourth,\" says the small voice. \"There were three of us. It's the best I've ever done.\"" }
            else { "\"It's the Standing-Still on the third day. I practise in here. You can't fall over in here.\"" },
        ]).and(news.or_else(|| n.wed().then(|| hearsay(s, id)))),

        "lacuna" if n.market() => Said::of("lacuna_market", &[
            "\"Holes! Fresh holes! You put them in things.\" Lacuna Chert is one, and is doing very well out of it.",
            "\"Spoons are off. There was a run on spoons. BYOS. Bring Your Own Seat, it means, and none of them had anywhere to sit.\"",
        ]).and(news.or_else(|| n.wed().then(|| hearsay(s, id)))),
        "lacuna" => Said::of("lacuna_place", &[
            "\"You can't stand there, I'm keeping it for somebody,\" says a hollow in the rock. It is the hollow it is keeping.",
            "\"It's market on the even days. Come then. I'm much more there.\"",
        ]).and(news),
        "rota" if n.market() => Said::of("rota_market", &[
            "\"One, two, four, sold!\" Rota Pyrite has bought its own stall, and looks as surprised as anyone.",
            "\"You're the W.C.A.! Welcome Committee, isn't it? Acting. Well, I feel very welcome, thank you.\"",
        ]).and(news),
        "rota" => Said::of("rota_errand", &[
            "\"Can't stop!\" says Rota Pyrite, going round. \"I'm late. It's OTT, this one. On The Turn.\"",
            "It goes round again. \"No, you go on,\" it says. \"I'll only be here.\"",
        ]).and(news.or_else(|| n.wed().then(|| hearsay(s, id)))),

        "polypus" => Said::of("polypus_errands", &[
            "Polypus Agate is writing seven letters at once. The eighth arm holds up a finger, or all of itself, to say: one moment.",
            "\"Are you the W.C.A.? There's post for you. Has been for ages. I'd have to look. Whoever, something, After. Is that you?\"",
        ]).and(news.or_else(|| n.wed().then(|| hearsay(s, id)))),
        "stilla" => Said::of("stilla_drop", &[
            "\"One,\" says the one hanging up. \"Two,\" says the one below. They look at the drop between them. It does not fall.",
            "\"Four,\" they both say, relieved, and start again.",
        ]).and(news),
        "cometes" => Said::of("cometes_late", &[
            "\"Has it started? Have I missed it?\" Cometes Rime has come down nose first and is still sliding.",
            if n.wedding() || n == UNLANDED || n == (Now { day: 1, hour: Hour::Morning }) { "\"It's noon at the Roundel! I've got a spoon and a stone! I'm not getting caught out again!\"" }
            else if n.wed() && n.day < 4 { "\"I've brought a spoon,\" it says, and then sees your face. \"Oh. What was it like? No. Don't. Who cried?\"" }
            else { "\"There'll be another one,\" it says. \"I'm early for that.\"" },
        ]).and(news),
        _ => Said::of(id, &["Nobody you know, and busy."]),
    }
}

/// An answer given to one of these people.
pub fn answer(s: &mut GameState, id: &str) -> Option<(DialogueState, &'static str)> {
    let (kind, what) = id.split_once(':')?;
    match (kind, what) {
        ("wed", _) => {
            let first = match what {
                "spoon" => {
                    s.set_flag("wedding_spoon");
                    "\"A spoon!\" says Nodus Gneiss, to a guest holding a stone. \"You see? A spoon.\" The guest looks at you as if you had started it."
                }
                "stone" => {
                    s.set_flag("wedding_stone");
                    "\"A stone!\" says Nodus Gneiss, to a guest holding a spoon. \"You see? A stone.\" The guest looks at you as if you had started it."
                }
                _ => "\"That's the spirit,\" says Nodus Gneiss, and somebody hands you a spoon, and somebody else hands you a stone.",
            };
            s.set_flag("wedding_seen");
            let sp = species_by_slug("nodus-gneiss")?;
            Some((
                make_dialogue("wedding_vows", "The Wedding", Some(sp.slug), vec![
                    first,
                    "Somebody rings a glass. Then it is over, so quickly that half the guests are still asking whether it has begun. You clap, because everyone does.",
                    "There is cake. It is very good. It tastes a little of limestone.",
                ], vec![], Some("wedding_cake")),
                "chime",
            ))
        }
        ("buy", "biscuit") => {
            let line = if s.player.pebbles >= 4 {
                s.player.pebbles -= 4;
                s.add_item(ItemKind::SaltBiscuit, 1);
                "Four pebbles go into a tin, one, two, four, and there seem to be four of them. One Salt Biscuit."
            } else {
                "You count your pebbles, and there are not four, and the stall is very nice about it."
            };
            Some((make_dialogue("stall_sold", "The Stall", None, vec![line], vec![], None), "blip"))
        }
        _ => None,
    }
}

/// Marks that somebody has had their say this hour.
pub fn heard(s: &mut GameState, id: &str) {
    if s.run.clock.is_some() && !s.run.spoke.iter().any(|k| k == id) {
        s.run.spoke.push(id.into());
    }
}

/// The end of a conversation with one of them.
pub fn finish(s: &mut GameState, action: &str) -> Option<DialogueEffect> {
    if action != "wedding_cake" {
        return None;
    }
    s.heal_all();
    s.toast = Some("You were at the wedding.".into());
    Some(DialogueEffect { sound: Some("heal"), ..Default::default() })
}

/// The speaker's name, for whoever has none of their own.
pub fn name_of(p: &Person) -> &'static str {
    match p.species_id {
        Some(id) => species_by_id(id).name,
        None if p.id == "stall" => "Stall",
        None => "Table",
    }
}
