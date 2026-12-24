use strata_core::{
    pilot::{Pilot, Profile},
    Game,
};

#[test]
fn reject_unknown_versions_and_broken_scenes_but_read_legacy_json() {
    let g = Game::new(u64::MAX);
    let mut raw: serde_json::Value = serde_json::from_str(&g.to_save_json()).unwrap();
    raw.as_object_mut().unwrap().remove("save_version");
    assert_eq!(
        Game::from_save_json(&raw.to_string())
            .unwrap()
            .to_save_json(),
        g.to_save_json()
    );
    for (path, value) in [
        ("/mode", "Battle"),
        ("/mode", "Dialogue"),
        ("/player/map_id", "unknown"),
    ] {
        let mut bad = raw.clone();
        *bad.pointer_mut(path).unwrap() = value.into();
        assert!(Game::from_save_json(&bad.to_string()).is_err());
    }
    raw["save_version"] = 2.into();
    assert!(Game::from_save_json(&raw.to_string()).is_err());
}

#[test]
fn resume_across_scene_changes_without_changing_the_run() {
    let mut pilot = Pilot::new(7, Profile::Befriend);
    pilot.run().unwrap();
    let mut g = Game::new(7);
    for cmd in pilot.trace {
        let before = g.state.mode.clone();
        g.step(cmd);
        if g.state.mode != before {
            g = Game::from_save_json(&g.to_save_json()).unwrap();
        }
    }
    assert_eq!(pilot.game.to_save_json(), g.to_save_json());
}

#[test]
fn old_country_replants_by_seed_and_keeps_decisions() {
    let mut g = Game::new(42);
    let expected = serde_json::to_value(&g.state.run.marks).unwrap();
    g.state.run.closed.insert("pier_letter".into());
    let mut raw = serde_json::to_value(&g.state).unwrap();
    raw["run"].as_object_mut().unwrap().remove("map_revision");
    raw["run"]["marks"][0]["x"] = 0.into();
    raw["player"]["x"] = 14.into();
    raw["player"]["y"] = 2.into();
    let loaded = Game::from_save_json(&raw.to_string()).unwrap();
    assert_eq!(serde_json::to_value(&loaded.state.run.marks).unwrap(), expected);
    assert!(loaded.state.run.closed.contains("pier_letter"));
    assert_eq!((loaded.state.player.x, loaded.state.player.y), (7, 11));
}

#[test]
fn an_old_save_opens_in_every_map() {
    let g = Game::new(42);
    for map in g.world.maps.values() {
        let mut raw = serde_json::to_value(&g.state).unwrap();
        raw["run"].as_object_mut().unwrap().remove("map_revision");
        raw["player"]["map_id"] = map.id.clone().into();
        // Indoors any floor; outdoors a corner that may be sea by now
        let old = if map.interior { (map.spawn_x, map.spawn_y - 1) } else { (1, 1) };
        raw["player"]["x"] = old.0.into();
        raw["player"]["y"] = old.1.into();
        let loaded = Game::from_save_json(&raw.to_string()).unwrap();
        let p = &loaded.state.player;
        let expected = if map.interior { old } else { (map.spawn_x, map.spawn_y) };
        assert_eq!((p.map_id.as_str(), p.x, p.y), (map.id.as_str(), expected.0, expected.1));
        // Once is enough: the save it writes keeps its place
        let again = Game::from_save_json(&loaded.to_save_json()).unwrap();
        assert_eq!(again.to_save_json(), loaded.to_save_json());
    }
}

/// Journeys saved before roads, walks, and acts were kept can all still be finished.
#[test]
fn an_older_journey_plays_on_to_an_ending_from_anywhere_in_it() {
    let mut pilot = Pilot::new(42, Profile::Quiet);
    pilot.run().unwrap();
    let mut g = Game::new(42);
    let stops = pilot.trace.len() / 12;
    for (i, cmd) in pilot.trace.into_iter().enumerate() {
        g.step(cmd);
        if i % stops != stops / 2 {
            continue;
        }
        let mut raw = serde_json::to_value(&g.state).unwrap();
        let run = raw["run"].as_object_mut().unwrap();
        run.remove("walked");
        run.remove("act_told");
        for c in raw["party"].as_array_mut().unwrap() {
            c.as_object_mut().unwrap().remove("roads");
        }
        let mut on = Pilot::new(42, Profile::Quiet);
        on.game = Game::from_save_json(&raw.to_string()).unwrap();
        assert_eq!(on.game.state.run.decisions.len(), g.state.run.decisions.len());
        let end = on.carry_on().unwrap_or_else(|e| panic!("from turn {i}: {e}"));
        assert_eq!(end.beats, 12, "from turn {i}");
    }
}
