//! The five distinctives, and what each does to the others. This file is the one place
//! any of it is written: battles strike by `MATRIX`, and `node pieces.mjs` copies it out
//! for the Bestiary's chart. After changing it, run that and `sh game/build-wasm.sh`.

use serde::{Deserialize, Serialize};

/// What a creature is chiefly made of, beneath the animal and the stone. The order is
/// the order of the chart: each strikes the next two hard, and falters against the two
/// before it, round and round, so none is best.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
pub enum Distinctive {
    Sonus,
    Somnus,
    Gravitas,
    Silentium,
    Vigilia,
}

use Distinctive::{Gravitas, Silentium, Somnus, Sonus, Vigilia};

/// How a blow lands.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Force {
    Hard,
    Even,
    Soft,
}

use Force::{Even, Hard, Soft};

/// The striker's row, the struck one's column.
pub const MATRIX: [[Force; 5]; 5] = [
    //            Sonus Somnus Gravitas Silentium Vigilia
    /* Sonus     */ [Even, Hard, Hard, Soft, Soft],
    /* Somnus    */ [Soft, Even, Hard, Hard, Soft],
    /* Gravitas  */ [Soft, Soft, Even, Hard, Hard],
    /* Silentium */ [Hard, Soft, Soft, Even, Hard],
    /* Vigilia   */ [Hard, Hard, Soft, Soft, Even],
];

/// Why the first has the better of the second. The same reason serves both ways: it is
/// why the first strikes hard, and why the second, striking back, falters.
pub const REASONS: [(Distinctive, Distinctive, &str); 10] = [
    (Sonus, Somnus, "Sound wakes the sleeper."),
    (Sonus, Gravitas, "One true note rings stone open."),
    (Somnus, Gravitas, "Asleep, even the heaviest thing is set down."),
    (Somnus, Silentium, "A sleeping breath is the end of a silence."),
    (Gravitas, Silentium, "No quiet takes a weight without a creak."),
    (Gravitas, Vigilia, "Weight settles first on the eyelids."),
    (Silentium, Vigilia, "A watch with nothing to hear begins to nod."),
    (Silentium, Sonus, "Silence swallows sound."),
    (Vigilia, Sonus, "No noise startles the one who waited up for it."),
    (Vigilia, Somnus, "A watch is kept so that sleepers can be woken."),
];

impl Distinctive {
    pub const ALL: [Distinctive; 5] = [Sonus, Somnus, Gravitas, Silentium, Vigilia];

    pub fn name(self) -> &'static str {
        match self {
            Sonus => "Sonus",
            Somnus => "Somnus",
            Gravitas => "Gravitas",
            Silentium => "Silentium",
            Vigilia => "Vigilia",
        }
    }

    /// The plain word for it.
    pub fn english(self) -> &'static str {
        match self {
            Sonus => "sound",
            Somnus => "sleep",
            Gravitas => "weight",
            Silentium => "silence",
            Vigilia => "the watch",
        }
    }

    /// Its entry in the glossary.
    pub fn gloss(self) -> &'static str {
        match self {
            Sonus => "A note struck, and whatever in you answers it.",
            Somnus => "Sleep, and all that goes on underneath it.",
            Gravitas => "Heaviness, and the dignity of what bears it.",
            Silentium => "Not an absence. A thing that is kept, like a promise.",
            Vigilia => "The night watch: staying awake so that another need not.",
        }
    }

    pub fn against(self, struck: Distinctive) -> Force {
        MATRIX[self as usize][struck as usize]
    }

    /// Those that strike this one hard.
    pub fn struck_hard_by(self) -> impl Iterator<Item = Distinctive> {
        Self::ALL.into_iter().filter(move |d| d.against(self) == Hard)
    }
}

/// The reason between two, whichever of them is striking. None between like and like.
pub fn reason(a: Distinctive, b: Distinctive) -> Option<&'static str> {
    REASONS
        .iter()
        .find(|(x, y, _)| (*x, *y) == (a, b) || (*x, *y) == (b, a))
        .map(|r| r.2)
}

impl Force {
    /// Damage is counted in quarters, so that it stays in whole numbers.
    pub const fn quarters(self) -> i32 {
        match self {
            Hard => 6,
            Even => 4,
            Soft => 3,
        }
    }

    /// Rounded down.
    pub fn of(self, damage: i32) -> i32 {
        damage * self.quarters() / 4
    }

    pub fn key(self) -> &'static str {
        match self {
            Hard => "hard",
            Even => "even",
            Soft => "soft",
        }
    }
}
