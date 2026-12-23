use strata_core::distinctive::{reason, Distinctive, Force};
use strata_core::raising::{self, grown, Focus, LESSONS};
use strata_core::species::{species_by_id, species_by_slug, SkillKind, ALL_SPECIES};
use strata_core::state::{Companion, Mood};
use strata_core::{
    battle, ActKind, BattleAction, BattleOutcome, Command, Game, ItemKind, Mode,
};

fn encounter() -> Game {
    let mut game = Game::new(42);
    game.step(Command::NewGame);
    battle::begin_battle(&mut game.state, 1, 1, false, None, "Shallows".into());
    game
}

/// First species with a given distinctive (and optional skill kind).
fn species_with(d: Distinctive, skill: Option<SkillKind>) -> u8 {
    ALL_SPECIES
        .iter()
        .find(|s| s.distinctive == d && skill.is_none_or(|k| s.skill_kind == k))
        .unwrap()
        .id
}

#[test]
fn a_tidestone_can_prevent_a_fatal_counterattack() {
    for trust in [24, 25] {
        let mut game = encounter();
        game.state.player.hp = 1;
        game.state.add_item(ItemKind::Tidestone, 1);
        game.state.battle.as_mut().unwrap().trust = trust;
        game.step(Command::BattleAction(BattleAction::Item(ItemKind::Tidestone)));
        let b = game.view().battle.unwrap();
        assert_eq!((b.trust, b.trust_needed), (trust + 50, 75));
        if trust == 24 {
            assert_eq!(game.state.player.hp, 0);
        } else {
            assert_eq!(game.state.player.hp, 1);
            game.step(Command::BattleAction(BattleAction::Befriend));
            assert_eq!(game.state.battle.unwrap().outcome, BattleOutcome::WonBefriend);
        }
    }
}

#[test]
fn quick_and_explicit_attacks_signal_victory_once() {
    for cmd in [Command::Confirm, Command::BattleAction(BattleAction::Fight)] {
        let mut game = encounter();
        game.state.battle.as_mut().unwrap().enemy_hp = 1;
        assert_eq!(game.step(cmd).events, ["battle_end:WonFight"]);
        assert!(game.step(Command::Confirm).events.is_empty());
    }
}

#[test]
fn fight_and_strike_apply_matrix_and_explain_once_per_direction() {
    let lead_id = species_with(Distinctive::Sonus, Some(SkillKind::Strike));
    let lead_sp = species_by_id(lead_id);
    // Sonus strikes Somnus hard, Sonus even, Silentium soft.
    for (foe_kind, expected_force, phrase) in [
        (Distinctive::Somnus, Force::Hard, "It lands hard."),
        (Distinctive::Sonus, Force::Even, ""),
        (Distinctive::Silentium, Force::Soft, "It barely lands."),
    ] {
        let foe_id = species_with(foe_kind, None);
        let mut g = Game::new(100);
        g.step(Command::NewGame);
        g.state.party.push(Companion::new(lead_id, 1, 0, "Shallows"));
        battle::begin_battle(&mut g.state, foe_id, 1, false, None, "Shallows".into());
        let b0 = g.state.battle.as_ref().unwrap();
        let def = b0.enemy_def;
        let hp0 = b0.enemy_hp;
        // Mirror RNG variance for Fight
        let mut rng_copy = g.state.rng.clone();
        let variance = rng_copy.range(0, 3) as i32;
        let raw = (g.state.player.atk() + lead_sp.base_atk + variance - def / 2).max(4);
        let expected_dmg = expected_force.of(raw);

        g.step(Command::BattleAction(BattleAction::Fight));
        let b1 = g.state.battle.as_ref().unwrap();
        assert_eq!(hp0 - b1.enemy_hp, expected_dmg, "{foe_kind:?}");
        let log1 = b1.log.join(" ");
        if expected_force == Force::Even {
            assert!(!log1.contains("It lands hard."));
            assert!(!log1.contains("It barely lands."));
        } else {
            assert!(log1.contains(phrase), "{log1}");
            assert!(
                log1.contains(reason(Distinctive::Sonus, foe_kind).unwrap()),
                "{log1}"
            );
            // Second blow in the same battle keeps the phrase but skips repeating the reason.
            g.step(Command::BattleAction(BattleAction::Fight));
            let log2 = g.state.battle.as_ref().unwrap().log.join(" ");
            assert!(log2.contains(phrase), "{log2}");
            assert!(
                !log2.contains(reason(Distinctive::Sonus, foe_kind).unwrap()),
                "reason repeated: {log2}"
            );
        }
    }

    // SkillKind::Strike also runs through the matrix.
    let foe_id = species_with(Distinctive::Somnus, None);
    let mut g = Game::new(100);
    g.step(Command::NewGame);
    g.state.party.push(Companion::new(lead_id, 1, 0, "Shallows"));
    battle::begin_battle(&mut g.state, foe_id, 1, false, None, "Shallows".into());
    let hp0 = g.state.battle.as_ref().unwrap().enemy_hp;
    let mut rng_copy = g.state.rng.clone();
    let bonus = rng_copy.range(0, 4) as i32;
    let raw = g.state.player.atk() + lead_sp.base_atk + 8 + bonus;
    g.step(Command::BattleAction(BattleAction::Skill));
    let b = g.state.battle.as_ref().unwrap();
    assert_eq!(hp0 - b.enemy_hp, Force::Hard.of(raw));
    assert!(b.log.join(" ").contains("It lands hard."));
}

#[test]
fn enemy_blows_scale_share_with_lead_and_step_next_forward() {
    let lead_id = species_with(Distinctive::Somnus, None);
    let back_id = species_with(Distinctive::Vigilia, None);
    let foe_id = species_with(Distinctive::Sonus, None); // Sonus hits Somnus hard
    let mut g = Game::new(5);
    g.step(Command::NewGame);
    g.state.party.push(Companion::new(lead_id, 1, 0, "Shallows"));
    g.state.party.push(Companion::new(back_id, 1, 0, "Shallows"));
    battle::begin_battle(&mut g.state, foe_id, 3, false, None, "Shallows".into());

    let b0 = g.state.battle.as_ref().unwrap();
    let enemy_atk = b0.enemy_atk;
    let guard = (g.state.player.def() + g.state.party[0].defence()) / 2;
    let mut rng_copy = g.state.rng.clone();
    let _ = rng_copy.range(0, 3); // player's Fight variance
    let roll = rng_copy.range(0, 2) as i32;
    let raw = (enemy_atk + roll - guard / 2).max(1);
    let expected = Force::Hard.of(raw).max(1);
    let player_hp0 = g.state.player.hp;
    let lead_hp0 = g.state.party[0].hp;

    g.step(Command::BattleAction(BattleAction::Fight));
    let borne = expected / 2;
    assert_eq!(player_hp0 - g.state.player.hp, expected - borne);
    assert_eq!(lead_hp0 - g.state.party[0].hp, borne);

    // Exhaust the lead: next blow sets it Tired and steps the healthy backup forward.
    g.state.party[0].hp = 1;
    g.state.battle.as_mut().unwrap().enemy_hp = 500;
    g.step(Command::BattleAction(BattleAction::Fight));
    assert_eq!(g.state.party[0].species_id, back_id);
    assert_eq!(g.state.party[1].species_id, lead_id);
    assert_eq!(g.state.party[1].hp, 0);
    assert_eq!(g.state.party[1].mood, Mood::Tired);
    assert!(g.state.battle.as_ref().unwrap().log.join(" ").contains("steps forward to lead"));
}

#[test]
fn inspect_teaches_distinctive_and_counters() {
    let foe_id = species_with(Distinctive::Gravitas, None);
    let mut g = Game::new(42);
    g.step(Command::NewGame);
    battle::begin_battle(&mut g.state, foe_id, 1, false, None, "Shallows".into());
    g.step(Command::BattleAction(BattleAction::Act(ActKind::Inspect)));
    let log = g.state.battle.as_ref().unwrap().log.join(" ");
    assert!(log.contains("It is of Gravitas, and Sonus and Somnus strike it hard."), "{log}");
}

#[test]
fn raising_formula_growth_and_battle_bond_xp() {
    assert_eq!(grown(40, 1), 40);
    assert_eq!(grown(40, 2), 40 * 9 / 8);
    assert_eq!(grown(10, 5), 10 * 12 / 8);

    let mut c = Companion::new(2, 1, 0, "Shallows");
    let before_hp = c.max_hp;
    let before_atk = c.attack();
    let before_def = c.defence();
    c.hp = before_hp - 5;
    let msg = c.gain_bond(25).expect("level up at 25 bond");
    assert_eq!(c.level, 2);
    assert_eq!(c.max_hp, grown(species_by_id(2).base_hp, 2));
    assert_eq!(c.attack(), grown(species_by_id(2).base_atk, 2));
    assert_eq!(c.defence(), grown(species_by_id(2).base_def, 2));
    assert_eq!(c.hp, c.max_hp - 5, "refit preserves damage taken");
    assert!(msg.contains("Lv. 2") && (c.max_hp > before_hp || c.attack() > before_atk || c.defence() > before_def));

    // Winning a battle grants xp/2 bond to lead and xp/4 to others.
    let mut g = Game::new(42);
    g.step(Command::NewGame);
    g.state.party.push(Companion::new(2, 1, 0, "Shallows"));
    g.state.party.push(Companion::new(3, 1, 0, "Shallows"));
    battle::begin_battle(&mut g.state, 4, 1, false, None, "Shallows".into());
    g.state.battle.as_mut().unwrap().enemy_hp = 1;
    g.step(Command::BattleAction(BattleAction::Fight));
    let xp = 16 + 1 * 8; // 24
    assert_eq!(g.state.party[0].bond_xp, xp / 2);
    assert_eq!(g.state.party[1].bond_xp, xp / 4);
    assert!(g.state.lesson_due);
}

#[test]
fn training_grants_permanent_gains_once_per_rest_and_caps_at_five() {
    let sp = species_by_slug("hippocampus-fern").unwrap();
    let mut g = Game::new(42);
    g.step(Command::NewGame);
    g.state.party.push(Companion::new(sp.id, 1, 0, "Shallows"));
    let base_hp = g.state.party[0].max_hp;
    let base_atk = g.state.party[0].attack();
    let base_def = g.state.party[0].defence();

    // Resting without lesson_due opens no lesson.
    raising::rest(&mut g.state);
    g.step(Command::Confirm);
    assert_eq!(g.state.mode, Mode::Overworld);

    // One lesson after a battle: Attack +2.
    g.state.lesson_due = true;
    raising::rest(&mut g.state);
    g.step(Command::Confirm);
    // Actually trigger after_rest via a harmless command that runs step_game
    if g.state.mode == Mode::Overworld {
        g.state.lesson_due = true;
        raising::rest(&mut g.state);
        g.step(Command::Cancel);
    }
    assert_eq!(g.state.dialogue.as_ref().unwrap().id, "lesson_who");
    g.step(Command::Select(0));
    assert_eq!(g.state.dialogue.as_ref().unwrap().id, "lesson_what");
    g.step(Command::Select(Focus::Attack as usize));
    assert_eq!(g.state.mode, Mode::Overworld);
    assert_eq!(g.state.party[0].attack(), base_atk + Focus::Attack.gain());
    assert_eq!(g.state.party[0].lessons_taken(), 1);
    assert!(!g.state.lesson_due);

    // Resting again before another battle offers no second lesson.
    raising::rest(&mut g.state);
    g.step(Command::Cancel);
    assert_eq!(g.state.mode, Mode::Overworld);

    // Take remaining 4 lessons (HP +5, Defence +2, HP +5, Defence +2) to hit LESSONS = 5.
    for focus in [Focus::Hp, Focus::Defence, Focus::Hp, Focus::Defence] {
        g.state.lesson_due = true;
        raising::rest(&mut g.state);
        g.step(Command::Cancel);
        assert_eq!(g.state.dialogue.as_ref().unwrap().id, "lesson_who");
        g.step(Command::Select(0));
        g.step(Command::Select(focus as usize));
    }
    assert_eq!(g.state.party[0].lessons_taken(), LESSONS);
    assert_eq!(g.state.party[0].max_hp, base_hp + 2 * Focus::Hp.gain());
    assert_eq!(g.state.party[0].defence(), base_def + 2 * Focus::Defence.gain());

    // At cap, resting with lesson_due offers no more lessons.
    g.state.lesson_due = true;
    raising::rest(&mut g.state);
    g.step(Command::Cancel);
    assert_eq!(g.state.mode, Mode::Overworld);

    // Save validation rejects > LESSONS.
    let mut bad = g.state.clone();
    bad.party[0].lessons[0] = LESSONS;
    let json = serde_json::to_string(&bad).unwrap();
    assert!(Game::from_save_json(&json).is_err());
}

#[test]
fn lead_and_swap_companion_skip_worn_out_and_swap_takes_a_turn() {
    let mut g = Game::new(42);
    g.step(Command::NewGame);
    g.state.party.push(Companion::new(2, 1, 0, "Shallows"));
    g.state.party.push(Companion::new(3, 1, 0, "Shallows"));

    // Command::Lead swaps in overworld, refuses worn out.
    g.state.party[1].hp = 0;
    g.step(Command::Lead(1));
    assert_eq!(g.state.party[0].species_id, 2);
    assert!(g.state.toast.as_deref().unwrap().contains("worn out"));

    g.state.party[1].hp = g.state.party[1].max_hp;
    g.step(Command::Lead(1));
    assert_eq!(g.state.party[0].species_id, 3);

    // SwapCompanion in battle refuses worn out (no turn spent) and swaps healthy (consumes turn).
    battle::begin_battle(&mut g.state, 4, 1, false, None, "Shallows".into());
    g.state.party[1].hp = 0;
    g.step(Command::BattleAction(BattleAction::SwapCompanion(1)));
    assert_eq!(g.state.battle.as_ref().unwrap().turn_in_battle, 1);
    assert_eq!(g.state.party[0].species_id, 3);

    g.state.party[1].hp = g.state.party[1].max_hp;
    g.step(Command::BattleAction(BattleAction::SwapCompanion(1)));
    assert_eq!(g.state.party[0].species_id, 2);
    assert_eq!(g.state.battle.as_ref().unwrap().turn_in_battle, 2);
}
