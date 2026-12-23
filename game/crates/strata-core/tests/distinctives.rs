//! The five distinctives, the one matrix, and what every creature carries.

use strata_core::distinctive::{reason, MATRIX, REASONS};
use strata_core::species::{ALL_SPECIES, GALLERY_ONLY};
use strata_core::{Distinctive, Force};

#[test]
fn every_one_of_the_eighty_has_one_and_they_are_shared_out_evenly() {
    let all: Vec<_> = ALL_SPECIES.iter().chain(GALLERY_ONLY.iter()).collect();
    assert_eq!(all.len(), 80);
    for kind in Distinctive::ALL {
        assert_eq!(all.iter().filter(|s| s.distinctive == kind).count(), 16, "{}", kind.name());
        // And within the game's own cast none is scarce.
        assert!(ALL_SPECIES.iter().filter(|s| s.distinctive == kind).count() >= 12);
    }
}

#[test]
fn no_distinctive_is_best_and_none_is_immune() {
    for (i, a) in Distinctive::ALL.into_iter().enumerate() {
        assert_eq!(a as usize, i);
        assert_eq!(a.against(a), Force::Even);
        for force in [Force::Hard, Force::Soft] {
            assert_eq!(MATRIX[i].iter().filter(|f| **f == force).count(), 2);
            assert_eq!(MATRIX.iter().filter(|row| row[i] == force).count(), 2);
        }
        assert!(a.struck_hard_by().all(|b| b.against(a) == Force::Hard));
    }
}

#[test]
fn every_cell_that_is_not_even_has_its_clause() {
    for a in Distinctive::ALL {
        for b in Distinctive::ALL {
            assert_eq!(reason(a, b).is_some(), a.against(b) != Force::Even);
        }
    }
    for (winner, loser, _) in REASONS {
        assert_eq!(winner.against(loser), Force::Hard);
        assert_eq!(loser.against(winner), Force::Soft);
    }
}

#[test]
fn the_three_forces_are_half_again_even_and_a_quarter_less() {
    assert_eq!([Force::Hard, Force::Even, Force::Soft].map(|f| f.of(100)), [150, 100, 75]);
}
