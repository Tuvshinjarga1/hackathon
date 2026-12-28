// The browser's side of the board of the best herders: who the player is here, and the best game
// that the server has not seen yet. The score itself is worked out on the server.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./names.js'));
  else root.createBoard = factory(root.Names);
})(typeof self !== 'undefined' ? self : this, function (Names) {
  /**
   * store: read(key) and write(key, value), kept in this browser.
   * post(body): resolves to { status, data }. status 0 means that the server was not reached.
   * newId(): 32 hexadecimal digits. Only the server ever sees it, and it lets the player change the name.
   */
  return function createBoard(store, post, newId) {
    const kept = store.read('player');
    let player = kept && /^[0-9a-f]{32}$/.test(kept.id) && Names.clean(kept.name) ? { id: kept.id, name: Names.clean(kept.name) } : null;
    let line = Promise.resolve(); // one message at a time, in order

    async function exchange() {
      const unsent = player && store.read('unsent');
      const { status, data } = await post({ id: player?.id ?? null, name: player?.name ?? null, game: unsent?.game ?? null });
      if (unsent && (status === 200 || status === 422) && store.read('unsent')?.total === unsent.total) store.write('unsent', null);
      if (unsent && status === 422) return exchange(); // the server cannot follow this game, so go on without it
      return status === 200 ? data : null;
    }
    return {
      get name() { return player?.name ?? ''; },
      /** A finished game waits here for a name and a network. */
      get waiting() { return Boolean(store.read('unsent')); },
      /** Keep a finished game if it is better than the one that waits. A game saved before moves were written down has none. */
      finish(game, total) {
        if (!game.acts || !game.began) return;
        if (!(store.read('unsent')?.total >= total)) store.write('unsent', { total, game: { seed: game.seed, known: game.began, acts: game.acts } });
      },
      /** An empty name becomes the other one. */
      call(name, otherwise) {
        player = { id: player?.id ?? newId(), name: Names.clean(name) || otherwise };
        store.write('player', player);
      },
      /** Sends what waits and brings the board: { top: [{ name, score, me }], me: { rank, score } }, or null. */
      load() { return (line = line.then(exchange, exchange)); },
    };
  };
});
