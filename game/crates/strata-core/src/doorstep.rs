//! The boat, and the small island before the mainland. One thing at a time, each learned by
//! doing it: walk, meet somebody, befriend or challenge them, feel what a distinctive is
//! for, spend a lesson at a gate, and open the journal. There is no way back, and nothing on
//! it that can be got wrong for good. `tests/doorstep.rs` plays it every way there is.

use crate::dialogue::{close_dialogue, make_dialogue, open_dialogue, DialogueEffect};
use crate::folk::Said;
use crate::species::{species_by_id, species_by_slug};
use crate::state::{Companion, Dir, GameState, ItemKind, Mode, Mood};

pub const FERN: &str = "doorstep_fern";
pub const NOTE: &str = "doorstep_note";

/// Where the boat puts you down, and where you wake if a meeting there goes badly.
pub const SHORE: (i32, i32) = (5, 17);

/// All that is told before anything is done. Ten lines, and no more.
const CROSSING: [&str; 10] = [
    "\"Sit in the middle, please. The boat likes to know where everyone is.\"",
    "\"That is Strata ahead: a low shore, and four countries behind it, one of them mostly underneath.\"",
    "\"The people who live there are part animal and part stone, and a few are mainly an idea. They were here first.\"",
    "\"You are new. It shows. Nobody will mind, though they will mention it.\"",
    "\"You do not catch anybody here. You meet them. Most mean you no harm. Some do.\"",
    "\"Befriend them, learn from them, travel with them, or challenge them. They expect to be reckoned with. Nobody here is anybody's collection.\"",
    "\"What you have come to do is cross the country to the Stair.\"",
    "\"What the Stair is, I could not tell you. I only do the water.\"",
    "\"First, the Doorstep. It is a small island and in no hurry. I shall be round the other side of it, with the boat.\"",
    "\"Turn your head and look about. Looking is free. Then forward is forward. Off you go.\"",
];

/// A new run opens here, with nothing in the bag. Somebody who has finished before may go
/// straight across.
pub fn begin(s: &mut GameState) {
    s.inventory.clear();
    s.player.map_id = "doorstep".into();
    (s.player.x, s.player.y) = SHORE;
    s.player.facing = Dir::Up;
    let choices = if s.run.echo.is_some() {
        vec![("Go by the Doorstep", "door:walk"), ("Straight across, please", "door:skip")]
    } else {
        vec![]
    };
    open_dialogue(s, make_dialogue("crossing", "Portitor Lignite", Some("portitor-lignite"), CROSSING.to_vec(), choices, None));
}

/// Steps off the boat onto the mainland, into the middle of somebody else's sentence.
pub fn land(s: &mut GameState) {
    s.player.map_id = "shallows".into();
    (s.player.x, s.player.y) = (14, 27);
    s.player.facing = Dir::Up;
    s.run.clock = Some(0);
    for (item, qty) in [(ItemKind::SaltBiscuit, 2), (ItemKind::Tidestone, 2), (ItemKind::StrataTonic, 1)] {
        s.add_item(item, qty);
    }
    open_dialogue(s, make_dialogue("landing", "Hydra Halite", Some("hydra-halite"), vec![
        "\"—and I said BYOS, it's on the card, and they said bring your own what, and I said, well, exactly.\"",
        "Five small heads of salt are all talking to one long string of beads. One of them notices you, and then they all do.",
        "\"Is that the W.C.A.? It's early. It's still got its boat legs. Hello! It's a wedding. It's today. Noon, by the Roundel.\"",
        "\"You needn't have been asked. Nobody was asked. Come and stand somewhere.\"",
    ], vec![], None));
}

pub(crate) fn talk(s: &GameState, id: &str) -> Option<Said> {
    let met = |flag: &str| s.has_flag(flag);
    Some(match id {
        "door_lophius" if !met("door_met") => Said::of("door_meet", &[
            "Somebody round is sitting in the only gap in the trees, with a small lit lamp held out over the grass.",
            "\"Oh! You walked straight into me,\" says Lophius Geode. \"That's right. That's how it's done. Now we've met.\"",
            "\"I'm fishing. I haven't caught anything. You don't, here. But they come and look at the lamp, and we talk.\"",
            "\"I'll shift up. There's somebody further on who's been wanting to be asked something.\"",
        ]).then("door_met"),
        "door_lophius" => Said::of("door_fishing", &["Lophius Geode is holding the lamp out over the water. Something in the water is holding one back."]),
        "door_fern" => Said::of("door_ask", &[
            "A small green horse is standing in the way with its tail wound up, looking at you, and then at your boots.",
            "Hippocampus Fern would like to know which sort of person you are. Either sort will do.",
        ]).ask(&[("Try to make a friend of it", "door:friend"), ("Challenge it", "door:challenge")]),
        "door_furca" if !met("door_note") => Said::of("door_march", &[
            "\"One, two, four! One, two, four!\" Somebody square is marching on the spot, in three boots, across the whole of the path.",
            "Fern goes very quiet beside you. Quiet is what Fern is made of, and noise is what this is made of. One of those is going to be hard on the other.",
            "\"Stand your ground!\" shouts Furca Rutile, delighted. \"It's more fun!\"",
        ]).then("start_door_note"),
        "door_furca" => Said::of("door_rest", &[
            "\"One, two, four,\" says Furca Rutile, much more softly. Fern has that effect.",
            "\"Get your friend to the basin. It'll have learned something from that. They do, if you stop long enough to let them.\"",
        ]),
        "door_portitor" if !met("door_journal") => Said::of("door_pier", &[
            "Portitor Lignite is asleep standing up, which is how ferrymen do it. The boat wakes first.",
            "\"There you are. One more thing, and then the water. You have a journal, in with whatever you carry.\"",
            "\"It keeps a map, and the map is honest. It knows where you have stood, and nothing else. Look now, while there is not much in it.\"",
        ]).ask(&[("Look in the journal", "door:journal")]),
        "door_portitor" => Said::of("door_boat", &["\"In you get. Mind the third plank.\" You look. There is no third plank."]),
        _ => return None,
    })
}

pub fn answer(s: &mut GameState, what: &str) -> DialogueEffect {
    let mut eff = DialogueEffect::default();
    let fern = species_by_slug("hippocampus-fern").map_or(0, |sp| sp.id);
    match what {
        "skip" => {
            close_dialogue(s);
            land(s);
            eff.sound = Some("door");
        }
        "friend" | "challenge" => {
            close_dialogue(s);
            s.toast = Some(if what == "friend" { "Act kindly until it trusts you. Then Befriend." } else { "Fight, until one of you has had enough." }.into());
            eff.start_battle = Some((fern, 1, false, FERN));
        }
        "journal" => {
            close_dialogue(s);
            s.set_flag("door_journal");
            s.mode = Mode::Menu;
            s.menu_tab = 3;
            s.menu_cursor = 0;
            eff.sound = Some("chime");
        }
        _ => {
            close_dialogue(s);
            s.toast = Some("The Doorstep.".into());
        }
    }
    eff
}

pub fn finish(s: &mut GameState, action: &str) -> Option<DialogueEffect> {
    match action {
        "door_met" => {
            s.set_flag("door_met");
            Some(DialogueEffect::default())
        }
        "start_door_note" => {
            let furca = species_by_slug("furca-rutile")?.id;
            Some(DialogueEffect { start_battle: Some((furca, 1, false, NOTE)), ..Default::default() })
        }
        _ => None,
    }
}

/// Fern comes along either way. A fair match is one way of being introduced.
pub fn won(s: &mut GameState, tag: &str) -> Option<String> {
    match tag {
        FERN => {
            s.set_flag("door_fern");
            let fern = species_by_slug("hippocampus-fern")?;
            let asked = s.party.iter().any(|c| c.species_id == fern.id);
            if !asked {
                s.party.push(Companion::new(fern.id, 1, 10, "The Doorstep"));
                s.mark_befriended(fern.id);
            }
            let c = s.party.iter_mut().find(|c| c.species_id == fern.id)?;
            c.mood = Mood::Eager;
            Some(if asked { "It means to come with you. You are not consulted." } else { "It gets up, looks you over, and comes along." }.into())
        }
        NOTE => {
            s.set_flag("door_note");
            let lead = species_by_id(s.party.first()?.species_id).name;
            Some(format!("It stands aside, well pleased. {lead} could learn from that. There is a basin just past it."))
        }
        _ => None,
    }
}
