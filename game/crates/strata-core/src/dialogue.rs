use crate::doorstep;
use crate::folk;
use crate::graph;
use crate::raising;
use crate::species::{species_by_id, species_by_slug};
use crate::state::{
    Ability, Chime, Companion, DialogueChoice, DialogueState, GameState, ItemKind, KeyItem, Mode,
    Mood, StoryBeat,
};

pub struct DialogueEffect {
    pub sound: Option<&'static str>,
    pub start_battle: Option<(u8, u32, bool, &'static str)>,
    pub warp: Option<(&'static str, i32, i32)>,
    pub trigger_victory: bool,
}

impl Default for DialogueEffect {
    fn default() -> Self {
        Self {
            sound: None,
            start_battle: None,
            warp: None,
            trigger_victory: false,
        }
    }
}

pub fn make_dialogue(
    id: &str,
    speaker: &str,
    speaker_slug: Option<&str>,
    lines: Vec<&str>,
    choices: Vec<(&str, &str)>,
    after_action: Option<&str>,
) -> DialogueState {
    DialogueState {
        id: id.to_string(),
        speaker: speaker.to_string(),
        speaker_slug: speaker_slug.map(|s| s.to_string()),
        lines: lines.into_iter().map(|s| s.to_string()).collect(),
        line_idx: 0,
        choices: choices
            .into_iter()
            .map(|(l, n)| DialogueChoice {
                label: l.to_string(),
                next_id: n.to_string(),
            })
            .collect(),
        choice_idx: 0,
        after_action: after_action.map(|s| s.to_string()),
    }
}

pub fn open_dialogue(state: &mut GameState, d: DialogueState) {
    state.dialogue = Some(d);
    state.mode = Mode::Dialogue;
    state.run.active = None;
}

/// Back to wherever the conversation started: the world, or a battle.
pub fn close_dialogue(state: &mut GameState) {
    state.dialogue = None;
    state.run.active = None;
    state.mode = if state.battle.is_some() {
        Mode::Battle
    } else {
        Mode::Overworld
    };
}

/// The after-action that begins each story battle.
pub fn battle_action_for(tag: &str) -> Option<&'static str> {
    Some(match tag {
        "threshold" => "start_threshold_battle",
        "chime_growth" => "start_radix_battle",
        "chime_stone" => "start_chorus_battle",
        "libra_vault" => "start_libra_battle",
        "chime_deep" => "start_cetus_battle",
        "chime_sky" => "start_custos_battle",
        "ordeal" => "start_ordeal_battle",
        "road_back" => "start_roadback_battle",
        "resurrection" => "start_mola_battle",
        _ => return None,
    })
}

/// Where the parcel in hand goes next. Everyone who gives directions reads them here.
fn next_exchange(state: &GameState) -> &'static str {
    let hand = |k| state.has_key(k);
    if hand(KeyItem::OpalPenny) {
        "Claviger waits in the Sky for your Opal Penny."
    } else if hand(KeyItem::WovenOarCloth) {
        "Portitor needs that cloth at the village pier."
    } else if hand(KeyItem::AmberBead) {
        "Textrix in the Folded Loom Vault can weave that bead into a fare."
    } else if hand(KeyItem::FlintSpark) {
        "Agaricus in the Grown Country has a cold kettle."
    } else if hand(KeyItem::GlimmerSpore) {
        "Corvus in Tide Village collects just such a dust."
    } else {
        "Begin with a Glimmer Spore in the Conservatory. Even a key must grow from something."
    }
}

/// Builds an NPC's opening conversation without mutating `state`, returning any flag and story
/// beat that speaking to them records.
fn build_npc_dialogue(
    state: &GameState,
    npc_id: &str,
) -> Option<(DialogueState, Option<(&'static str, Option<StoryBeat>)>)> {
    let mut touch: Option<(&'static str, Option<StoryBeat>)> = None;
    let d = match npc_id {
        "roundel_shrine" => {
            if state.has_flag("mola_awake") && !state.has_flag("elixir_returned") {
                // How she woke decides how the tide comes home.
                let home = &graph::resolve_ending(state).homecoming;
                make_dialogue(
                    "roundel_return",
                    "Strata Roundel",
                    Some("strata-roundel"),
                    home.iter().map(|s| s.as_str()).collect(),
                    vec![],
                    Some("complete_return"),
                )
            } else if state.has_flag("elixir_returned") {
                make_dialogue(
                    "roundel_done",
                    "Strata Roundel",
                    Some("strata-roundel"),
                    vec![
                        "The Roundel hums softly in the sunlit village.",
                        "The layers stay open.",
                    ],
                    vec![],
                    Some("heal_all"),
                )
            } else if state.has_flag("mentor_met") && state.has_flag("called_to_adventure") {
                make_dialogue(
                    "roundel_hum",
                    "Strata Roundel",
                    Some("strata-roundel"),
                    vec![
                        "You rest a hand on the emblem. It hums back whatever you have been bringing it.",
                        graph::hum(state),
                    ],
                    vec![],
                    Some("heal_all"),
                )
            } else {
                touch = Some(("called_to_adventure", Some(StoryBeat::CallToAdventure)));
                make_dialogue(
                    "roundel_call",
                    "Strata Roundel",
                    Some("strata-roundel"),
                    vec![
                        "You tap the framed stone emblem in the center of Tide Village.",
                        "Usually it answers with a calm, tide-shaped hum. Today it gives a tiny, polite cough.",
                        "\"Mola Strata has slept too deeply,\" it says. \"The four chimes—Growth, Stone, Deep, and Sky—have gone flat.\"",
                        "\"Nautilus Cairn keeps the ledgers—unless the quilt holds you first.\"",
                    ],
                    vec![],
                    Some("heal_all"),
                )
            }
        }
        "cottage_bed" => {
            if state.has_flag("called_to_adventure") && !state.has_flag("refusal_seen") {
                make_dialogue(
                    "refusal_bed",
                    "Your Quilt",
                    Some("baiulus-dunite"),
                    vec![
                        "It is an unusually compelling quilt. The tide has stopped, yes, but the pillow is warm.",
                        "Do you stay in bed a little longer?",
                    ],
                    vec![
                        ("Stay a little longer", "refusal_linger"),
                        ("Get up and face the shore", "refusal_resolve"),
                    ],
                    None,
                )
            } else {
                make_dialogue(
                    "cottage_rest",
                    "Your Quilt",
                    None,
                    vec![
                        "You take a brisk, restorative nap.",
                        "Rested.",
                    ],
                    vec![],
                    Some("heal_all"),
                )
            }
        }
        "cottage_desk" => {
            let mut lines = vec![
                "Your notebook reads: 'Day 1: drew a sunfish. Day 2: sunfish blinked at me. Day 3: tide went quiet.'",
                "Marginal note: 'Watch first. Not every meeting is a fight.'",
            ];
            // A page from a run this one has no way of knowing about.
            if let Some(e) = state.run.echo.as_deref().and_then(|id| graph::graph().ending(id)) {
                lines.push("One page near the back is in your handwriting. You do not remember writing it.");
                lines.push(&e.echo);
            }
            let roads = crate::roads::desk(state);
            let inked = state.party.first().filter(|_| !roads.is_empty()).map(|c| {
                format!("The last pages are the roads {} knows.", species_by_id(c.species_id).name)
            });
            lines.extend(inked.as_deref());
            let mut d = make_dialogue("cottage_desk", "Tide Journal", None, lines, vec![], None);
            d.choices = roads;
            d
        }
        "nautilus_mentor" => {
            if !state.has_flag("called_to_adventure") || !state.has_flag("refusal_seen") {
                let line = if state.has_flag("called_to_adventure") {
                    "Go home to your quilt first. A road should know what it costs you to leave."
                } else {
                    "The Roundel in the village has been clearing its throat all morning."
                };
                make_dialogue("mentor_wait", "Nautilus Cairn", Some("nautilus-cairn"), vec![line], vec![], None)
            } else if !state.has_flag("mentor_met") {
                let fern = state.party.iter().any(|c| species_by_id(c.species_id).slug == "hippocampus-fern");
                make_dialogue(
                    "mentor_first",
                    "Nautilus Cairn",
                    Some("nautilus-cairn"),
                    vec![
                        "\"Ah. You brought the tide-quiet look on your face,\" says Nautilus Cairn, adjusting three river stones.",
                        "\"Mola Strata dreams beneath all sixty-four shapes. When she sleeps too hard, the layers drift out of tune.\"",
                        if fern {
                            "\"Take the Field Glass and some Tidestones. You have made a friend already, I see. That is the hard part done.\""
                        } else {
                            "\"Take the Field Glass, some Tidestones, and Hippocampus Fern.\""
                        },
                        "\"The glass shows what a creature is fond of. Some will talk, too, if you think to Speak.\"",
                        "\"Strike if you must—or listen until they answer. Limen Travertine holds the gate.\"",
                    ],
                    vec![],
                    Some("grant_mentor_gift"),
                )
            } else if state.player.chimes.len() < 4 {
                let key = if state.has_flag("trading_complete") {
                    "\"Four chimes lift the latch. Claviger's key is in your pocket already.\"".to_string()
                } else {
                    format!("\"Four chimes lift the latch. Claviger keeps the key. {}\"", next_exchange(state))
                };
                make_dialogue(
                    "mentor_progress",
                    "Nautilus Cairn",
                    Some("nautilus-cairn"),
                    vec![
                        "\"Your ledger looks sharper already. Keep listening to the layers.\"",
                        &key,
                    ],
                    vec![],
                    Some("heal_all"),
                )
            } else {
                let key = if state.has_flag("trading_complete") {
                    "\"Take Claviger's key to Excubitor in the Sky.\"".to_string()
                } else {
                    format!("\"The latch is lifted. Claviger still keeps the key. {}\"", next_exchange(state))
                };
                make_dialogue(
                    "mentor_ready",
                    "Nautilus Cairn",
                    Some("nautilus-cairn"),
                    vec![
                        "\"All four chimes! The middle river stone just vibrated off its mark.\"",
                        &key,
                    ],
                    vec![],
                    Some("heal_all"),
                )
            }
        }
        "limen_npc" => {
            if !state.has_flag("mentor_met") {
                make_dialogue(
                    "limen_early",
                    "Limen Travertine",
                    Some("limen-travertine"),
                    vec![
                        "A stone colossus sits across the east lane with a doorway right through its chest.",
                        "\"Not yet,\" it rumbles. \"The Roundel and Nautilus first. Doors like introductions.\"",
                    ],
                    vec![],
                    None,
                )
            } else if !state.has_flag("threshold_crossed") {
                if !state.has_flag("refusal_seen") {
                    make_dialogue(
                        "limen_hesitate",
                        "Limen Travertine",
                        Some("limen-travertine"),
                        vec![
                            "\"Once you step through me, the shallows are behind you,\" Limen Travertine says gently.",
                            "\"Still sure? Even a small hesitation counts as honesty.\"",
                        ],
                        vec![
                            ("Maybe I'm too small for this", "limen_refuse"),
                            ("I'm ready to cross", "limen_trial"),
                        ],
                        None,
                    )
                } else {
                    make_dialogue(
                        "limen_ready",
                        "Limen Travertine",
                        Some("limen-travertine"),
                        vec![
                            "\"Welcome back. Before the doorway swings wide, let's see how you meet a stranger.\"",
                            "\"Persona Mica loves a steady mirror. Show it kindness—or a fair match.\"",
                        ],
                        vec![],
                        Some("start_threshold_battle"),
                    )
                }
            } else {
                make_dialogue(
                    "limen_open",
                    "Limen Travertine",
                    Some("limen-travertine"),
                    vec![
                        "\"The threshold stays ajar for you, traveler. Good luck out in the strata.\"",
                        "\"Four roads, and a keeper at the far end of each. A road asks something of whoever goes in front. Take them in any order.\"",
                    ],
                    vec![],
                    None,
                )
            }
        }
        "baiulus_npc" => make_dialogue(
            "baiulus_npc",
            "Baiulus Dunite",
            Some("baiulus-dunite"),
            vec![
                "You squeeze behind the northwest trees and discover a bearded giant holding Tide Village on a leather strap.",
                "\"Oh! Hello. Please don't jump too hard near the pier—it tickles my shoulder.\"",
                "Baiulus slips a spare Tidestone into your pocket for stepping lightly.",
            ],
            vec![],
            Some("baiulus_gift"),
        ),
        "corvus_npc" => {
            if state.has_key(KeyItem::GlimmerSpore) {
                make_dialogue(
                    "corvus_trade",
                    "Corvus Flint",
                    Some("corvus-flint"),
                    vec![
                        "\"Caw. Is that a genuine Glimmer Spore from the Conservatory?\"",
                        "\"Marvelously dusty! Here—take this Flint Spark. Agaricus Jasper in the Grown Country loves warming spore-tea with it.\"",
                    ],
                    vec![],
                    Some("trade_1_flint"),
                )
            } else if state.has_flag("trade_1_done") {
                make_dialogue(
                    "corvus_after",
                    "Corvus Flint",
                    Some("corvus-flint"),
                    vec![
                        "\"That spore glows like a polite tiny moon. Tell Agaricus I said caw.\"",
                    ],
                    vec![],
                    None,
                )
            } else {
                make_dialogue(
                    "corvus_hint",
                    "Corvus Flint",
                    Some("corvus-flint"),
                    // Nothing is asked for before there is a way to go and get it.
                    vec![if state.has_flag("threshold_crossed") {
                        "\"I trade only in sharp ideas and shiny dust. If you find a Glimmer Spore in the Grown Country's Conservatory, bring it here!\""
                    } else {
                        "\"I trade only in sharp ideas and shiny dust. You have neither on you. Go somewhere, and come back with some of it on your boots.\""
                    }],
                    vec![],
                    None,
                )
            }
        }
        "strix_npc" => {
            if state.has_flag("sopor_visited") && !state.has_flag("strix_quest_done") {
                make_dialogue(
                    "strix_reward",
                    "Strix Burl",
                    Some("strix-burl"),
                    vec![
                        "\"You heard Sopor Granite dreaming in The Deep? Marvelous.\"",
                        "\"Take this Owl Feather. Every creature listens a little closer when you speak softly.\"",
                    ],
                    vec![],
                    Some("complete_strix_quest"),
                )
            } else if state.has_flag("strix_quest_done") {
                make_dialogue(
                    "strix_after",
                    "Strix Burl",
                    Some("strix-burl"),
                    vec![
                        "Strix Burl blinks slowly. Its tree-ring eyes look well-rested.",
                    ],
                    vec![],
                    None,
                )
            } else if !state.has_flag("threshold_crossed") {
                make_dialogue(
                    "strix_early",
                    "Strix Burl",
                    Some("strix-burl"),
                    vec!["\"Hoo. You are new. When Limen has let you by, there is somebody I should like listened to.\""],
                    vec![],
                    None,
                )
            } else {
                make_dialogue(
                    "strix_quest",
                    "Strix Burl",
                    Some("strix-burl"),
                    vec![
                        "\"Hoo. Down in The Deep sleeps Sopor Granite. Nobody checks if its pine trees are humming nicely.\"",
                        "\"Go listen to Sopor once, then come tell me how it rests. I'll trade you a lucky Owl Feather.\"",
                    ],
                    vec![],
                    Some("start_strix_quest"),
                )
            }
        }
        "spore_pickup" => {
            if !state.has_flag("spore_taken") {
                make_dialogue(
                    "spore_get",
                    "Physarum Ochre",
                    Some("physarum-ochre"),
                    vec![
                        "Six tiny lobes nudge a glowing puff across the conservatory floor.",
                        "\"Take a Glimmer Spore! We solved three mazes just to grow this batch.\"",
                        "Dry dust clings to your palm, faintly warm.",
                    ],
                    vec![],
                    Some("grant_spore"),
                )
            } else {
                make_dialogue(
                    "spore_after",
                    "Physarum Ochre",
                    Some("physarum-ochre"),
                    vec![
                        "\"All six lobes agree: your satchel smells like adventure and salt biscuits.\"",
                    ],
                    vec![],
                    None,
                )
            }
        }
        "lycoperdon_npc" => make_dialogue(
            "lycoperdon_npc",
            "Lycoperdon Chalk",
            Some("lycoperdon-chalk"),
            vec![
                "The puffball sighs in its sleep. Three tiny spores blink hello and float back down.",
                "You feel calmer just standing beside it.",
            ],
            vec![],
            Some("heal_all"),
        ),
        "agaricus_npc" => {
            if state.has_key(KeyItem::FlintSpark) {
                make_dialogue(
                    "agaricus_trade",
                    "Agaricus Jasper",
                    Some("agaricus-jasper"),
                    vec![
                        "\"Oh my, a crisp Flint Spark! Just right for simmering tea beneath the cap.\"",
                        "\"Take this Amber Bead in return. Textrix Chrysotile in Stone Country's Loom Vault admires fine beads.\"",
                    ],
                    vec![],
                    Some("trade_2_amber"),
                )
            } else if state.has_flag("trade_2_done") {
                make_dialogue(
                    "agaricus_after",
                    "Agaricus Jasper",
                    Some("agaricus-jasper"),
                    vec![
                        "\"Sip slowly, travel kindly, and tell Radix Peat not to pout.\"",
                    ],
                    vec![],
                    None,
                )
            } else {
                make_dialogue(
                    "agaricus_hint",
                    "Agaricus Jasper",
                    Some("agaricus-jasper"),
                    vec![
                        "\"The kettle's cold today. If Corvus Flint back in Tide Village shares a Flint Spark, I'd trade something sweet.\"",
                    ],
                    vec![],
                    None,
                )
            }
        }
        "drosera_guard" => make_dialogue(
            "drosera_guard",
            "Drosera Amber",
            Some("drosera-amber"),
            vec![
                "\"Don't mind the sticky lashes—they're purely decorative today.\"",
                "\"Be patient with the roots. Shouting only tickles them.\"",
            ],
            vec![],
            None,
        ),
        "radix_boss" => {
            if state.has_flag("chime_growth") {
                make_dialogue(
                    "radix_after",
                    "Radix Peat",
                    Some("radix-peat"),
                    vec![
                        "\"The soil hums in tune again. Step across any bramble you meet—the vines know you.\"",
                    ],
                    vec![],
                    None,
                )
            } else {
                make_dialogue(
                    "radix_intro",
                    "Radix Peat",
                    Some("radix-peat"),
                    vec![
                        "Beneath black peat, a folded root-mind opens one solemn eye.",
                        "\"Everything above rushes. Nothing listens down here anymore. Prove you can hold still!\"",
                    ],
                    vec![],
                    Some("start_radix_battle"),
                )
            }
        }
        "vigil_npc" => make_dialogue(
            "vigil_npc",
            "Vigil Dolerite",
            Some("vigil-dolerite"),
            vec![
                "\"Three eyes, three horizons.\"",
                "\"Keep an eye out for Tessera Slate inside—it's terribly awake.\"",
            ],
            vec![],
            None,
        ),
        "arcus_npc" => make_dialogue(
            "arcus_npc",
            "Arcus Karst",
            Some("arcus-karst"),
            vec![
                "The walking limestone ridge carefully avoids stepping on a daisy.",
                "\"Chorus Tufa's ten pipes sound flat since Mola fell deep asleep. Lend it a good ear!\"",
            ],
            vec![],
            None,
        ),
        "chorus_boss" => {
            if state.has_flag("chime_stone") {
                make_dialogue(
                    "chorus_after",
                    "Chorus Tufa",
                    Some("chorus-tufa"),
                    vec![
                        "All ten pipes hum a warm major chord. Cracked stone parts readily for your Resonant Tap.",
                    ],
                    vec![],
                    None,
                )
            } else {
                make_dialogue(
                    "chorus_intro",
                    "Chorus Tufa",
                    Some("chorus-tufa"),
                    vec![
                        "Ten stone pipes inhale together.",
                        "\"Do you even know how to carry a tune?! Listen closely, small traveler!\"",
                    ],
                    vec![],
                    Some("start_chorus_battle"),
                )
            }
        }
        "textrix_npc" => {
            if state.has_key(KeyItem::AmberBead) {
                make_dialogue(
                    "textrix_trade",
                    "Textrix Chrysotile",
                    Some("textrix-chrysotile"),
                    vec![
                        "The weaver's eyes stay shut, yet every eye in her cloth brightens at the Amber Bead.",
                        "\"Lovely weight for a shuttle! Take this Woven Oar-Cloth. Portitor Lignite down at The Deep needs a fresh sail-wrap.\"",
                    ],
                    vec![],
                    Some("trade_3_cloth"),
                )
            } else if state.has_flag("trade_3_done") {
                make_dialogue(
                    "textrix_after",
                    "Textrix Chrysotile",
                    Some("textrix-chrysotile"),
                    vec![
                        "\"Clack, hum, weft, warp. You're doing splendidly.\"",
                    ],
                    vec![],
                    None,
                )
            } else {
                make_dialogue(
                    "textrix_hint",
                    "Textrix Chrysotile",
                    Some("textrix-chrysotile"),
                    vec![
                        "\"I weave stone thread by ear. If you ever bring an Amber Bead from the Grown Country, I have fine Oar-Cloth to trade.\"",
                    ],
                    vec![],
                    None,
                )
            }
        }
        "tessera_npc" => {
            if state.has_flag("tessera_done") {
                make_dialogue(
                    "tessera_after",
                    "Tessera Slate",
                    Some("tessera-slate"),
                    vec![
                        "\"Still the only tile wide awake. Honestly, I enjoy the breeze.\"",
                    ],
                    vec![],
                    None,
                )
            } else {
                make_dialogue(
                    "tessera_quest",
                    "Tessera Slate",
                    Some("tessera-slate"),
                    vec![
                        "\"Oh! Someone who walks gently! All my neighbors are fast asleep in the floor, and I popped loose!\"",
                        "\"Will you tell me a story from the surface—or help me wiggle back down?\"",
                    ],
                    vec![
                        ("Tell a tide story", "tessera_story"),
                        ("Offer a spare pebble wedge", "tessera_wedge"),
                    ],
                    None,
                )
            }
        }
        "libra_guard" => {
            if state.has_flag("libra_settled") {
                make_dialogue(
                    "libra_after",
                    "Libra Zircon",
                    Some("libra-zircon"),
                    vec![
                        "Circle and square float dead-level. \"Balanced travel, friend.\"",
                    ],
                    vec![],
                    None,
                )
            } else {
                make_dialogue(
                    "libra_intro",
                    "Libra Zircon",
                    Some("libra-zircon"),
                    vec![
                        "A circle and square bob nervously on a stone beam.",
                        "\"Careful! Every step must balance the vault. Care to test your poise?\"",
                    ],
                    vec![],
                    Some("start_libra_battle"),
                )
            }
        }
        "portitor_shallows" | "portitor_deep" => {
            if state.has_key(KeyItem::WovenOarCloth) {
                make_dialogue(
                    "portitor_trade",
                    "Portitor Lignite",
                    Some("portitor-lignite"),
                    vec![
                        "\"Now that is a proper Woven Oar-Cloth! My watching boat approves.\"",
                        "\"Take this Opal Penny. Claviger Hematite up in The Sky keeps the iron key ring for anyone carrying opal fare.\"",
                    ],
                    vec![],
                    Some("trade_4_penny"),
                )
            } else if state.has_flag("trade_4_done") {
                make_dialogue(
                    "portitor_after",
                    "Portitor Lignite",
                    Some("portitor-lignite"),
                    vec![
                        "\"Boat's dry, fare is paid. The pier is open.\"",
                    ],
                    vec![],
                    None,
                )
            } else {
                make_dialogue(
                    "portitor_hint",
                    "Portitor Lignite",
                    Some("portitor-lignite"),
                    if !state.has_flag("threshold_crossed") {
                        vec!["\"The water runs between here and the Deep. Not yet, though. See Limen first, about being let out.\""]
                    } else { vec![
                        "\"The water runs between here and the Deep.\"",
                        "\"Oh—and if you ever spot Woven Oar-Cloth in the Stone Vault, I'll pay you in opal coin.\"",
                    ] },
                    vec![],
                    None,
                )
            }
        }
        "sopor_npc" => {
            touch = Some(("sopor_visited", None));
            make_dialogue(
                "sopor_sleep",
                "Sopor Granite",
                Some("sopor-granite"),
                vec![
                    "A hill of granite rises and falls softly. Pine trees sway along its dreaming back.",
                    "Even in sleep, it breathes calm.",
                ],
                vec![],
                Some("heal_all"),
            )
        }
        "talpa_npc" => make_dialogue(
            "talpa_sleep",
            "Talpa Anthracite",
            Some("talpa-anthracite"),
            vec![
                "Talpa sleeps deeply in warm coal rubble, eyes shut tight, pale hands curled like mittens.",
                "You decide not to wake it. Somehow you feel rested too.",
            ],
            vec![],
            None,
        ),
        "cetus_boss" => {
            if state.has_flag("chime_deep") {
                make_dialogue(
                    "cetus_after",
                    "Cetus Marl",
                    Some("cetus-marl"),
                    vec![
                        "Cetus hums gently through the silt. Your Lantern Lure parts dark mist effortlessly.",
                    ],
                    vec![],
                    None,
                )
            } else {
                make_dialogue(
                    "cetus_intro",
                    "Cetus Marl",
                    Some("cetus-marl"),
                    vec![
                        "A whale bedded with seafloor fossils opens one vast, heavy-lidded eye.",
                        "\"Little lantern-walker... do you remember the rhythm beneath the waves?\"",
                    ],
                    vec![],
                    Some("start_cetus_battle"),
                )
            }
        }
        "claviger_npc" => {
            if state.has_key(KeyItem::OpalPenny) {
                make_dialogue(
                    "claviger_trade",
                    "Claviger Hematite",
                    Some("claviger-hematite"),
                    vec![
                        "Its keyhole pupil dilates with delight at the Opal Penny.",
                        "\"Exact fare! Take this Hematite Key AND this Strata Charm—it makes every kind word land deeper.\"",
                    ],
                    vec![],
                    Some("trade_5_key"),
                )
            } else if state.has_flag("trade_5_done") {
                make_dialogue(
                    "claviger_after",
                    "Claviger Hematite",
                    Some("claviger-hematite"),
                    vec![
                        "\"Every door worth opening loves a good key. Safe climb to the Rim!\"",
                    ],
                    vec![],
                    None,
                )
            } else {
                make_dialogue(
                    "claviger_hint",
                    "Claviger Hematite",
                    Some("claviger-hematite"),
                    vec![
                        "\"Clink! Excubitor's lock takes a key of mine. Bring me an Opal Penny from Portitor Lignite, and there's a Strata Charm in it too.\"",
                    ],
                    vec![],
                    None,
                )
            }
        }
        "grus_npc" => make_dialogue(
            "grus_npc",
            "Grus Iolite",
            Some("grus-iolite"),
            vec![
                "The crane dips a constellation-dark wing toward the center spire.",
                "\"Listen past the iron wind.\"",
            ],
            vec![],
            None,
        ),
        "custos_boss" => {
            if state.has_flag("chime_sky") {
                make_dialogue(
                    "custos_after",
                    "Custos Pallasite",
                    Some("custos-pallasite"),
                    vec![
                        "\"Four chimes ring as one.\"",
                    ],
                    vec![],
                    None,
                )
            } else {
                make_dialogue(
                    "custos_intro",
                    "Custos Pallasite",
                    Some("custos-pallasite"),
                    vec![
                        "The crescent-headed keeper swings a small dark sun on a silver thread.",
                        "\"You have walked far to reach the cold air. Show me why the tide deserves to wake.\"",
                    ],
                    vec![],
                    Some("start_custos_battle"),
                )
            }
        }
        "excubitor_npc" => {
            if state.player.chimes.len() >= 4 && !state.has_flag("excubitor_open")
                && !state.has_flag("trading_complete")
            {
                let line = format!("\"{}\"", next_exchange(state));
                make_dialogue("excubitor_key", "Excubitor Porphyry", Some("excubitor-porphyry"),
                    vec!["The four notes lift the latch. The lock still waits for Claviger's key.", &line], vec![], None)
            } else if state.player.chimes.len() >= 4 {
                touch = Some(("excubitor_open", Some(StoryBeat::ApproachInmostCave)));
                make_dialogue(
                    "excubitor_open",
                    "Excubitor Porphyry",
                    Some("excubitor-porphyry"),
                    vec![
                        "Growth. Stone. Deep. Sky. The latch lifts. Claviger's key turns of its own accord.",
                        "The little door in Excubitor Porphyry's flank swings ajar, revealing a warm stone stair upward.",
                        "\"Beyond lies the Quiet Rim.\"",
                    ],
                    vec![],
                    Some("open_rim_toast"),
                )
            } else {
                let count = state.player.chimes.len();
                let line = match count {
                    0 => "\"Four chimes sleep below: Growth, Stone, Deep, and Sky. Return when all four sing.\"",
                    1 => "\"I hear one chime—three remain quiet. Keep exploring the strata below.\"",
                    2 => "\"Two chimes ring together! Halfway there—find the last two guardians.\"",
                    _ => "\"Three chimes echo bright! Just one guardian left to awaken.\"",
                };
                // Both halves of the door are promised at once, so neither is a surprise.
                let mut lines = vec![line];
                if !state.has_flag("trading_complete") {
                    lines.push("\"The notes lift only the latch. The lock wants a key of Claviger's.\"");
                }
                make_dialogue(
                    "excubitor_locked",
                    "Excubitor Porphyry",
                    Some("excubitor-porphyry"),
                    lines,
                    vec![],
                    None,
                )
            }
        }
        "nidus_npc" => make_dialogue(
            "nidus_npc",
            "Nidus Lonsdaleite",
            Some("nidus-lonsdaleite"),
            vec![
                "Inside the seven-cell comb, every age of the brood watches you at once.",
                "\"Reticulum Perovskite isn't cruel—only taut.\"",
            ],
            vec![],
            None,
        ),
        "reticulum_boss" => {
            if state.has_flag("ordeal_won") {
                make_dialogue(
                    "reticulum_after",
                    "Reticulum Perovskite",
                    Some("reticulum-perovskite"),
                    vec![
                        "The twelve bones sit open like a quiet lantern frame.",
                    ],
                    vec![],
                    None,
                )
            } else {
                make_dialogue(
                    "reticulum_intro",
                    "Reticulum Perovskite",
                    Some("reticulum-perovskite"),
                    vec![
                        "Six eyes float inside twelve white bones, framing a single small dark heart.",
                        "\"If you wake the sleeper, every quiet layer must move again. Hold steady—this is the Ordeal.\"",
                    ],
                    vec![],
                    Some("start_ordeal_battle"),
                )
            }
        }
        "cervus_npc" => {
            if state.has_flag("ordeal_won") && !state.has_flag("road_back_cleared") && !state.has_flag("mola_awake") {
                touch = Some(("road_back_seen", Some(StoryBeat::RoadBack)));
                make_dialogue(
                    "cervus_roadback",
                    "Cervus Fulgurite",
                    Some("cervus-fulgurite"),
                    vec![
                        "Lightning-glass antlers crackle bright as morning paper.",
                        "\"You carry the Waking Chord! The fault lines are shifting fast—one startled shadow blocks the rise!\"",
                    ],
                    vec![],
                    Some("start_roadback_battle"),
                )
            } else {
                make_dialogue(
                    "cervus_idle",
                    "Cervus Fulgurite",
                    Some("cervus-fulgurite"),
                    vec![
                        "\"Mola Strata rests just ahead at the Crown Basin. Bring the Chord gently.\"",
                    ],
                    vec![],
                    None,
                )
            }
        }
        "mola_crown" => {
            if !state.has_flag("ordeal_won") {
                make_dialogue(
                    "mola_sleep",
                    "Mola Strata",
                    Some("mola-strata"),
                    vec![
                        "The great sunfish spirit sleeps beneath a slow paper-light swell.",
                        "The Waking Chord is still held.",
                    ],
                    vec![],
                    None,
                )
            } else if !state.has_flag("road_back_cleared") && !state.has_flag("mola_awake") {
                make_dialogue("mola_shadow", "Mola Strata", Some("mola-strata"),
                    vec!["A shadow lies across the Chord. Cervus is calling from the road."], vec![], None)
            } else if !state.has_flag("mola_awake") {
                make_dialogue(
                    "mola_wake_intro",
                    "Mola Strata",
                    Some("mola-strata"),
                    vec![
                        "You lift the Waking Chord toward the sleeping crest.",
                        "For a breathless second, the entire strata hold still—then Mola Strata turns, testing whether your heart is ready.",
                    ],
                    vec![],
                    Some("start_mola_battle"),
                )
            } else {
                make_dialogue(
                    "mola_awake_talk",
                    "Mola Strata",
                    Some("mola-strata"),
                    vec![
                        "\"Thank you for listening to the whole pile of stone,\" Mola Strata hums warmly.",
                        "\"The bright tide leads home to the Roundel.\"",
                    ],
                    vec![],
                    None,
                )
            }
        }
        _ => folk::talk(state, npc_id)?,
    };
    Some((d, touch))
}

/// Inspects an NPC's opening conversation and any grafted decision without mutating or cloning
/// `state`.
pub fn preview_npc_dialogue(
    state: &GameState,
    npc_id: &str,
) -> Option<(DialogueState, Option<(String, String)>)> {
    let (mut d, _) = build_npc_dialogue(state, npc_id)?;
    let active = graph::graft(state, &mut d);
    Some((d, active))
}

pub fn start_npc_dialogue(state: &mut GameState, npc_id: &str) -> Option<&'static str> {
    let (mut d, touch) = build_npc_dialogue(state, npc_id)?;
    d.lines.splice(0..0, folk::doing(state, npc_id).map(str::to_string));
    folk::heard(state, npc_id);
    if let Some((flag, beat)) = touch {
        if let Some(beat) = beat {
            state.advance_beat(beat);
        }
        state.set_flag(flag);
    }
    let active = graph::graft(state, &mut d);
    open_dialogue(state, d);
    state.run.active = active;
    Some("blip")
}

pub fn resolve_choice(state: &mut GameState, next_id: &str) -> DialogueEffect {
    let mut eff = DialogueEffect::default();
    if let Some(said) = next_id.strip_prefix("lesson:") {
        eff.sound = raising::answer(state, said).or(Some("cancel"));
        return eff;
    }
    if let Some(what) = next_id.strip_prefix("door:") {
        return doorstep::answer(state, what);
    }
    if let Some((d, sound)) = folk::answer(state, next_id) {
        eff.sound = Some(sound);
        open_dialogue(state, d);
        return eff;
    }
    let d = match next_id {
        "refusal_linger" => {
            state.advance_beat(StoryBeat::Refusal);
            state.set_flag("refusal_seen");
            state.set_flag("lingered");
            raising::rest(state);
            make_dialogue(
                "refusal_linger_done",
                "Baiulus Dunite",
                Some("baiulus-dunite"),
                vec![
                    "You pull the quilt up over your chin. For ten whole seconds, nothing happens at all.",
                    "Then, far below the floorboards, the hill gently sighs—and shifts an inch toward the sea.",
                    "A deep, kind voice murmurs: \"Rest well. I'll keep holding the village until you're ready.\"",
                    "You feel rested, brave enough to stand up, and oddly glad you waited a breath.",
                ],
                vec![],
                None,
            )
        }
        "refusal_resolve" => {
            state.advance_beat(StoryBeat::Refusal);
            state.set_flag("refusal_seen");
            raising::rest(state);
            make_dialogue(
                "refusal_resolve_done",
                "Your Quilt",
                None,
                vec![
                    "You stand up, hesitate for one honest heartbeat, and tie your boots anyway.",
                    "The shore waits.",
                ],
                vec![],
                None,
            )
        }
        "limen_refuse" => {
            state.advance_beat(StoryBeat::Refusal);
            state.set_flag("refusal_seen");
            make_dialogue(
                "limen_refuse_done",
                "Limen Travertine",
                Some("limen-travertine"),
                vec![
                    "\"Everyone who moves a mountain starts by wondering if they're too small,\" says Limen Travertine.",
                    "\"Catch your breath. When you're ready, step back up to my doorway.\"",
                ],
                vec![],
                None,
            )
        }
        "limen_trial" => {
            state.advance_beat(StoryBeat::Refusal);
            state.set_flag("refusal_seen");
            make_dialogue(
                "limen_trial_ready",
                "Limen Travertine",
                Some("limen-travertine"),
                vec![
                    "\"Then greet Persona Mica gently—or hold your own!\"",
                ],
                vec![],
                Some("start_threshold_battle"),
            )
        }
        "tessera_story" | "tessera_wedge" => {
            state.set_flag("tessera_done");
            state.add_item(ItemKind::PrismBiscuit, 1);
            state.add_item(ItemKind::Tidestone, 1);
            state.player.pebbles += 10;
            eff.sound = Some("chime");
            make_dialogue(
                "tessera_done_msg",
                "Tessera Slate",
                Some("tessera-slate"),
                vec![
                    "Tessera Slate settles happily, humming at the news of sun-warmed tide pools.",
                    "\"Take a Prism Biscuit and a Tidestone—thanks for noticing one awake tile!\"",
                ],
                vec![],
                None,
            )
        }
        _ => {
            close_dialogue(state);
            return eff;
        }
    };
    open_dialogue(state, d);
    eff
}

pub fn apply_after_action(state: &mut GameState, action: &str) -> DialogueEffect {
    let mut eff = DialogueEffect::default();
    match action {
        "heal_all" => {
            raising::rest(state);
            state.toast = Some("Rested.".to_string());
            eff.sound = Some("heal");
        }
        "grant_mentor_gift" => {
            if !state.has_flag("mentor_met") {
                state.set_flag("mentor_met");
                state.advance_beat(StoryBeat::MeetingMentor);
                state.add_key(KeyItem::FieldGlass);
                state.add_item(ItemKind::Tidestone, 3);
                state.add_item(ItemKind::SaltBiscuit, 2);
                let mut joins = false;
                if let Some(fern) = species_by_slug("hippocampus-fern") {
                    if !state.party.iter().any(|c| c.species_id == fern.id) {
                        let mut c = Companion::new(fern.id, 1, 0, "Cairn Study");
                        c.mood = Mood::Eager;
                        joins = true;
                        state.party.push(c);
                    }
                    state.mark_befriended(fern.id);
                }
                state.heal_all();
                state.toast = Some(if joins { "Field Glass · Tidestones · Hippocampus Fern." } else { "Field Glass · Tidestones." }.to_string());
                eff.sound = Some("chime");
            }
        }
        "baiulus_gift" => {
            if !state.has_flag("baiulus_gifted") {
                state.set_flag("baiulus_gifted");
                state.add_item(ItemKind::Tidestone, 2);
                state.add_item(ItemKind::PrismBiscuit, 1);
                state.toast = Some("Tidestones · Prism Biscuit.".to_string());
                eff.sound = Some("chime");
            }
        }
        "grant_spore" => {
            state.set_flag("spore_taken");
            state.add_key(KeyItem::GlimmerSpore);
            state.toast = Some("Glimmer Spore.".to_string());
            eff.sound = Some("chime");
        }
        "trade_1_flint" => {
            state.remove_key(KeyItem::GlimmerSpore);
            state.add_key(KeyItem::FlintSpark);
            state.set_flag("trade_1_done");
            state.toast = Some("Flint Spark.".to_string());
            eff.sound = Some("chime");
        }
        "trade_2_amber" => {
            state.remove_key(KeyItem::FlintSpark);
            state.add_key(KeyItem::AmberBead);
            state.set_flag("trade_2_done");
            state.toast = Some("Amber Bead.".to_string());
            eff.sound = Some("chime");
        }
        "trade_3_cloth" => {
            state.remove_key(KeyItem::AmberBead);
            state.add_key(KeyItem::WovenOarCloth);
            state.set_flag("trade_3_done");
            state.toast = Some("Woven Oar-Cloth.".to_string());
            eff.sound = Some("chime");
        }
        "trade_4_penny" => {
            state.remove_key(KeyItem::WovenOarCloth);
            state.add_key(KeyItem::OpalPenny);
            state.set_flag("trade_4_done");
            state.toast = Some("Opal Penny.".to_string());
            eff.sound = Some("chime");
        }
        "trade_5_key" => {
            state.remove_key(KeyItem::OpalPenny);
            state.add_key(KeyItem::HematiteKey);
            state.add_key(KeyItem::StrataCharm);
            state.set_flag("trade_5_done");
            state.set_flag("trading_complete");
            state.toast = Some("Hematite Key · Strata Charm.".to_string());
            eff.sound = Some("chime");
        }
        "start_strix_quest" => {
            state.set_flag("strix_quest_started");
            state.toast = Some("Sopor Granite sleeps below.".to_string());
        }
        "complete_strix_quest" => {
            state.set_flag("strix_quest_done");
            state.add_key(KeyItem::OwlFeather);
            state.toast = Some("Owl Feather.".to_string());
            eff.sound = Some("chime");
        }
        "start_threshold_battle" => {
            if let Some(sp) = species_by_slug("persona-mica") {
                eff.start_battle = Some((sp.id, 1, true, "threshold"));
            }
        }
        "start_radix_battle" => {
            if let Some(sp) = species_by_slug("radix-peat") {
                eff.start_battle = Some((sp.id, 2, true, "chime_growth"));
            }
        }
        "start_chorus_battle" => {
            if let Some(sp) = species_by_slug("chorus-tufa") {
                eff.start_battle = Some((sp.id, 3, true, "chime_stone"));
            }
        }
        "start_libra_battle" => {
            if let Some(sp) = species_by_slug("libra-zircon") {
                eff.start_battle = Some((sp.id, 3, true, "libra_vault"));
            }
        }
        "start_cetus_battle" => {
            if let Some(sp) = species_by_slug("cetus-marl") {
                eff.start_battle = Some((sp.id, 4, true, "chime_deep"));
            }
        }
        "start_custos_battle" => {
            if let Some(sp) = species_by_slug("custos-pallasite") {
                eff.start_battle = Some((sp.id, 5, true, "chime_sky"));
            }
        }
        "start_ordeal_battle" => {
            if let Some(sp) = species_by_slug("reticulum-perovskite") {
                eff.start_battle = Some((sp.id, 6, true, "ordeal"));
            }
        }
        "start_roadback_battle" => {
            if let Some(sp) = species_by_slug("eclipsis-tektite") {
                eff.start_battle = Some((sp.id, 6, true, "road_back"));
            }
        }
        "start_mola_battle" => {
            if let Some(sp) = species_by_slug("mola-strata") {
                eff.start_battle = Some((sp.id, 7, true, "resurrection"));
            }
        }
        "open_rim_toast" => {
            // The first time, the name of the act says it.
            if state.run.act_told == 3 {
                state.toast = Some("The stair stands open.".to_string());
            }
            eff.sound = Some("chime");
        }
        "complete_return" => {
            state.set_flag("elixir_returned");
            state.advance_beat(StoryBeat::ReturnWithElixir);
            let ending = graph::resolve_ending(state);
            state.run.ending = Some(ending.id.clone());
            state.ended_note = Some(ending.close.join(" "));
            eff.trigger_victory = true;
            eff.sound = Some("victory");
        }
        _ => {
            if let Some(done) = doorstep::finish(state, action).or_else(|| folk::finish(state, action)) {
                eff = done;
            }
        }
    }
    eff
}

pub fn grant_boss_victory_rewards(state: &mut GameState, boss_tag: &str) -> Vec<String> {
    let mut notes = Vec::new();
    match boss_tag {
        "threshold" => {
            state.set_flag("threshold_crossed");
            state.advance_beat(StoryBeat::CrossingThreshold);
            state.advance_beat(StoryBeat::TestsAlliesEnemies);
            notes.push("The stone door swings wide.".to_string());
        }
        "chime_growth" => {
            if !state.has_flag("chime_growth") {
                state.set_flag("chime_growth");
                state.player.chimes.insert(Chime::Growth);
                state.player.abilities.insert(Ability::VineStep);
                notes.push("Chime of Growth · Vine Step.".to_string());
            }
        }
        "chime_stone" => {
            if !state.has_flag("chime_stone") {
                state.set_flag("chime_stone");
                state.player.chimes.insert(Chime::Stone);
                state.player.abilities.insert(Ability::ResonantTap);
                notes.push("Chime of Stone · Resonant Tap.".to_string());
            }
        }
        "libra_vault" => {
            state.set_flag("libra_settled");
            state.add_item(ItemKind::PrismBiscuit, 1);
            notes.push("Libra Zircon settles level. Prism Biscuit.".to_string());
        }
        "chime_deep" => {
            if !state.has_flag("chime_deep") {
                state.set_flag("chime_deep");
                state.player.chimes.insert(Chime::Deep);
                state.player.abilities.insert(Ability::LanternLure);
                notes.push("Chime of Deep · Lantern Lure.".to_string());
            }
        }
        "chime_sky" => {
            if !state.has_flag("chime_sky") {
                state.set_flag("chime_sky");
                state.player.chimes.insert(Chime::Sky);
                state.player.abilities.insert(Ability::AetherStep);
                notes.push("Chime of Sky · Aether Step.".to_string());
            }
        }
        "ordeal" => {
            state.set_flag("ordeal_won");
            state.advance_beat(StoryBeat::Ordeal);
            state.advance_beat(StoryBeat::Reward);
            state.add_key(KeyItem::WakingChord);
            notes.push("Waking Chord.".to_string());
        }
        "road_back" => {
            state.set_flag("road_back_cleared");
            notes.push("The fault light calms.".to_string());
        }
        "resurrection" => {
            state.set_flag("mola_awake");
            state.advance_beat(StoryBeat::Resurrection);
            state.heal_all();
            notes.push("Mola Strata wakes.".to_string());
        }
        _ => notes.extend(doorstep::won(state, boss_tag)),
    }
    notes
}
