//! The declared shape of the decision graph: hubs, nodes, choices (edges),
//! conditions, and effects. Nothing in here knows how to run; see `engine`.

use crate::state::{ActKind, ItemKind};

/// The five ways a traveller can lean. Never shown as numbers: the Roundel
/// hums them back, and the ending is decided by whichever weighs most.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Lean {
    Listen,
    Strike,
    Hush,
    Bargain,
    Rest,
}

impl Lean {
    pub const ALL: [Lean; 5] = [
        Lean::Listen,
        Lean::Strike,
        Lean::Hush,
        Lean::Bargain,
        Lean::Rest,
    ];

    pub fn key(self) -> &'static str {
        match self {
            Lean::Listen => "listen",
            Lean::Strike => "strike",
            Lean::Hush => "hush",
            Lean::Bargain => "bargain",
            Lean::Rest => "rest",
        }
    }

    pub fn from_key(s: &str) -> Option<Self> {
        Lean::ALL.into_iter().find(|l| l.key() == s)
    }
}

/// What a species wants most this run. Drawn from the seed, once per species.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Appetite {
    Hungry,
    Lonely,
    Wary,
}

impl Appetite {
    pub const ALL: [Appetite; 3] = [Appetite::Hungry, Appetite::Lonely, Appetite::Wary];

    pub fn key(self) -> &'static str {
        match self {
            Appetite::Hungry => "hungry",
            Appetite::Lonely => "lonely",
            Appetite::Wary => "wary",
        }
    }

    /// The battle act that lands better than it should while it lasts.
    pub fn act(self) -> ActKind {
        match self {
            Appetite::Hungry => ActKind::Offer,
            Appetite::Lonely => ActKind::Listen,
            Appetite::Wary => ActKind::Soothe,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Term {
    /// A flag set by the graph itself (stored with a `g:` prefix).
    Flag(String),
    /// A flag set by the fixed story.
    Story(String),
    Tally(Lean, i32),
    Leaning(Lean),
    Standing(String, i32),
    Chimes(i32),
    Party(i32),
    With(u8),
    Friend(u8),
    Item(ItemKind, i32),
    Pebbles(i32),
    /// Creatures met, spoken with, and left free.
    Kith(i32),
    Fights(i32),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Literal {
    pub negated: bool,
    /// `<=` instead of the usual `>=`, for the numeric terms.
    pub at_most: bool,
    pub term: Term,
}

/// All clauses must hold; a clause holds if any literal in it does.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Cond {
    pub clauses: Vec<Vec<Literal>>,
}

impl Cond {
    pub fn is_always(&self) -> bool {
        self.clauses.is_empty()
    }

    pub fn literals(&self) -> impl Iterator<Item = &Literal> {
        self.clauses.iter().flatten()
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OmenKind {
    Trust,
    Hp,
    Atk,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Effect {
    Tally(Lean, u32),
    Flag(String),
    Item(ItemKind, i32),
    Pebbles(i32),
    Standing(String, i32),
    Bond(u32),
    Hp(i32),
    Heal,
    Xp(u32),
    /// A named species joins outside battle.
    Join(u8),
    /// The creature being spoken with joins, ending the battle.
    JoinFoe,
    /// The creature being spoken with goes its own way, ending the battle.
    PartFoe,
    /// As `PartFoe`, and it counts among the free.
    Kith,
    Trust(i32),
    Ire(i32),
    Hurt(i32),
    /// Creatures of one country begin to turn up in another.
    Stray(String, u8),
    /// Changes a later battle, by its story tag.
    Omen(String, OmenKind, i32),
    /// Settle a story battle without fighting it.
    Win(String),
    /// Begin a story battle.
    Fight(String),
    /// Begin an ordinary battle.
    Spar(u8, u32),
    /// Close another hub for the rest of the run.
    Shut(String),
    /// Undo the last decision made at a mark, and open that mark again.
    Unpick,
}

impl Effect {
    /// The effects that can move the fixed story. Every one of them moves it
    /// forward; the graph has no way to express moving it back.
    pub fn advances_spine(&self) -> bool {
        matches!(self, Effect::Win(_) | Effect::Fight(_))
    }

    pub fn ends_scene(&self) -> bool {
        matches!(
            self,
            Effect::JoinFoe
                | Effect::PartFoe
                | Effect::Kith
                | Effect::Win(_)
                | Effect::Fight(_)
                | Effect::Spar(_, _)
        )
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Target {
    Node(String),
    /// One of several, fixed by the run's seed.
    Roll(Vec<String>),
    /// `near` if this approach suits the creature this run, `turn` if not.
    Read(Appetite),
    /// The hub is decided and closes.
    End,
    /// Walk away; the hub stays open.
    Leave,
}

impl Target {
    pub fn nodes(&self) -> Vec<&str> {
        match self {
            Target::Node(n) => vec![n],
            Target::Roll(v) => v.iter().map(|s| s.as_str()).collect(),
            Target::Read(_) => vec!["near", "turn"],
            Target::End | Target::Leave => vec![],
        }
    }

    /// Distinct places this edge can lead, endings and exits included.
    pub fn arcs(&self) -> usize {
        self.nodes().len().max(1)
    }
}

#[derive(Debug, Clone)]
pub struct Choice {
    pub label: String,
    pub cond: Cond,
    pub target: Target,
    pub effects: Vec<Effect>,
}

#[derive(Debug, Clone)]
pub struct Node {
    pub id: String,
    pub who: Option<u8>,
    pub lines: Vec<String>,
    pub choices: Vec<Choice>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Anchor {
    /// A mark on the ground in a map, placed by the seed.
    Mark { map: String },
    /// Extra answers on the last line of an existing conversation. The first
    /// answer is always `keep`, which does what the conversation always did.
    Graft { dialogue: String, keep: String },
    /// Opened by speaking to a creature mid-battle.
    Creature(u8),
}

#[derive(Debug, Clone)]
pub struct Hub {
    pub id: String,
    pub title: String,
    pub who: Option<u8>,
    pub anchor: Anchor,
    /// Optional hubs are present in some runs and absent in others.
    pub optional: bool,
    pub when: Cond,
    pub nodes: Vec<Node>,
}

impl Hub {
    pub fn node(&self, id: &str) -> Option<&Node> {
        self.nodes.iter().find(|n| n.id == id)
    }
}

#[derive(Debug, Clone)]
pub struct Ending {
    pub id: String,
    pub title: String,
    pub when: Cond,
    /// What the Roundel hums while this is where you are heading.
    pub hum: String,
    /// The Return, spoken at the Roundel.
    pub homecoming: Vec<String>,
    /// The closing text on the ending screen.
    pub close: Vec<String>,
    /// What the Tide Journal says at the start of the next run.
    pub echo: String,
}

#[derive(Debug, Clone, Default)]
pub struct Graph {
    pub hubs: Vec<Hub>,
    pub endings: Vec<Ending>,
    /// Opening tells, by appetite.
    pub tells: Vec<(String, String)>,
}

#[derive(Debug, Clone, Default, serde::Serialize)]
pub struct Census {
    pub hubs: usize,
    pub marks: usize,
    pub grafts: usize,
    pub creatures: usize,
    pub optional_hubs: usize,
    pub nodes: usize,
    pub edges: usize,
    pub arcs: usize,
    pub conditions: usize,
    pub effects: usize,
    pub flags: usize,
    pub endings: usize,
}
