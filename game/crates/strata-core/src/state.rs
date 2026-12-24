use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

use crate::distinctive::Distinctive;
use crate::rng::Rng;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Dir {
    Up,
    Down,
    Left,
    Right,
}

impl Dir {
    pub fn delta(self) -> (i32, i32) {
        match self {
            Dir::Up => (0, -1),
            Dir::Down => (0, 1),
            Dir::Left => (-1, 0),
            Dir::Right => (1, 0),
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Dir::Up => "up",
            Dir::Down => "down",
            Dir::Left => "left",
            Dir::Right => "right",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum Mode {
    Title,
    Overworld,
    Dialogue,
    Battle,
    Menu,
    Victory,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum StoryBeat {
    OrdinaryWorld,
    CallToAdventure,
    Refusal,
    MeetingMentor,
    CrossingThreshold,
    TestsAlliesEnemies,
    ApproachInmostCave,
    Ordeal,
    Reward,
    RoadBack,
    Resurrection,
    ReturnWithElixir,
}

impl StoryBeat {
    pub const ALL: [StoryBeat; 12] = [
        StoryBeat::OrdinaryWorld,
        StoryBeat::CallToAdventure,
        StoryBeat::Refusal,
        StoryBeat::MeetingMentor,
        StoryBeat::CrossingThreshold,
        StoryBeat::TestsAlliesEnemies,
        StoryBeat::ApproachInmostCave,
        StoryBeat::Ordeal,
        StoryBeat::Reward,
        StoryBeat::RoadBack,
        StoryBeat::Resurrection,
        StoryBeat::ReturnWithElixir,
    ];

    /// The first act, the second, or the third.
    pub fn act_number(&self) -> u8 {
        match self {
            Self::OrdinaryWorld | Self::CallToAdventure | Self::Refusal
            | Self::MeetingMentor | Self::CrossingThreshold => 1,
            Self::TestsAlliesEnemies => 2,
            _ => 3,
        }
    }

    pub fn act(&self) -> &'static str {
        ["I · The shore", "II · The four roads", "III · The stair"][self.act_number() as usize - 1]
    }

    pub fn label(self) -> &'static str {
        match self {
            StoryBeat::OrdinaryWorld => "Ordinary World",
            StoryBeat::CallToAdventure => "Call to Adventure",
            StoryBeat::Refusal => "Refusal of the Call",
            StoryBeat::MeetingMentor => "Meeting the Mentor",
            StoryBeat::CrossingThreshold => "Crossing the Threshold",
            StoryBeat::TestsAlliesEnemies => "Tests, Allies, Enemies",
            StoryBeat::ApproachInmostCave => "Approach to the Inmost Cave",
            StoryBeat::Ordeal => "The Ordeal",
            StoryBeat::Reward => "Reward",
            StoryBeat::RoadBack => "The Road Back",
            StoryBeat::Resurrection => "Resurrection",
            StoryBeat::ReturnWithElixir => "Return with the Elixir",
        }
    }

    pub fn summary(self) -> &'static str {
        match self {
            StoryBeat::OrdinaryWorld => "Tide Village hums softly in the shallows, though the tide has stopped answering.",
            StoryBeat::CallToAdventure => "The Strata Roundel Shrine echoes with a flat note: Mola Strata sleeps too deeply.",
            StoryBeat::Refusal => "For one quiet moment, you wonder if staying under the quilt is the wiser choice.",
            StoryBeat::MeetingMentor => "Nautilus Cairn hands you the Field Glass and asks you to listen before you strike.",
            StoryBeat::CrossingThreshold => "Limen Travertine opens the stone doorway east. There is no pretending the strata are quiet now.",
            StoryBeat::TestsAlliesEnemies => "Across the Grown, Stone, Deep, and Sky layers, four chimes wait to be heard again, and one key to be earned.",
            StoryBeat::ApproachInmostCave => "Excubitor Porphyry stands ajar. Inside, the stair rises toward the Quiet Rim.",
            StoryBeat::Ordeal => "At the rim where geometry gives way to alien senses, Reticulum Perovskite holds the knot.",
            StoryBeat::Reward => "With the knot untied, you claim the Waking Chord—a note warm enough to carry home.",
            StoryBeat::RoadBack => "The fault lines shimmer as you race back past Cervus Fulgurite toward the sleeping crown.",
            StoryBeat::Resurrection => "You play the Waking Chord before Mola Strata. One great eye opens on the tide.",
            StoryBeat::ReturnWithElixir => "The tide returns to Tide Village, carrying light, salt, and every friend you met.",
        }
    }

    pub fn index(self) -> u8 {
        match self {
            StoryBeat::OrdinaryWorld => 1,
            StoryBeat::CallToAdventure => 2,
            StoryBeat::Refusal => 3,
            StoryBeat::MeetingMentor => 4,
            StoryBeat::CrossingThreshold => 5,
            StoryBeat::TestsAlliesEnemies => 6,
            StoryBeat::ApproachInmostCave => 7,
            StoryBeat::Ordeal => 8,
            StoryBeat::Reward => 9,
            StoryBeat::RoadBack => 10,
            StoryBeat::Resurrection => 11,
            StoryBeat::ReturnWithElixir => 12,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum Ability {
    VineStep,
    ResonantTap,
    LanternLure,
    AetherStep,
}

impl Ability {
    pub fn name(self) -> &'static str {
        match self {
            Ability::VineStep => "Vine Step",
            Ability::ResonantTap => "Resonant Tap",
            Ability::LanternLure => "Lantern Lure",
            Ability::AetherStep => "Aether Step",
        }
    }

    pub fn desc(self) -> &'static str {
        match self {
            Ability::VineStep => "Cross tangled brambles in the strata.",
            Ability::ResonantTap => "Ring cracked stone open into a path.",
            Ability::LanternLure => "Part dark mist with a steady crystal light.",
            Ability::AetherStep => "Step lightly across sky gaps.",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum Chime {
    Growth,
    Stone,
    Deep,
    Sky,
}

impl Chime {
    pub fn name(self) -> &'static str {
        match self {
            Chime::Growth => "Chime of Growth",
            Chime::Stone => "Chime of Stone",
            Chime::Deep => "Chime of Deep",
            Chime::Sky => "Chime of Sky",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum ItemKind {
    SaltBiscuit,
    PrismBiscuit,
    Tidestone,
    StrataTonic,
}

impl ItemKind {
    pub const ALL: [ItemKind; 4] = [
        ItemKind::SaltBiscuit,
        ItemKind::PrismBiscuit,
        ItemKind::Tidestone,
        ItemKind::StrataTonic,
    ];

    pub fn id(self) -> &'static str {
        match self {
            ItemKind::SaltBiscuit => "SaltBiscuit",
            ItemKind::PrismBiscuit => "PrismBiscuit",
            ItemKind::Tidestone => "Tidestone",
            ItemKind::StrataTonic => "StrataTonic",
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            ItemKind::SaltBiscuit => "Salt Biscuit",
            ItemKind::PrismBiscuit => "Prism Biscuit",
            ItemKind::Tidestone => "Tidestone",
            ItemKind::StrataTonic => "Strata Tonic",
        }
    }

    pub fn desc(self) -> &'static str {
        match self {
            ItemKind::SaltBiscuit => "Restores 22 HP, or perks up a companion.",
            ItemKind::PrismBiscuit => "Restores 48 HP and lifts every spirit.",
            ItemKind::Tidestone => "A warm pebble gift (+50 Trust in battle).",
            ItemKind::StrataTonic => "Restores 16 SP and steadies focus.",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum KeyItem {
    FieldGlass,
    GlimmerSpore,
    FlintSpark,
    AmberBead,
    WovenOarCloth,
    OpalPenny,
    HematiteKey,
    StrataCharm,
    OwlFeather,
    WakingChord,
}

impl KeyItem {
    pub fn name(self) -> &'static str {
        match self {
            KeyItem::FieldGlass => "Field Glass",
            KeyItem::GlimmerSpore => "Glimmer Spore",
            KeyItem::FlintSpark => "Flint Spark",
            KeyItem::AmberBead => "Amber Bead",
            KeyItem::WovenOarCloth => "Woven Oar-Cloth",
            KeyItem::OpalPenny => "Opal Penny",
            KeyItem::HematiteKey => "Hematite Key",
            KeyItem::StrataCharm => "Strata Charm",
            KeyItem::OwlFeather => "Owl Feather",
            KeyItem::WakingChord => "Waking Chord",
        }
    }

    pub fn desc(self) -> &'static str {
        match self {
            KeyItem::FieldGlass => "Nautilus Cairn's lens. Reveals temperament clearly.",
            KeyItem::GlimmerSpore => "A glowing puff of dust from the Conservatory. Corvus Flint collects it.",
            KeyItem::FlintSpark => "A polite little fire traded by Corvus Flint. Agaricus Jasper has a cold kettle.",
            KeyItem::AmberBead => "Sweet tree-tear resin from Agaricus Jasper. Textrix Chrysotile admires fine beads.",
            KeyItem::WovenOarCloth => "Stone-thread canvas loomed by Textrix Chrysotile. Portitor Lignite needs a sail-wrap.",
            KeyItem::OpalPenny => "A banded fare coin pressed by Portitor Lignite. Exact fare for Claviger Hematite.",
            KeyItem::HematiteKey => "Cut by Claviger Hematite. It fits the lock in Excubitor Porphyry's flank.",
            KeyItem::StrataCharm => "Warm talisman (+10 Trust on matching Acts).",
            KeyItem::OwlFeather => "Quiet down from Strix Burl (+5 Trust on all Acts).",
            KeyItem::WakingChord => "A resonant note tuned to wake Mola Strata.",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum ActKind {
    Inspect,
    Listen,
    Offer,
    Mirror,
    Soothe,
}

impl ActKind {
    pub const ALL: [ActKind; 5] = [
        ActKind::Inspect,
        ActKind::Listen,
        ActKind::Offer,
        ActKind::Mirror,
        ActKind::Soothe,
    ];

    pub fn name(self) -> &'static str {
        match self {
            ActKind::Inspect => "Inspect",
            ActKind::Listen => "Listen",
            ActKind::Offer => "Offer",
            ActKind::Mirror => "Mirror",
            ActKind::Soothe => "Soothe",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Mood {
    Calm,
    Eager,
    Tired,
}

impl Mood {
    pub fn name(self) -> &'static str {
        match self {
            Mood::Calm => "Calm",
            Mood::Eager => "Eager",
            Mood::Tired => "Tired",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TendKind {
    Feed,
}

impl TendKind {
    pub fn name(self) -> &'static str {
        match self {
            TendKind::Feed => "Feed",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Companion {
    pub species_id: u8,
    pub level: u32,
    pub bond_xp: u32,
    pub hp: i32,
    pub max_hp: i32,
    pub mood: Mood,
    pub met_in: String,
    /// Lessons taken in each `raising::Focus`.
    #[serde(default)]
    pub lessons: [u32; 3],
    #[serde(default)]
    pub roads: BTreeSet<crate::Distinctive>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct BestiaryEntry {
    pub seen: bool,
    pub befriended: bool,
    pub defeated: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Player {
    pub map_id: String,
    pub x: i32,
    pub y: i32,
    pub facing: Dir,
    pub hp: i32,
    pub max_hp: i32,
    pub sp: i32,
    pub max_sp: i32,
    pub level: u32,
    pub xp: u32,
    pub pebbles: u32,
    pub abilities: BTreeSet<Ability>,
    pub chimes: BTreeSet<Chime>,
    pub key_items: BTreeSet<KeyItem>,
}

impl Player {
    pub fn new() -> Self {
        Self {
            map_id: "shallows".to_string(),
            x: 7,
            y: 11,
            facing: Dir::Right,
            hp: 42,
            max_hp: 42,
            sp: 18,
            max_sp: 18,
            level: 1,
            xp: 0,
            pebbles: 12,
            abilities: BTreeSet::new(),
            chimes: BTreeSet::new(),
            key_items: BTreeSet::new(),
        }
    }

    pub fn atk(&self) -> i32 {
        8 + (self.level as i32 - 1) * 2
    }

    pub fn def(&self) -> i32 {
        4 + (self.level as i32 - 1)
    }

    pub fn xp_for_next_level(&self) -> u32 {
        let l = self.level - 1;
        25 + l * 15 + l * l * 5
    }
}

impl Default for Player {
    fn default() -> Self {
        Self::new()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DialogueChoice {
    pub label: String,
    pub next_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DialogueState {
    pub id: String,
    pub speaker: String,
    pub speaker_slug: Option<String>,
    pub lines: Vec<String>,
    pub line_idx: usize,
    pub choices: Vec<DialogueChoice>,
    pub choice_idx: usize,
    pub after_action: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum BattleOutcome {
    Ongoing,
    WonFight,
    WonBefriend,
    Fled,
    Defeated,
    /// Talked it through and went separate ways.
    Parted,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BattleState {
    pub enemy_id: u8,
    pub enemy_name: String,
    pub enemy_hp: i32,
    pub enemy_max_hp: i32,
    pub enemy_atk: i32,
    pub enemy_def: i32,
    pub enemy_level: u32,
    pub trust: i32,
    pub tidestone_used: bool,
    pub inspected: bool,
    pub ward_turns: u32,
    pub soften_turns: u32,
    pub is_boss: bool,
    pub boss_tag: Option<String>,
    pub can_flee: bool,
    pub region_name: String,
    pub log: Vec<String>,
    pub turn_in_battle: u32,
    pub outcome: BattleOutcome,
    pub acted_history: Vec<ActKind>,
    /// The one chance to speak has been used.
    #[serde(default)]
    pub spoken: bool,
    /// Which way blows have been explained: once each to a battle, by who struck whom.
    #[serde(default)]
    pub told: Vec<(Distinctive, Distinctive)>,
}

/// A decision mark, placed on the ground by the run's seed.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MarkState {
    pub hub: String,
    pub map: String,
    pub x: i32,
    pub y: i32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Decision {
    pub hub: String,
    pub node: String,
    pub choice: usize,
    pub unpicked: bool,
}

/// How an earlier decision changes a later story battle.
#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize)]
pub struct Omen {
    pub trust: i32,
    pub hp: i32,
    pub atk: i32,
}

/// What a species remembers of the last time you spoke.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Memory {
    LeftFree,
    Dealt,
    Pressed,
}

/// Everything the decision graph has written about this run.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct RunState {
    pub tallies: BTreeMap<String, u32>,
    pub standing: BTreeMap<String, i32>,
    /// Hubs decided, or shut by a decision elsewhere.
    pub closed: BTreeSet<String>,
    pub planted: bool,
    pub map_revision: u8,
    pub marks: Vec<MarkState>,
    pub decisions: Vec<Decision>,
    /// Hub and node currently open, if any.
    pub active: Option<(String, String)>,
    pub notes: Vec<String>,
    pub kith: Vec<u8>,
    pub memories: BTreeMap<u8, Memory>,
    pub strays: BTreeMap<String, Vec<u8>>,
    pub omens: BTreeMap<String, Omen>,
    pub meetings: u32,
    /// Countries reached on foot. The desk traces a road only to one of these.
    pub walked: BTreeSet<String>,
    /// The last act whose name has been shown. Zero in a save from before they had any.
    pub act_told: u8,
    pub ending: Option<String>,
    /// Steps walked since landing. `folk` tells the hour by it. None before that.
    pub clock: Option<u32>,
    /// Planks laid in the bridge at the village.
    pub planks: u8,
    /// Who has had their say this hour.
    pub spoke: Vec<String>,
    /// How the previous run on this device ended. Changes one page of the
    /// Tide Journal and nothing else.
    pub echo: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameState {
    // The original unversioned JSON is version one.
    #[serde(default = "original_version")]
    pub save_version: u32,
    pub mode: Mode,
    pub rng: Rng,
    pub seed: u64,
    pub player: Player,
    pub party: Vec<Companion>,
    pub sanctuary: Vec<Companion>,
    pub inventory: BTreeMap<ItemKind, u32>,
    pub bestiary: BTreeMap<u8, BestiaryEntry>,
    pub flags: BTreeSet<String>,
    pub current_beat: StoryBeat,
    pub visited_beats: BTreeSet<StoryBeat>,
    pub dialogue: Option<DialogueState>,
    pub battle: Option<BattleState>,
    pub menu_tab: usize,
    pub menu_cursor: usize,
    pub step_counter: u32,
    pub turn: u64,
    pub battles_won_fight: u32,
    pub battles_won_befriend: u32,
    pub toast: Option<String>,
    pub ended_note: Option<String>,
    /// Lay down, and has not got up yet.
    #[serde(default)]
    pub rested: bool,
    /// Something has been met since the last lesson, so there is something to learn.
    #[serde(default)]
    pub lesson_due: bool,
    #[serde(default)]
    pub run: RunState,
}

fn original_version() -> u32 {
    1
}

impl GameState {
    pub fn new(seed: u64) -> Self {
        let mut inventory = BTreeMap::new();
        inventory.insert(ItemKind::SaltBiscuit, 2);
        inventory.insert(ItemKind::Tidestone, 2);
        inventory.insert(ItemKind::StrataTonic, 1);

        let mut visited_beats = BTreeSet::new();
        visited_beats.insert(StoryBeat::OrdinaryWorld);

        let mut bestiary = BTreeMap::new();
        bestiary.insert(
            0,
            BestiaryEntry {
                seen: true,
                befriended: false,
                defeated: false,
            },
        );

        Self {
            save_version: 1,
            mode: Mode::Title,
            rng: Rng::new(seed),
            seed,
            player: Player::new(),
            party: Vec::new(),
            sanctuary: Vec::new(),
            inventory,
            bestiary,
            flags: BTreeSet::new(),
            current_beat: StoryBeat::OrdinaryWorld,
            visited_beats,
            dialogue: None,
            battle: None,
            menu_tab: 0,
            menu_cursor: 0,
            step_counter: 0,
            turn: 0,
            battles_won_fight: 0,
            battles_won_befriend: 0,
            toast: None,
            ended_note: None,
            rested: false,
            lesson_due: false,
            run: RunState { act_told: 1, ..RunState::default() },
        }
    }

    pub fn advance_beat(&mut self, beat: StoryBeat) {
        self.visited_beats.insert(beat);
        if beat.index() >= self.current_beat.index() {
            self.current_beat = beat;
        }
    }

    pub fn has_flag(&self, flag: &str) -> bool {
        self.flags.contains(flag)
    }

    pub fn set_flag(&mut self, flag: &str) {
        self.flags.insert(flag.to_string());
    }

    pub fn has_key(&self, key: KeyItem) -> bool {
        self.player.key_items.contains(&key)
    }

    pub fn add_key(&mut self, key: KeyItem) {
        self.player.key_items.insert(key);
    }

    pub fn remove_key(&mut self, key: KeyItem) {
        self.player.key_items.remove(&key);
    }

    pub fn add_item(&mut self, item: ItemKind, qty: u32) {
        *self.inventory.entry(item).or_insert(0) += qty;
    }

    pub fn take_item(&mut self, item: ItemKind) -> bool {
        if let Some(count) = self.inventory.get_mut(&item) {
            if *count > 0 {
                *count -= 1;
                if *count == 0 {
                    self.inventory.remove(&item);
                }
                return true;
            }
        }
        false
    }

    pub fn item_count(&self, item: ItemKind) -> u32 {
        self.inventory.get(&item).copied().unwrap_or(0)
    }

    pub fn mark_seen(&mut self, species_id: u8) {
        let entry = self.bestiary.entry(species_id).or_default();
        entry.seen = true;
    }

    pub fn mark_befriended(&mut self, species_id: u8) {
        let entry = self.bestiary.entry(species_id).or_default();
        entry.seen = true;
        entry.befriended = true;
    }

    pub fn mark_defeated(&mut self, species_id: u8) {
        let entry = self.bestiary.entry(species_id).or_default();
        entry.seen = true;
        entry.defeated = true;
    }

    pub fn befriend_count(&self) -> usize {
        self.bestiary.values().filter(|e| e.befriended).count()
    }

    pub fn seen_count(&self) -> usize {
        self.bestiary.values().filter(|e| e.seen).count()
    }

    pub fn heal_all(&mut self) {
        self.player.hp = self.player.max_hp;
        self.player.sp = self.player.max_sp;
        for c in &mut self.party {
            c.hp = c.max_hp;
            if c.mood == Mood::Tired {
                c.mood = Mood::Calm;
            }
        }
        for c in &mut self.sanctuary {
            c.hp = c.max_hp;
        }
    }
}
