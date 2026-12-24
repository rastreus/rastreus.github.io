//! Everything the run's seed decides about the graph. All of it is a pure
//! function of the seed and a name, so nothing here touches the battle and
//! encounter stream in `GameState::rng`.

use std::collections::VecDeque;
use std::sync::OnceLock;

use super::model::*;
use super::graph;
use crate::state::{Dir, GameState, MarkState, Player};
use crate::world::{MapDef, TileKind, Visited, World};

fn mix_bytes(seed: u64, parts: &[&[u8]]) -> u64 {
    let mut h = 0xcbf2_9ce4_8422_2325u64 ^ seed.wrapping_mul(0x9E37_79B9_7F4A_7C15);
    for part in parts {
        for &b in *part {
            h ^= b as u64;
            h = h.wrapping_mul(0x0000_0100_0000_01B3);
        }
    }
    h = (h ^ (h >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    h = (h ^ (h >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    h ^ (h >> 31)
}

pub fn mix(seed: u64, name: &str) -> u64 {
    mix_bytes(seed, &[name.as_bytes()])
}

/// Optional mark IDs grouped by map, built once from the static graph.
fn optional_marks_for(map: &str) -> &'static [&'static str] {
    static BY_MAP: OnceLock<Vec<(&'static str, Vec<&'static str>)>> = OnceLock::new();
    let table = BY_MAP.get_or_init(|| {
        let mut by: Vec<(&'static str, Vec<&'static str>)> = Vec::new();
        for h in &graph().hubs {
            if let (true, Anchor::Mark { map: m }) = (h.optional, &h.anchor) {
                if let Some((_, list)) = by.iter_mut().find(|(k, _)| *k == m.as_str()) {
                    list.push(h.id.as_str());
                } else {
                    by.push((m.as_str(), vec![h.id.as_str()]));
                }
            }
        }
        by
    });
    table
        .iter()
        .find(|(k, _)| *k == map)
        .map_or(&[], |(_, v)| v.as_slice())
}

fn fill_kept_marks(seed: u64, map: &str, optional: &[&'static str], pool: &mut Vec<(u64, &'static str)>) -> usize {
    pool.clear();
    for &id in optional {
        pool.push((mix(seed, id), id));
    }
    pool.sort_unstable();
    let odd = pool.len() % 2 == 1 && mix(seed, map).is_multiple_of(2);
    pool.len() / 2 + odd as usize
}

/// Whether an optional hub exists at all in this run. Marks are drawn half
/// from each map's own pool; grafts appear three times in five.
pub fn present(seed: u64, hub: &Hub) -> bool {
    if !hub.optional {
        return true;
    }
    match &hub.anchor {
        Anchor::Mark { map } => {
            let mut pool = Vec::new();
            let keep = fill_kept_marks(seed, map, optional_marks_for(map), &mut pool);
            pool.iter().take(keep).any(|(_, id)| *id == hub.id)
        }
        _ => mix(seed, &hub.id) % 5 < 3,
    }
}

pub fn appetite(seed: u64, slug: &str) -> Appetite {
    Appetite::ALL[(mix_bytes(seed, &[b"appetite:", slug.as_bytes()]) % 3) as usize]
}

/// The opening tell that lets an attentive player read a creature.
pub fn tell(seed: u64, slug: &str) -> String {
    let want = appetite(seed, slug).key();
    let pool: Vec<&str> = graph()
        .tells
        .iter()
        .filter(|(k, _)| k == want)
        .map(|(_, t)| t.as_str())
        .collect();
    if pool.is_empty() {
        return String::new();
    }
    pool[(mix_bytes(seed, &[b"tell:", slug.as_bytes()]) % pool.len() as u64) as usize].to_string()
}

pub fn roll<'a>(seed: u64, hub: &str, node: &str, idx: usize, of: &'a [String]) -> &'a str {
    &of[(mix(seed, &format!("roll:{hub}/{node}/{idx}")) % of.len() as u64) as usize]
}

/// One species from elsewhere that wanders each country this run.
pub fn visitor(seed: u64, world: &World, map_id: &str) -> Option<u8> {
    let pool: Vec<u8> = world
        .maps
        .values()
        .filter(|m| m.id != map_id && m.id != "quiet_rim")
        .flat_map(|m| m.wild_pool.iter().copied())
        .collect();
    if pool.is_empty() {
        return None;
    }
    Some(pool[(mix_bytes(seed, &[b"visitor:", map_id.as_bytes()]) % pool.len() as u64) as usize])
}

/// Swaps the species of a wild meeting: strays the player let in, or the
/// run's visitor. The meeting itself was already decided by the caller.
pub fn vary_encounter(state: &mut GameState, world: &World, map_id: &str, drawn: u8) -> u8 {
    state.run.meetings += 1;
    let h = mix(state.seed, &format!("meet:{map_id}:{}", state.run.meetings));
    if let Some(strays) = state.run.strays.get(map_id) {
        if h.is_multiple_of(3) {
            return strays[(h / 3 % strays.len() as u64) as usize];
        }
    }
    if h % 7 == 1 {
        return visitor(state.seed, world, map_id).unwrap_or(drawn);
    }
    drawn
}

/// Ground a mark may sit on: open floor, reachable from the map's entrance
/// with no abilities at all, and clear of people, caches, signs, and doors.
pub fn mark_ground(map: &MapDef) -> Vec<(i32, i32)> {
    let nobody = Player::new();
    let mut seen = Visited::new(map);
    let mut q = VecDeque::new();
    seen.insert(map.spawn_x, map.spawn_y);
    q.push_back((map.spawn_x, map.spawn_y));
    let limen = map.id == "shallows";
    // No way through these, and the filter below keeps marks a tile clear of them.
    let people = map.npcs.iter().map(|n| (n.x, n.y));
    let caches = map.chests.iter().map(|c| (c.x, c.y));
    let doors = map.portals.iter().map(|p| (p.x, p.y));
    for (x, y) in people.chain(caches).chain(doors) {
        seen.insert(x, y);
    }
    while let Some((x, y)) = q.pop_front() {
        for d in [Dir::Up, Dir::Down, Dir::Left, Dir::Right] {
            let (dx, dy) = d.delta();
            let (nx, ny) = (x + dx, y + dy);
            if seen.contains(nx, ny)
                || limen && nx >= 28
                || !map.tile(nx, ny).is_walkable(&nobody)
            {
                continue;
            }
            seen.insert(nx, ny);
            q.push_back((nx, ny));
        }
    }
    let near = |x: i32, y: i32, ox: i32, oy: i32| (x - ox).abs() + (y - oy).abs() <= 1;
    // Column by column: the order decides which site a seed picks.
    (0..map.width)
        .flat_map(|x| (0..map.height).map(move |y| (x, y)))
        .filter(|&(x, y)| {
            seen.contains(x, y) && matches!(
                map.tile(x, y),
                TileKind::Ground | TileKind::Path | TileKind::Floor | TileKind::Rug
            ) && !map.npcs.iter().any(|n| near(x, y, n.x, n.y))
                && !map.chests.iter().any(|c| near(x, y, c.x, c.y))
                && !map.portals.iter().any(|p| near(x, y, p.x, p.y))
                && !map.signs.iter().any(|s| near(x, y, s.x, s.y))
                && (x, y) != (map.spawn_x, map.spawn_y)
        })
        .collect()
}

/// Which drawing of the outdoor maps a save was made on. Raise it when published
/// coordinates stop meaning the same ground.
pub const MAP_REVISION: u8 = 1;

/// The terrain a mark's conversation speaks of. It is laid within two paces of some,
/// which leaves a clear tile between a mark and a house or crossing.
fn setting(hub: &str) -> Option<TileKind> {
    Some(match hub {
        "pier_letter" | "wind_toll" => TileKind::Bridge,
        "tide_pool" | "pole_net" | "drowned_stair" | "minnow_grown" => TileKind::Water,
        "lit_window" => TileKind::Door,
        "root_door" | "two_fruits" => TileKind::Tree,
        "spore_cloud" | "ring_vote" => TileKind::Wild,
        "half_statue" | "worker_tally" => TileKind::CrackedRock,
        "dark_offer" => TileKind::DarkMist,
        "star_gap" => TileKind::SkyGap,
        "kith_road" | "walker" => TileKind::Path,
        _ => return None,
    })
}

struct MarkPlan {
    hub_id: &'static str,
    optional: bool,
    nearby: Option<Vec<(i32, i32)>>,
}

struct MapPlan {
    map_id: String,
    ground: Vec<(i32, i32)>,
    optional: Vec<&'static str>,
    marks: Vec<MarkPlan>,
}

/// Static reachable mark ground and setting-filtered subsets for each embedded map.
fn plant_plans(world: &World) -> &'static [MapPlan] {
    static PLANS: OnceLock<Vec<MapPlan>> = OnceLock::new();
    PLANS.get_or_init(|| {
        let mut plans = Vec::with_capacity(world.maps.len());
        for map in world.maps.values() {
            let ground = mark_ground(map);
            let mut optional = Vec::new();
            let mut marks = Vec::new();
            for hub in &graph().hubs {
                if !matches!(&hub.anchor, Anchor::Mark { map: m } if *m == map.id) {
                    continue;
                }
                if hub.optional {
                    optional.push(hub.id.as_str());
                }
                let nearby = setting(&hub.id).and_then(|tile| {
                    let filtered: Vec<(i32, i32)> = ground
                        .iter()
                        .copied()
                        .filter(|&(x, y)| {
                            (-2i32..=2).any(|dx| {
                                let reach = 2 - dx.abs();
                                (-reach..=reach).any(|dy| map.tile(x + dx, y + dy) == tile)
                            })
                        })
                        .collect();
                    (!filtered.is_empty()).then_some(filtered)
                });
                marks.push(MarkPlan {
                    hub_id: hub.id.as_str(),
                    optional: hub.optional,
                    nearby,
                });
            }
            if !marks.is_empty() {
                plans.push(MapPlan {
                    map_id: map.id.clone(),
                    ground,
                    optional,
                    marks,
                });
            }
        }
        plans
    })
}

/// Lays out this run's marks. Called once per run, and again for a save from older maps.
pub fn plant(state: &mut GameState, world: &World) {
    // New marks can arrive without a change of terrain. Replant older
    // layouts in place, without moving the walker or reopening decisions.
    if state.run.planted && state.run.map_revision == MAP_REVISION
        && graph().hubs.iter().all(|h| {
            !matches!(h.anchor, Anchor::Mark { .. }) || !present(state.seed, h)
                || state.run.marks.iter().any(|m| m.hub == h.id)
        })
    {
        return;
    }
    // Decisions and active conversations are keyed by hub, independent of position.
    state.run.marks.clear();
    state.run.map_revision = MAP_REVISION;
    state.run.planted = true;
    let seed = state.seed;
    let mut pool: Vec<(u64, &'static str)> = Vec::new();
    let mut taken: Vec<(i32, i32)> = Vec::new();
    let mut open: Vec<(i32, i32)> = Vec::new();
    for plan in plant_plans(world) {
        let keep = fill_kept_marks(seed, &plan.map_id, &plan.optional, &mut pool);
        let kept = &pool[..keep];
        taken.clear();
        for mark in &plan.marks {
            if mark.optional && !kept.iter().any(|(_, id)| *id == mark.hub_id) {
                continue;
            }
            let sites = mark.nearby.as_deref().unwrap_or(&plan.ground);
            // Relax the spacing until something fits.
            for gap in [6, 4, 3, 2, 1] {
                open.clear();
                open.extend(sites.iter().copied().filter(|&(x, y)| {
                    taken
                        .iter()
                        .all(|&(tx, ty)| (x - tx).abs() + (y - ty).abs() >= gap)
                }));
                if open.is_empty() {
                    continue;
                }
                let idx =
                    (mix_bytes(seed, &[b"place:", mark.hub_id.as_bytes()]) % open.len() as u64)
                        as usize;
                let (x, y) = open[idx];
                taken.push((x, y));
                state.run.marks.push(MarkState {
                    hub: mark.hub_id.to_string(),
                    map: plan.map_id.clone(),
                    x,
                    y,
                });
                break;
            }
        }
    }
}
