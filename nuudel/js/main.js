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
    screen: 'title', // title, choose, moving, report, prep, end
    game: null,
    known: [], // the notebook, kept from one game to the next
    picked: null,
    report: null,
    sell: { sheep: 0, goat: 0 },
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

  const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
  const isBookId = (id) => Boolean(signById[id]) || FACTS.some((f) => f.id === id);
  /** A saved game is only used if every part of it is what we expect. */
  function goodGame(g) {
    return Boolean(g && g.v === 1 && [g.turn, g.cond, g.hay, g.calls].every(isNum) && byId[g.at]
      && Array.isArray(g.plan) && g.plan.length === TURNS && g.plan.every((p) => p && signById[p.sign])
      && KINDS.every((k) => isNum(g.herd?.[k]))
      && PLACES.every((p) => ['grass', 'soil', 'rest'].every((k) => isNum(g.land?.[p.id]?.[k])))
      && [g.known, g.learned].every((list) => Array.isArray(list) && list.every(isBookId))
      && Array.isArray(g.trail) && g.trail.every((id) => byId[id]));
  }
  function persist() {
    if (state.game) state.known = [...new Set([...state.known, ...state.game.known])];
    store.write('known', state.known);
    store.write('game', state.game);
  }
  const running = () => state.game && !state.game.over;
  const screenFor = (g) => (g.over ? 'end' : Engine.seasonOf(g) === 'winter' && !g.sold ? 'prep' : 'choose');

  // ---------- the bar and the numbers ----------
  function drawBar() {
    const g = state.game;
    const turn = state.report ? state.report.turn : g ? Math.min(g.turn, TURNS - 1) : 0;
    $('when').innerHTML = g ? `<strong>${t('season.' + SEASONS[turn % 4])}</strong><span>${t('year', { n: Math.floor(turn / 4) + 1 })}</span>` : '';
    $('steps').innerHTML = SEASONS.length && Array.from({ length: TURNS }, (_, i) => `<li class="${i < turn ? 'past' : i === turn ? 'now' : ''}"></li>`).join('');
    $('steps').setAttribute('aria-hidden', 'true');
    $('open-book').setAttribute('aria-label', t('book'));
    $('open-book').title = t('book');
    $('lang').textContent = t('lang') === 'English' ? 'EN' : 'МН';
    $('lang').setAttribute('aria-label', t('lang'));
    $('close-book').setAttribute('aria-label', t('close'));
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
  const walkHeight = () => (sideways() ? innerHeight * 0.92 : $('panel').offsetTop - 12);
  function placeSlips() {
    if (!scene) return;
    if (state.screen === 'title') scene.setWalk(walkHeight());
    const at = scene.labels();
    for (const p of PLACES) { slips[p.id].style.left = `${at[p.id][0]}px`; slips[p.id].style.top = `${at[p.id][1]}px`; }
  }
  /** How the herd would do there: good leaves half, mid takes too much, bad goes hungry. */
  const toneOf = (o) => (o.fed < 0.93 ? 'bad' : o.damage > 0 ? 'mid' : 'good');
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
        bar.className = toneOf(o);
        bar.firstChild.style.width = `${Math.round(Math.min(100, (o.avail * (1 - o.covered)) / 0.9))}%`;
        b.setAttribute('aria-label', t('placeAria', { name, g: Math.round(o.avail), s: Math.round(g.land[p.id].soil) }));
      } else {
        b.setAttribute('aria-label', name);
      }
    }
  }

  // ---------- parts of the panel ----------
  function signCard(small) {
    const g = state.game;
    const sign = Engine.signOf(g);
    const [see, say] = words(sign);
    const known = g.known.includes(sign.id);
    const winter = Engine.seasonOf(g) === 'winter';
    const autumn = Engine.seasonOf(g) === 'autumn';
    const told = `${autumn || winter ? 'winter' : sign.season}_${sign.means}`;
    const call = known ? '' : g.calls > 0
      ? `<button type="button" class="ghost" id="call" aria-label="${t('call')}. ${t('callsLeft', { n: g.calls })}">${icon('phone')}<span>${t('call')}<small>${t('callsLeft', { n: g.calls })}</small></span></button>`
      : `<p class="note nocall">${t('callsNone')}</p>`;
    return `<section class="sign${small ? ' small' : ''}">
      ${picture(sign.id)}
      <div class="sign-text"><h2 tabindex="-1">${t(winter ? 'signWinter' : 'sign')}</h2><p class="see">${see}</p>${known ? `<p class="told">${t('weather.' + told)}</p>` : ''}${autumn ? `<p class="note">${t('signAhead')}</p>` : ''}</div>
      ${known ? `<div class="say"><svg aria-hidden="true"><use href="#grandpa"/></svg><p>${say}</p></div>` : ''}
      ${call}
    </section>`;
  }

  /** The five kinds of herd animals, how many there are and, after a season, how that changed. */
  const herdCard = (herd, before = herd) => `<ul class="herd">${KINDS.map((k) => {
    const change = herd[k] - before[k];
    return `<li><canvas data-animal="${k}" aria-hidden="true"></canvas><b>${herd[k]}</b><span>${t('kinds.' + k)}</span>${change ? `<em class="${change > 0 ? 'good' : 'bad'}">${signed(change)}</em>` : ''}</li>`;
  }).join('')}</ul>`;

  const pips = (n, id) => `<span class="pips" role="img" aria-label="${t('of3', { n })}">${[1, 2, 3].map((i) => `<svg class="${i <= n ? 'on' : ''}" aria-hidden="true"><use href="#i-${id}"/></svg>`).join('')}</span>`;
  const lines = (list) => `<ul class="lines">${list.map(([tone, text]) => `<li class="${tone}">${icon(tone === 'bad' ? 'bad' : 'ok')}<span>${text}</span></li>`).join('')}</ul>`;

  function forecastLines(o) {
    const pct = Math.round(o.fed * 100);
    const list = [];
    if (o.hay > 0) list.push([o.fed < 0.97 ? 'bad' : 'ok', t('hayFeed', { n: o.hay })]);
    if (o.fed < 0.97) list.push(['bad', t('lowFeed', { n: pct })]);
    else if (!o.hay) list.push(['ok', t('okFeed')]);
    list.push(o.damage > 0 ? ['bad', t('badHalf')] : ['ok', t('okHalf')]);
    if (o.parts.thirst <= -4) list.push(['bad', t('badWater')]);
    if (o.parts.wind <= -4) list.push(['bad', t('badWind')]);
    else if (['winter', 'spring'].includes(o.season) && byId[o.id].shelter >= 2) list.push(['ok', t('okShelter')]);
    if (o.season === 'summer' && o.parts.place > 0) list.push(['ok', t('okCool')]);
    if (o.season === 'summer' && o.parts.place < 0) list.push(['bad', t('badHeat')]);
    if (o.season === 'autumn' && o.parts.place > 0) list.push(['ok', t('okFat')]);
    return list.sort((a, b) => (a[0] === 'bad' ? 0 : 1) - (b[0] === 'bad' ? 0 : 1));
  }

  function placeCard() {
    const g = state.game;
    const id = state.picked;
    const place = byId[id];
    const o = Engine.forecast(g, id);
    const [name, text] = words(place);
    const share = Math.round(o.share * 100);
    const far = o.far === 0 ? 'here' : ['here', 'near', 'far', 'vfar'][o.far];
    const cond = Math.round(o.cond);
    const known = g.known.includes(Engine.signOf(g).id);
    return `<section class="place">
      <div class="place-head"><h3>${name}</h3><p class="way${o.far > 1 ? ' bad' : ''}">${icon('way')}${t(far)}</p></div>
      <div class="graze ${toneOf(o)}">
        <div class="graze-bar"><i style="width:${share}%"></i></div>
        <div class="graze-key"><span><b>${share}%</b> ${t('eats')}</span><span class="half">${t('halfMark')}</span><span><b>${100 - share}%</b> ${t('stays')}</span></div>
      </div>
      <dl class="traits">
        <div><dt>${t('water')}</dt><dd>${pips(place.water, 'drop')}</dd></div>
        <div><dt>${t('shelter')}</dt><dd>${pips(place.shelter, 'wall')}</dd></div>
        <div><dt>${t('cond')}</dt><dd><b class="${cond >= g.cond ? 'good' : 'bad'}">${g.cond} → ${cond}${known ? '' : '?'}</b></dd></div>
      </dl>
      ${lines(forecastLines(o))}
      <p class="about">${text}</p>
      <p class="note">${t(known ? 'sure' : 'unsure')}</p>
    </section>`;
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

  const FRESH_ORDER = [...SIGNS.map((s) => s.id), 'white', 'black', 'cold', 'horse', 'half', 'otor', 'camp', 'reserve', 'tender', 'soil', 'goat', 'bod', 'unesco'];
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
      <h2 tabindex="-1">${t(`weather.${r.season}_${r.weather}`)}</h2>
      <ul class="tally">${tally.join('')}</ul>
      ${lines(reasons(r))}
      ${freshCard(r.fresh)}
      ${herdCard(state.game.herd, r.before.herd)}
    </section>`;
  }

  function prepCard() {
    const g = state.game;
    const herd = { ...g.herd, sheep: g.herd.sheep - state.sell.sheep * 10, goat: g.herd.goat - state.sell.goat * 10 };
    const need = Math.round(((Engine.units(herd) / 12.8) * 0.92) / Engine.BUNDLE);
    const hay = g.hay + state.sell.sheep + state.sell.goat;
    const goats = Math.round(Engine.goatShare(herd) * 100);
    const full = Math.max(need, hay, 1);
    const stepper = (kind) => {
      const can = kind === 'sheep' ? Math.floor((g.herd.sheep - 10) / 10) : Math.floor(g.herd.goat / 10);
      const n = state.sell[kind];
      const button = (by, word, off) => `<button type="button" class="round" data-step="${kind}:${by}" aria-label="${t('kinds.' + kind)}. ${t(word)}" ${off ? 'disabled' : ''}>${icon(word)}</button>`;
      return `<div class="step"><p><b>${t('kinds.' + kind)}</b> ${t('keepN', { n: herd[kind] })}</p>
        <div>${button(-1, 'less', n < 1)}<output>${t('sellN', { n: n * 10 })}</output>${button(1, 'more', n >= can)}</div></div>`;
    };
    return `<section class="prep"><h2 tabindex="-1">${t('prep')}</h2>
      ${signCard(true)}
      <div class="steps-two">${stepper('sheep')}${stepper('goat')}</div>
      <p>${t('prepText')}</p>
      <div class="bars">
        <div><span>${t('needs')}</span><b>${t('bundles', { n: need })}</b><i class="meter"><i style="width:${(need / full) * 100}%"></i></i></div>
        <div><span>${t('hayAfter')}</span><b>${t('bundles', { n: hay })}</b><i class="meter hay"><i style="width:${(hay / full) * 100}%"></i></i></div>
        <div><span>${t('goatPart')}</span><b class="${goats > 20 ? 'bad' : 'good'}">${goats}%</b><i class="meter goats"><i style="width:${goats}%"></i></i><small>${t('goatHint')}</small></div>
      </div></section>`;
  }

  function endCard() {
    const s = Engine.score(state.game);
    const [title, text] = t('end.' + s.title);
    const mark = (key, n) => `<div class="mark"><span>${t(key)}</span><b>${n}<small>/100</small></b><i class="meter"><i style="width:${n}%"></i></i></div>`;
    return `<section class="end"><h2 tabindex="-1">${title}</h2><p>${text}</p>
      <div class="hand"><div><span>${t('given')}</span><b>${Math.round(s.startLand)}</b></div>${icon('go')}<div class="${s.land >= s.startLand ? 'good' : 'bad'}"><span>${t('left')}</span><b>${Math.round(s.land)}</b></div></div>
      <div class="marks">${mark('land', s.landScore)}${mark('herd', s.herdScore)}</div>
      ${herdCard(state.game.herd)}
      <p class="note">${t('learnedN', { n: s.learned })}</p></section>`;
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
      title: () => `<section class="letter"><svg aria-hidden="true"><use href="#grandpa"/></svg><p>${t('letter')}</p><p class="by">${t('letterBy')}</p></section>`,
      choose: () => (state.picked ? signCard(true) + placeCard() : `${signCard(false)}<div class="ask"><p class="hint">${t('choose.' + Engine.seasonOf(state.game))}</p><ul class="key">${['good', 'mid', 'bad'].map((k) => `<li class="${k}">${t('key.' + k)}</li>`).join('')}</ul></div>${herdCard(state.game.herd)}`),
      moving: () => `<h2>${words(byId[state.report.id])[0]}</h2>`,
      report: reportCard,
      prep: prepCard,
      end: endCard,
    }[screen];
    const foot = {
      title: () => (running() ? door('resume', t('resume')) + `<button type="button" class="ghost" id="start">${t('restart')}</button>` : door('start', t('start'))),
      choose: () => (state.picked ? door('go', t('go.' + Engine.seasonOf(state.game))) : ''),
      moving: () => `<p class="road" role="status"><span>${t('moving')}</span><i></i></p>`,
      report: () => door('next', t('next')),
      prep: () => door('ready', t('prepDone')),
      end: () => door('start', t('again')) + `<button type="button" class="ghost" id="copy" aria-label="${t('copy')}">${icon('copy')}<span aria-live="polite">${t('copy')}</span></button>`,
    }[screen]();
    // on the road the card of the chosen place stays, so the panel does not jump
    if (screen !== 'moving' || relabel) $('body').innerHTML = body();
    $('foot').innerHTML = foot;
    $('foot').hidden = !foot;
    drawPictures($('body'));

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
    root.querySelectorAll('canvas[data-animal]').forEach((c) => Art.portrait(c, c.dataset.animal));
  }

  // ---------- what the land looks like now ----------
  const ideal = (soilOf, share) => Object.fromEntries(PLACES.map((p) => [p.id, { grass: p.fert * soilOf(p) * share, soil: soilOf(p), rest: 3 }]));
  function showLand(fade = true) {
    const g = state.game;
    const { screen, report: r } = state;
    const title = screen === 'title';
    scene.setWalk(title ? walkHeight() : 0);
    scene.setSky(title ? (sideways() ? 0.62 : innerWidth < 680 ? 0.42 : 0.47) : innerHeight < 700 ? 0.2 : 0.19);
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
      scene.paint({ season: Engine.seasonOf(g), weather: null, land: g.land, trail: g.trail }, fade);
    }
    scene.setCamp(g.at);
    scene.setFlock(g.herd, r ? Math.round(sum(r.born) / 9) : 0);
    Sound.mood(r ? r.season : Engine.seasonOf(g), screen === 'report' ? r.weather : null);
  }

  // ---------- what the player does ----------
  function start() {
    Sound.wake();
    state.game = Engine.newGame((Date.now() ^ (Math.random() * 2 ** 31)) >>> 0, state.known);
    Object.assign(state, { picked: null, report: null, sell: { sheep: 0, goat: 0 }, screen: 'choose' });
    for (const k of Object.keys(shown)) delete shown[k];
    persist();
    counter?.start();
    render();
    showLand();
  }
  function resume() {
    Sound.wake();
    counter?.resume();
    state.screen = screenFor(state.game);
    render();
    showLand();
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
  async function go() {
    const g = state.game;
    const id = state.picked;
    if (state.screen !== 'choose' || !id) return;
    const { far } = Engine.forecast(g, id);
    state.report = Engine.move(g, id);
    state.screen = 'moving';
    persist(); // before the journey, so closing the page here loses nothing
    if (g.over) counter?.end(Engine.score(g).title);
    render();
    const seconds = 2.2 + far * 0.6;
    if (far) Sound.hooves(seconds);
    await scene.travel(id, seconds);
    if (state.screen !== 'moving') return;
    state.screen = 'report';
    state.picked = null;
    drawSlips();
    showLand();
    await wait(calm.matches ? 0 : 700); // a moment to look at the weather first
    if (state.screen !== 'report') return;
    render();
    const r = state.report;
    Sound.play(sum(r.lost) > sum(r.born) || r.damage > 4 ? 'bad' : 'good');
  }
  function next() {
    Object.assign(state, { report: null, picked: null, sell: { sheep: 0, goat: 0 } });
    state.screen = screenFor(state.game);
    persist();
    if (state.screen === 'end') Sound.play('end');
    render();
    showLand();
  }
  function ready() {
    Engine.sell(state.game, state.sell.sheep, state.sell.goat);
    state.screen = 'choose';
    persist();
    render();
    showLand(false);
  }
  function call() {
    if (Engine.call(state.game)) { Sound.play('learn'); persist(); render(); $('body').querySelector('h2')?.focus({ preventScroll: true }); }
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
    const done = await toClipboard([t('share', { a: s.landScore, b: s.herdScore, t: t('end.' + s.title)[0] }), HOME].filter(Boolean).join(' '));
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
      ${state.screen === 'title' ? '' : `<button type="button" class="ghost" id="home">${t('home')}</button>`}`;
    $('book').showModal();
    $('book-body').scrollTop = 0;
    drawPictures($('book-body'));
  }

  // ---------- wiring ----------
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) {
      if (e.target === $('book')) $('book').close(); // a tap beside the notebook
      if (state.picked && e.target.closest('.sign.small')) pick(state.picked);
      return;
    }
    const act = { stats: () => toggleHelp(), start, resume, go, next, ready, call, home: goHome, 'open-book': openBook, 'close-book': () => $('book').close(), copy: () => copy(b) }[b.id];
    if (act) return void act();
    if (b.dataset.book !== undefined) return openBook();
    if (b.dataset.step) {
      const [kind, by] = b.dataset.step.split(':');
      state.sell[kind] = Math.max(0, state.sell[kind] + Number(by));
      Sound.play('pick');
      const top = $('body').scrollTop;
      render();
      $('body').scrollTop = top;
      const again = $('body').querySelector(`[data-step="${kind}:${by}"]:not(:disabled)`) || $('body').querySelector(`[data-step^="${kind}"]:not(:disabled)`);
      again?.focus({ preventScroll: true });
    }
  });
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
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.picked && !$('book').open) pick(state.picked);
  });

  function boot(kept) {
    const from = (key) => kept?.[key] ?? store.read(key);
    if (from('lang') === 'en') state.lang = 'en';
    if (from('sound') === false) Sound.set(false);
    const known = from('known');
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
  const font = document.createElement('link');
  font.rel = 'stylesheet';
  font.href = 'https://fonts.googleapis.com/css2?family=Alegreya+Sans:wght@500;700;800&display=swap';
  document.head.append(font);
})();
