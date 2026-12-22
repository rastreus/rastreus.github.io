use strata_core::{battle, BattleAction, BattleOutcome, Command, Game, ItemKind};

fn encounter() -> Game {
    let mut game = Game::new(42);
    game.step(Command::NewGame);
    battle::begin_battle(&mut game.state, 1, 1, false, None, "Shallows".into());
    game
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
