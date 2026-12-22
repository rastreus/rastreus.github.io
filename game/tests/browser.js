// Run in the console on a fresh local game.html title screen.
// Pass the JSON array from strata-cli --run PROFILE --seed N --trace FILE.
// Use a disposable browser profile because playing updates saves and endings.
function replayJourney(trace, expectedTitle, expectedTurns) {
  function check(ok, message) {
    if (!ok) throw new Error(message);
  }
  const game = window.StrataGame;
  const button = selector => document.querySelector(selector);
  check(game.view().mode === 'title', 'Start at the title');
  check(button('#strata-save').disabled, 'Title must not overwrite a save');
  const seed = button('#strata-seed');
  seed.value = String(trace[0].NewRun.seed);
  seed.dispatchEvent(new Event('input'));
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  check(game.view().seed === Number(seed.value), 'Keyboard ignored seed');
  const initial = game.save();
  button('[data-pad-dir="Right"]').click();
  check(game.view().turn === 1, 'Pad activation must move exactly once');
  const party = button('#strata-actions button:nth-child(2)');
  party.focus();
  party.click();
  check(game.view().mode === 'menu' && document.activeElement.textContent === 'Party', 'Lost menu focus');
  check(!game.load('{}') && game.view().mode === 'menu', 'Bad load replaced game');
  check(game.load(initial).turn === 0, 'Failed to restore opening');
  // Previous endings can add pages to the journal. Replay the trace's
  // explicit echo, even if the title remembered a different ending.
  const seen = new Set();
  for (const cmd of trace) {
    const view = game.step(cmd);
    if (seen.has(view.mode)) continue;
    seen.add(view.mode);
    if (view.mode === 'battle' || view.mode === 'dialogue') {
      const live = button('#strata-live');
      check(live.textContent.length, 'Missing transcript');
      if (matchMedia('(max-width: 560px)').matches) {
        check(live.offsetHeight > 1, 'Transcript hidden on mobile');
      }
    }
    check(document.documentElement.scrollWidth <= innerWidth, 'Overflow in ' + view.mode);
    const save = game.save();
    check(game.load(save) && game.save() === save, 'Restore changed ' + view.mode);
  }
  const end = game.view();
  check(end.mode === 'victory' && end.ending.title === expectedTitle, 'Wrong ending at ' + end.mode + ' turn ' + end.turn);
  check(end.turn === expectedTurns, 'Turn count diverged');
  return [end.ending.title, end.turn, ...seen];
}
