//! Live Rust oracle for blood/diff.sh. Use map characters, never enum layout.
use strata_core::{Ability::*, Game, KeyItem, TileKind};

fn main() {
    let mut player = Game::new(42).state.player;
    for mask in 0..32 {
        player.abilities.clear();
        player.key_items.clear();
        for (bit, ability) in [VineStep, ResonantTap, LanternLure, AetherStep]
            .into_iter()
            .enumerate()
        {
            if mask & (1 << bit) != 0 {
                player.abilities.insert(ability);
            }
        }
        if mask & 16 != 0 {
            player.key_items.insert(KeyItem::HematiteKey);
        }
        for c in "#.,\"~=_+BRDVLHZTd".chars() {
            let tile = TileKind::from_char(c);
            assert_eq!(tile.to_char(), c);
            println!(
                "{} {} {}",
                c as u32,
                mask,
                u8::from(tile.is_walkable(&player))
            );
        }
    }
}
