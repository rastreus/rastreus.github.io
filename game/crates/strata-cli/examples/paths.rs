//! Live Rust oracle for the batched search in blood/path.blood. For every map, it asks the
//! pilot's own `first_step` from every tile a player can stand on to everything the pilot
//! walks to, for each set of gifts, keys, opened caches and the threshold that changes the
//! map. Writes the packed searches and answers to a file and prints Rust's own cost.
use std::{hint::black_box, time::Instant};
use strata_core::{folk, pilot::first_step, world::MapDef, Ability::*, Dir, Game, KeyItem, TileKind};

#[derive(Clone, Copy)]
enum Goal {
    At(i32, i32),
    Beside(i32, i32),
    Kind(TileKind),
}

/// As the pilot asks: a doorway only counts when it is itself the place to go.
fn hit(map: &MapDef, goal: Goal, x: i32, y: i32, door: bool) -> bool {
    match goal {
        Goal::At(u, v) => (x, y) == (u, v),
        Goal::Beside(u, v) => !door && (x - u).abs() + (y - v).abs() == 1,
        Goal::Kind(k) => !door && map.tile(x, y) == k,
    }
}

/// Free, door and goal bits for each tile, as path.blood reads them.
fn pack(g: &Game, goal: Goal) -> Vec<u8> {
    let s = &g.state;
    let map = g.world.map(&s.player.map_id);
    let limen = map.id == "shallows" && !s.has_flag("threshold_crossed");
    let mut tiles = Vec::with_capacity(map.tiles.len());
    for y in 0..map.height {
        for x in 0..map.width {
            let free = folk::tile(s, map, x, y).is_walkable(&s.player) && !(limen && x >= 28);
            tiles.push(free as u8 | (hit(map, goal, x, y, false) as u8) << 2);
        }
    }
    let at = |x: i32, y: i32| (y * map.width + x) as usize;
    for n in folk::people(s, map) {
        tiles[at(n.x, n.y)] &= !1;
    }
    for c in map.chests.iter().filter(|c| !s.has_flag(&c.id)) {
        tiles[at(c.x, c.y)] &= !1;
    }
    for p in &map.portals {
        let i = at(p.x, p.y);
        tiles[i] = tiles[i] & 1 | 2 | (hit(map, goal, p.x, p.y, true) as u8) << 2;
    }
    tiles
}

/// path.blood's kernel in Rust, on a copy of the same bytes. The fair rival: any lead Blood
/// has over `first_step` but not over this belongs to the packing.
fn packed(tiles: &mut [u8], width: usize, start: usize, queue: &mut [u16], first: &mut [u8]) -> u8 {
    tiles[start] |= 8;
    first[start] = 0;
    queue[0] = start as u16;
    let (mut head, mut tail) = (0, 1);
    while head < tail {
        let at = queue[head] as usize;
        head += 1;
        let x = at % width;
        for way in 1..5u8 {
            let next = match way {
                1 if at >= width => at - width,
                2 if at + width < tiles.len() => at + width,
                3 if x > 0 => at - 1,
                4 if x + 1 < width => at + 1,
                _ => continue,
            };
            let tile = tiles[next];
            if tile & 9 != 1 {
                continue;
            }
            tiles[next] |= 8;
            let step = if at == start { way } else { first[at] };
            if tile & 4 != 0 {
                return step;
            }
            if tile & 2 == 0 {
                first[next] = step;
                queue[tail] = next as u16;
                tail += 1;
            }
        }
    }
    0
}

fn main() {
    let path = std::env::args().nth(1).expect("a file to write");
    let mut out: Vec<u8> = Vec::new();
    let (mut searches, mut layouts) = (0u32, 0u32);
    let (mut search_ns, mut pack_ns, mut packed_ns) = (0u128, 0u128, 0u128);
    let (mut copy, mut queue, mut first) = (Vec::new(), vec![0; 4096], vec![0; 4096]);
    let fresh = Game::new(42);
    for id in fresh.world.maps.keys() {
        let map = fresh.world.map(id);
        let has = |k| map.tiles.contains(&k);
        let locks = [TileKind::Bramble, TileKind::CrackedRock, TileKind::DarkMist, TileKind::SkyGap, TileKind::LockedDoor];
        let mut goals: Vec<Goal> = map.portals.iter().map(|p| Goal::At(p.x, p.y)).collect();
        goals.extend(fresh.state.run.marks.iter().filter(|m| m.map == *id).map(|m| Goal::At(m.x, m.y)));
        goals.extend(folk::people(&fresh.state, map).map(|n| Goal::Beside(n.x, n.y)));
        goals.extend(map.chests.iter().map(|c| Goal::Beside(c.x, c.y)));
        goals.extend([Goal::Kind(TileKind::Shrine), Goal::Kind(TileKind::Wild)]);
        // Bits 0–4 the locks, 5 the caches opened, 6 the threshold crossed.
        for mask in 0..128u32 {
            let moot = locks.iter().enumerate().any(|(i, &k)| mask & 1 << i != 0 && !has(k))
                || mask & 32 != 0 && map.chests.is_empty()
                || mask & 64 != 0 && id != "shallows";
            if moot {
                continue;
            }
            let mut g = Game::new(42);
            g.state.player.map_id = id.clone();
            for (i, gift) in [VineStep, ResonantTap, LanternLure, AetherStep].into_iter().enumerate() {
                if mask & 1 << i != 0 {
                    g.state.player.abilities.insert(gift);
                }
            }
            if mask & 16 != 0 {
                g.state.add_key(KeyItem::HematiteKey);
            }
            if mask & 32 != 0 {
                map.chests.iter().for_each(|c| g.state.set_flag(&c.id));
            }
            if mask & 64 != 0 {
                g.state.set_flag("threshold_crossed");
            }
            for &goal in &goals {
                let start = Instant::now();
                let tiles = black_box(pack(&g, goal));
                pack_ns += start.elapsed().as_nanos();
                let starts: Vec<u32> = (0..tiles.len() as u32).filter(|&i| tiles[i as usize] & 3 == 1).collect();
                let begun = Instant::now();
                let answers: Vec<u8> = starts
                    .iter()
                    .map(|&i| {
                        (g.state.player.x, g.state.player.y) = (i as i32 % map.width, i as i32 / map.width);
                        match first_step(&g, |x, y, door| hit(map, goal, x, y, door)) {
                            Some(Dir::Up) => 1,
                            Some(Dir::Down) => 2,
                            Some(Dir::Left) => 3,
                            Some(Dir::Right) => 4,
                            None => 0,
                        }
                    })
                    .collect();
                search_ns += begun.elapsed().as_nanos();
                let begun = Instant::now();
                for (&i, &answer) in starts.iter().zip(&answers) {
                    copy.clear();
                    copy.extend_from_slice(&tiles);
                    assert_eq!(packed(&mut copy, map.width as usize, i as usize, &mut queue, &mut first), answer);
                }
                packed_ns += begun.elapsed().as_nanos();
                for n in [map.width as u32, tiles.len() as u32, starts.len() as u32] {
                    out.extend(n.to_le_bytes());
                }
                starts.iter().for_each(|n| out.extend(n.to_le_bytes()));
                out.extend(&tiles);
                out.extend(&answers);
                out.resize(out.len().next_multiple_of(4), 0);
                searches += starts.len() as u32;
                layouts += 1;
            }
        }
    }
    std::fs::write(path, out).unwrap();
    println!(
        "{}",
        serde_json::json!({
            "searches": searches, "layouts": layouts,
            "rust_ns": search_ns as f64 / searches as f64, "pack_ns": pack_ns as f64 / layouts as f64,
            "packed_ns": packed_ns as f64 / searches as f64,
        })
    );
}
