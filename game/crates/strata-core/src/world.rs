use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::sync::OnceLock;

use crate::species::species_by_slug;
use crate::state::{Ability, KeyItem, Player};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum TileKind {
    Wall,
    Ground,
    Path,
    Wild,
    Water,
    Bridge,
    Floor,
    Rug,
    Bramble,
    CrackedRock,
    DarkMist,
    SkyGap,
    LockedDoor,
    Shrine,
    Bed,
    Tree,
    Door,
}

impl TileKind {
    pub fn from_char(c: char) -> Self {
        match c {
            '#' => TileKind::Wall,
            '.' => TileKind::Ground,
            ',' => TileKind::Path,
            '"' => TileKind::Wild,
            '~' => TileKind::Water,
            '=' => TileKind::Bridge,
            '_' => TileKind::Floor,
            '+' => TileKind::Rug,
            'B' => TileKind::Bramble,
            'R' => TileKind::CrackedRock,
            'D' => TileKind::DarkMist,
            'V' => TileKind::SkyGap,
            'L' => TileKind::LockedDoor,
            'H' => TileKind::Shrine,
            'Z' => TileKind::Bed,
            'T' => TileKind::Tree,
            'd' => TileKind::Door,
            _ => TileKind::Wall,
        }
    }

    pub fn to_char(self) -> char {
        match self {
            TileKind::Wall => '#',
            TileKind::Ground => '.',
            TileKind::Path => ',',
            TileKind::Wild => '"',
            TileKind::Water => '~',
            TileKind::Bridge => '=',
            TileKind::Floor => '_',
            TileKind::Rug => '+',
            TileKind::Bramble => 'B',
            TileKind::CrackedRock => 'R',
            TileKind::DarkMist => 'D',
            TileKind::SkyGap => 'V',
            TileKind::LockedDoor => 'L',
            TileKind::Shrine => 'H',
            TileKind::Bed => 'Z',
            TileKind::Tree => 'T',
            TileKind::Door => 'd',
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            TileKind::Wall => "wall",
            TileKind::Ground => "ground",
            TileKind::Path => "path",
            TileKind::Wild => "wild",
            TileKind::Water => "water",
            TileKind::Bridge => "bridge",
            TileKind::Floor => "floor",
            TileKind::Rug => "rug",
            TileKind::Bramble => "bramble",
            TileKind::CrackedRock => "cracked_rock",
            TileKind::DarkMist => "dark_mist",
            TileKind::SkyGap => "sky_gap",
            TileKind::LockedDoor => "locked_door",
            TileKind::Shrine => "shrine",
            TileKind::Bed => "bed",
            TileKind::Tree => "tree",
            TileKind::Door => "door",
        }
    }

    pub fn is_walkable(self, player: &Player) -> bool {
        match self {
            TileKind::Wall | TileKind::Water | TileKind::Tree => false,
            TileKind::Bramble => player.abilities.contains(&Ability::VineStep),
            TileKind::CrackedRock => player.abilities.contains(&Ability::ResonantTap),
            TileKind::DarkMist => player.abilities.contains(&Ability::LanternLure),
            TileKind::SkyGap => player.abilities.contains(&Ability::AetherStep),
            TileKind::LockedDoor => player.key_items.contains(&KeyItem::HematiteKey),
            TileKind::Ground
            | TileKind::Path
            | TileKind::Wild
            | TileKind::Bridge
            | TileKind::Floor
            | TileKind::Rug
            | TileKind::Shrine
            | TileKind::Bed
            | TileKind::Door => true,
        }
    }

    pub fn blocked_message(self) -> Option<&'static str> {
        match self {
            TileKind::Bramble => Some("Tangled brambles."),
            TileKind::CrackedRock => Some("Cracked stone."),
            TileKind::DarkMist => Some("Dark mist."),
            TileKind::SkyGap => Some("Open sky."),
            TileKind::LockedDoor => Some("Locked."),
            _ => None,
        }
    }
}

#[derive(Debug, Clone)]
pub struct PortalDef {
    pub x: i32,
    pub y: i32,
    pub target_map: String,
    pub target_x: i32,
    pub target_y: i32,
    pub req_flag: Option<String>,
}

#[derive(Debug, Clone)]
pub struct NpcDef {
    pub x: i32,
    pub y: i32,
    pub id: String,
    pub species_id: u8,
}

#[derive(Debug, Clone)]
pub struct ChestDef {
    pub x: i32,
    pub y: i32,
    pub id: String,
    pub item_spec: String,
    pub qty: u32,
}

#[derive(Debug, Clone)]
pub struct SignDef {
    pub x: i32,
    pub y: i32,
    pub text: String,
}

#[derive(Debug, Clone)]
pub struct MapDef {
    pub id: String,
    pub name: String,
    pub region: String,
    pub interior: bool,
    pub wild_pool: Vec<u8>,
    pub wild_rate: u32,
    pub spawn_x: i32,
    pub spawn_y: i32,
    pub width: i32,
    pub height: i32,
    pub tiles: Vec<TileKind>,
    pub portals: Vec<PortalDef>,
    pub npcs: Vec<NpcDef>,
    pub chests: Vec<ChestDef>,
    pub signs: Vec<SignDef>,
    entity_bits: Vec<u8>,
}

impl MapDef {
    const HAS_NPC: u8 = 1;
    const HAS_CHEST: u8 = 2;
    const HAS_PORTAL: u8 = 4;
    const HAS_SIGN: u8 = 8;

    #[inline]
    fn entity_bits(&self, x: i32, y: i32) -> u8 {
        if x < 0 || y < 0 || x >= self.width || y >= self.height {
            return 0;
        }
        self.entity_bits[(y * self.width + x) as usize]
    }

    #[inline]
    pub(crate) fn has_portal_idx(&self, idx: usize) -> bool {
        (self.entity_bits[idx] & Self::HAS_PORTAL) != 0
    }

    pub fn tile(&self, x: i32, y: i32) -> TileKind {
        if x < 0 || y < 0 || x >= self.width || y >= self.height {
            return TileKind::Wall;
        }
        self.tiles[(y * self.width + x) as usize]
    }

    pub fn portal_at(&self, x: i32, y: i32) -> Option<&PortalDef> {
        if (self.entity_bits(x, y) & Self::HAS_PORTAL) == 0 {
            return None;
        }
        self.portals.iter().find(|p| p.x == x && p.y == y)
    }

    pub fn npc_at(&self, x: i32, y: i32) -> Option<&NpcDef> {
        if (self.entity_bits(x, y) & Self::HAS_NPC) == 0 {
            return None;
        }
        self.npcs.iter().find(|n| n.x == x && n.y == y)
    }

    pub fn chest_at(&self, x: i32, y: i32) -> Option<&ChestDef> {
        if (self.entity_bits(x, y) & Self::HAS_CHEST) == 0 {
            return None;
        }
        self.chests.iter().find(|c| c.x == x && c.y == y)
    }

    pub fn sign_at(&self, x: i32, y: i32) -> Option<&SignDef> {
        if (self.entity_bits(x, y) & Self::HAS_SIGN) == 0 {
            return None;
        }
        self.signs.iter().find(|s| s.x == x && s.y == y)
    }

    pub fn parse(raw: &str) -> Result<Self, String> {
        let mut sections = raw.split("\n---\n");
        let header = sections.next().ok_or("missing header section")?;
        let grid = sections.next().ok_or("missing tile grid section")?;
        let entities = sections.next().unwrap_or("");

        let mut id = String::new();
        let mut name = String::new();
        let mut region = String::new();
        let mut interior = false;
        let mut wild_pool = Vec::new();
        let mut wild_rate = 0u32;
        let mut spawn_x = 1i32;
        let mut spawn_y = 1i32;

        for line in header.lines() {
            let line = line.trim();
            if line.is_empty() {
                continue;
            }
            let (k, v) = line
                .split_once(':')
                .ok_or_else(|| format!("bad header line: {line}"))?;
            let k = k.trim();
            let v = v.trim();
            match k {
                "id" => id = v.to_string(),
                "name" => name = v.to_string(),
                "region" => region = v.to_string(),
                "interior" => interior = v == "true",
                "wild_rate" => {
                    wild_rate = v.parse().map_err(|_| format!("bad wild_rate: {v}"))?;
                }
                "wild_pool" => {
                    for slug in v.split(',') {
                        let slug = slug.trim();
                        if !slug.is_empty() {
                            let sp = species_by_slug(slug)
                                .ok_or_else(|| format!("unknown species slug in {id}: {slug}"))?;
                            wild_pool.push(sp.id);
                        }
                    }
                }
                "spawn" => {
                    let (xs, ys) = v
                        .split_once(',')
                        .ok_or_else(|| format!("bad spawn: {v}"))?;
                    spawn_x = xs.trim().parse().map_err(|_| format!("bad spawn x: {xs}"))?;
                    spawn_y = ys.trim().parse().map_err(|_| format!("bad spawn y: {ys}"))?;
                }
                _ => return Err(format!("unknown header key: {k}")),
            }
        }

        let rows: Vec<&str> = grid
            .lines()
            .filter(|l| !l.trim().is_empty())
            .collect();
        if rows.is_empty() {
            return Err(format!("empty grid in map {id}"));
        }
        let width = rows[0].chars().count() as i32;
        let height = rows.len() as i32;
        let mut tiles = Vec::with_capacity((width * height) as usize);
        for (ry, row) in rows.iter().enumerate() {
            let row_w = row.chars().count() as i32;
            if row_w != width {
                return Err(format!(
                    "non-rectangular row {ry} in map {id}: got {row_w}, expected {width}"
                ));
            }
            for ch in row.chars() {
                tiles.push(TileKind::from_char(ch));
            }
        }

        let mut portals = Vec::new();
        let mut npcs = Vec::new();
        let mut chests = Vec::new();
        let mut signs = Vec::new();

        for line in entities.lines() {
            let line = line.trim();
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            let parts: Vec<&str> = line.split_whitespace().collect();
            match parts[0] {
                "P" => {
                    let (x, y) = parse_xy(parts[1])?;
                    // parts[2] is "->"
                    let (target_map, coords) = parts[3]
                        .split_once(':')
                        .ok_or_else(|| format!("bad portal target: {}", parts[3]))?;
                    let (tx, ty) = parse_xy(coords)?;
                    let req_flag = parts.get(4).map(|s| {
                        s.trim_start_matches('[')
                            .trim_end_matches(']')
                            .to_string()
                    });
                    portals.push(PortalDef {
                        x,
                        y,
                        target_map: target_map.to_string(),
                        target_x: tx,
                        target_y: ty,
                        req_flag,
                    });
                }
                "N" => {
                    let (x, y) = parse_xy(parts[1])?;
                    let npc_id = parts[2].to_string();
                    let slug = parts[3];
                    let sp = species_by_slug(slug)
                        .ok_or_else(|| format!("unknown npc species slug in {id}: {slug}"))?;
                    npcs.push(NpcDef {
                        x,
                        y,
                        id: npc_id,
                        species_id: sp.id,
                    });
                }
                "C" => {
                    let (x, y) = parse_xy(parts[1])?;
                    let cid = parts[2].to_string();
                    let (item_spec, q) = parts[3]
                        .split_once(':')
                        .ok_or_else(|| format!("bad chest spec: {}", parts[3]))?;
                    let qty = q.parse().map_err(|_| format!("bad chest qty: {q}"))?;
                    chests.push(ChestDef {
                        x,
                        y,
                        id: cid,
                        item_spec: item_spec.to_string(),
                        qty,
                    });
                }
                "S" => {
                    let (x, y) = parse_xy(parts[1])?;
                    let text_start = line
                        .find('"')
                        .ok_or_else(|| format!("missing sign quote: {line}"))?;
                    let text_end = line
                        .rfind('"')
                        .ok_or_else(|| format!("missing closing sign quote: {line}"))?;
                    let text = line[text_start + 1..text_end].to_string();
                    signs.push(SignDef { x, y, text });
                }
                other => return Err(format!("unknown entity directive '{other}' in map {id}")),
            }
        }

        let mut entity_bits = vec![0u8; tiles.len()];
        let mut mark = |x: i32, y: i32, bit: u8| {
            if x >= 0 && y >= 0 && x < width && y < height {
                entity_bits[(y * width + x) as usize] |= bit;
            }
        };
        for n in &npcs {
            mark(n.x, n.y, Self::HAS_NPC);
        }
        for c in &chests {
            mark(c.x, c.y, Self::HAS_CHEST);
        }
        for p in &portals {
            mark(p.x, p.y, Self::HAS_PORTAL);
        }
        for s in &signs {
            mark(s.x, s.y, Self::HAS_SIGN);
        }

        Ok(MapDef {
            id,
            name,
            region,
            interior,
            wild_pool,
            wild_rate,
            spawn_x,
            spawn_y,
            width,
            height,
            tiles,
            portals,
            npcs,
            chests,
            signs,
            entity_bits,
        })
    }
}

/// Tiles a flood has reached. Anything off the map counts as reached already.
pub(crate) struct Visited {
    width: i32,
    tiles: Vec<bool>,
}

impl Visited {
    pub(crate) fn new(map: &MapDef) -> Self {
        Self { width: map.width, tiles: vec![false; map.tiles.len()] }
    }

    fn index(&self, x: i32, y: i32) -> Option<usize> {
        ((0..self.width).contains(&x) && y >= 0).then(|| (y * self.width + x) as usize)
    }

    pub(crate) fn contains(&self, x: i32, y: i32) -> bool {
        self.index(x, y).and_then(|i| self.tiles.get(i)).copied().unwrap_or(true)
    }

    pub(crate) fn insert(&mut self, x: i32, y: i32) {
        if let Some(tile) = self.index(x, y).and_then(|i| self.tiles.get_mut(i)) {
            *tile = true;
        }
    }
}

fn parse_xy(s: &str) -> Result<(i32, i32), String> {
    let (xs, ys) = s
        .split_once(',')
        .ok_or_else(|| format!("expected x,y coord, got '{s}'"))?;
    let x = xs
        .trim()
        .parse()
        .map_err(|_| format!("bad x coord '{xs}'"))?;
    let y = ys
        .trim()
        .parse()
        .map_err(|_| format!("bad y coord '{ys}'"))?;
    Ok((x, y))
}

pub struct World {
    pub maps: BTreeMap<String, MapDef>,
}

const RAW_MAPS: &[&str] = &[
    include_str!("../assets/maps/doorstep.map"),
    include_str!("../assets/maps/doorstep_pier.map"),
    include_str!("../assets/maps/shallows.map"),
    include_str!("../assets/maps/cottage.map"),
    include_str!("../assets/maps/cairn_study.map"),
    include_str!("../assets/maps/grown.map"),
    include_str!("../assets/maps/conservatory.map"),
    include_str!("../assets/maps/stone.map"),
    include_str!("../assets/maps/loom_vault.map"),
    include_str!("../assets/maps/deep.map"),
    include_str!("../assets/maps/sky.map"),
    include_str!("../assets/maps/quiet_rim.map"),
];

impl World {
    /// The world maps, parsed once.
    pub fn shared() -> &'static Self {
        static WORLD: OnceLock<World> = OnceLock::new();
        WORLD.get_or_init(Self::load)
    }

    pub fn load() -> Self {
        let mut maps = BTreeMap::new();
        for raw in RAW_MAPS {
            let map = MapDef::parse(raw).expect("embedded map must be valid");
            maps.insert(map.id.clone(), map);
        }
        Self { maps }
    }

    pub fn map(&self, id: &str) -> &MapDef {
        self.maps
            .get(id)
            .unwrap_or_else(|| self.maps.get("shallows").expect("shallows map exists"))
    }
}
