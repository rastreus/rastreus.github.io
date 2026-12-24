use strata_core::{
    dialogue::start_npc_dialogue, species::species_by_slug, state::Companion, Chime, Command, Dir,
    Distinctive, Game, Mode, Mood, StoryBeat,
};

fn fresh() -> Game {
    let mut g = Game::new(42);
    g.step(Command::NewGame);
    g.state.party.push(Companion::new(1, 1, 0, "Shallows"));
    g
}

fn choose(g: &mut Game, index: usize) {
    while g.view().dialogue.unwrap().has_more {
        g.step(Command::Confirm);
    }
    g.step(Command::Select(index));
}

#[test]
fn each_road_belongs_to_its_lead_and_reappears_at_the_desk() {
    use Distinctive::*;
    for (from, to, gift) in [
        ("shallows", "grown", Vigilia),
        ("shallows", "stone", Sonus),
        ("shallows", "deep", Somnus),
        ("shallows", "sky", Gravitas),
        ("sky", "quiet_rim", Silentium),
    ] {
        let mut g = fresh();
        let portal = g
            .world
            .map(from)
            .portals
            .iter()
            .find(|p| p.target_map == to)
            .unwrap()
            .clone();
        let p = &mut g.state.player;
        p.map_id = from.into();
        p.x = portal.x;
        let dir = if g.world.map(from).tile(p.x, portal.y + 1).is_walkable(p) {
            Dir::Up
        } else {
            Dir::Down
        };
        p.y = portal.y - dir.delta().1;
        if from == "sky" {
            g.state.set_flag("threshold_crossed");
        }
        g.step(Command::Move(dir));
        assert_eq!(g.state.player.map_id, from);
        assert!(g.state.party[0].roads.is_empty());
        g.step(Command::Cancel);
        g.state.set_flag("threshold_crossed");
        if from == "sky" {
            g.state.set_flag("excubitor_open");
        }
        g.step(Command::Move(dir));
        assert_eq!(g.state.dialogue.as_ref().unwrap().speaker, gift.name());
        assert_eq!(g.state.dialogue.as_ref().unwrap().choices.len(), 1);
        choose(&mut g, 0);
        assert!(g.state.party[0].roads.is_empty());

        // Every road has a local teacher, independent of visitors or other roads.
        let map = g.world.map(from);
        let teacher = map.wild_pool.iter().copied()
            .find(|&id| strata_core::species_by_id(id).distinctive == gift).unwrap();
        assert!(map.wild_rate > 0);
        g.state.mark_defeated(teacher);
        g.state.lesson_due = true;
        strata_core::raising::rest(&mut g.state);
        g.step(Command::Cancel);
        choose(&mut g, 0);
        choose(&mut g, 3);
        let index = g.state.dialogue.as_ref().unwrap().choices.iter()
            .position(|choice| choice.label == gift.name()).unwrap();
        choose(&mut g, index);
        assert!(!g.state.lesson_due);
        assert!(g.state.party[0].roads.contains(&gift));
        g = Game::from_save_json(&g.to_save_json()).unwrap();
        g.step(Command::Move(dir));
        assert_eq!(g.state.player.map_id, to);
        g.state.player.map_id = "cottage".into();
        g.state.party.push(Companion::new(2, 1, 0, "Shallows"));
        g.step(Command::Lead(1));
        start_npc_dialogue(&mut g.state, "cottage_desk");
        assert!(g.state.dialogue.as_ref().unwrap().choices.is_empty());
        g.step(Command::Cancel);
        g.step(Command::Lead(1));
        start_npc_dialogue(&mut g.state, "cottage_desk");
        choose(&mut g, 1);
        let p = &g.state.player;
        assert_eq!(
            (p.map_id.as_str(), p.x, p.y),
            (to, portal.target_x, portal.target_y)
        );
    }
}

#[test]
fn four_chimes_wait_for_the_final_exchange_and_cancel_keeps_the_fare() {
    let mut g = fresh();
    g.state
        .player
        .chimes
        .extend([Chime::Growth, Chime::Stone, Chime::Deep, Chime::Sky]);
    g.state.player.map_id = "sky".into();
    g.state.add_key(strata_core::KeyItem::OpalPenny);
    start_npc_dialogue(&mut g.state, "excubitor_npc");
    assert!(!g.state.has_flag("excubitor_open"));
    g.step(Command::Cancel);
    start_npc_dialogue(&mut g.state, "claviger_npc");
    g.step(Command::Cancel);
    assert!(g.state.has_key(strata_core::KeyItem::OpalPenny));
    start_npc_dialogue(&mut g.state, "claviger_npc");
    choose(&mut g, 1);
    assert_eq!(g.state.mode, Mode::Overworld);
    assert_eq!(g.state.run.decisions.last().unwrap().hub, "carry_key");
    assert!(!g.state.has_key(strata_core::KeyItem::OpalPenny));
    start_npc_dialogue(&mut g.state, "excubitor_npc");
    assert_eq!(g.state.current_beat, StoryBeat::ApproachInmostCave);
    assert!(g.state.has_flag("excubitor_open"));
}

#[test]
fn an_older_trained_party_keeps_its_decisions_and_position() {
    let mut g = fresh();
    g.state.party[0].lessons[0] = 1;
    let gift = strata_core::species_by_id(g.state.party[0].species_id).distinctive;
    start_npc_dialogue(&mut g.state, "baiulus_npc");
    choose(&mut g, 1);
    choose(&mut g, 0);
    assert!(!g.state.run.decisions.is_empty());
    let mut raw = serde_json::to_value(&g.state).unwrap();
    raw["party"][0].as_object_mut().unwrap().remove("roads");
    raw["run"]["marks"]
        .as_array_mut()
        .unwrap()
        .retain(|m| m["hub"] != "stray_name");
    let loaded = Game::from_save_json(&raw.to_string()).unwrap();
    assert!(loaded.state.party[0].roads.contains(&gift));
    assert_eq!(loaded.state.run.marks.len(), g.state.run.marks.len());
    let after = serde_json::to_value(loaded.state).unwrap();
    assert_eq!(raw["run"]["decisions"], after["run"]["decisions"]);
    assert_eq!(raw["player"], after["player"]);
}

#[test]
fn each_errand_opens_a_local_mark_and_pays_bond_without_moving_the_spine() {
    for (beat, map, npc, mark) in [
        (
            StoryBeat::Refusal,
            "cairn_study",
            "nautilus_mentor",
            "stray_name",
        ),
        (
            StoryBeat::TestsAlliesEnemies,
            "conservatory",
            "spore_pickup",
            "seventh",
        ),
        (
            StoryBeat::Reward,
            "quiet_rim",
            "reticulum_boss",
            "spare_rib",
        ),
    ] {
        let mut g = fresh();
        g.state.advance_beat(beat);
        g.state.player.map_id = map.into();
        match beat {
            StoryBeat::Refusal => {
                g.state.set_flag("called_to_adventure");
                g.state.set_flag("refusal_seen");
            }
            StoryBeat::TestsAlliesEnemies => g.state.set_flag("spore_taken"),
            _ => g.state.set_flag("ordeal_won"),
        }
        let h = strata_core::graph::graph().hub(mark).unwrap();
        assert!(!strata_core::graph::is_open(&g.state, h));
        start_npc_dialogue(&mut g.state, npc);
        choose(&mut g, 1);
        choose(&mut g, 0);
        assert!(strata_core::graph::is_open(&g.state, h));
        let m = g.state.run.marks.iter().find(|m| m.hub == mark).unwrap();
        g.state.player.map_id = m.map.clone();
        g.state.player.x = m.x;
        g.state.player.y = m.y;
        let before = g.state.visited_beats.clone();
        let bond = g.state.party[0].bond_xp;
        g.step(Command::Confirm);
        choose(&mut g, 0);
        choose(&mut g, 0);
        assert!(g.state.run.closed.contains(mark));
        assert_eq!(g.state.party[0].bond_xp, bond + 14);
        assert_eq!(g.state.visited_beats, before);
        assert_eq!(g.state.current_beat.act(), beat.act());
    }
}

/// Stands below the gate to the Grown Country, which asks for Vigilia.
fn before_the_shoot(party: &[&str]) -> Game {
    let mut g = fresh();
    g.state.set_flag("threshold_crossed");
    g.state.party = party
        .iter()
        .map(|slug| Companion::new(species_by_slug(slug).unwrap().id, 1, 0, "Shallows"))
        .collect();
    let p = &mut g.state.player;
    (p.map_id, p.x, p.y) = ("shallows".into(), 40, 19);
    g
}

fn asks(g: &Game) -> Option<String> {
    let v = g.view();
    v.map.entities.into_iter().find(|e| e.id == "grown").unwrap().asks
}

#[test]
fn a_gate_knows_who_was_made_for_it_and_who_waits_behind() {
    // Fern keeps silences. Mica keeps the watch.
    let mut g = before_the_shoot(&["hippocampus-fern", "persona-mica"]);
    assert_eq!(asks(&g).as_deref(), Some("Vigilia"));
    g.step(Command::Move(Dir::Up));
    g.step(Command::Confirm);
    let d = g.view().dialogue.unwrap();
    assert!(d.text.contains("rest at a basin"));
    assert_eq!(d.choices.len(), 0); // The notebook promise follows.
    choose(&mut g, 0);
    assert!(g.state.party.iter().all(|c| c.roads.is_empty()));
    g.step(Command::Lead(1));
    g.step(Command::Move(Dir::Up));
    choose(&mut g, 0);
    assert_eq!(asks(&g).as_deref(), Some("Vigilia"));

    g.state.lesson_due = true;
    strata_core::raising::rest(&mut g.state);
    g.step(Command::Cancel);
    choose(&mut g, 0);
    choose(&mut g, 0);
    assert_eq!(asks(&g), None);
    g.step(Command::Lead(1));
    g.state.party[1].hp = 0;
    g.step(Command::Move(Dir::Up));
    assert_eq!(g.state.dialogue.as_ref().unwrap().choices.len(), 1);
    choose(&mut g, 0);
    g.state.heal_all();
    g.step(Command::Move(Dir::Up));
    choose(&mut g, 0);
    assert_eq!(asks(&g), None);
    g.step(Command::Move(Dir::Up));
    assert_eq!(g.state.player.map_id, "grown");
    assert_eq!(g.state.party[0].mood, Mood::Eager);
}

#[test]
fn a_gate_taught_save_keeps_the_road_but_an_unanswered_offer_expires() {
    let mut g = before_the_shoot(&["hippocampus-fern"]);
    g.step(Command::Move(Dir::Up));
    let d = g.state.dialogue.as_mut().unwrap();
    d.id = "field_lesson".into();
    d.choices[0].next_id = "learn:grown".into();
    let mut old = Game::from_save_json(&g.to_save_json()).unwrap();
    assert_eq!(old.state.mode, Mode::Overworld);
    assert_eq!(asks(&old).as_deref(), Some("Vigilia"));
    old.state.party[0].roads.insert(Distinctive::Vigilia);
    let mut kept = Game::from_save_json(&old.to_save_json()).unwrap();
    kept.step(Command::Move(Dir::Up));
    assert_eq!(kept.state.player.map_id, "grown");
}

#[test]
fn a_gate_the_story_holds_shut_asks_for_nothing() {
    let mut g = before_the_shoot(&["hippocampus-fern"]);
    g.state.flags.remove("threshold_crossed");
    assert_eq!(asks(&g), None);
    g.step(Command::Move(Dir::Up));
    assert_ne!(g.state.player.map_id, "grown");
}

#[test]
fn the_desk_traces_only_what_has_been_walked() {
    let mut g = before_the_shoot(&["persona-mica"]);
    let desk = |g: &mut Game| {
        start_npc_dialogue(&mut g.state, "cottage_desk");
        let d = g.state.dialogue.clone().unwrap();
        g.step(Command::Cancel);
        d.choices.into_iter().map(|c| c.next_id).collect::<Vec<_>>()
    };
    // A lesson at rest teaches the road, but nobody has yet been down it.
    g.state.party[0].roads.insert(Distinctive::Vigilia);
    g.state.player.map_id = "cottage".into();
    assert!(desk(&mut g).is_empty());
    g.state.player.map_id = "shallows".into();
    g.step(Command::Move(Dir::Up));
    assert_eq!(g.state.player.map_id, "grown");
    g.state.player.map_id = "cottage".into();
    assert_eq!(desk(&mut g), ["leave", "trace:grown"]);

    // A save from before this was kept shows it by the chime.
    g.state.set_flag("chime_growth");
    let mut raw = serde_json::to_value(&g.state).unwrap();
    raw["run"].as_object_mut().unwrap().remove("walked");
    raw["player"]["x"] = 5.into();
    raw["player"]["y"] = 7.into();
    let mut old = Game::from_save_json(&raw.to_string()).unwrap();
    assert_eq!(desk(&mut old), ["leave", "trace:grown"]);
}

#[test]
fn nautilus_asks_again_after_a_plain_goodbye() {
    let mut g = fresh();
    g.state.set_flag("called_to_adventure");
    g.state.set_flag("refusal_seen");
    let hub = |g: &Game| g.state.run.active.clone().map(|(hub, _)| hub);
    start_npc_dialogue(&mut g.state, "nautilus_mentor");
    assert_eq!(hub(&g).as_deref(), Some("lost_line"));
    choose(&mut g, 0);
    assert!(g.state.has_flag("mentor_met"));
    // Its own lesson comes first. Then the empty line is still empty.
    start_npc_dialogue(&mut g.state, "nautilus_mentor");
    assert_eq!(hub(&g).as_deref(), Some("mentor_lesson"));
    choose(&mut g, 1);
    choose(&mut g, 0);
    start_npc_dialogue(&mut g.state, "nautilus_mentor");
    assert_eq!(hub(&g).as_deref(), Some("lost_line"));
    choose(&mut g, 1);
    choose(&mut g, 0);
    assert!(g.state.has_flag("g:ink_sent"));
}

/// Whoever is asked, at whatever point, sends the parcel to where it is wanted.
#[test]
fn directions_follow_the_parcel_in_hand() {
    use strata_core::KeyItem::*;
    let mut g = fresh();
    for f in ["called_to_adventure", "refusal_seen", "mentor_met", "threshold_crossed"] {
        g.state.set_flag(f);
    }
    let last = |g: &mut Game, npc: &str| {
        start_npc_dialogue(&mut g.state, npc);
        let d = g.state.dialogue.clone().unwrap();
        g.step(Command::Cancel);
        (d.id, d.lines.last().unwrap().clone())
    };
    let four = [Chime::Growth, Chime::Stone, Chime::Deep, Chime::Sky];
    for (parcel, wanted_by) in [
        (None, "Conservatory"),
        (Some(GlimmerSpore), "Corvus"),
        (Some(FlintSpark), "Agaricus"),
        (Some(AmberBead), "Textrix"),
        (Some(WovenOarCloth), "Portitor"),
        (Some(OpalPenny), "Claviger waits"),
    ] {
        g.state.player.key_items = parcel.into_iter().collect();
        if let Some(p) = parcel {
            assert!(p.desc().contains(wanted_by.split(' ').next().unwrap()), "{}", p.desc());
        }
        g.state.player.chimes.clear();
        assert!(last(&mut g, "nautilus_mentor").1.contains(wanted_by));
        // The first meeting at the last door already speaks of the key.
        let (id, line) = last(&mut g, "excubitor_npc");
        assert_eq!(id, "excubitor_locked");
        assert!(line.contains("Claviger"), "{line}");
        g.state.player.chimes.extend(four);
        assert!(last(&mut g, "nautilus_mentor").1.contains(wanted_by));
        assert!(last(&mut g, "excubitor_npc").1.contains(wanted_by));
    }
    g.state.player.key_items = [HematiteKey].into_iter().collect();
    g.state.set_flag("trading_complete");
    assert!(last(&mut g, "nautilus_mentor").1.contains("Take Claviger's key to Excubitor"));
    g.state.player.chimes.clear();
    assert!(last(&mut g, "nautilus_mentor").1.contains("in your pocket"));
    assert!(!last(&mut g, "excubitor_npc").1.contains("Claviger"));
}

#[test]
fn an_act_is_named_once_when_its_scene_closes() {
    let mut g = fresh();
    for f in ["called_to_adventure", "refusal_seen", "mentor_met"] {
        g.state.set_flag(f);
    }
    // Showing Mica your plain face settles the threshold without a fight.
    start_npc_dialogue(&mut g.state, "limen_npc");
    choose(&mut g, 3);
    assert_eq!(g.state.toast, None);
    choose(&mut g, 0);
    let toast = g.state.toast.clone().unwrap();
    assert!(toast.starts_with("II · The four roads. "), "{toast}");
    g.step(Command::Move(Dir::Left));
    assert!(!g.state.toast.unwrap_or_default().contains("four roads"));

    let mut g = before_the_shoot(&["hippocampus-fern"]);
    g.state.advance_beat(StoryBeat::TestsAlliesEnemies);
    g.step(Command::Cancel);
    g.state.player.map_id = "sky".into();
    g.state.set_flag("trading_complete");
    g.state.player.chimes.extend([Chime::Growth, Chime::Stone, Chime::Deep, Chime::Sky]);
    for told in ["III · The stair", "The stair stands open."] {
        start_npc_dialogue(&mut g.state, "excubitor_npc");
        choose(&mut g, 0);
        assert_eq!(g.state.toast.as_deref(), Some(told));
    }

    // A journey saved before acts had names is not told of the one it is in.
    let mut raw = serde_json::to_value(&g.state).unwrap();
    raw["run"].as_object_mut().unwrap().remove("act_told");
    raw["player"]["x"] = 21.into();
    raw["player"]["y"] = 4.into();
    let mut old = Game::from_save_json(&raw.to_string()).unwrap();
    old.step(Command::Move(Dir::Down));
    assert_eq!(old.state.toast, None);
}
