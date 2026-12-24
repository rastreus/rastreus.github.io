//! Time real commands without pilot planning, startup or output in the timer.
use std::{hint::black_box, time::Instant};
use strata_core::{
    pilot::{Pilot, Profile},
    Game,
};

fn main() {
    let mut pilot = Pilot::new(42, Profile::Befriend);
    pilot.run().unwrap();
    let expected = pilot.game.to_save_json();
    let mut game = Game::new(42);
    let mut samples = Vec::new();
    // The one NewRun lays out every mark. Reported apart, or it hides in the mean.
    let mut openings = Vec::new();
    for _ in 0..10 {
        // Each trace starts with NewRun, resetting the state.
        let mut commands = pilot.trace.clone().into_iter();
        let start = Instant::now();
        black_box(game.step(commands.next().unwrap()));
        openings.push(start.elapsed().as_nanos() as f64);
        for cmd in commands {
            black_box(game.step(cmd));
        }
        samples.push(start.elapsed().as_nanos() as f64 / pilot.trace.len() as f64);
        assert_eq!(game.to_save_json(), expected);
    }
    println!(
        "{}",
        serde_json::json!({
            "commands": pilot.trace.len(), "ns": &samples[1..], "new_run_ns": &openings[1..]
        })
    );
}
