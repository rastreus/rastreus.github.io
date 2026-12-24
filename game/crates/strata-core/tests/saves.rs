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
