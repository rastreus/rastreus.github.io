//! Validate resumable state before replacing the running game.
use crate::{graph, GameState, Mode, World, ALL_SPECIES};

pub(super) fn validate(s: &GameState, world: &World) -> Result<(), String> {
    if s.save_version != 1 {
        return Err(format!("unsupported save version {}", s.save_version));
    }
    let p = &s.player;
    let map = world.maps.get(&p.map_id).ok_or("unknown map")?;
    if !(0..map.width).contains(&p.x)
        || !(0..map.height).contains(&p.y)
        || !crate::folk::tile(s, map, p.x, p.y).is_walkable(p)
    {
        return Err("invalid position".into());
    }
    if p.level == 0
        || p.max_hp <= 0
        || !(0..=p.max_hp).contains(&p.hp)
        || !(0..=p.max_sp).contains(&p.sp)
    {
        return Err("invalid player stats".into());
    }
    let unknown = |id: u8| id as usize >= ALL_SPECIES.len();
    if s.party
        .iter()
        .chain(&s.sanctuary)
        .any(|c| unknown(c.species_id) || c.level == 0 || c.lessons_taken() > crate::raising::LESSONS)
        || s.run.strays.values().flatten().any(|&id| unknown(id))
    {
        return Err("invalid creature".into());
    }
    // Speak temporarily layers dialogue over an ongoing battle.
    if (s.mode == Mode::Dialogue) != s.dialogue.is_some()
        || (s.mode == Mode::Battle && s.battle.is_none())
        || (s.battle.is_some() && !matches!(s.mode, Mode::Battle | Mode::Dialogue))
    {
        return Err("missing or unexpected scene".into());
    }
    if let Some(b) = &s.battle {
        if unknown(b.enemy_id)
            || !(0..=100).contains(&b.trust)
            || b.enemy_max_hp <= 0
            || !(0..=b.enemy_max_hp).contains(&b.enemy_hp)
        {
            return Err("invalid battle".into());
        }
    }
    if s.run.active.is_some() && (s.dialogue.is_none() || graph::active_node(s).is_none()) {
        return Err("unknown active decision".into());
    }
    if let Some(d) = &s.dialogue {
        if d.line_idx >= d.lines.len() || d.choice_idx >= d.choices.len().max(1) {
            return Err("invalid dialogue cursor".into());
        }
        for choice in &d.choices {
            if let Some(index) = choice.next_id.strip_prefix("graph:") {
                let (_, node) = graph::active_node(s).ok_or("missing decision")?;
                if choice.next_id == graph::KEEP {
                    continue;
                }
                let i = index.parse::<usize>().map_err(|_| "invalid answer")?;
                if node.choices.get(i).is_none() {
                    return Err("unknown answer".into());
                }
            }
        }
    }
    Ok(())
}
