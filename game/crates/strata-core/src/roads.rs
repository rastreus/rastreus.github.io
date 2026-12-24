//! Field lessons belong to the walker in front. The desk reads the same
//! roads as the gates, including their landing squares and story locks.
use crate::dialogue::{make_dialogue, open_dialogue};
use crate::state::{DialogueChoice, GameState};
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

pub fn blocked(s: &mut GameState, p: &PortalDef) {
    if let Some(r) = ROADS
        .iter()
        .find(|r| r.from == s.player.map_id && r.to == p.target_map)
    {
        if r.open(s) && !s.party.is_empty() {
            let id = format!("learn:{}", r.to);
            let name = crate::species_by_id(s.party[0].species_id).name;
            open_dialogue(
                s,
                make_dialogue(
                    "field_lesson",
                    r.gift.name(),
                    None,
                    vec![
                        r.line,
                        &format!(
                            "Teach {name} {}? The road will appear in your cottage notebook.",
                            r.gift.name()
                        ),
                    ],
                    vec![(r.practice, &id), ("Step back", "leave")],
                    None,
                ),
            );
            return;
        }
        s.toast = Some(
            if r.to == "quiet_rim" {
                "Speak to Excubitor."
            } else {
                "Limen holds all four roads."
            }
            .into(),
        );
    } else {
        s.toast = Some("Still asleep.".into());
    }
}

pub fn desk(s: &GameState) -> Vec<DialogueChoice> {
    let mut choices = vec![];
    for r in ROADS.iter().filter(|r| r.open(s) && r.learned(s)) {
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
            s.party.first_mut()?.roads.insert(r.gift);
            s.toast = Some(format!("{} learned. Step through.", r.gift.name()));
            Some("chime".into())
        }
        "trace" if s.player.map_id == "cottage" && r.learned(s) => {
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
    s.player.map_id = p.target_map.clone();
    s.player.x = p.target_x;
    s.player.y = p.target_y;
    s.toast = Some(world.map(&p.target_map).name.clone());
}
