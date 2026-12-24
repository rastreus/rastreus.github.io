use serde::{Deserialize, Serialize};

use crate::dialogue::preview_npc_dialogue;
use crate::distinctive::Force;
use crate::graph;
use crate::raising::{lead, LESSONS};
use crate::species::{species_by_id, ALL_SPECIES};
use crate::state::{
    Ability, ActKind, BattleOutcome, Chime, Companion, GameState, ItemKind, KeyItem, Mode, StoryBeat,
};
use crate::world::World;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MapEntityView {
    pub kind: String,
    pub id: String,
    pub name: String,
    pub slug: Option<String>,
    pub svg_file: Option<String>,
    pub x: i32,
    pub y: i32,
    pub active: bool,
    /// Has a decision waiting beyond its usual conversation.
    #[serde(default)]
    pub beckons: bool,
    /// The distinctive a barred gate asks of whoever leads.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub asks: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DecisionView {
    pub place: String,
    pub choice: String,
    pub unpicked: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EndingView {
    pub id: String,
    pub title: String,
    pub lines: Vec<String>,
    pub total: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MapView {
    pub id: String,
    pub name: String,
    pub region: String,
    pub interior: bool,
    pub width: i32,
    pub height: i32,
    pub tiles: Vec<String>,
    pub entities: Vec<MapEntityView>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompanionView {
    pub species_id: u8,
    pub slug: String,
    pub name: String,
    pub svg_file: String,
    pub distinctive: String,
    pub level: u32,
    pub bond_xp: u32,
    pub bond_next: u32,
    pub hp: i32,
    pub max_hp: i32,
    pub attack: i32,
    pub defence: i32,
    pub lessons: u32,
    pub roads: Vec<String>,
    pub lessons_max: u32,
    pub mood: String,
    pub skill_name: String,
    pub met_in: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ItemView {
    pub id: String,
    pub name: String,
    pub desc: String,
    pub qty: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct KeyItemView {
    pub name: String,
    pub desc: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BeatView {
    pub index: u8,
    pub label: String,
    pub summary: String,
    pub visited: bool,
    pub current: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BestiaryItemView {
    pub id: u8,
    pub slug: String,
    pub name: String,
    pub svg_file: String,
    pub stratum: u8,
    pub temperament: String,
    pub distinctive: String,
    pub field_note: String,
    pub seen: bool,
    pub befriended: bool,
    pub defeated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DialogueView {
    pub id: String,
    pub speaker: String,
    pub speaker_slug: Option<String>,
    pub speaker_svg: Option<String>,
    pub text: String,
    pub has_more: bool,
    pub choices: Vec<String>,
    pub choice_idx: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BattleView {
    pub enemy_id: u8,
    pub enemy_slug: String,
    pub enemy_name: String,
    pub enemy_svg: String,
    pub enemy_hp: i32,
    pub enemy_max_hp: i32,
    pub enemy_level: u32,
    pub temperament: String,
    pub distinctive: String,
    /// How the lead's blows land on it, and its on them: hard, even, or soft.
    pub strikes: String,
    pub struck: String,
    pub trust: i32,
    pub trust_needed: i32,
    pub inspected: bool,
    pub preferred_acts: Vec<String>,
    pub is_boss: bool,
    pub can_flee: bool,
    pub outcome: String,
    pub log: Vec<String>,
    pub can_speak: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameView<B = Vec<BestiaryItemView>> {
    pub mode: String,
    pub turn: u64,
    pub seed: u64,
    pub map: MapView,
    pub player_x: i32,
    pub player_y: i32,
    pub facing: String,
    pub hp: i32,
    pub max_hp: i32,
    pub sp: i32,
    pub max_sp: i32,
    pub level: u32,
    pub xp: u32,
    pub xp_next: u32,
    pub pebbles: u32,
    pub abilities: Vec<String>,
    pub chimes: Vec<String>,
    pub party: Vec<CompanionView>,
    pub sanctuary: Vec<CompanionView>,
    pub items: Vec<ItemView>,
    pub key_items: Vec<KeyItemView>,
    pub act: String,
    pub current_beat_index: u8,
    pub current_beat_label: String,
    pub beats_visited: usize,
    pub beats: Vec<BeatView>,
    pub seen_count: usize,
    pub befriend_count: usize,
    pub total_species: usize,
    pub bestiary: B,
    pub dialogue: Option<DialogueView>,
    pub battle: Option<BattleView>,
    pub menu_tab: usize,
    pub menu_cursor: usize,
    pub toast: Option<String>,
    pub ended_note: Option<String>,
    pub battles_won_fight: u32,
    pub battles_won_befriend: u32,
    pub trading_complete: bool,
    pub flags: Vec<String>,
    pub available_actions: Vec<String>,
    /// The Roundel's reading of the run so far.
    pub hum: String,
    pub decisions: Vec<DecisionView>,
    pub ending: Option<EndingView>,
    pub endings_total: usize,
}

fn companion_view(c: &Companion) -> CompanionView {
    let sp = species_by_id(c.species_id);
    CompanionView {
        species_id: c.species_id,
        slug: sp.slug.to_string(),
        name: sp.name.to_string(),
        svg_file: sp.svg_file.to_string(),
        distinctive: sp.distinctive.name().to_string(),
        level: c.level,
        bond_xp: c.bond_xp,
        bond_next: c.bond_next(),
        hp: c.hp,
        max_hp: c.max_hp,
        attack: c.attack(),
        defence: c.defence(),
        lessons: c.lessons_taken(),
        roads: c.roads.iter().map(|r| r.name().to_string()).collect(),
        lessons_max: LESSONS,
        mood: c.mood.name().to_string(),
        skill_name: sp.skill_name.to_string(),
        met_in: c.met_in.clone(),
    }
}

pub fn build_view(state: &GameState, world: &World) -> GameView {
    view_with(state, world, bestiary_items(state))
}

fn bestiary_items(state: &GameState) -> Vec<BestiaryItemView> {
    ALL_SPECIES
        .iter()
        .map(|sp| {
            let e = state.bestiary.get(&sp.id);
            BestiaryItemView {
                id: sp.id,
                slug: sp.slug.to_string(),
                name: sp.name.to_string(),
                svg_file: sp.svg_file.to_string(),
                stratum: sp.stratum,
                temperament: sp.temperament.name().to_string(),
                distinctive: sp.distinctive.name().to_string(),
                field_note: sp.field_note.to_string(),
                seen: e.map(|x| x.seen).unwrap_or(false),
                befriended: e.map(|x| x.befriended).unwrap_or(false),
                defeated: e.map(|x| x.defeated).unwrap_or(false),
            }
        })
        .collect()
}

/// Writes the view's JSON for the browser, which asks for it after every step.
/// Half of it is the Bestiary, whose words never change: only the three marks on an
/// entry do. So its JSON is kept, and written again only when the marks differ.
#[derive(Default)]
pub struct ViewWriter {
    marks: Vec<u8>,
    bestiary: String,
}

/// Holds the Bestiary's place. JSON leaves DEL as it is, so it can be found by its byte.
const PLACE: &str = "\u{7f}";

impl ViewWriter {
    /// Exactly what `Game::view_json` returns.
    pub fn json(&mut self, state: &GameState, world: &World) -> String {
        let marks = ALL_SPECIES.iter().map(|sp| {
            state.bestiary.get(&sp.id).map_or(0, |e| {
                e.seen as u8 | (e.befriended as u8) << 1 | (e.defeated as u8) << 2
            })
        });
        // By value, so a new run or an opened save needs no word to this cache.
        if !marks.clone().eq(self.marks.iter().copied()) {
            self.marks = marks.collect();
            self.bestiary = to_json(&bestiary_items(state));
        }
        let json = to_json(&view_with(state, world, PLACE));
        // A save can carry any text, but never this key: its quotes would be escaped.
        let key = "\"bestiary\":\"";
        let at = json
            .match_indices('\u{7f}')
            .map(|(at, _)| at)
            .find(|&at| json[..at].ends_with(key))
            .expect("a view has a Bestiary");
        // Plain copies: replace_range goes byte by byte when built for size.
        let mut whole = String::with_capacity(json.len() + self.bestiary.len());
        whole.push_str(&json[..at - 1]);
        whole.push_str(&self.bestiary);
        whole.push_str(&json[at + 2..]);
        whole
    }
}

fn to_json(value: &impl Serialize) -> String {
    serde_json::to_string(value).expect("a view is always JSON")
}

fn view_with<B>(state: &GameState, world: &World, bestiary: B) -> GameView<B> {
    let map = world.map(&state.player.map_id);
    let mut tile_rows = Vec::with_capacity(map.height as usize);
    for y in 0..map.height {
        let mut row = String::with_capacity(map.width as usize);
        for x in 0..map.width {
            row.push(map.tile(x, y).to_char());
        }
        tile_rows.push(row);
    }

    let mut entities = Vec::new();
    for npc in &map.npcs {
        let sp = species_by_id(npc.species_id);
        let active = match npc.id.as_str() {
            "spore_pickup" => !state.has_flag("spore_taken") || beckons(state, &npc.id),
            _ => true,
        };
        entities.push(MapEntityView {
            kind: "npc".to_string(),
            id: npc.id.clone(),
            name: sp.name.to_string(),
            slug: Some(sp.slug.to_string()),
            svg_file: Some(sp.svg_file.to_string()),
            x: npc.x,
            y: npc.y,
            active,
            beckons: beckons(state, &npc.id),
            asks: None,
        });
    }
    for chest in &map.chests {
        entities.push(MapEntityView {
            kind: "chest".to_string(),
            id: chest.id.clone(),
            name: "Cache".to_string(),
            slug: None,
            svg_file: None,
            x: chest.x,
            y: chest.y,
            active: !state.has_flag(&chest.id),
            beckons: false,
            asks: None,
        });
    }
    for p in &map.portals {
        let unlocked = crate::roads::ready(state, p);
        entities.push(MapEntityView {
            kind: "portal".to_string(),
            id: p.target_map.clone(),
            name: world.map(&p.target_map).name.clone(),
            slug: None,
            svg_file: None,
            x: p.x,
            y: p.y,
            active: unlocked,
            beckons: false,
            asks: crate::roads::asks(state, p).map(|d| d.name().to_string()),
        });
    }
    for (hub, x, y) in graph::open_marks(state) {
        entities.push(MapEntityView {
            kind: "mark".to_string(),
            id: hub.id.clone(),
            name: hub.title.clone(),
            slug: None,
            svg_file: None,
            x,
            y,
            active: true,
            beckons: true,
            asks: None,
        });
    }

    let party = state.party.iter().map(companion_view).collect();
    let sanctuary = state.sanctuary.iter().map(companion_view).collect();

    let items = ItemKind::ALL
        .iter()
        .map(|&it| ItemView {
            id: format!("{:?}", it),
            name: it.name().to_string(),
            desc: it.desc().to_string(),
            qty: state.item_count(it),
        })
        .collect();

    let key_items = state
        .player
        .key_items
        .iter()
        .map(|&k: &KeyItem| KeyItemView {
            name: k.name().to_string(),
            desc: k.desc().to_string(),
        })
        .collect();

    let beats = StoryBeat::ALL
        .iter()
        .map(|&b| BeatView {
            index: b.index(),
            label: b.label().to_string(),
            summary: b.summary().to_string(),
            visited: state.visited_beats.contains(&b),
            current: state.current_beat == b,
        })
        .collect();

    let dialogue = state.dialogue.as_ref().map(|d| {
        let speaker_svg = d
            .speaker_slug
            .as_deref()
            .and_then(|slug| crate::species::species_by_slug(slug))
            .map(|sp| sp.svg_file.to_string());
        let has_more = d.line_idx + 1 < d.lines.len();
        DialogueView {
            id: d.id.clone(),
            speaker: d.speaker.clone(),
            speaker_slug: d.speaker_slug.clone(),
            speaker_svg,
            text: d
                .lines
                .get(d.line_idx)
                .cloned()
                .unwrap_or_default(),
            has_more,
            choices: if has_more {
                Vec::new()
            } else {
                d.choices.iter().map(|c| c.label.clone()).collect()
            },
            choice_idx: d.choice_idx,
        }
    });

    let battle = state.battle.as_ref().map(|b| {
        let sp = species_by_id(b.enemy_id);
        let trust_needed = b.trust_needed();
        let ours = lead(state).map(|c| species_by_id(c.species_id).distinctive);
        BattleView {
            enemy_id: b.enemy_id,
            enemy_slug: sp.slug.to_string(),
            enemy_name: b.enemy_name.clone(),
            enemy_svg: sp.svg_file.to_string(),
            enemy_hp: b.enemy_hp,
            enemy_max_hp: b.enemy_max_hp,
            enemy_level: b.enemy_level,
            temperament: sp.temperament.name().to_string(),
            distinctive: sp.distinctive.name().to_string(),
            strikes: ours.map_or(Force::Even, |d| d.against(sp.distinctive)).key().to_string(),
            struck: ours.map_or(Force::Even, |d| sp.distinctive.against(d)).key().to_string(),
            trust: b.trust,
            trust_needed,
            inspected: b.inspected,
            preferred_acts: if b.inspected || state.has_key(KeyItem::FieldGlass) {
                vec![
                    sp.preferred_acts[0].name().to_string(),
                    sp.preferred_acts[1].name().to_string(),
                ]
            } else {
                Vec::new()
            },
            is_boss: b.is_boss,
            can_flee: b.can_flee,
            outcome: match b.outcome {
                BattleOutcome::Ongoing => "ongoing",
                BattleOutcome::WonFight => "won_fight",
                BattleOutcome::WonBefriend => "won_befriend",
                BattleOutcome::Fled => "fled",
                BattleOutcome::Defeated => "defeated",
                BattleOutcome::Parted => "parted",
            }
            .to_string(),
            log: b.log.clone(),
            can_speak: graph::can_speak(state),
        }
    });

    let available_actions = match state.mode {
        Mode::Title => vec!["Confirm (New Journey)".to_string()],
        Mode::Overworld => vec![
            "Move (Up/Down/Left/Right)".to_string(),
            "Confirm (Interact)".to_string(),
            "OpenMenu".to_string(),
        ],
        Mode::Dialogue => {
            if let Some(d) = &dialogue {
                if !d.choices.is_empty() {
                    d.choices.clone()
                } else {
                    vec!["Confirm".to_string()]
                }
            } else {
                vec!["Confirm".to_string()]
            }
        }
        Mode::Battle => {
            if let Some(b) = &state.battle {
                if b.outcome != BattleOutcome::Ongoing {
                    vec!["Confirm (Continue)".to_string()]
                } else {
                    let mut v = vec!["Fight".to_string()];
                    for a in ActKind::ALL {
                        v.push(format!("Act({})", a.name()));
                    }
                    v.push("Befriend".to_string());
                    v.push("Skill".to_string());
                    if graph::can_speak(state) {
                        v.push("Speak".to_string());
                    }
                    if b.can_flee {
                        v.push("Flee".to_string());
                    }
                    v
                }
            } else {
                Vec::new()
            }
        }
        Mode::Menu => vec!["MenuTab(0..3)".to_string(), "Cancel".to_string()],
        Mode::Victory => vec!["ContinueAfterVictory".to_string(), "NewGame".to_string()],
    };

    GameView {
        mode: match state.mode {
            Mode::Title => "title",
            Mode::Overworld => "overworld",
            Mode::Dialogue => "dialogue",
            Mode::Battle => "battle",
            Mode::Menu => "menu",
            Mode::Victory => "victory",
        }
        .to_string(),
        turn: state.turn,
        seed: state.seed,
        map: MapView {
            id: map.id.clone(),
            name: map.name.clone(),
            region: map.region.clone(),
            interior: map.interior,
            width: map.width,
            height: map.height,
            tiles: tile_rows,
            entities,
        },
        player_x: state.player.x,
        player_y: state.player.y,
        facing: state.player.facing.as_str().to_string(),
        hp: state.player.hp,
        max_hp: state.player.max_hp,
        sp: state.player.sp,
        max_sp: state.player.max_sp,
        level: state.player.level,
        xp: state.player.xp,
        xp_next: state.player.xp_for_next_level(),
        pebbles: state.player.pebbles,
        abilities: state
            .player
            .abilities
            .iter()
            .map(|a: &Ability| a.name().to_string())
            .collect(),
        chimes: state
            .player
            .chimes
            .iter()
            .map(|c: &Chime| c.name().to_string())
            .collect(),
        party,
        sanctuary,
        items,
        key_items,
        act: state.current_beat.act().into(),
        current_beat_index: state.current_beat.index(),
        current_beat_label: state.current_beat.label().to_string(),
        beats_visited: state.visited_beats.len(),
        beats,
        seen_count: state.seen_count(),
        befriend_count: state.befriend_count(),
        total_species: ALL_SPECIES.len(),
        bestiary,
        dialogue,
        battle,
        menu_tab: state.menu_tab,
        menu_cursor: state.menu_cursor,
        toast: state.toast.clone(),
        ended_note: state.ended_note.clone(),
        battles_won_fight: state.battles_won_fight,
        battles_won_befriend: state.battles_won_befriend,
        trading_complete: state.has_flag("trading_complete"),
        flags: state.flags.iter().cloned().collect(),
        available_actions,
        endings_total: graph::graph().endings.len(),
        hum: graph::hum(state).to_string(),
        decisions: graph::journal(state)
            .into_iter()
            .map(|(place, choice, unpicked)| DecisionView {
                place: place.to_string(),
                choice: choice.to_string(),
                unpicked,
            })
            .collect(),
        ending: state
            .run
            .ending
            .as_deref()
            .and_then(|id| graph::graph().ending(id))
            .map(|e| EndingView {
                id: e.id.clone(),
                title: e.title.clone(),
                lines: e.close.clone(),
                total: graph::graph().endings.len(),
            }),
    }
}

/// Asks the real conversation code, without mutating `state`, whether it would offer more.
pub fn beckons(state: &GameState, npc_id: &str) -> bool {
    preview_npc_dialogue(state, npc_id).is_some_and(|(_, active)| active.is_some())
}

pub fn render_ascii(state: &GameState, world: &World) -> String {
    let map = world.map(&state.player.map_id);
    let mut out = String::new();
    out.push_str(&format!(
        "[{} — {}] HP {}/{} SP {}/{} Lv {} | Beat {}/12: {}\n",
        map.region,
        map.name,
        state.player.hp,
        state.player.max_hp,
        state.player.sp,
        state.player.max_sp,
        state.player.level,
        state.current_beat.index(),
        state.current_beat.label()
    ));
    for y in 0..map.height {
        for x in 0..map.width {
            if x == state.player.x && y == state.player.y {
                out.push('@');
            } else if map.npc_at(x, y).is_some() {
                out.push('N');
            } else if graph::mark_at(state, x, y).is_some() {
                out.push('?');
            } else if let Some(c) = map.chest_at(x, y) {
                if !state.has_flag(&c.id) {
                    out.push('C');
                } else {
                    out.push(map.tile(x, y).to_char());
                }
            } else {
                out.push(map.tile(x, y).to_char());
            }
        }
        out.push('\n');
    }
    out
}
