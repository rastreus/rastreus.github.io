//! Field lessons belong to the walker in front. The desk reads the same
//! roads as the gates, including their landing squares and story locks.
use crate::dialogue::{make_dialogue, open_dialogue};
use crate::species::species_by_id;
use crate::state::{Companion, DialogueChoice, GameState, Mood};
use crate::world::{PortalDef, World};
use crate::Distinctive::{self, *};

struct Road {
    from: &'static str,
    to: &'static str,
    gift: Distinctive,
    line: &'static str,
    practice: &'static str,
    trace: &'static str,
}

const ROADS: [Road; 5] = [
    Road { from: "shallows", to: "grown", gift: Vigilia,
        line: "A shoot has fallen asleep across the road. It needs someone to take the next watch.",
        practice: "Keep watch together", trace: "Trace the shoot to Grown" },
    Road { from: "shallows", to: "stone", gift: Sonus,
        line: "There is a seam in the cliff just wide enough for a note. Your companion tries one, very low.",
        practice: "Hum until the seam rings", trace: "Trace the seam to Stone" },
    Road { from: "shallows", to: "deep", gift: Somnus,
        line: "The mist comes up to your chin. Each time your companion nods off, the mist does too.",
        practice: "Share a sleeping breath", trace: "Trace the mist to the Deep" },
    Road { from: "shallows", to: "sky", gift: Gravitas,
        line: "The wind has picked the road up by both ends. One good heavy foot might hold it down.",
        practice: "Set your weight together", trace: "Trace the wind to the Sky" },
    Road { from: "sky", to: "quiet_rim", gift: Silentium,
        line: "The stair repeats each footfall louder than the last. At the top a great eyelid stirs.",
        practice: "Practise a silent step", trace: "Trace the stair to the Rim" },
];

impl Road {
    fn learned(&self, s: &GameState) -> bool {
        s.party
            .first()
            .is_some_and(|c| c.roads.contains(&self.gift))
    }
    fn open(&self, s: &GameState) -> bool {
        s.has_flag("threshold_crossed") && (self.to != "quiet_rim" || s.has_flag("excubitor_open"))
    }
}

pub fn ready(s: &GameState, p: &PortalDef) -> bool {
    p.req_flag.as_ref().is_none_or(|f| s.has_flag(f))
        && ROADS
            .iter()
            .filter(|r| r.from == s.player.map_id && r.to == p.target_map)
            .all(|r| r.open(s) && r.learned(s))
}

fn road(s: &GameState, p: &PortalDef) -> Option<&'static Road> {
    ROADS
        .iter()
        .find(|r| r.from == s.player.map_id && r.to == p.target_map)
}

/// What a barred gate would have the lead learn. It hangs over the gate, so the
/// asking is seen before anyone walks into it. Nothing while the story holds it shut.
pub fn asks(s: &GameState, p: &PortalDef) -> Option<Distinctive> {
    road(s, p)
        .filter(|r| r.open(s) && !r.learned(s))
        .map(|r| r.gift)
}

fn made_for(c: &Companion, gift: Distinctive) -> bool {
    species_by_id(c.species_id).distinctive == gift
}

/// Somebody behind the lead who could take this road as they are.
fn other(s: &GameState, r: &Road) -> Option<usize> {
    (1..s.party.len()).find(|&i| {
        let c = &s.party[i];
        c.hp > 0 && (c.roads.contains(&r.gift) || made_for(c, r.gift))
    })
}

/// The lead takes up a road. One who was made for it is the brighter for being asked.
fn learn(s: &mut GameState, gift: Distinctive) {
    let c = &mut s.party[0];
    let name = species_by_id(c.species_id).name;
    s.toast = Some(if !c.roads.insert(gift) {
        format!("{name} leads. Step through.")
    } else if made_for(c, gift) {
        c.mood = Mood::Eager;
        format!("{name} is Eager. Step through.")
    } else {
        format!("{} learned. Step through.", gift.name())
    });
}

pub fn blocked(s: &mut GameState, p: &PortalDef) {
    if let Some(r) = road(s, p) {
        if r.open(s) && !s.party.is_empty() {
            let name = species_by_id(s.party[0].species_id).name;
            let gift = r.gift.name();
            let behind = other(s, r).map(|i| species_by_id(s.party[i].species_id).name);
            let ask = if made_for(&s.party[0], r.gift) {
                format!("{name} needs no teaching. The road will appear in your cottage notebook.")
            } else if let Some(b) = behind {
                format!("Teach {name} {gift}? {b} already knows how. The road will appear in your cottage notebook.")
            } else {
                format!("Teach {name} {gift}? The road will appear in your cottage notebook.")
            };
            let (learn, first) = (format!("learn:{}", r.to), format!("first:{}", r.to));
            let go_first = behind.map(|b| format!("Let {b} go first"));
            let mut choices = vec![(r.practice, learn.as_str())];
            if let (Some(label), false) = (&go_first, made_for(&s.party[0], r.gift)) {
                choices.push((label, &first));
            }
            choices.push(("Step back", "leave"));
            let d = make_dialogue("field_lesson", gift, None, vec![r.line, &ask], choices, None);
            open_dialogue(s, d);
            return;
        }
        s.toast = Some(
            if r.to == "quiet_rim" {
                "Shut, and warm underneath. Excubitor leans against it."
            } else {
                "Limen holds all four roads."
            }
            .into(),
        );
    } else {
        s.toast = Some("Still asleep.".into());
    }
}

/// The roads the desk can trace: the lead has learned them, and somebody has walked
/// them. The first time to a country is always through its gate.
fn traced(s: &GameState) -> impl Iterator<Item = &'static Road> + '_ {
    ROADS
        .iter()
        .filter(|r| r.open(s) && r.learned(s) && s.run.walked.contains(r.to))
}

/// Saves from before the walking was written down show it by where the player stands
/// and by what could only have been won there.
pub fn recall(s: &mut GameState) {
    for r in &ROADS {
        let won = match r.to {
            "grown" => "chime_growth",
            "stone" => "chime_stone",
            "deep" => "chime_deep",
            "sky" => "chime_sky",
            _ => "ordeal_won",
        };
        let inside = match s.player.map_id.as_str() {
            "conservatory" => "grown",
            "loom_vault" => "stone",
            at => at,
        };
        // There is no other way to the Rim than through the Sky.
        let past = r.to == "sky" && s.has_flag("excubitor_open");
        if inside == r.to || s.has_flag(won) || past {
            s.run.walked.insert(r.to.into());
        }
    }
}

pub fn desk(s: &GameState) -> Vec<DialogueChoice> {
    let mut choices = vec![];
    for r in traced(s) {
        choices.push(DialogueChoice {
            label: r.trace.into(),
            next_id: format!("trace:{}", r.to),
        });
    }
    if !choices.is_empty() {
        choices.insert(
            0,
            DialogueChoice {
                label: "Close the notebook".into(),
                next_id: "leave".into(),
            },
        );
    }
    choices
}

pub fn answer(s: &mut GameState, world: &World, id: &str) -> Option<String> {
    let (action, to) = id.split_once(':')?;
    let r = ROADS.iter().find(|r| r.to == to && r.open(s))?;
    match action {
        "learn" if s.player.map_id == r.from => {
            s.party.first()?;
            learn(s, r.gift);
            Some("chime".into())
        }
        "first" if s.player.map_id == r.from => {
            let i = other(s, r)?;
            s.party.swap(0, i);
            learn(s, r.gift);
            Some("chime".into())
        }
        "trace" if s.player.map_id == "cottage" && traced(s).any(|t| t.to == to) => {
            let p = world
                .map(r.from)
                .portals
                .iter()
                .find(|p| p.target_map == to)?;
            arrive(s, world, p);
            Some("door".into())
        }
        _ => None,
    }
}

pub fn arrive(s: &mut GameState, world: &World, p: &PortalDef) {
    if let Some(r) = road(s, p) {
        s.run.walked.insert(r.to.into());
    }
    s.player.map_id = p.target_map.clone();
    s.player.x = p.target_x;
    s.player.y = p.target_y;
    s.toast = Some(world.map(&p.target_map).name.clone());
}
