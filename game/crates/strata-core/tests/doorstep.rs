//! The island before the mainland. It teaches one thing at a time, and cannot be failed.

use strata_core::folk;
use strata_core::pilot::{Pilot, Profile};
use strata_core::{ActKind, BattleAction, Command, Dir, Distinctive, Game, ItemKind, Mode};

fn begun(echo: Option<&str>) -> Game {
    let mut g = Game::new(42);
    g.step(Command::NewRun { seed: 42, echo: echo.map(str::to_string) });
    g
}

fn read(g: &mut Game, pick: usize) -> Vec<String> {
    let mut said = vec![];
    while g.state.mode == Mode::Dialogue {
        let d = g.view().dialogue.unwrap();
        said.push(d.text);
        g.step(if d.choices.is_empty() { Command::Confirm } else { Command::Select(pick) });
    }
    said
}

fn walk(g: &mut Game, way: &str) {
    for c in way.chars() {
        let dir = match c { 'n' => Dir::Up, 's' => Dir::Down, 'e' => Dir::Right, _ => Dir::Left };
        g.step(Command::Move(dir));
    }
}

fn beat(g: &mut Game, act: Option<ActKind>) {
    while g.state.mode == Mode::Battle {
        let b = g.state.battle.as_ref().unwrap();
        let cmd = match act {
            _ if b.outcome != strata_core::BattleOutcome::Ongoing => Command::Confirm,
            Some(_) if b.trust >= 100 => Command::BattleAction(BattleAction::Befriend),
            Some(a) => Command::BattleAction(BattleAction::Act(a)),
            None => Command::BattleAction(BattleAction::Fight),
        };
        g.step(cmd);
    }
}

/// Ten lines, which say who is here and what for, and give away nothing further on.
#[test]
fn the_crossing_is_ten_lines_and_keeps_its_secrets() {
    let mut g = begun(None);
    let said = read(&mut g, 0);
    assert_eq!(said.len(), 10);
    let all = said.join(" ");
    for must in ["You are new", "They were here first", "You do not catch anybody", "You meet them", "cross the country to the Stair", "Some do."] {
        assert_eq!(all.matches(must).count(), 1, "say once: {must}");
    }
    assert!(said[4].contains("You do not catch anybody here. You meet them."));
    assert!(said[6].contains("cross the country to the Stair"));
    for secret in ["collection", "Mola", "chime", "sleep", "wake", "ending", "Rim", "Roundel"] {
        assert!(!all.contains(secret), "gave away {secret}");
    }
    assert!(said.iter().all(|l| l.chars().count() <= 215));
    assert_eq!((g.state.mode, g.state.player.map_id.as_str()), (Mode::Overworld, "doorstep"));
    assert!(ItemKind::ALL.iter().all(|&i| g.state.item_count(i) == 0) && g.state.party.is_empty());
}

/// The whole island by hand, in the order it is laid out, each way of doing it.
#[test]
fn one_thing_at_a_time_each_by_doing_it() {
    for (friend, act) in [(0, Some(ActKind::Soothe)), (1, None)] {
        let mut g = begun(None);
        read(&mut g, 0);
        // Walk, with one turn each way.
        walk(&mut g, "nneeeen");
        assert_eq!((g.state.player.x, g.state.player.y), (9, 14));
        // Meet: there is one gap, and somebody in it.
        walk(&mut g, "n");
        let meeting = read(&mut g, 0).join(" ");
        assert!(meeting.contains("Now we've met"));
        assert!(!meeting.contains("caught") && !meeting.contains("catch"));
        assert_eq!(folk::person_at(&g.state, g.world.map("doorstep"), 9, 13), None);
        // Befriend or challenge, and nothing else is offered.
        walk(&mut g, "nnnnn");
        assert_eq!(g.state.mode, Mode::Dialogue);
        read(&mut g, friend);
        let v = g.view();
        let b = v.battle.as_ref().unwrap();
        assert_eq!((b.can_flee, b.can_speak, b.is_boss), (false, false, false));
        assert!(!v.available_actions.contains(&"Skill".to_string()));
        beat(&mut g, act);
        assert_eq!(g.state.party.len(), 1, "it comes along either way");
        assert_eq!(g.state.party[0].met_in, if friend == 0 { "Shallows" } else { "The Doorstep" });
        // Feel a distinctive: noise falters against silence, and is struck hard by it.
        walk(&mut g, "nnnneee");
        assert_eq!((g.state.player.x, g.state.player.y), (12, 6));
        walk(&mut g, "e");
        read(&mut g, 0);
        let b = g.view().battle.unwrap();
        assert_eq!((b.strikes, b.struck), ("hard", "soft"));
        let first = if act.is_some() { BattleAction::Act(ActKind::Mirror) } else { BattleAction::Fight };
        g.step(Command::BattleAction(first));
        let log = g.view().battle.unwrap().log.join(" ");
        assert!(log.contains("barely lands") || log.contains("lands hard"), "{log}");
        beat(&mut g, act.map(|_| ActKind::Mirror));
        assert_eq!(g.state.party.len(), 1, "some friends stay where they are");
        // The gate asks, the basin teaches, and the gate opens.
        walk(&mut g, "eeeeesss");
        assert_eq!(g.state.dialogue.as_ref().unwrap().id, "road");
        assert!(read(&mut g, 0).iter().all(|l| !l.contains("cottage")));
        walk(&mut g, "nnn");
        assert_eq!((g.state.player.x, g.state.player.y), (17, 5));
        assert!(g.state.toast.as_deref().unwrap().contains("learn"));
        g.step(Command::Confirm);
        g.step(Command::Select(0));
        let offers = g.view().dialogue.unwrap().choices;
        assert_eq!(offers[3], "Learn a road");
        g.step(Command::Select(3));
        assert_eq!(g.view().dialogue.unwrap().choices, ["Silentium", "Somebody else"], "the one road there is any use for");
        g.step(Command::Select(0));
        assert!(g.state.party[0].roads.contains(&Distinctive::Silentium));
        walk(&mut g, "ssss");
        assert_eq!(g.state.player.map_id, "doorstep_pier");
        assert!(g.state.run.walked.is_empty(), "the desk has nothing to trace here");
        // The journal, and then the boat.
        walk(&mut g, "seees");
        walk(&mut g, "s");
        read(&mut g, 0);
        assert_eq!((g.state.mode, g.state.menu_tab), (Mode::Menu, 3));
        g.step(Command::Cancel);
        while g.state.player.map_id != "shallows" {
            let (x, y) = (g.state.player.x, g.state.player.y);
            assert!(y < 9);
            walk(&mut g, if x < 5 { "e" } else { "s" });
        }
        // Ashore, in the middle of a sentence.
        assert_eq!(folk::now(&g.state).unwrap().name(), "Day 1 · Morning");
        assert!(g.view().dialogue.unwrap().text.starts_with("\"—and I said BYOS"));
        read(&mut g, 0);
        assert_eq!([2, 2, 1], [ItemKind::SaltBiscuit, ItemKind::Tidestone, ItemKind::StrataTonic].map(|i| g.state.item_count(i)));
        assert_eq!(g.state.current_beat.index(), 1);
    }
}

/// Any lesson at all opens the gate, and there is always one to be had.
#[test]
fn no_player_is_kept_on_the_doorstep() {
    for seed in 0..60 {
        for profile in Profile::ALL {
            let mut p = Pilot::new(seed, profile);
            p.game.step(Command::NewRun { seed, echo: None });
            p.doorstep().or_else(|_| p.carry_on().map(|_| ())).unwrap();
            assert!(!folk::on_doorstep(&p.game.state), "{} {seed}", profile.key());
        }
    }
}

#[test]
fn losing_on_the_doorstep_puts_you_back_by_the_water() {
    let mut g = begun(None);
    read(&mut g, 0);
    g.state.set_flag("door_met");
    (g.state.player.x, g.state.player.y) = (9, 10);
    walk(&mut g, "n");
    read(&mut g, 1);
    g.state.player.hp = 1;
    g.step(Command::BattleAction(BattleAction::Fight));
    assert!(g.view().battle.unwrap().log.join(" ").contains("water's edge"));
    g.step(Command::Confirm);
    assert_eq!((g.state.player.map_id.as_str(), g.state.player.hp), ("doorstep", g.state.player.max_hp));
    assert!(g.state.party.is_empty() && !g.state.has_flag("door_fern"), "Fern is still there to be asked");
}

/// Somebody who has reached an ending may go straight across, and Nautilus sees to the rest.
#[test]
fn whoever_has_been_before_may_go_straight_across() {
    let mut g = begun(Some("loan"));
    let said = read(&mut g, 1);
    assert!(said.iter().any(|l| l.starts_with("\"—and I said BYOS")));
    assert_eq!((g.state.player.map_id.as_str(), g.state.player.x, g.state.player.y), ("shallows", 14, 27));
    assert!(g.state.party.is_empty());
    for f in ["called_to_adventure", "refusal_seen"] {
        g.state.set_flag(f);
    }
    g.state.player.map_id = "cairn_study".into();
    (g.state.player.x, g.state.player.y) = (5, 4);
    walk(&mut g, "n");
    assert!(read(&mut g, 0).join(" ").contains("and Hippocampus Fern"));
    assert_eq!(g.state.party.len(), 1);
}

/// On the mainland each new thing waits for the one before it.
#[test]
fn nobody_ashore_gets_ahead_of_themselves() {
    let mut g = Game::ashore(42);
    let ask = |g: &mut Game, id: &str| {
        strata_core::dialogue::start_npc_dialogue(&mut g.state, id);
        read(g, 0).join(" ")
    };
    for (id, later) in [("corvus_npc", "Glimmer Spore"), ("strix_npc", "Sopor"), ("portitor_shallows", "Oar-Cloth")] {
        assert!(!ask(&mut g, id).contains(later), "{id} has an errand for somebody who cannot leave");
    }
    for f in ["called_to_adventure", "refusal_seen"] {
        g.state.set_flag(f);
    }
    let mentor = ask(&mut g, "nautilus_mentor");
    for early in ["Radix", "Chorus", "Cetus", "Custos"] {
        assert!(!mentor.contains(early), "{early} before there is a road to it");
    }
    assert!(mentor.contains("Speak"));
    g.state.set_flag("threshold_crossed");
    for (id, now) in [("corvus_npc", "Glimmer Spore"), ("strix_npc", "Sopor"), ("portitor_shallows", "Oar-Cloth"), ("limen_npc", "Four roads")] {
        assert!(ask(&mut g, id).contains(now), "{id}");
    }
}

/// Inspecting Fern does not leak distinctives before Furca introduces them, and a stat lesson
/// says aloud when it also teaches a creature's native road.
#[test]
fn fern_inspect_holds_distinctives_and_stat_lesson_announces_native_road() {
    let mut g = begun(None);
    read(&mut g, 0);
    g.state.set_flag("door_met");
    (g.state.player.x, g.state.player.y) = (9, 10);
    walk(&mut g, "n");
    read(&mut g, 0);
    g.step(Command::BattleAction(BattleAction::Act(ActKind::Inspect)));
    let log = g.view().battle.unwrap().log.join(" ");
    assert!(log.contains("Soothe · Mirror"), "{log}");
    assert!(!log.contains("Silentium") && !log.contains("strike it hard"), "too early for distinctives: {log}");
    beat(&mut g, Some(ActKind::Soothe));
    g.state.lesson_due = true;
    (g.state.player.x, g.state.player.y) = (17, 5);
    g.step(Command::Confirm);
    g.step(Command::Select(0)); // Hippocampus Fern
    g.step(Command::Select(0)); // HP stat lesson
    assert!(g.state.party[0].roads.contains(&Distinctive::Silentium));
    let toast = g.state.toast.as_deref().unwrap_or("");
    assert!(toast.contains("Learned Silentium."), "{toast}");
}
