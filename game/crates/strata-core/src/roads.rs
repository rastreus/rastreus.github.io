//! Field lessons belong to the walker in front. The desk reads the same
//! roads as the gates, including their landing squares and story locks.
use crate::dialogue::{make_dialogue, open_dialogue};
use crate::species::species_by_id;
use crate::state::{DialogueChoice, GameState, Mood};
use crate::world::{PortalDef, World};
use crate::Distinctive::{self, *};

struct Road {
    from: &'static str,
    to: &'static str,
    gift: Distinctive,
    line: &'static str,
    trace: &'static str,
}

const ROADS: [Road; 6] = [
    Road { from: "doorstep", to: "doorstep_pier", gift: Silentium,
        line: "The gate is asleep, and a sign on it says so. It has been woken by everyone who ever came this way, and it wakes shut.",
        trace: "" },
    Road { from: "shallows", to: "grown", gift: Vigilia,
        line: "A shoot has fallen asleep across the road. It needs someone to take the next watch.",
        trace: "Trace the shoot to Grown" },
    Road { from: "shallows", to: "stone", gift: Sonus,
        line: "There is a seam in the cliff just wide enough for a note. Your companion tries one, very low.",
        trace: "Trace the seam to Stone" },
    Road { from: "shallows", to: "deep", gift: Somnus,
        line: "The mist comes up to your chin. Each time your companion nods off, the mist does too.",
        trace: "Trace the mist to the Deep" },
    Road { from: "shallows", to: "sky", gift: Gravitas,
        line: "The wind has picked the road up by both ends. One good heavy foot might hold it down.",
        trace: "Trace the wind to the Sky" },
    Road { from: "sky", to: "quiet_rim", gift: Silentium,
        line: "The stair repeats each footfall louder than the last. At the top a great eyelid stirs.",
        trace: "Trace the stair to the Rim" },
];

impl Road {
    /// The gate on the Doorstep, which nobody comes back to.
    fn practice(&self) -> bool {
        self.from == "doorstep"
    }
    fn learned(&self, s: &GameState) -> bool {
        s.party
            .first()
            .is_some_and(|c| c.roads.contains(&self.gift))
    }
    fn open(&self, s: &GameState) -> bool {
        self.practice() || s.has_flag("threshold_crossed") && (self.to != "quiet_rim" || s.has_flag("excubitor_open"))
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

fn other(s: &GameState, r: &Road) -> Option<usize> {
    (1..s.party.len()).find(|&i| s.party[i].hp > 0 && s.party[i].roads.contains(&r.gift))
}

pub fn blocked(s: &mut GameState, p: &PortalDef) {
    if let Some(r) = road(s, p) {
        if r.open(s) && !s.party.is_empty() {
            let name = species_by_id(s.party[0].species_id).name;
            let gift = r.gift.name();
            let behind = other(s, r).map(|i| species_by_id(s.party[i].species_id).name);
            let ask = if crate::raising::can_study(s, &s.party[0], r.gift) {
                if s.lesson_due {
                    format!("Rest at a basin. Give {name} a lesson in {gift}.")
                } else {
                    format!("Win a battle or make a friend, then rest at a basin. Give {name} a lesson in {gift}.")
                }
            } else {
                format!("Befriend or defeat a creature of {gift}, then rest at a basin. Give {name} a lesson in {gift}.")
            };
            let go_first = behind.map(|b| format!("Let {b} go first"));
            let first = format!("first:{}", r.to);
            let mut choices = vec![];
            if let Some(label) = &go_first {
                choices.push((label.as_str(), first.as_str()));
            }
            choices.push(("Step back", "leave"));
            let mut lines = vec![r.line, &ask];
            if !r.practice() {
                lines.push("Walk this road once and you can trace it in your cottage notebook.");
            }
            let d = make_dialogue("road", gift, None, lines, choices, None);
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
    } else if p.target_map == "shallows" && crate::folk::on_doorstep(s) {
        s.toast = Some("Portitor would like a word first.".into());
    } else {
        s.toast = Some("Still asleep.".into());
    }
}

/// The roads the desk can trace: the lead has learned them, and somebody has walked
/// them. The first time to a country is always through its gate.
fn traced(s: &GameState) -> impl Iterator<Item = &'static Road> + '_ {
    ROADS
        .iter()
        .filter(|r| !r.practice() && r.open(s) && r.learned(s) && s.run.walked.contains(r.to))
}

/// Saves from before the walking was written down show it by where the player stands
/// and by what could only have been won there.
pub fn recall(s: &mut GameState) {
    for r in ROADS.iter().filter(|r| !r.practice()) {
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
        "first" if s.player.map_id == r.from => {
            let i = other(s, r)?;
            s.party.swap(0, i);
            s.toast = Some(format!("{} leads. Step through.", species_by_id(s.party[0].species_id).name));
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
    let island = crate::folk::on_doorstep(s);
    if island && p.target_map == "shallows" {
        crate::doorstep::land(s);
        s.toast = Some(world.map(&p.target_map).name.clone());
        return;
    }
    if let Some(r) = road(s, p) {
        if !island {
            s.run.walked.insert(r.to.into());
        }
        let lead = &mut s.party[0];
        if species_by_id(lead.species_id).distinctive == r.gift {
            lead.mood = Mood::Eager;
        }
    }
    let from = std::mem::replace(&mut s.player.map_id, p.target_map.clone());
    s.player.x = p.target_x;
    s.player.y = p.target_y;
    s.toast = Some(world.map(&p.target_map).name.clone());
    if !island {
        crate::folk::crossed(s, &from);
    }
}
