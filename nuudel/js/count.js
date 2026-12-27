// Counts how many people play, on the public address only. Nothing sent from here says who
// they are: just "a new player", "a player back on another day", "a game began" or "a game ended so".
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.createCounter = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  /**
   * store: read(key) and write(key, value), kept in this browser.
   * send(events): resolves to true once the server has counted them.
   * today(): the date in Ulaanbaatar, such as 2026-12-27.
   */
  return function createCounter(store, send, today) {
    let seen = store.read('seen'); // the last day this browser was counted
    async function count(...events) {
      const day = today();
      const before = seen;
      if (before !== day) events.unshift(before ? 'back' : 'new');
      if (!events.length) return;
      seen = day; // at once, so that two quick presses are still one person
      if (await send(events)) store.write('seen', day);
      else if (before !== day) seen = before; // not counted, so say it again next time
    }
    return {
      start: () => count('start'),
      resume: () => count(),
      end(title) {
        const ended = Number(store.read('ended')) || 0;
        store.write('ended', ended + 1);
        return count(`${ended ? 'later' : 'first'}-${title}`);
      },
    };
  };
});
