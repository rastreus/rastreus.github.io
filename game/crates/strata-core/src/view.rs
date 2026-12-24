use serde::Serialize;

use crate::dialogue::preview_npc_dialogue;
use crate::distinctive::Force;
use crate::folk;
use crate::graph;
use crate::raising::{lead, LESSONS};
use crate::species::{species_by_id, ALL_SPECIES};
use crate::state::{
    Ability, ActKind, BattleOutcome, Chime, Companion, Decision, GameState, ItemKind, KeyItem,
    MarkState, Mode, Mood, StoryBeat,
};
use crate::world::World;

#[derive(Debug, Clone, Serialize)]
pub struct MapEntityView {
    pub kind: &'static str,
    pub id: String,
    pub name: String,
    pub slug: Option<&'static str>,
    pub svg_file: Option<&'static str>,
    pub x: i32,
    pub y: i32,
    pub active: bool,
    /// Has a decision waiting beyond its usual conversation.
    pub beckons: bool,
    /// The distinctive a barred gate asks of whoever leads.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub asks: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DecisionView {
    pub place: &'static str,
    pub choice: &'static str,
    pub unpicked: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct EndingView {
    pub id: &'static str,
    pub title: &'static str,
    pub lines: Vec<String>,
    pub total: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct MapView<T = Vec<String>, E = Vec<MapEntityView>> {
    pub id: String,
    pub name: String,
    pub region: String,
    pub interior: bool,
    pub width: i32,
    pub height: i32,
    pub tiles: T,
    pub entities: E,
}

#[derive(Debug, Clone, Serialize)]
pub struct CompanionView {
    pub species_id: u8,
    pub slug: &'static str,
    pub name: &'static str,
    pub svg_file: &'static str,
    pub distinctive: &'static str,
    pub level: u32,
    pub bond_xp: u32,
    pub bond_next: u32,
    pub hp: i32,
    pub max_hp: i32,
    pub attack: i32,
    pub defence: i32,
    pub lessons: u32,
    pub roads: Vec<&'static str>,
    pub lessons_max: u32,
    pub mood: &'static str,
    pub skill_name: &'static str,
    pub met_in: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ItemView {
    pub id: &'static str,
    pub name: &'static str,
    pub desc: &'static str,
    pub qty: u32,
}

#[derive(Debug, Clone, Serialize)]
pub struct KeyItemView {
    pub name: &'static str,
    pub desc: &'static str,
}

#[derive(Debug, Clone, Serialize)]
pub struct BeatView {
    pub index: u8,
    pub label: &'static str,
    pub summary: &'static str,
    pub visited: bool,
    pub current: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct BestiaryItemView {
    pub id: u8,
    pub slug: &'static str,
    pub name: &'static str,
    pub svg_file: &'static str,
    pub stratum: u8,
    pub temperament: &'static str,
    pub distinctive: &'static str,
    pub field_note: &'static str,
    pub seen: bool,
    pub befriended: bool,
    pub defeated: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct DialogueView {
    pub id: String,
    pub speaker: String,
    pub speaker_slug: Option<String>,
    pub speaker_svg: Option<&'static str>,
    pub text: String,
    pub has_more: bool,
    pub choices: Vec<String>,
    pub choice_idx: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct BattleView {
    pub enemy_id: u8,
    pub enemy_slug: &'static str,
    pub enemy_name: String,
    pub enemy_svg: &'static str,
    pub enemy_hp: i32,
    pub enemy_max_hp: i32,
    pub enemy_level: u32,
    pub temperament: &'static str,
    pub distinctive: &'static str,
    /// How the lead's blows land on it, and its on them: hard, even, or soft.
    pub strikes: &'static str,
    pub struck: &'static str,
    pub trust: i32,
    pub trust_needed: i32,
    pub inspected: bool,
    pub preferred_acts: Vec<&'static str>,
    pub is_boss: bool,
    pub can_flee: bool,
    pub outcome: &'static str,
    pub log: Vec<String>,
    pub can_speak: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct GameView<
    T = Vec<String>,
    E = Vec<MapEntityView>,
    C = Vec<CompanionView>,
    I = Vec<ItemView>,
    Bt = Vec<BeatView>,
    Bs = Vec<BestiaryItemView>,
    F = Vec<String>,
    D = Vec<DecisionView>,
> {
    pub mode: &'static str,
    pub turn: u64,
    pub seed: u64,
    pub map: MapView<T, E>,
    pub player_x: i32,
    pub player_y: i32,
    pub facing: &'static str,
    pub hp: i32,
    pub max_hp: i32,
    pub sp: i32,
    pub max_sp: i32,
    pub level: u32,
    pub xp: u32,
    pub xp_next: u32,
    pub pebbles: u32,
    pub abilities: Vec<&'static str>,
    pub chimes: Vec<&'static str>,
    pub party: C,
    pub sanctuary: C,
    pub items: I,
    pub key_items: Vec<KeyItemView>,
    pub act: &'static str,
    pub current_beat_index: u8,
    pub current_beat_label: &'static str,
    pub beats_visited: usize,
    pub beats: Bt,
    pub seen_count: usize,
    pub befriend_count: usize,
    pub total_species: usize,
    pub bestiary: Bs,
    pub dialogue: Option<DialogueView>,
    pub battle: Option<BattleView>,
    pub menu_tab: usize,
    pub menu_cursor: usize,
    pub toast: Option<String>,
    pub ended_note: Option<String>,
    pub battles_won_fight: u32,
    pub battles_won_befriend: u32,
    pub trading_complete: bool,
    pub flags: F,
    pub available_actions: Vec<String>,
    /// The day and the hour of it. None before landing.
    pub when: Option<String>,
    /// The Roundel's reading of the run so far.
    pub hum: &'static str,
    pub decisions: D,
    pub ending: Option<EndingView>,
    pub endings_total: usize,
}

fn companion_view(c: &Companion) -> CompanionView {
    let sp = species_by_id(c.species_id);
    CompanionView {
        species_id: c.species_id,
        slug: sp.slug,
        name: sp.name,
        svg_file: sp.svg_file,
        distinctive: sp.distinctive.name(),
        level: c.level,
        bond_xp: c.bond_xp,
        bond_next: c.bond_next(),
        hp: c.hp,
        max_hp: c.max_hp,
        attack: c.attack(),
        defence: c.defence(),
        lessons: c.lessons_taken(),
        roads: c.roads.iter().map(|r| r.name()).collect(),
        lessons_max: LESSONS,
        mood: c.mood.name(),
        skill_name: sp.skill_name,
        met_in: c.met_in.clone(),
    }
}

pub fn build_view(state: &GameState, world: &World) -> GameView {
    let map = world.map(&state.player.map_id);
    view_with(
        state,
        world,
        tile_rows(state, map),
        entity_views(state, world, map),
        companion_views(&state.party),
        companion_views(&state.sanctuary),
        item_views(state),
        beat_views(state),
        bestiary_items(state),
        state.flags.iter().cloned().collect(),
        decision_views(state),
    )
}

fn entity_views(state: &GameState, world: &World, map: &crate::world::MapDef) -> Vec<MapEntityView> {
    let mut entities = Vec::new();
    for npc in folk::people(state, map) {
        let Some(sp) = npc.species_id.map(species_by_id) else {
            entities.push(MapEntityView {
                kind: "prop",
                id: npc.id.to_string(),
                name: folk::name_of(&npc).to_string(),
                slug: None,
                svg_file: None,
                x: npc.x,
                y: npc.y,
                active: true,
                beckons: false,
                asks: None,
            });
            continue;
        };
        let npc_beckons = beckons(state, npc.id);
        let active = match npc.id {
            "spore_pickup" => !state.has_flag("spore_taken") || npc_beckons,
            _ => true,
        };
        entities.push(MapEntityView {
            kind: "npc",
            id: npc.id.to_string(),
            name: sp.name.to_string(),
            slug: Some(sp.slug),
            svg_file: Some(sp.svg_file),
            x: npc.x,
            y: npc.y,
            active,
            beckons: npc_beckons,
            asks: None,
        });
    }
    for chest in &map.chests {
        entities.push(MapEntityView {
            kind: "chest",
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
            kind: "portal",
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
            kind: "mark",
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
    entities
}

fn tile_rows(state: &GameState, map: &crate::world::MapDef) -> Vec<String> {
    let mut rows = Vec::with_capacity(map.height as usize);
    for y in 0..map.height {
        let mut row = String::with_capacity(map.width as usize);
        for x in 0..map.width {
            row.push(folk::tile(state, map, x, y).to_char());
        }
        rows.push(row);
    }
    rows
}

fn companion_views(list: &[Companion]) -> Vec<CompanionView> {
    list.iter().map(companion_view).collect()
}

fn item_views(state: &GameState) -> Vec<ItemView> {
    ItemKind::ALL
        .iter()
        .map(|&it| ItemView {
            id: it.id(),
            name: it.name(),
            desc: it.desc(),
            qty: state.item_count(it),
        })
        .collect()
}

fn beat_views(state: &GameState) -> Vec<BeatView> {
    StoryBeat::ALL
        .iter()
        .map(|&b| BeatView {
            index: b.index(),
            label: b.label(),
            summary: match b {
                StoryBeat::OrdinaryWorld if folk::on_doorstep(state) => "A small island, a short way off the shore. The boat goes on from the far side of it.",
                _ => b.summary(),
            },
            visited: state.visited_beats.contains(&b),
            current: state.current_beat == b,
        })
        .collect()
}

fn decision_views(state: &GameState) -> Vec<DecisionView> {
    graph::journal(state)
        .into_iter()
        .map(|(place, choice, unpicked)| DecisionView {
            place,
            choice,
            unpicked,
        })
        .collect()
}

fn bestiary_items(state: &GameState) -> Vec<BestiaryItemView> {
    ALL_SPECIES
        .iter()
        .map(|sp| {
            let e = state.bestiary.get(&sp.id);
            BestiaryItemView {
                id: sp.id,
                slug: sp.slug,
                name: sp.name,
                svg_file: sp.svg_file,
                stratum: sp.stratum,
                temperament: sp.temperament.name(),
                distinctive: sp.distinctive.name(),
                field_note: sp.field_note,
                seen: e.map(|x| x.seen).unwrap_or(false),
                befriended: e.map(|x| x.befriended).unwrap_or(false),
                defeated: e.map(|x| x.defeated).unwrap_or(false),
            }
        })
        .collect()
}

fn roads_mask(c: &Companion) -> u8 {
    let mut mask = 0u8;
    for &r in &c.roads {
        mask |= 1u8 << (r as u8);
    }
    mask
}

struct CompanionKey {
    species_id: u8,
    level: u32,
    bond_xp: u32,
    hp: i32,
    max_hp: i32,
    mood: Mood,
    lessons: [u32; 3],
    roads: u8,
    met_in: String,
}

impl CompanionKey {
    fn from(c: &Companion) -> Self {
        Self {
            species_id: c.species_id,
            level: c.level,
            bond_xp: c.bond_xp,
            hp: c.hp,
            max_hp: c.max_hp,
            mood: c.mood,
            lessons: c.lessons,
            roads: roads_mask(c),
            met_in: c.met_in.clone(),
        }
    }

    fn matches(&self, c: &Companion) -> bool {
        self.species_id == c.species_id
            && self.level == c.level
            && self.bond_xp == c.bond_xp
            && self.hp == c.hp
            && self.max_hp == c.max_hp
            && self.mood == c.mood
            && self.lessons == c.lessons
            && self.roads == roads_mask(c)
            && self.met_in == c.met_in
    }
}

fn companions_match(cached: Option<&[CompanionKey]>, live: &[Companion]) -> bool {
    cached.is_some_and(|k| k.len() == live.len() && k.iter().zip(live).all(|(a, b)| a.matches(b)))
}

struct EntitiesKey {
    seed: u64,
    pebbles: u32,
    fights: u32,
    chimes: u8,
    keys: u16,
    tallies: [i32; 5],
    kith: Vec<u8>,
    echo: Option<String>,
    closed: Vec<String>,
    standing: Vec<(String, i32)>,
    marks: Vec<MarkState>,
    scene: (Option<folk::Now>, u8, Option<(i32, i32)>),
}

impl EntitiesKey {
    fn chimes_mask(state: &GameState) -> u8 {
        let mut m = 0u8;
        for &c in &state.player.chimes {
            m |= 1u8 << (c as u8);
        }
        m
    }

    fn keys_mask(state: &GameState) -> u16 {
        let mut m = 0u16;
        for &k in &state.player.key_items {
            m |= 1u16 << (k as u16);
        }
        m
    }

    fn tallies(state: &GameState) -> [i32; 5] {
        graph::Lean::ALL.map(|l| graph::tally(state, l))
    }

    fn from(state: &GameState) -> Self {
        Self {
            seed: state.seed,
            pebbles: state.player.pebbles,
            fights: state.battles_won_fight,
            chimes: Self::chimes_mask(state),
            keys: Self::keys_mask(state),
            tallies: Self::tallies(state),
            kith: state.run.kith.clone(),
            echo: state.run.echo.clone(),
            closed: state.run.closed.iter().cloned().collect(),
            standing: state
                .run
                .standing
                .iter()
                .map(|(k, &v)| (k.clone(), v))
                .collect(),
            marks: state.run.marks.clone(),
            scene: folk::scene(state),
        }
    }

    fn matches(&self, state: &GameState) -> bool {
        self.seed == state.seed
            && self.pebbles == state.player.pebbles
            && self.fights == state.battles_won_fight
            && self.chimes == Self::chimes_mask(state)
            && self.keys == Self::keys_mask(state)
            && self.tallies == Self::tallies(state)
            && self.kith == state.run.kith
            && self.echo == state.run.echo
            && self.closed.len() == state.run.closed.len()
            && self.closed.iter().eq(state.run.closed.iter())
            && self.standing.len() == state.run.standing.len()
            && self
                .standing
                .iter()
                .zip(state.run.standing.iter())
                .all(|((ak, av), (bk, bv))| ak == bk && av == bv)
            && self.marks == state.run.marks
            && self.scene == folk::scene(state)
    }
}

/// Writes the view's JSON for the browser, which asks for it after every step.
/// Most of it (the Bestiary, Sanctuary, journal decisions, beats, map tiles and
/// entities, party, flags, items) changes rarely, so each section's JSON is kept
/// by value and spliced into the live frame's skeleton.
#[derive(Default)]
pub struct ViewWriter {
    tiles_key: Option<(String, usize, usize, u8)>,
    tiles_json: String,
    entities_key: Option<EntitiesKey>,
    entities_json: String,
    party_key: Option<Vec<CompanionKey>>,
    party_json: String,
    sanctuary_key: Option<Vec<CompanionKey>>,
    sanctuary_json: String,
    items_key: Option<[u32; 4]>,
    items_json: String,
    beats_key: Option<(u8, u16, bool)>,
    beats_json: String,
    bestiary_key: Option<[u8; 64]>,
    bestiary_json: String,
    flags_key: Option<Vec<String>>,
    flags_json: String,
    decisions_key: Option<Vec<Decision>>,
    decisions_json: String,
}

/// Holds each kept section's place. JSON leaves DEL as it is, so it can be found by its byte.
const PLACE: &str = "\u{7f}";

impl ViewWriter {
    /// Exactly what `Game::view_json` returns, written into a reused buffer.
    pub fn write_json(&mut self, state: &GameState, world: &World, out: &mut String) {
        let map = world.map(&state.player.map_id);
        let tptr = map.tiles.as_ptr() as usize;
        let tlen = map.tiles.len();
        let tiles_dirty = self
            .tiles_key
            .as_ref()
            .is_none_or(|(id, p, l, laid)| id != &map.id || *p != tptr || *l != tlen || *laid != state.run.planks);
        if tiles_dirty {
            self.tiles_key = Some((map.id.clone(), tptr, tlen, state.run.planks));
            self.tiles_json = to_json(&tile_rows(state, map));
        }

        let party_dirty = !companions_match(self.party_key.as_deref(), &state.party);
        if party_dirty {
            self.party_key = Some(state.party.iter().map(CompanionKey::from).collect());
            self.party_json = to_json(&companion_views(&state.party));
        }

        if !companions_match(self.sanctuary_key.as_deref(), &state.sanctuary) {
            self.sanctuary_key = Some(state.sanctuary.iter().map(CompanionKey::from).collect());
            self.sanctuary_json = to_json(&companion_views(&state.sanctuary));
        }

        let counts = [
            state.item_count(ItemKind::SaltBiscuit),
            state.item_count(ItemKind::PrismBiscuit),
            state.item_count(ItemKind::Tidestone),
            state.item_count(ItemKind::StrataTonic),
        ];
        let items_dirty = self.items_key != Some(counts);
        if items_dirty {
            self.items_key = Some(counts);
            self.items_json = to_json(&item_views(state));
        }

        let mut beat_mask = 0u16;
        for &b in &state.visited_beats {
            beat_mask |= 1u16 << b.index();
        }
        let bkey = (state.current_beat.index(), beat_mask, folk::on_doorstep(state));
        if self.beats_key != Some(bkey) {
            self.beats_key = Some(bkey);
            self.beats_json = to_json(&beat_views(state));
        }

        let mut marks = [0u8; 64];
        for (&id, e) in &state.bestiary {
            if let Some(slot) = marks.get_mut(id as usize) {
                *slot = e.seen as u8 | (e.befriended as u8) << 1 | (e.defeated as u8) << 2;
            }
        }
        let bestiary_dirty = self.bestiary_key != Some(marks);
        if bestiary_dirty {
            self.bestiary_key = Some(marks);
            self.bestiary_json = to_json(&bestiary_items(state));
        }

        let flags_dirty = self
            .flags_key
            .as_deref()
            .is_none_or(|k| k.len() != state.flags.len() || !k.iter().eq(state.flags.iter()));
        if flags_dirty {
            let flags: Vec<String> = state.flags.iter().cloned().collect();
            self.flags_json = to_json(&flags);
            self.flags_key = Some(flags);
        }

        if tiles_dirty
            || party_dirty
            || items_dirty
            || bestiary_dirty
            || flags_dirty
            || self.entities_key.as_ref().is_none_or(|k| !k.matches(state))
        {
            self.entities_key = Some(EntitiesKey::from(state));
            self.entities_json = to_json(&entity_views(state, world, map));
        }

        if self.decisions_key.as_deref() != Some(state.run.decisions.as_slice()) {
            self.decisions_key = Some(state.run.decisions.clone());
            self.decisions_json = to_json(&decision_views(state));
        }

        let json = to_json(&view_with(
            state, world, PLACE, PLACE, PLACE, PLACE, PLACE, PLACE, PLACE, PLACE, PLACE,
        ));

        let slots = [
            ("\"tiles\":\"", self.tiles_json.as_str()),
            ("\"entities\":\"", self.entities_json.as_str()),
            ("\"party\":\"", self.party_json.as_str()),
            ("\"sanctuary\":\"", self.sanctuary_json.as_str()),
            ("\"items\":\"", self.items_json.as_str()),
            ("\"beats\":\"", self.beats_json.as_str()),
            ("\"bestiary\":\"", self.bestiary_json.as_str()),
            ("\"flags\":\"", self.flags_json.as_str()),
            ("\"decisions\":\"", self.decisions_json.as_str()),
        ];

        let total: usize = json.len() + slots.iter().map(|(_, v)| v.len()).sum::<usize>();
        out.clear();
        if out.capacity() < total {
            out.reserve(total - out.len());
        }
        let bytes = json.as_bytes();
        let mut pos = 0;
        for (key, value) in slots {
            // A save can carry any text, but never this key: its quotes would be escaped.
            let mut scan = pos;
            let at = loop {
                let off = bytes[scan..]
                    .iter()
                    .position(|&b| b == 0x7f)
                    .expect("a view has every kept section");
                let hit = scan + off;
                if bytes[pos..hit].ends_with(key.as_bytes()) {
                    break hit;
                }
                scan = hit + 1;
            };
            // Plain copies: replace_range goes byte by byte when built for size.
            out.push_str(&json[pos..at - 1]);
            out.push_str(value);
            pos = at + 2;
        }
        out.push_str(&json[pos..]);
    }

    /// Exactly what `Game::view_json` returns.
    pub fn json(&mut self, state: &GameState, world: &World) -> String {
        let mut whole = String::new();
        self.write_json(state, world, &mut whole);
        whole
    }
}

fn to_json(value: &impl Serialize) -> String {
    serde_json::to_string(value).expect("a view is always JSON")
}

#[allow(clippy::too_many_arguments)]
fn view_with<T, E, C, I, Bt, Bs, F, D>(
    state: &GameState,
    world: &World,
    tiles: T,
    entities: E,
    party: C,
    sanctuary: C,
    items: I,
    beats: Bt,
    bestiary: Bs,
    flags: F,
    decisions: D,
) -> GameView<T, E, C, I, Bt, Bs, F, D> {
    let map = world.map(&state.player.map_id);

    let key_items = state
        .player
        .key_items
        .iter()
        .map(|&k: &KeyItem| KeyItemView {
            name: k.name(),
            desc: k.desc(),
        })
        .collect();

    let dialogue = state.dialogue.as_ref().map(|d| {
        let speaker_svg = d
            .speaker_slug
            .as_deref()
            .and_then(|slug| crate::species::species_by_slug(slug))
            .map(|sp| sp.svg_file);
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
            enemy_slug: sp.slug,
            enemy_name: b.enemy_name.clone(),
            enemy_svg: sp.svg_file,
            enemy_hp: b.enemy_hp,
            enemy_max_hp: b.enemy_max_hp,
            enemy_level: b.enemy_level,
            temperament: sp.temperament.name(),
            distinctive: sp.distinctive.name(),
            strikes: ours.map_or(Force::Even, |d| d.against(sp.distinctive)).key(),
            struck: ours.map_or(Force::Even, |d| sp.distinctive.against(d)).key(),
            trust: b.trust,
            trust_needed,
            inspected: b.inspected,
            preferred_acts: if b.inspected || state.has_key(KeyItem::FieldGlass) {
                vec![
                    sp.preferred_acts[0].name(),
                    sp.preferred_acts[1].name(),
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
            ,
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
                    if !folk::on_doorstep(state) {
                        v.push("Skill".to_string());
                    }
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
        ,
        turn: state.turn,
        seed: state.seed,
        map: MapView {
            id: map.id.clone(),
            name: map.name.clone(),
            region: map.region.clone(),
            interior: map.interior,
            width: map.width,
            height: map.height,
            tiles,
            entities,
        },
        player_x: state.player.x,
        player_y: state.player.y,
        facing: state.player.facing.as_str(),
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
            .map(|a: &Ability| a.name())
            .collect(),
        chimes: state
            .player
            .chimes
            .iter()
            .map(|c: &Chime| c.name())
            .collect(),
        party,
        sanctuary,
        items,
        key_items,
        act: state.current_beat.act().into(),
        current_beat_index: state.current_beat.index(),
        current_beat_label: state.current_beat.label(),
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
        flags,
        available_actions,
        endings_total: graph::graph().endings.len(),
        when: folk::now(state).map(folk::Now::name),
        hum: graph::hum(state),
        decisions,
        ending: state
            .run
            .ending
            .as_deref()
            .and_then(|id| graph::graph().ending(id))
            .map(|e| EndingView {
                id: &e.id,
                title: &e.title,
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
            } else if folk::person_at(state, map, x, y).is_some() {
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
                out.push(folk::tile(state, map, x, y).to_char());
            }
        }
        out.push('\n');
    }
    out
}
