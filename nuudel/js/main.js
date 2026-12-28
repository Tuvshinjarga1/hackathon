// Screens, buttons and saving. The rules are in engine.js, the painting in scene.js.
(function () {
  const { PLACES, SIGNS, FACTS, SOURCES, HOME, TEXT } = DATA;
  const { SEASONS, TURNS, KINDS, byId, signById } = Engine;
  const $ = (id) => document.getElementById(id);
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const sum = (o) => KINDS.reduce((n, k) => n + o[k], 0);
  const FALL = { summer_rain: 'rain', winter_mild: 'snow', winter_cold: 'snow', winter_white: 'blizzard', spring_storm: 'storm' };

  const state = {
    lang: 'mn',
    screen: 'title', // title, choose, moving, camp, report, end
    game: null,
    known: [], // the notebook, kept from one game to the next
    picked: null,
    report: null,
    best: 0,
    record: false,
    place: 0, // on the board of the best herders
  };
  let scene;

  // ---------- words ----------
  function t(key, vars = {}) {
    const value = key.split('.').reduce((o, k) => o?.[k], TEXT[state.lang]) ?? key;
    return typeof value === 'string' ? value.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '') : value;
  }
  const words = (thing) => thing[state.lang];
  const icon = (id) => `<svg class="icon" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const picture = (sign) => `<canvas class="pic" data-sign="${sign}" aria-hidden="true"></canvas>`;
  const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

  // ---------- saving ----------
  const store = {
    read(key) { try { return JSON.parse(localStorage.getItem('nuudel.' + key)); } catch { return null; } },
    write(key, value) { try { localStorage.setItem('nuudel.' + key, JSON.stringify(value)); } catch { /* no storage here: play on without it */ } },
  };
  // The counter runs on the public address only, not in a copy opened from a disk.
  const today = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); // in Ulaanbaatar
  const send = (events) => fetch('/count', { method: 'POST', body: events.join(' '), keepalive: true }).then((r) => r.ok, () => false);
  const counter = location.origin === HOME ? createCounter(store, send, today) : null;

  // A copy opened from a disk has no server, so it has no board either.
  const post = (body) => fetch('/board', { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout?.(15000) }).then(async (r) => ({ status: r.status, data: r.ok ? await r.json() : null })).catch(() => ({ status: 0, data: null }));
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('');
  const board = location.protocol.startsWith('http') ? createBoard(store, post, newId) : null;
  /** Is something lying over the map? */
  const covered = () => Play.busy || ['book', 'pop', 'feedback', 'board'].some((id) => $(id).open);

  const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
  const isBookId = (id) => Boolean(signById[id]) || FACTS.some((f) => f.id === id);
  /** A saved game is only used if every part of it is what we expect. */
  function goodGame(g) {
    return Boolean(g && g.v === 1 && [g.turn, g.cond, g.hay, g.calls].every(isNum) && byId[g.at]
      && Array.isArray(g.plan) && g.plan.length === TURNS && g.plan.every((p) => p && signById[p.sign])
      && KINDS.every((k) => isNum(g.herd?.[k]))
      && PLACES.every((p) => ['grass', 'soil', 'rest'].every((k) => isNum(g.land?.[p.id]?.[k])))
      && [undefined, true, false].includes(g.felt)
      && (g.guess == null || (isNum(g.guess.turn) && (!g.guess.weather || SIGNS.some((x) => x.means === g.guess.weather))))
      && ['streak', 'longest', 'asked', 'right', 'stars', 'deeds'].every((k) => g[k] === undefined || isNum(g[k]))
      && ['airag', 'pen', 'rope'].every((k) => [undefined, true, false].includes(g[k])) && (g.told === undefined || isNum(g.told))
      && (g.camp == null || (byId[g.camp.id] && [g.camp.work, g.camp.done].every((x) => x && typeof x === 'object')))
      && (g.trouble == null || Object.keys(Engine.TROUBLES).includes(g.trouble))
      && (g.log === undefined || (Array.isArray(g.log) && g.log.every((x) => x && byId[x.id] && TEXT.mn.weather[`${SEASONS[x.turn % 4]}_${x.weather}`] && ['turn', 'herd', 'born', 'lost', 'sold', 'soil', 'cut', 'cashmere', 'used'].every((k) => isNum(x[k])))))
      && [g.acts, g.began].every((x) => x === undefined || Array.isArray(x))
      && [g.known, g.learned].every((list) => Array.isArray(list) && list.every(isBookId))
      && Array.isArray(g.trail) && g.trail.every((id) => byId[id]));
  }
  function persist() {
    if (state.game) state.known = [...new Set([...state.known, ...state.game.known])];
    store.write('known', state.known);
    store.write('game', state.game);
  }
  const running = () => state.game && (!state.game.over || state.game.trouble);
  const screenFor = (g) => (g.over ? 'end' : g.camp ? 'camp' : 'choose');

  // ---------- the bar and the numbers ----------
  function drawBar() {
    const g = state.game;
    const turn = state.report ? state.report.turn : g ? Math.min(g.turn, TURNS - 1) : 0;
    $('when').innerHTML = g ? `<strong>${t('season.' + SEASONS[turn % 4])}</strong><span>${t('year', { n: Math.floor(turn / 4) + 1 })}</span>` : '';
    $('steps').innerHTML = SEASONS.length && Array.from({ length: TURNS }, (_, i) => `<li class="${i < turn ? 'past' : i === turn ? 'now' : ''}"></li>`).join('');
    $('steps').setAttribute('aria-hidden', 'true');
    $('when').style.setProperty('--gone', ((turn + 1) / TURNS) * 100);
    $('look').setAttribute('aria-label', t('look'));
    $('look').title = t('look');
    $('open-book').setAttribute('aria-label', t('book'));
    $('open-book').title = t('book');
    $('lang').textContent = t('lang') === 'English' ? 'EN' : 'МН';
    $('lang').setAttribute('aria-label', t('lang'));
    $('close-book').setAttribute('aria-label', t('close'));
    $('open-board').hidden = !board;
    $('open-board').setAttribute('aria-label', t('board.name'));
    $('open-board').title = t('board.name');
    $('open-feedback').setAttribute('aria-label', t('feedback.name'));
    $('open-feedback').title = t('feedback.name');
    $('play-out').setAttribute('aria-label', t('play.out'));
    drawSoundButton();
  }
  function drawSoundButton() {
    $('sound-icon').setAttribute('href', Sound.on ? '#i-sound' : '#i-mute');
    $('sound').setAttribute('aria-label', t(Sound.on ? 'soundOff' : 'soundOn'));
    $('sound').title = t(Sound.on ? 'soundOff' : 'soundOn');
  }

  const shown = {};
  function drawStats() {
    const g = state.game;
    if (!g) { $('stats').innerHTML = ''; return; }
    const stat = (key, iconId, value, was, scale) => {
      const change = was == null ? 0 : value - was;
      return `<span class="stat"><span class="stat-name">${icon(iconId)}${t(key)}</span>
        <span class="stat-value"><b data-roll="${key}" data-to="${value}">${shown[key] ?? value}</b>${change ? `<em class="${change > 0 ? 'good' : 'bad'}">${signed(change)}</em>` : ''}</span>
        ${scale ? `<span class="meter${value < 50 ? ' low' : ''}"><i style="width:${Math.min(100, value)}%"></i></span>` : ''}</span>`;
    };
    const r = state.screen === 'report' ? state.report : null;
    const moving = state.screen === 'moving' ? state.report : null; // do not give the result away on the road
    const now = moving ? { herd: moving.before.herd, cond: moving.before.cond, hay: moving.before.hay, land: moving.before.land } : { herd: g.herd, cond: g.cond, hay: g.hay, land: Engine.landHealth(g.land) };
    $('stats').setAttribute('aria-label', t('help'));
    $('stats').title = t('help');
    $('stats').innerHTML = stat('herd', 'herd', Engine.heads(now.herd), r && Engine.heads(r.before.herd))
      + stat('cond', 'cond', now.cond, r && r.before.cond, true)
      + stat('hay', 'hay', now.hay, r && r.before.hay)
      + stat('land', 'land', Math.round(now.land), r && Math.round(r.before.land), true);
    $('stats').querySelectorAll('[data-roll]').forEach(roll);
    $('help').innerHTML = ['herd', 'cond', 'hay', 'land'].map((k) => `<div><dt>${t(k)}</dt><dd>${t('helpOf.' + k)}</dd></div>`).join('');
  }
  function toggleHelp(open = $('help').hidden) {
    $('help').hidden = !open;
    $('stats').setAttribute('aria-expanded', String(open));
  }
  function roll(el) {
    const key = el.dataset.roll;
    const to = Number(el.dataset.to);
    const from = shown[key] ?? to;
    shown[key] = to;
    if (from === to || calm.matches) { el.textContent = to; return; }
    const start = performance.now();
    (function step(now) {
      const p = Math.min(1, (now - start) / 600);
      el.textContent = Math.round(from + (to - from) * (1 - (1 - p) ** 3));
      if (p < 1 && el.isConnected) requestAnimationFrame(step);
    })(start);
  }

  // ---------- name slips on the map ----------
  const slips = {};
  function makeSlips() {
    for (const p of PLACES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'slip';
      b.style.setProperty('--i', p.row + p.col);
      b.innerHTML = '<span></span><i><b></b></i>';
      b.addEventListener('click', () => pick(p.id));
      $('slips').append(b);
      slips[p.id] = b;
    }
  }
  /** On the title page the caravan passes just above the letter. On a sideways phone the letter stands beside the name, so it passes below. */
  const sideways = () => innerWidth > innerHeight && innerHeight <= 500;
  /** Where numbers or the sign lie on the sky of the map, the sky must be tall enough to keep the first row of names clear. */
  function skyShare() {
    const [stage, status] = [$('stage').getBoundingClientRect(), $('status').getBoundingClientRect()];
    const numbers = status.left < stage.right - 1 ? Math.max(0, status.bottom - stage.top) : 0;
    const sign = getComputedStyle($('omen')).gridRowStart === 'stage' ? (innerHeight <= 600 && innerHeight > innerWidth ? 60 : 76) : 0;
    if (!numbers && !sign) return 0.19;
    return Math.max(0.19, Math.min(0.46, (numbers + sign + 17 - 0.073 * stage.height) / (0.927 * stage.height)));
  }
  const walkHeight = () => (sideways() ? innerHeight * 0.92 : $('panel').offsetTop - 12);
  function placeSlips() {
    if (!scene) return;
    if (state.screen === 'title') scene.setWalk(walkHeight());
    const at = scene.labels();
    for (const p of PLACES) { slips[p.id].style.left = `${at[p.id][0]}px`; slips[p.id].style.top = `${at[p.id][1]}px`; }
  }
  /** How much grass a place offers, out of 100: what can be seen, not what will come of it. */
  const grassAt = (o) => Math.round(Math.min(100, o.avail / 0.9));
  function drawSlips() {
    const g = state.game;
    $('slips').setAttribute('aria-label', t('map'));
    for (const p of PLACES) {
      const b = slips[p.id];
      const [name] = words(p);
      const choosing = state.screen === 'choose';
      b.querySelector('span').textContent = name;
      b.disabled = !choosing;
      b.setAttribute('aria-pressed', String(state.picked === p.id));
      b.classList.toggle('plain', !choosing);
      const bar = b.querySelector('i');
      if (choosing) {
        const o = Engine.forecast(g, p.id);
        const full = grassAt(o);
        bar.className = 'good';
        bar.style.setProperty('--g', full);
        bar.firstChild.style.width = `${full}%`;
        b.setAttribute('aria-label', t('placeAria', { name, g: Math.round(o.avail), s: Math.round(g.land[p.id].soil) }));
      } else {
        b.setAttribute('aria-label', name);
      }
    }
  }

  // ---------- parts of the panel ----------
  /** An autumn sign tells of the winter to come. */
  const weatherName = (season, weather) => t(`weather.${season === 'autumn' ? 'winter' : season}_${weather}`);
  /** The sign, in full and always in sight while there is something to decide. */
  function omen() {
    const g = state.game;
    const sign = Engine.signOf(g);
    const season = Engine.seasonOf(g);
    const known = g.known.includes(sign.id);
    const told = weatherName(season, sign.means);
    const not = !known && g.guess?.weather && (g.guess.turn === g.turn || season === 'winter') ? t('quiz.not', { w: weatherName(season, g.guess.weather) }) : '';
    return `${picture(sign.id)}
      <div class="sign-text"><p class="label">${t(season === 'winter' ? 'signWinter' : 'sign')}${known || not ? `: <b>${known ? told : not}</b>` : ''}</p><p class="see">${words(sign)[0]}</p></div>
      ${!known && g.calls > 0 ? `<button type="button" class="ghost quick" data-call aria-label="${t('call')}. ${t('callsLeft', { n: g.calls })}">${icon('phone')}</button>` : ''}`;
  }
  /** The way to find out what a sign means. */
  function callButton() {
    const g = state.game;
    if (g.calls < 1) return `<p class="note nocall">${t('callsNone')}</p>`;
    return `<button type="button" class="ghost ring" data-call>${icon('phone')}<span>${t('call')}<small>${t('callsLeft', { n: g.calls })}</small></span></button>`;
  }
  /** Before a place is chosen: the question, and what the sign has told. Advice only comes when grandfather was asked for it. */
  function guide() {
    const g = state.game;
    const season = Engine.seasonOf(g);
    const sign = Engine.signOf(g);
    const asked = g.told === g.turn || (season === 'winter' && g.told === g.turn - 1);
    return `<section class="guide">
      <div class="guide-head"><h2 class="hint" tabindex="-1">${t('choose.' + season)}</h2><p>${t('guide.how')}</p></div>
      ${g.known.includes(sign.id)
        ? `<div class="will"><canvas data-weather="${sign.means}" aria-hidden="true"></canvas><p><b>${t(season === 'autumn' ? 'guide.winter' : 'guide.will', { w: weatherName(season, sign.means) })}</b>${words(sign)[1]}</p></div>${asked ? `<div class="say"><canvas data-grandpa="calm" aria-hidden="true"></canvas><p>${t('advice.' + sign.means)}</p></div>` : ''}`
        : `<p class="blind">${t('guide.unknown.' + season)}</p>${callButton()}`}
    </section>`;
  }

  /** The five kinds of herd animals, how many there are and, after a season, how that changed. */
  const herdCard = (herd, before = herd) => `<ul class="herd">${KINDS.map((k) => {
    const change = herd[k] - before[k];
    return `<li><canvas data-animal="${k}" aria-hidden="true"></canvas><b>${herd[k]}</b><span>${t('kinds.' + k)}</span>${change ? `<em class="${change > 0 ? 'good' : 'bad'}">${signed(change)}</em>` : ''}</li>`;
  }).join('')}</ul>`;

  const pips = (n, id) => `<span class="pips" role="img" aria-label="${t('of3', { n })}">${[1, 2, 3].map((i) => `<svg class="${i <= n ? 'on' : ''}" aria-hidden="true"><use href="#i-${id}"/></svg>`).join('')}</span>`;
  const lines = (list) => `<ul class="lines">${list.map(([tone, text]) => `<li class="${tone}">${icon(tone === 'bad' ? 'bad' : 'ok')}<span>${text}</span></li>`).join('')}</ul>`;

  /** A name that explains itself when it is tapped. */
  const gloss = (key) => `<button type="button" class="gloss" data-gloss="${key}" aria-expanded="false">${t(key)}<i aria-hidden="true">?</i></button>`;
  const snowPips = (snow) => (snow >= 0.8 ? 3 : snow >= 0.48 ? 2 : snow >= 0.3 ? 1 : 0);

  /** What can be seen at a place. What will come of it the player has to judge. */
  function placeCard() {
    const g = state.game;
    const id = state.picked || g.camp?.id || g.at;
    const place = byId[id];
    const land = g.land[id];
    const o = Engine.forecast(g, id);
    const [name, text] = words(place);
    const need = Math.min(100, Math.round(o.demand / 0.9));
    const been = (g.log || []).filter((x) => x.id === id).pop();
    return `<section class="place">
      <div class="place-head"><h3>${name}</h3><p class="way">${icon('way')}${t(['here', 'near', 'far', 'vfar'][o.far])}</p></div>
      <p class="about">${text}</p>
      <div class="pasture"><p>${gloss('grass')}<span>${t('soil', { n: Math.round(land.soil) })}${land.rest > 1 ? `. ${t('rested', { n: land.rest })}` : ''}</span></p>
        <div class="pasture-bar" style="--need:${need}%"><i style="width:${grassAt(o)}%"></i></div></div>
      <dl class="traits">
        <div><dt>${gloss('water')}</dt><dd>${pips(place.water, 'drop')}</dd></div>
        <div><dt>${gloss('shelter')}</dt><dd>${pips(place.shelter, 'wall')}</dd></div>
        ${Engine.seasonOf(g) === 'winter' ? `<div><dt>${gloss('snow')}</dt><dd>${pips(snowPips(place.snow), 'snow')}</dd></div>` : ''}
      </dl>
      <p class="gloss-text" id="gloss" role="status" hidden></p>
      ${been ? `<p class="note">${t('visited', { s: `${t('year', { n: Math.floor(been.turn / 4) + 1 })}, ${t('season.' + SEASONS[been.turn % 4])}`, w: t(`weather.${SEASONS[been.turn % 4]}_${been.weather}`), n: been.lost })}</p>` : ''}
    </section>`;
  }
  function explain(button) {
    const box = $('gloss');
    const open = button.getAttribute('aria-expanded') !== 'true';
    $('body').querySelectorAll('[data-gloss]').forEach((b) => b.setAttribute('aria-expanded', String(open && b === button)));
    box.textContent = open ? t('gloss.' + button.dataset.gloss) : '';
    box.hidden = !open;
    if (open) box.scrollIntoView({ block: 'nearest' });
  }

  /** Why the season went as it did: the strongest causes first, and always the land. */
  function reasons(r) {
    const list = [];
    const add = (key, tone, weight, n) => list.push({ tone, weight, text: t('why.' + key, { n }) });
    const { parts } = r;
    if (r.fed < 0.96) add('hungry', 'bad', -parts.hunger + 6, Math.round(r.fed * 100));
    if (r.covered > 0.25) add('snow', 'bad', r.covered * 22, Math.round(r.covered * 100));
    if (r.hay > 0) add('hay', 'ok', 9, r.hay);
    if (parts.thirst <= -4) add('thirst', 'bad', -parts.thirst);
    if (parts.wind <= -4) add('wind', 'bad', -parts.wind);
    if (parts.far <= -4) add('far', 'bad', -parts.far);
    if (['cold', 'white', 'storm'].includes(r.weather) && parts.wind > -4) add('shelter', 'ok', 8);
    if (r.weather === 'black' && parts.thirst === 0) add('thirstOk', 'ok', 14);
    if (r.digs) add('horses', 'ok', 7);
    if (r.season === 'summer' && parts.place > 0) add('cool', 'ok', 4);
    if (r.season === 'summer' && parts.place < 0) add('heat', 'bad', 6);
    if (r.season === 'autumn' && parts.place > 0) add('fat', 'ok', 5);
    const top = list.sort((a, b) => b.weight - a.weight).slice(0, 3);
    list.length = 0;
    if (r.damage > 0) add('over', 'bad', 0, Math.round(r.share * 100)); else add('half', 'ok', 0);
    if (r.damage > 1 && Engine.goatShare(r.before.herd) > 0.24) add('goats', 'bad', 0);
    return [...top, ...list].map((x) => [x.tone, x.text]);
  }

  /** What came of the season's work. */
  function deeds(r) {
    const list = [];
    if (r.trouble) list.push([r.trouble.well ? 'ok' : 'bad', wayText(r.trouble)]);
    if (r.cut) list.push(['ok', t('did.cut', { n: r.cut })]);
    if (r.otor) list.push(r.parts.otor > 0 ? ['ok', t('did.otorGood')] : ['bad', t('did.otorBad')]);
    if (r.shear) list.push(['ok', t('did.felt')]);
    if (r.shear && r.weather === 'rain') list.push(['bad', t('did.shearCold')]);
    if (r.feed) list.push(['ok', t('did.feed', { n: r.feed })]);
    if (r.comb && r.weather === 'storm') list.push(['bad', t('did.combCold')]);
    if (r.curd) list.push(['ok', t('did.curd', { n: r.curd })]);
    for (const key of ['help', 'airag', 'pen', 'cover', 'rope']) if (r[key]) list.push(['ok', t('did.' + key)]);
    if (r.warm && r.weather !== 'mild') list.push(['ok', t('did.warm')]);
    return list;
  }

  const FRESH_ORDER = [...SIGNS.map((s) => s.id), 'white', 'black', 'cold', 'horse', 'stallion', 'airag', 'half', 'otor', 'camp', 'meadow', 'young', 'reserve', 'tender', 'soil', 'goat', 'bod', 'unesco'];
  function freshCard(ids) {
    if (!ids.length) return '';
    const [first, ...rest] = [...ids].sort((a, b) => FRESH_ORDER.indexOf(a) - FRESH_ORDER.indexOf(b));
    const sign = signById[first];
    const [head, text] = sign ? [t('signMeant'), words(sign)[1]] : words(FACTS.find((f) => f.id === first));
    const more = rest.map((id) => (signById[id] ? t('sign') : words(FACTS.find((f) => f.id === id))[0]));
    return `<section class="fresh"><h3>${icon('book')}${t('learnt')}</h3>
      <div class="fresh-main">${sign ? picture(first) : ''}<p><b>${head}.</b> ${text}</p></div>
      ${more.length ? `<ul>${more.map((x) => `<li><button type="button" data-book>${x}</button></li>`).join('')}</ul>` : ''}</section>`;
  }

  function reportCard() {
    const r = state.report;
    const [lost, born] = [sum(r.lost), sum(r.born)];
    const soil = [r.before.soil, r.after.soil].map(Math.round);
    const tally = [];
    if (born) tally.push(`<li class="good">${t('born', { n: `<b>${born}</b>` })}</li>`);
    if (lost) tally.push(`<li class="bad">${t('lost', { n: `<b>${lost}</b>` })}</li>`);
    if (!lost) tally.push(`<li class="good">${t('nothing')}</li>`);
    if (r.cashmere) tally.push(`<li>${t('cashmere', { n: r.cashmere })}</li>`);
    if (soil[0] !== soil[1]) tally.push(`<li class="${soil[1] > soil[0] ? 'good' : 'bad'}">${t('soilHere')}: ${soil[0]} → ${soil[1]}</li>`);
    return `<section class="report">
      <p class="where">${words(byId[r.id])[0]}${r.turn % 4 === 3 ? `. ${t('yearEnd', { n: r.year })}` : ''}</p>
      <h2 tabindex="-1">${t('pop.was', { w: t(`weather.${r.season}_${r.weather}`) })}</h2>
      <ul class="tally">${tally.join('')}</ul>
      ${lines([...deeds(r), ...reasons(r)])}
      ${freshCard(r.fresh)}
      ${herdCard(state.game.herd, r.before.herd)}
    </section>`;
  }

  /** The whole account of the three years. */
  function endCard() {
    const g = state.game;
    const s = Engine.score(g);
    const acc = Engine.account(g);
    const [title, text] = t('end.' + s.title);
    const [was, now] = [Math.round(s.startLand), Math.round(s.land)];
    const nameOf = (id) => words(byId[id])[0];
    const when = (x) => `${t('year', { n: Math.floor(x.turn / 4) + 1 })}, ${t('season.' + SEASONS[x.turn % 4])}`;
    const weatherOf = (x) => t(`weather.${SEASONS[x.turn % 4]}_${x.weather}`);
    const part = (name, title, body) => `<section class="part ${name}"><h3>${title}</h3>${body}</section>`;
    const mark = (key, how, n, most) => `<div class="mark"><p><span>${t(key)}</span><small>${how}</small></p><b>${n}<small>/${most}</small></b><i class="meter"><i style="width:${(n / most) * 100}%"></i></i></div>`;
    const facts = (list) => `<dl class="facts-row">${list.map(([name, value, tone]) => `<div><dt>${name}</dt><dd class="${tone || ''}">${value}</dd></div>`).join('')}</dl>`;
    const tone = (n) => (n > 0 ? 'good' : n < 0 ? 'bad' : '');

    const head = `<section class="part head"><h2 tabindex="-1">${title}</h2><p>${text}</p>
      <div class="total"><p><span>${t('total')}</span><b>${s.total}</b><small>/1000</small></p><em class="${state.record ? 'new' : ''}">${state.record ? t('record') : t('best', { n: Math.max(state.best, s.total) })}</em></div>
      ${board ? `<button type="button" class="ghost to-board" data-board>${icon('cup')}<span>${t('board.name')}<small id="end-place">${state.place ? t('board.place', { n: state.place }) : ''}</small></span></button>` : ''}
      <div class="marks">${mark('landScore', t('acc.landHow', { a: was, b: now }), s.points.land, 400)}${mark('herdScore', t('acc.herdHow', { n: s.size.toFixed(1) }), s.points.herd, 400)}${mark('knownScore', t('acc.knownHow', { n: g.known.length, m: SIGNS.length + FACTS.length }), s.points.known, 200)}</div></section>`;

    const herd = part('of-herd', t('acc.herd'), herdCard(g.herd, Engine.START) + (acc ? facts([[t('acc.born'), signed(acc.born), 'good'], [t('acc.lost'), signed(-acc.lost), acc.lost ? 'bad' : ''], [t('acc.sold'), signed(-acc.sold)]]) : ''));

    // the same places in the same rows as on the map
    const soil = part('of-land', t('acc.land'), `<p class="note">${t('acc.landNote')}</p><ul class="soils">${PLACES.map((p) => {
      const [from, to] = [Math.round(p.soil), Math.round(g.land[p.id].soil)];
      return `<li><span>${nameOf(p.id)}</span><b>${to}</b><em class="${tone(to - from)}">${signed(to - from)}</em></li>`;
    }).join('')}</ul>`);

    const chips = (name, list) => (list.length ? `<h4>${t(name)} <small>${list.length}</small></h4><ul class="chips">${list.map((x) => `<li><button type="button" data-book>${words(x)[0]}</button></li>`).join('')}</ul>` : '');
    const learned = part('of-known', `${t('acc.learned')} <small>${g.learned.length}</small>`, g.learned.length
      ? chips('bookSigns', SIGNS.filter((x) => g.learned.includes(x.id))) + chips('bookFacts', FACTS.filter((x) => g.learned.includes(x.id)))
      : `<p class="note">${t('acc.learnedNone')}</p>`);
    if (!acc) return `<div class="end">${head}${herd}${soil}${learned}</div>`;

    const advice = part('of-next', t('acc.next'), acc.advice.length ? `<ol class="advice">${acc.advice.map(([key, n]) => `<li>${t('acc.tip.' + key, { n })}</li>`).join('')}</ol>` : `<p>${t('acc.nextNone')}</p>`);

    const bars = [{ turn: -1, herd: Engine.heads(Engine.START) }, ...acc.log];
    const top = Math.max(...bars.map((x) => x.herd));
    const highest = bars.findIndex((x) => x.herd === top);
    const chart = part('of-chart', t('acc.chart'), `<ol class="chart">${bars.map((x, i) => {
      const name = i ? `${when(x)}. ${weatherOf(x)}` : t('acc.chartStart');
      return `<li tabindex="0" class="${i < 4 ? 'left' : i > 8 ? 'right' : 'middle'}${i % 4 === 1 ? ' first' : ''}"><span class="room"><i style="height:${(x.herd / top) * 100}%">${[0, highest, bars.length - 1].includes(i) ? `<b aria-hidden="true">${x.herd}</b>` : ''}</i></span>
        <span class="tick" aria-hidden="true">${i ? t('season.' + SEASONS[x.turn % 4]).slice(0, 1) : ''}</span><span class="tip"><b>${t('acc.heads', { n: x.herd })}</b>${name}</span></li>`;
    }).join('')}</ol><p class="years" aria-hidden="true"><span></span>${[1, 2, 3].slice(0, Math.ceil(acc.log.length / 4)).map((n) => `<span>${t('year', { n })}</span>`).join('')}</p>`);

    const moment = (key, x, n) => (x ? `<li><span>${t('acc.' + key)}</span><b>${n}</b><small>${when(x)}. ${t('acc.at', { w: weatherOf(x), p: nameOf(x.id) })}</small></li>` : '');
    const seasons = (n) => t('acc.of', { n, m: acc.log.length });
    const moments = part('of-moments', t('acc.moments'), `<ul class="moments">${moment('birth', acc.bestBirth, `<i class="good">${signed(acc.bestBirth?.born || 0)}</i>`)}${moment('loss', acc.worstLoss, `<i class="bad">${signed(-(acc.worstLoss?.lost || 0))}</i>`)}
      <li><span>${t('acc.rested')}</span><b>${seasons(acc.rested)}</b></li><li><span>${t('acc.read')}</span><b>${seasons(acc.read)}</b></li>${acc.asked ? `<li><span>${t('acc.guessed')}</span><b>${t('pop.times', { n: acc.right, m: acc.asked })}</b></li><li><span>${t('acc.longest')}</span><b>${acc.longest}</b></li>` : ''}${acc.deeds ? `<li><span>${t('acc.stars')}</span><b>${acc.stars}/${acc.deeds * 3}</b></li>` : ''}${acc.faced ? `<li><span>${t('pop.well')}</span><b>${t('pop.times', { n: acc.well, m: acc.faced })}</b></li>` : ''}</ul>`);

    const start = g.hay + acc.used - acc.cut - acc.cashmere - acc.curd;
    const traded = start - 2; // every game begins with two bundles
    const hay = part('of-hay', t('acc.hay'), facts([[t('acc.hayStart'), 2], [t('acc.hayCut'), signed(acc.cut)], [t('acc.hayCurd'), signed(acc.curd)], [t('acc.hayCash'), signed(acc.cashmere)], [t('acc.haySold'), signed(traded)], [t('acc.hayUsed'), signed(-acc.used)], [t('acc.hayLeft'), g.hay]]));

    const log = part('of-log', t('acc.log'), `<table><thead><tr>${['season', 'bornShort', 'lostShort', 'herdShort', 'soilShort'].map((k) => `<th scope="col">${t('acc.' + k)}</th>`).join('')}</tr></thead>${[0, 1, 2].map((y) => {
      const rows = acc.log.filter((x) => Math.floor(x.turn / 4) === y);
      return rows.length ? `<tbody><tr class="year"><th colspan="5" scope="rowgroup">${t('year', { n: y + 1 })}</th></tr>${rows.map((x) => {
        const soilBy = Math.round(x.soil * 10) / 10;
        return `<tr><th scope="row"><b>${t('season.' + SEASONS[x.turn % 4])}. ${nameOf(x.id)}</b><small>${weatherOf(x)}${x.trouble ? `. ${t(`trouble.${x.trouble}.name`)}` : ''}</small></th><td class="${tone(x.born)}">${x.born ? signed(x.born) : ''}</td><td class="${tone(-x.lost)}">${x.lost ? signed(-x.lost) : ''}</td><td>${x.herd}</td><td class="${tone(soilBy)}">${signed(soilBy)}</td></tr>`;
      }).join('')}</tbody>` : '';
    }).join('')}</table>`);
    return `<div class="end">${head}${advice}${herd}${chart}${moments}${soil}${hay}${log}${learned}</div>`;
  }

  const door = (id, text) => `<button type="button" class="door" id="${id}">${text}${icon('go')}</button>`;

  // ---------- putting a screen together ----------
  let lastScreen = '';
  function render(relabel = false) {
    const { screen } = state;
    $('app').dataset.screen = screen;
    $('app').dataset.picked = String(Boolean(state.picked));
    document.documentElement.lang = state.lang;
    document.title = `${t('title')}${state.lang === 'mn' ? ' тоглоом' : ', a herding game'}`;
    $('tagline').textContent = t('tagline');
    drawBar();
    drawStats();
    drawSlips();

    const body = {
      title: () => `<section class="letter"><canvas data-grandpa="calm" aria-hidden="true"></canvas><p>${t('letter')}</p>${store.read('film') ? `<button type="button" class="ghost" id="film">${t('film.again')}</button>` : ''}${state.best ? `<p class="best">${t('best', { n: state.best })}</p>` : ''}</section>`,
      choose: () => (state.picked ? placeCard() : guide() + herdCard(state.game.herd)),
      moving: () => `<h2>${words(byId[state.game.camp?.id || state.game.at])[0]}</h2>`,
      camp: placeCard,
      report: reportCard,
      end: endCard,
    }[screen];
    const foot = {
      title: () => (running() ? door('resume', t('resume')) + `<button type="button" class="ghost" id="start">${t('restart')}</button>` : door('start', t('start'))),
      choose: () => (state.picked ? door('go', t('go.' + Engine.seasonOf(state.game))) : ''),
      moving: () => `<p class="road" role="status"><span>${t('moving')}</span><i></i></p>`,
      report: () => door('next', t('next')),
      camp: () => door('yard', t('play.to')),
      end: () => door('start', t('again')) + `<button type="button" class="ghost" id="copy" aria-label="${t('copy')}">${icon('copy')}<span aria-live="polite">${t('copy')}</span></button>`,
    }[screen]();
    // on the road the card of the chosen place stays, so the panel does not jump
    if (screen !== 'moving' || relabel) $('body').innerHTML = body();
    $('foot').innerHTML = foot;
    $('foot').hidden = !foot;
    drawPictures($('body'));
    Play.drawGrandpas();
    if (screen !== 'moving') { // the turn has already passed on the road: do not show the next sign yet
      $('omen').hidden = !['choose', 'camp'].includes(screen);
      $('omen').innerHTML = $('omen').hidden ? '' : omen();
      drawPictures($('omen'));
    }
    $('key').hidden = screen !== 'choose';
    $('key').innerHTML = `<li class="good">${t('key')}</li>`;

    const key = `${screen}:${state.game?.turn}`;
    if (screen !== 'moving' && key !== lastScreen) {
      $('body').scrollTop = 0;
      toggleHelp(false);
      if (lastScreen) $('body').querySelector('h2')?.focus({ preventScroll: true });
      $('body').classList.remove('enter');
      void $('body').offsetWidth;
      $('body').classList.add('enter');
      $('slips').classList.toggle('wave', screen === 'choose');
      lastScreen = key;
    }
  }
  function drawPictures(root) {
    root.querySelectorAll('canvas[data-sign]').forEach((c) => Art.sign(c, c.dataset.sign));
    root.querySelectorAll('canvas[data-trouble]').forEach((c) => Art.trouble(c, c.dataset.trouble));
    root.querySelectorAll('canvas[data-animal]').forEach((c) => Art.portrait(c, c.dataset.animal));
    root.querySelectorAll('canvas[data-weather]').forEach((c) => Art.weather(c, c.dataset.weather));
  }

  // ---------- what the land looks like now ----------
  const ideal = (soilOf, share) => Object.fromEntries(PLACES.map((p) => [p.id, { grass: p.fert * soilOf(p) * share, soil: soilOf(p), rest: 3 }]));
  function showLand(fade = true) {
    const g = state.game;
    const { screen, report: r } = state;
    const title = screen === 'title';
    scene.setWalk(title ? walkHeight() : 0);
    scene.setSky(title ? (sideways() ? 0.62 : innerWidth < 680 ? 0.42 : 0.47) : skyShare());
    scene.select(screen === 'choose' ? state.picked : null);
    if (title) {
      scene.setFall(null);
      scene.paint({ season: 'summer', weather: null, land: ideal(() => 86, 0.94), trail: [] }, fade);
      return;
    }
    if (screen === 'end') {
      // the coming summer on the land as it is handed on: worn soil stays bare
      scene.setFall(null);
      scene.paint({ season: 'summer', weather: null, land: ideal((p) => g.land[p.id].soil, 0.86), trail: g.trail }, fade);
    } else if (screen === 'report') {
      scene.setFall(FALL[`${r.season}_${r.weather}`] || null);
      scene.paint({ season: r.season, weather: r.weather, land: g.land, trail: g.trail }, fade);
    } else {
      scene.setFall(null);
      scene.paint({ season: Engine.seasonOf(g), weather: null, land: g.land, trail: g.camp ? [...g.trail, g.camp.id] : g.trail }, fade);
    }
    scene.setCamp(g.camp?.id || g.at);
    scene.setFlock(g.herd, r ? Math.round(sum(r.born) / 9) : 0);
    Sound.mood(r ? r.season : Engine.seasonOf(g), screen === 'report' ? r.weather : null);
  }

  // ---------- what the player does ----------
  function start() {
    Sound.wake();
    state.game = Engine.newGame((Date.now() ^ (Math.random() * 2 ** 31)) >>> 0, state.known);
    Object.assign(state, { picked: null, report: null, record: false, screen: 'choose' });
    for (const k of Object.keys(shown)) delete shown[k];
    persist();
    counter?.start();
    render();
    showLand();
    if (store.read('film')) return enter();
    const g = state.game;
    story().then(() => { if (state.game === g && state.screen === 'choose') enter(); });
  }
  /** The story at the beginning. It ends with the player driving the animals out of the old camp. */
  async function story(drive = true) {
    if (Play.busy) return;
    await Play.film({ scenes: Film.scenes(t('film'), Engine.START, t('kinds')), next: t('film.next'), skip: t('film.skip') });
    store.write('film', true);
    if (drive) await handwork(job('first', 'herd', { goal: 'far', kinds: ['sheep', 'horse', 'cow', 'goat', 'camel'] }, null, { out: false, done: (r) => ({ title: starWord(r.stars), text: t('play.did.first') }) }));
  }
  function resume() {
    Sound.wake();
    counter?.resume();
    state.screen = state.game.trouble ? 'moving' : screenFor(state.game); // the page was closed before the trouble was answered
    render();
    showLand();
    if (state.game.trouble) askTrouble(); else if (state.game.camp) yard(); else enter();
  }
  function goHome() {
    if (state.screen === 'moving') return;
    $('book').close();
    Object.assign(state, { screen: 'title', picked: null, report: null });
    render();
    showLand();
  }
  function pick(id) {
    if (state.screen !== 'choose') return;
    if (state.picked === id) id = null; // a second tap puts the sign back in full view
    state.picked = id;
    scene.select(id);
    if (id) Sound.play('pick');
    render();
    $('body').scrollTop = 0;
  }
  const starWord = (n) => t('play.stars.' + ['one', 'one', 'two', 'three'][n]);
  const skilled = (n) => (n === 3 ? t('play.skill', { n: Engine.SKILL }) : '');

  /** A sign waits to be read before the map can be used. In winter it is the one seen in autumn. */
  async function enter() {
    const g = state.game;
    if (state.screen !== 'choose' || Engine.seasonOf(g) === 'winter' || g.guess?.turn === g.turn) return;
    await wait(calm.matches ? 0 : 650); // the new season first
    if (state.game !== g || state.screen !== 'choose' || covered()) return;
    await readSign(g);
    if (state.game !== g || state.screen !== 'choose') return;
    render();
    $('body').querySelector('h2')?.focus({ preventScroll: true });
  }

  /** The sign as a question. A right answer goes into the notebook, a wrong one only rules that weather out. */
  function readSign(g) {
    const season = Engine.seasonOf(g);
    const sign = Engine.signOf(g);
    const knew = g.known.includes(sign.id);
    return Play.quiz({
      season, sign: sign.id, see: words(sign)[0], title: t('quiz.' + season), next: t('quiz.toMap'),
      answers: Engine.meanings(g).map((m) => ({ id: m, name: weatherName(season, m) })),
      ask: !knew && g.calls > 0 ? { text: t('quiz.ask'), note: t('quiz.askNote', { n: g.calls }) } : null,
      judge(id) {
        const r = Engine.guess(g, id);
        persist();
        if (r.right) return { right: true, answer: id, title: t(r.knew ? 'quiz.recall' : 'quiz.right'), text: words(sign)[1], chip: r.streak > 1 ? t('quiz.streak', { n: r.streak }) : '' };
        if (r.knew) return { right: false, answer: sign.means, title: t('quiz.forgot'), text: words(sign)[1] };
        return { right: false, title: t('quiz.wrong'), text: t(g.calls > 0 ? 'quiz.wrongCall' : 'quiz.wrongText') };
      },
      call() {
        Engine.call(g);
        g.told = g.turn;
        g.guess = { turn: g.turn };
        persist();
        return { answer: sign.means, title: t('quiz.told'), text: `${words(sign)[1]} ${t('advice.' + sign.means)}` };
      },
    });
  }

  // ---------- the work ----------
  /** The name of a place as it is said when someone camps there: Mongolian needs its own ending for each. */
  const placeAt = (id) => words(byId[id])[2] || words(byId[id])[0];
  const taught = new Set(Array.isArray(store.read('taught')) ? store.read('taught') : []);
  /** One piece of work for js/play.js, with its words. Grandfather shows each kind of work once. */
  function job(name, game, data, done, more = {}) {
    const how = more.how || name;
    return {
      name: how, game, data, season: Engine.seasonOf(state.game), teach: !taught.has(how), teaching: t('play.teaching'), begin: t('play.begin'),
      title: t('play.job.' + name)[0], how: t('play.how.' + how), next: t('play.next'), out: true, words: sayings(), skip: t('play.skip'),
      done: (r) => ({ title: starWord(r.stars), text: done(r), chip: skilled(r.stars) }),
      ...more, how: t('play.how.' + how),
    };
  }
  async function handwork(spec) {
    const r = await Play.work(spec);
    if (r?.did) { taught.add(spec.name); store.write('taught', [...taught]); }
    return r;
  }
  const sayings = () => ({ ...t('play.say'), takes: (n) => t('play.say.takes', { n }), left: (n) => t('play.say.left', { n }), stock: (s) => t('play.say.stock', { a: s.hay, b: s.need }), deal: (n) => (n ? t('play.say.deal', { n: n * 10, h: n }) : t('play.say.noDeal')) });

  /** The work of the season. Each does its part by hand and notes it at the camp. */
  const LABOURS = {
    shear: () => handwork(job('shear', 'shear', {}, () => t('play.did.shear'))),
    milk: (g, could) => handwork(job('milk', 'milk', {}, () => t('play.did.milk', { n: could({ milk: true }).curd }))),
    mare: () => handwork(job('mare', 'mare', {}, () => t('play.did.mare'))),
    otor(g, could) {
      const p = placeAt(could({ otor: true }).otor.to);
      return handwork(job('otor', 'herd', { goal: 'far', kinds: ['horse', 'cow', 'sheep', 'camel'] }, () => t('play.did.otor', { p })));
    },
    cut(g, could) {
      const most = could({ cut: Engine.MOST_CUT }).cut;
      const share = Array.from({ length: most + 1 }, (_, cut) => could({ cut }).share);
      return handwork(job('cut', 'cut', { most, share }, (x) => t(share[x.amount] > 0.5 ? 'play.did.cutOver' : 'play.did.cut', { n: x.amount }), { skip: '', stop: t('play.stop.cut') }));
    },
    pen: () => handwork(job('pen', 'drop', { what: 'board' }, () => t('play.did.pen'), { how: 'mend' })),
    cover: () => handwork(job('cover', 'drop', { what: 'felt' }, () => t('play.did.cover'), { done: (r) => ({ title: starWord(r.stars), text: t('play.did.cover') }) })),
    comb: (g, could) => handwork(job('comb', 'comb', {}, () => t('play.did.comb', { n: could({ comb: true }).cashmere }))),
    feed: (g, could) => handwork(job('feed', 'feed', { hay: could({ feed: Engine.MOST_FEED }).feed, young: true }, (x) => t('play.did.feed', { n: x.amount }), { skip: '', stop: t('play.stop.feed') })),
    mane: () => handwork(job('mane', 'mane', {}, (x) => t(x.amount === 'stallion' ? 'play.did.maneBad' : 'play.did.mane'), { undo: t('play.release') })),
    /** Animals for hay, ten at a time. It takes no time, and can be done again. */
    async trade(g) {
      const tens = (n) => Math.max(0, Math.floor(n / 10));
      const stateOf = (sheep, goat) => {
        const herd = { ...g.herd, sheep: g.herd.sheep - sheep * 10, goat: g.herd.goat - goat * 10 };
        return { need: Math.max(1, Math.round(((Engine.units(herd) / 12.8) * 0.92) / Engine.BUNDLE)), hay: g.hay + (g.camp.work.cut || 0) + (g.airag && g.camp.work.cut ? 1 : 0) + sheep + goat, goats: Math.round(Engine.goatShare(herd) * 100) };
      };
      const r = await handwork(job('trade', 'trade', { sheep: tens(g.herd.sheep - 10), goats: tens(g.herd.goat), state: stateOf }, null, { done: null, skip: '', stop: t('play.say.noDeal'), undo: t('play.undo'), scenery: { camp: false } }));
      const { sheep = 0, goat = 0 } = r?.amount || {};
      if (!sheep && !goat) return null;
      Engine.sell(g, sheep, goat);
      return { did: true, stars: 0 };
    },
  };

  /** The camp: the family works until the player says that they are ready for the next season. */
  async function yard() {
    const g = state.game;
    const here = () => state.game === g && state.screen === 'camp' && g.camp;
    while (here() && !Play.busy) {
      const season = Engine.seasonOf(g);
      const jobs = Engine.jobs(g);
      const r = await Play.camp({
        season, place: words(byId[g.camp.id])[0], 
        jobs: jobs.map((j) => ({ ...j, name: t('play.job.' + j.id)[0], note: t('play.job.' + j.id)[1] })), ready: t('play.ready.' + season),
        /** Only in the first year does grandfather come out to say what is still undone. */
        remind() {
          const left = g.turn < 4 && jobs.find((j) => j.open && !j.free);
          return left ? { job: left.id, title: t('play.remind.title'), text: t('play.remind.' + left.id), stay: t('play.remind.stay'), leave: t('play.remind.leave') } : null;
        },
      });
      if (!here() || !r) return;
      if (r.ready) return depart(g);
      const could = (more) => Engine.forecast(g, g.camp.id, { ...g.camp.work, ...more });
      const done = await LABOURS[r.job](g, could);
      if (!here()) return;
      if (done?.did && (r.job === 'cut' || r.job === 'feed' ? done.amount : true)) {
        if (r.job !== 'trade') Engine.labour(g, r.job, done.amount && ['cut', 'feed'].includes(r.job) ? done.amount : true, done.stars);
        persist();
        drawStats();
      }
    }
  }

  /** How each way out of a trouble is done by hand. Nothing to do without the hay it takes. */
  const CHORES = {
    ice: { chop: () => ['chop'], well: () => ['well'] },
    snow: { horses: () => ['dig'], hay: (g) => g.hay && ['feed', { hay: Math.min(2, g.hay), young: false }] },
    dust: { pen: () => ['herd', { goal: 'pen', kinds: ['sheep', 'goat'], wind: 1 }, { dust: true }], lee: (g, well) => ['herd', { goal: 'lee', kinds: ['sheep', 'goat'], wind: 2, poor: !well }, { dust: true }] },
    wolf: { watch: () => ['wolf', { dogs: false }, { night: true, camp: false }], dogs: () => ['wolf', { dogs: true }, { night: true, camp: false }] },
    calf: { song: () => ['song'], hand: (g) => g.hay && ['bottle'] },
  };

  /** To the chosen place, and into the camp there. */
  async function go() {
    const g = state.game;
    const id = state.picked;
    if (state.screen !== 'choose' || !id || Play.busy) return;
    const { far } = Engine.forecast(g, id);
    Engine.arrive(g, id);
    state.screen = 'moving';
    persist(); // before the journey, so closing the page here loses nothing
    render();
    drawSlips();
    const seconds = 2.2 + far * 0.6;
    if (far) Sound.hooves(seconds);
    await scene.travel(id, seconds);
    if (state.game !== g || state.screen !== 'moving') return;
    Object.assign(state, { screen: 'camp', picked: null });
    render();
    showLand();
    await wait(calm.matches ? 0 : 500);
    if (state.game === g && state.screen === 'camp') yard();
  }
  /** The work is done: the weather comes, and with it what the season brings. */
  async function depart(g) {
    state.report = Engine.leave(g);
    state.screen = 'report';
    persist();
    settle();
    drawSlips();
    showLand();
    await wait(calm.matches ? 0 : 1100); // a moment to look at the weather first
    if (state.game !== g || state.screen !== 'report') return;
    if (g.trouble) return askTrouble();
    tell();
  }
  /** Once the game is really over, count it and keep the best score. */
  function settle() {
    const g = state.game;
    if (!g.over || g.trouble) return;
    const { title, total } = Engine.score(g);
    counter?.end(title);
    board?.finish(g, total);
    state.record = total > state.best;
    if (state.record) store.write('best', state.best = total);
  }

  // ---------- the pop-up after a move ----------
  const wayText = (f) => t(`trouble.${f.id}.${f.way}${f.well ? 'Well' : 'Bad'}`);
  function openPop(body, foot) {
    $('pop-body').innerHTML = body;
    $('pop-foot').innerHTML = foot;
    if (!$('pop').open) $('pop').showModal();
    $('pop-body').scrollTop = 0;
    drawPictures($('pop'));
    $('pop-title').focus({ preventScroll: true });
  }
  function askTrouble() {
    const g = state.game;
    const id = g.trouble;
    const place = byId[g.at];
    const has = {
      ice: [[t('water'), t('of3', { n: place.water })]],
      snow: [[t('pop.horses'), g.herd.horse], [t('hay'), t('bundles', { n: g.hay })]],
      dust: [[t('shelter'), t('of3', { n: place.shelter })], [t('hay'), t('bundles', { n: g.hay })]],
      wolf: [],
      calf: [[t('hay'), t('bundles', { n: g.hay })]],
    }[id];
    Sound.play('bad');
    openPop(`<div class="pop-head"><canvas class="pic" data-trouble="${id}" aria-hidden="true"></canvas><div><p class="label">${t('pop.trouble')}</p><h2 id="pop-title" tabindex="-1">${t(`trouble.${id}.name`)}</h2></div></div>
      <p class="pop-text">${t(`trouble.${id}.text`)}</p>
      <p class="pop-place"><b>${words(place)[0]}.</b> ${words(place)[1]}</p>
      ${has.length ? `<dl class="pop-has">${has.map(([name, n]) => `<div><dt>${name}</dt><dd>${n}</dd></div>`).join('')}</dl>` : ''}
      <h3>${t('pop.what')}</h3>
      <div class="ways">${Object.keys(Engine.TROUBLES[id]).map((way) => { const [name, note] = t(`trouble.${id}.${way}`); return `<button type="button" class="way-out" data-way="${way}"><span><b>${name}</b><small>${note}</small></span>${icon('go')}</button>`; }).join('')}</div>`, '');
  }
  async function answer(way) {
    const g = state.game;
    const id = g?.trouble;
    if (!id || Play.busy) return;
    const { well } = Engine.face(JSON.parse(JSON.stringify(g)), way); // how it will go, for the picture
    const chore = CHORES[id][way](g, well);
    let stars = 0;
    let seen = false;
    if (chore) {
      const [game, data = {}, scenery = {}] = chore;
      const r = await handwork({
        ...job('first', game, { ...data, well }, null), name: way, teach: !taught.has(way), title: t(`trouble.${id}.${way}`)[0], how: t('play.how.' + way), out: false, scenery, season: SEASONS[(g.turn - 1) % 4],
        done: (x) => { seen = true; return { title: well ? starWord(x.stars) : t('play.stars.wrong'), text: wayText({ id, way, well }), chip: skilled(x.stars) }; },
      });
      if (state.game !== g || g.trouble !== id) return;
      stars = r.stars;
    }
    const f = Engine.face(g, way, stars);
    if (stars) Engine.praise(g, stars);
    const r = state.report;
    if (r) {
      for (const k of KINDS) { r.lost[k] += f.lost[k]; r.born[k] += f.born[k]; }
      Object.assign(r.after, { herd: { ...g.herd }, cond: g.cond, hay: g.hay });
      r.fresh.push(...f.fresh);
      r.trouble = f;
    }
    persist();
    settle();
    tell(f, seen);
  }
  /** How far the family has come, whether the sign came true, and what the season brought. */
  function tell(f = null, seen = false) {
    const g = state.game;
    const r = state.report;
    if (r) render();
    const turn = g.turn - 1;
    const season = SEASONS[turn % 4];
    const signRow = (id, label, text, mark = '') => `<section class="pop-sign">${picture(id)}<div><p class="label">${label}</p><b>${words(signById[id])[0]}</b><p>${text}</p>${mark}</div></section>`;

    const effects = f && [
      Math.round(f.cond) && [f.cond > 0 ? 'good' : 'bad', t('pop.cond', { n: signed(Math.round(f.cond)) })],
      f.hay && ['bad', t('pop.hay', { n: signed(f.hay) })],
      sum(f.lost) && ['bad', t('pop.lost', { n: sum(f.lost) })],
      sum(f.born) && ['good', t('pop.calf')],
    ].filter(Boolean);
    const faced = f ? `<section class="pop-faced ${f.well ? 'good-turn' : 'bad-turn'}">${icon(f.well ? 'ok' : 'bad')}<div><p class="label">${t('pop.faced')}: ${t(`trouble.${f.id}.name`)}</p><p><b>${t(`trouble.${f.id}.${f.way}`)[0]}.</b> ${seen ? '' : wayText(f)}</p>
      <ul>${(effects.length ? effects : [['good', t('pop.same')]]).map(([tone, text]) => `<li class="${tone}">${text}</li>`).join('')}</ul></div></section>` : '';

    // autumn's sign is about the winter, so it has not come true yet
    const read = g.log?.[g.log.length - 1]?.read;
    const old = r && season !== 'autumn' && !read ? signRow(g.plan[turn].sign, t('pop.signSaid'), words(signById[g.plan[turn].sign])[1], `<p class="came">${icon('ok')}${t(read ? 'pop.signTrue' : 'pop.signNew')}: ${t(`weather.${season}_${r.weather}`)}</p>`) : '';

    const tile = (name, a, b) => `<div><dt>${name}</dt><dd><b data-count="${Math.round(a)}:${Math.round(b)}">${Math.round(b)}</b><em class="${Math.round(b) > Math.round(a) ? 'good' : Math.round(b) < Math.round(a) ? 'bad' : ''}">${signed(Math.round(b) - Math.round(a))}</em></dd></div>`;
    const outcome = r ? `<section class="pop-out"><h3>${t('pop.outcome')}</h3><dl>${tile(t('herd'), sum(r.before.herd), sum(g.herd))}${tile(t('cond'), r.before.cond, g.cond)}${tile(t('hay'), r.before.hay, g.hay)}${tile(t('pop.soil'), r.before.soil, r.after.soil)}</dl>
      ${sum(r.born) ? `<p>${t('born', { n: sum(r.born) })}. ${sum(r.lost) ? t('lost', { n: sum(r.lost) }) : t('nothing')}.</p>` : ''}</section>` : '';

    // one reason and one thing that would have gone better: the teaching comes after the season, not before it
    const cause = r && reasons(r).find(([tone]) => (tone === 'ok') === !r.lesson);
    const lesson = r ? `<section class="pop-lesson"><canvas data-grandpa="${r.lesson ? 'calm' : 'happy'}" aria-hidden="true"></canvas><div><p class="label">${t('lesson.name')}</p>${cause ? `<p>${cause[1]}</p>` : ''}<p><b>${r.lesson ? t('lesson.' + r.lesson.kind, { n: r.lesson.gain, x: r.lesson.place ? t('lesson.place', { p: placeAt(r.lesson.place), v: t('lesson.stayed.' + r.season) }) : t('lesson.' + r.lesson.job) }) : t('lesson.none')}</b></p></div></section>` : '';

    const path = `<div class="path" role="img" aria-label="${t('pop.path', { n: g.turn })}">${Array.from({ length: TURNS }, (_, i) => `<i class="${SEASONS[i % 4]}${i < turn ? ' past' : i === turn ? ' past just' : i === g.turn && !g.over ? ' next' : ''}" style="--n:${i}">${i <= turn ? icon('ok') : ''}</i>`).join('')}</div>`;

    openPop(`${path}<div class="pop-title"><p class="label">${words(byId[g.at])[0]}. ${t('pop.result', { s: t('season.' + season), n: Math.floor(turn / 4) + 1 })}</p><h2 id="pop-title" tabindex="-1">${r ? t('pop.was', { w: t(`weather.${season}_${r.weather}`) }) : t('pop.outcome')}</h2></div>
      ${herdHop(r)}${faced}${old}${outcome}${lesson}`,
      `<button type="button" class="door" data-pop="next">${t(g.over ? 'pop.toEnd' : 'next')}${icon('go')}</button>${r ? `<button type="button" class="ghost" data-pop="why">${t('pop.why')}</button>` : ''}`);
    $('pop-body').querySelectorAll('[data-count]').forEach(climb);
    if (r) Sound.play((f && !f.well) || sum(r.lost) > sum(r.born) || r.damage > 4 ? 'bad' : 'good');
  }

  /** The herd itself: the new young come skipping in, or the animals stand with bowed heads. */
  function herdHop(r) {
    if (!r) return '';
    const born = Math.min(4, Math.ceil(sum(r.born) / 18));
    const sad = sum(r.lost) > sum(r.born) && sum(r.lost) > 9;
    const one = (kind, small, i) => `<canvas data-animal="${kind}" class="${small ? 'small' : ''}" style="--i:${i}"></canvas>`;
    return `<div class="hop${sad ? ' low' : ''}" aria-hidden="true">${KINDS.filter((k) => state.game.herd[k]).map((k, i) => one(k, false, i) + (i < born ? one(k, true, i + 0.5) : '')).join('')}</div>`;
  }
  /** A number that runs from what it was to what it is. */
  function climb(el) {
    const [from, to] = el.dataset.count.split(':').map(Number);
    if (from === to || calm.matches) return;
    const start = performance.now() + 450;
    el.textContent = from;
    (function step(now) {
      const p = Math.max(0, Math.min(1, (now - start) / 900));
      el.textContent = Math.round(from + (to - from) * (1 - (1 - p) ** 3));
      if (p < 1 && el.isConnected) requestAnimationFrame(step);
    })(performance.now());
  }

  function next() {
    $('pop').close();
    Object.assign(state, { report: null, picked: null });
    state.screen = screenFor(state.game);
    persist();
    if (state.screen === 'end') Sound.play('end');
    render();
    showLand();
    if (state.screen === 'end') toBoard(); else enter();
  }
  function call() {
    if (Engine.call(state.game)) { state.game.told = state.game.turn; Sound.play('learn'); persist(); render(); $('body').querySelector('h2')?.focus({ preventScroll: true }); }
  }
  /** Browsers inside other apps often refuse the clipboard, so there is the older way as well. */
  async function toClipboard(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* the older way, then */ }
    const box = document.createElement('textarea');
    box.value = text;
    box.style.cssText = 'position:fixed;top:0;opacity:0';
    document.body.append(box);
    box.select();
    box.setSelectionRange(0, text.length);
    let done = false;
    try { done = document.execCommand('copy'); } catch { /* not here either */ }
    box.remove();
    return done;
  }
  async function copy(button) {
    const s = Engine.score(state.game);
    const say = (word, mark) => { button.querySelector('span').textContent = t(word); button.querySelector('use').setAttribute('href', `#i-${mark}`); };
    const done = await toClipboard([t('share', { s: s.total, a: s.landScore, b: s.herdScore, t: t('end.' + s.title)[0] }), HOME].filter(Boolean).join(' '));
    button.focus({ preventScroll: true });
    say(done ? 'copied' : 'copyFail', done ? 'ok' : 'bad');
    await wait(2200);
    if (button.isConnected) say('copy', 'copy');
  }

  // ---------- the notebook ----------
  function openBook() {
    const known = new Set([...state.known, ...(state.game?.known || [])]);
    const source = (s) => `<a href="${SOURCES[s].url}" target="_blank" rel="noopener">${words(SOURCES[s])}</a>`;
    const group = (season) => {
      const list = SIGNS.filter((s) => s.season === season);
      const got = list.filter((s) => known.has(s.id));
      const left = list.length - got.length;
      return `<h4>${t('season.' + season)}</h4><ul class="cards">${got.map((s) => `<li>${picture(s.id)}<div><b>${words(s)[0]}</b><p>${words(s)[1]}</p></div></li>`).join('')}
        ${left ? `<li class="blank">${'<i></i>'.repeat(left)}<p>${t('unknown')}</p></li>` : ''}</ul>`;
    };
    const learnt = FACTS.filter((f) => known.has(f.id));
    const count = (list) => `<small>${list.filter((x) => known.has(x.id)).length}/${list.length}</small>`;
    $('book-title').textContent = t('book');
    $('book-body').innerHTML = `<p class="note">${t('bookNote')}</p>
      <h3>${t('bookSigns')} ${count(SIGNS)}</h3>${['summer', 'autumn', 'spring'].map(group).join('')}
      <h3>${t('bookFacts')} ${count(FACTS)}</h3>${learnt.length ? `<ul class="facts">${learnt.map((f) => `<li><b>${words(f)[0]}</b><p>${words(f)[1]}</p>${source(f.src)}</li>`).join('')}</ul>` : `<p class="note">${t('unknown')}</p>`}
      <h3>${t('sources')}</h3><ul class="sources">${Object.keys(SOURCES).map((s) => `<li>${source(s)}</li>`).join('')}</ul>
      ${counter ? `<p class="note">${t('counted')}</p>` : ''}
      ${state.screen === 'title' ? '' : `<button type="button" class="ghost" data-look>${icon('look')}${t('look')}</button>${board ? `<button type="button" class="ghost" data-board>${icon('cup')}${t('board.name')}</button>` : ''}<button type="button" class="ghost" data-feedback>${icon('note')}${t('feedback.name')}</button><button type="button" class="ghost" id="home">${t('home')}</button>`}`;
    $('book').showModal();
    $('book-body').scrollTop = 0;
    drawPictures($('book-body'));
  }

  // ---------- the board of the best herders ----------
  let boardMode = 'list'; // ask: a first name after the first game, edit: another name, list
  let spare = ''; // the name for someone who gives none
  /** After a game: the first time ask for a name, later only send the result. */
  async function toBoard() {
    if (!board?.waiting) return;
    if (board.name) return void notePlace(await board.load());
    const g = state.game;
    await wait(calm.matches ? 0 : 1200); // the score first
    if (state.game === g && state.screen === 'end' && !covered()) openBoard();
  }
  function notePlace(data) {
    state.place = data?.me?.rank || 0;
    if ($('end-place')) $('end-place').textContent = state.place ? t('board.place', { n: state.place }) : '';
  }
  function openBoard() {
    $('book').close();
    spare = Names.random(state.lang);
    setBoard(board.waiting && !board.name ? 'ask' : 'list');
    if (!$('board').open) $('board').showModal();
    if (boardMode === 'list') { $('board-title').focus({ preventScroll: true }); fillBoard(); }
  }
  function setBoard(mode) {
    boardMode = mode;
    const list = mode === 'list';
    $('board-title').textContent = mode === 'ask' ? t('board.got', { n: store.read('unsent').total }) : t('board.name');
    $('board-form').hidden = list;
    $('board-ask').textContent = t(mode === 'ask' ? 'board.ask' : 'board.newName');
    $('board-note').textContent = mode === 'ask' ? t('board.blank', { name: spare }) : t('board.seen');
    $('board-name').value = mode === 'edit' ? board.name : '';
    $('board-name').placeholder = mode === 'ask' ? spare : board.name;
    $('board-you').hidden = !list || !board.name;
    $('board-you').firstElementChild.textContent = t('board.you', { name: board.name });
    $('board-change').textContent = t('board.change');
    $('board-list').hidden = !list;
    $('board-said').textContent = '';
    $('board-save').hidden = list;
    $('board-save').textContent = t(mode === 'ask' ? 'board.enter' : 'board.save');
    $('close-board').hidden = mode === 'ask';
    $('close-board').textContent = t(mode === 'edit' ? 'board.cancel' : 'close');
    if (!list) requestAnimationFrame(() => { $('board-name').focus(); $('board-name').select(); });
  }
  async function fillBoard() {
    const row = (p, rank) => {
      const li = document.createElement('li');
      li.className = p.me ? 'me' : '';
      for (const [tag, text] of [['i', rank], ['span', p.name], ['b', p.score]]) li.appendChild(document.createElement(tag)).textContent = text; // names come from strangers: never as HTML
      return li;
    };
    $('board-list').setAttribute('aria-busy', 'true');
    $('board-said').textContent = $('board-list').children.length ? '' : t('board.loading');
    const data = await board.load();
    notePlace(data);
    $('board-list').removeAttribute('aria-busy');
    if (!$('board').open || boardMode !== 'list') return;
    if (!data) {
      $('board-said').textContent = t(board.waiting ? 'board.kept' : 'board.fail');
      $('board-save').textContent = t('board.retry');
      $('board-save').hidden = false;
      return;
    }
    $('board-save').hidden = true;
    const outside = data.me && !data.top.some((p) => p.me);
    $('board-list').replaceChildren(...data.top.map((p, i) => row(p, i + 1)), ...(outside ? [row({ name: board.name, score: data.me.score, me: true }, data.me.rank)] : []));
    $('board-list').classList.toggle('outside', Boolean(outside));
    $('board-said').textContent = data.top.length ? (data.me ? '' : t('board.join')) : t('board.empty');
  }
  function saveName() {
    if (boardMode !== 'list') {
      board.call($('board-name').value, boardMode === 'ask' ? spare : board.name);
      setBoard('list');
      $('board-title').focus({ preventScroll: true });
    }
    fillBoard();
  }

  // ---------- a message to the makers ----------
  let sending = false;
  const say = (key, tone = '') => { $('feedback-said').textContent = key ? t(`feedback.${key}`) : ''; $('feedback-said').className = `feedback-said ${tone}`; };
  function openFeedback() {
    $('book').close();
    $('feedback-title').textContent = t('feedback.name');
    $('feedback-ask').textContent = t('feedback.ask');
    $('feedback-note').textContent = t('feedback.note');
    $('send-feedback').textContent = t(sending ? 'feedback.sending' : 'feedback.send');
    $('close-feedback').textContent = t('close');
    if (!sending) say('');
    $('feedback').showModal();
    $('feedback-text').focus();
  }
  /** What was written stays in the box until the server has it. */
  async function sendFeedback() {
    if (sending) return;
    const text = $('feedback-text').value.trim();
    if (!text) { say('empty', 'bad'); $('feedback-text').focus(); return; }
    sending = true;
    say('');
    $('feedback-text').readOnly = true;
    $('send-feedback').textContent = t('feedback.sending');
    const g = state.screen === 'title' ? null : state.game;
    const message = { text, lang: state.lang, look: Number(document.documentElement.dataset.look), screen: state.screen, turn: g ? Math.min(g.turn, TURNS - 1) : null };
    const done = await fetch('/feedback', { method: 'POST', body: JSON.stringify(message), signal: AbortSignal.timeout?.(15000) }).then((r) => r.ok, () => false);
    sending = false;
    $('feedback-text').readOnly = false;
    if (done) $('feedback-text').value = '';
    $('send-feedback').textContent = t('feedback.send');
    say(done ? 'thanks' : 'fail', done ? 'good' : 'bad');
  }

  // ---------- the two looks ----------
  /** The game goes on where it was: only the stylesheet changes. */
  function changeLook() {
    const root = document.documentElement;
    const look = root.dataset.look === '2' ? 1 : 2;
    const next = document.createElement('link');
    next.rel = 'stylesheet';
    next.href = look === 2 ? 'style2.css' : 'style.css';
    next.onload = () => {
      $('skin').remove();
      next.id = 'skin';
      root.dataset.look = look;
      store.write('look', look);
      loadFont();
      $('book').close();
      render();
      showLand(false);
      placeSlips();
    };
    next.onerror = () => next.remove();
    $('skin').after(next);
  }
  function loadFont() {
    const font = document.createElement('link');
    font.rel = 'stylesheet';
    font.href = `https://fonts.googleapis.com/css2?family=${document.documentElement.dataset.look === '2' ? 'Nunito:wght@600;700;800;900' : 'Alegreya+Sans:wght@500;700;800'}&display=swap`;
    document.head.append(font);
  }

  // ---------- wiring ----------
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) {
      if (e.target === $('book')) $('book').close(); // a tap beside the notebook
      if (e.target === $('feedback')) $('feedback').close();
      if (e.target === $('board') && boardMode === 'list') $('board').close();
      if (state.picked && state.screen === 'choose' && e.target.closest('.omen')) pick(state.picked);
      return;
    }
    const act = { stats: () => toggleHelp(), start, resume, go, next, yard, film: () => { Sound.wake(); story(false); }, look: changeLook, home: goHome, 'open-book': openBook, 'close-book': () => $('book').close(), copy: () => copy(b), 'open-board': openBoard, 'board-change': () => setBoard('edit'), 'board-save': saveName, 'close-board': () => (boardMode === 'edit' ? setBoard('list') : $('board').close()), 'open-feedback': openFeedback, 'send-feedback': sendFeedback, 'close-feedback': () => $('feedback').close() }[b.id];
    if (act) return void act();
    if (b.dataset.way) return answer(b.dataset.way);
    if (b.dataset.pop) return b.dataset.pop === 'next' ? next() : $('pop').close();
    if (b.dataset.call !== undefined) return call();
    if (b.dataset.gloss) return explain(b);
    if (b.dataset.look !== undefined) return changeLook();
    if (b.dataset.board !== undefined) return openBoard();
    if (b.dataset.feedback !== undefined) return openFeedback();
    if (b.dataset.book !== undefined) return openBook();
  });
  $('board-name').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); saveName(); } });
  // Closing the question is an answer too: the player goes on the board under the spare name.
  $('board').addEventListener('close', () => { if (boardMode === 'ask' && board.waiting && !board.name) { board.call('', spare); board.load().then(notePlace); } });
  $('feedback-text').addEventListener('input', () => say(''));
  $('sound').addEventListener('click', () => { Sound.set(!Sound.on); store.write('sound', Sound.on); drawSoundButton(); });
  $('lang').addEventListener('click', () => { state.lang = state.lang === 'mn' ? 'en' : 'mn'; store.write('lang', state.lang); render(true); });
  $('slips').addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    const here = PLACES.find((p) => slips[p.id] === document.activeElement);
    if (!step || !here) return;
    e.preventDefault();
    const next = PLACES.find((p) => p.row === here.row + step[0] && p.col === here.col + step[1]);
    if (next) slips[next.id].focus();
  });
  // A trouble has to be answered. Otherwise closing the pop-up leaves the reasons in the panel to read.
  $('pop').addEventListener('cancel', (e) => { if (state.game?.trouble) e.preventDefault(); });
  $('pop').addEventListener('close', () => {
    if ($('pop').open) return;
    if (state.game?.trouble) askTrouble(); else if (state.screen === 'moving') next();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !state.picked || covered()) return;
    pick(state.picked);
  });

  function boot(kept) {
    const from = (key) => kept?.[key] ?? store.read(key);
    if (from('lang') === 'en') state.lang = 'en';
    if (from('sound') === false) Sound.set(false);
    const known = from('known');
    const best = from('best');
    if (isNum(best)) state.best = best;
    if (Array.isArray(known)) state.known = known.filter(isBookId);
    const game = from('game');
    if (goodGame(game)) state.game = game;
    makeSlips();
    render();
    scene = createScene($('stage'), { onPick: pick, onLayout: placeSlips });
    showLand(false);
    placeSlips();
  }
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => ({ game: state.game, known: state.known, lang: state.lang, sound: Sound.on }));
  if (hot?.ready) hot.ready(boot); else boot(hot?.data);

  // The typeface comes last: on a weak network the game starts at once in the phone's own font.
  loadFont();
})();
