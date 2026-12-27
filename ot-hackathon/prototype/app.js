// The page: one inspection round. Each station has a photo from the last round and one from
// today. The round is either a drawn practice example or the photos somebody loaded.
// Every station is compared in a worker of its own, several at the same time.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const query = new URLSearchParams(location.search);
  const WIDTH = 1200;
  const SAMPLE_METRES = 3;
  const MOST = 40; // stations in one round: every one keeps three pictures in memory
  const AT_ONCE = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 2));

  let lang = query.get('lang') === 'en' ? 'en' : 'mn';
  let stations = [];
  let open = null;
  let marks = true;
  let last = null; // the finished comparison: { seconds, at }
  let example = 0; // seed of the practice example, 0 while your own photos are open
  let leftOut = ''; // which of your photos had no pair
  const T = () => TEXT[lang];

  // ---------- worker ----------

  /** Runs inside each worker. Its text is copied there, so it may only use `self`. */
  function bench() {
    const { Vision, Synth } = self;
    let photos = null;

    // Where the earlier photo does not reach, `valid` leaves the picture see-through.
    const pixels = (w, h, channel, valid) => {
      const rgba = new Uint8ClampedArray(w * h * 4);
      for (let i = 0, j = 0; i < w * h; i++, j += 4) {
        for (let c = 0; c < 3; c++) rgba[j + c] = channel(c, i);
        rgba[j + 3] = !valid || valid[i] ? 255 : 0;
      }
      return { w, h, rgba };
    };
    // Drawn walls are grey; a slight tint makes them look lamp-lit.
    const tinted = ({ w, h, d }, valid) => pixels(w, h, (c, i) => d[i] * [262, 252, 236][c], valid);

    function draw({ seed, kind }) {
      const rnd = Vision.random(seed);
      const scene = Synth.wall(seed, { oldCracks: 1 + ((rnd() * 3) | 0) });
      const some = (width) => Synth.crack(rnd, scene.W, scene.H, { length: 260 + 340 * rnd(), width });
      const fresh = kind === 'new' ? [some(2.2 + 2.2 * rnd())] : [];
      if (kind === 'wide') scene.old.unshift(some(1.6 + 1.2 * rnd()));
      const wider = kind === 'wide' ? Synth.widen(scene.old[0], 1.8 + 1.6 * rnd()) : null;
      const before = Synth.photo(scene, { seed: seed + 1, move: 0.15 });
      const after = Synth.photo(kind === 'lost' ? Synth.wall(seed + 500000) : scene, {
        fresh, seed: seed + 2, move: 0.4 + 0.6 * rnd(), stains: kind === 'wet' ? 2 : 0, noise: 0.016, soft: 0.8,
        ...(wider && { old: [wider, ...scene.old.slice(1)] }),
      });
      photos = { before: before.image, after: after.image, truth: { fresh, wider: wider ? [wider] : [] }, place: after.place };
      return { before: tinted(before.image), after: tinted(after.image) };
    }

    function load({ before, after }) {
      const grey = (p) => Vision.fromRGBA(p.rgba, p.w, p.h);
      photos = { before: grey(before), after: grey(after), colour: before };
    }

    /** Practice walls only: what was drawn, what was found, how many marks are wrong. */
    function check(r) {
      if (!photos.truth) return undefined;
      const { fresh, wider } = photos.truth;
      const a = Synth.check(r.cracks, fresh, photos.place);
      const b = Synth.check(r.widened, wider, photos.place);
      return { found: [...a.sizes, ...b.sizes].some((s) => s.foundLength > 0), wrong: a.wrong + b.wrong };
    }

    function compare({ mmPerPixel }) {
      const r = Vision.compare(photos.before, photos.after, { mmPerPixel });
      if (!r.ok) return { ok: false, reason: r.reason };
      let aligned;
      if (photos.colour) {
        const { w, h, rgba } = photos.colour;
        const moved = [0, 1, 2].map((c) => r.warp({ w, h, d: Float32Array.from({ length: w * h }, (_, i) => rgba[i * 4 + c]) }));
        aligned = pixels(r.after.w, r.after.h, (c, i) => moved[c].d[i], r.valid);
      } else aligned = tinted(r.aligned, r.valid);
      return { ok: true, cracks: r.cracks, widened: r.widened, seen: r.seen, aligned, check: check(r) };
    }

    self.onmessage = ({ data }) => {
      try {
        if (data.draw) self.postMessage({ drawn: draw(data.draw) });
        if (data.load) load(data.load);
        if (data.compare) self.postMessage({ result: compare(data.compare) });
      } catch (error) {
        self.postMessage({ failed: String(error) });
      }
    };
  }
  const code = URL.createObjectURL(new Blob(
    [`self.Vision = (${makeVision})(); self.Synth = (${makeSynth})(); (${bench})();`], { type: 'text/javascript' },
  ));

  function canvas({ w, h, rgba }) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d').putImageData(new ImageData(rgba, w, h), 0, 0);
    return c;
  }

  // ---------- stations ----------

  const station = (fields) => ({ status: 'waiting', changes: [], worker: null, ...fields });

  function employ(s) {
    s.worker = new Worker(code);
    s.worker.onmessage = ({ data }) => {
      if (data.drawn) {
        s.before = canvas(data.drawn.before);
        s.after = canvas(data.drawn.after);
        s.status = 'waiting';
      }
      if (data.result) {
        const r = data.result;
        if (r.ok) {
          s.changes = [...r.cracks.map((c) => ({ ...c, kind: 'new' })), ...r.widened.map((c) => ({ ...c, kind: 'wide' }))];
          s.seen = r.seen;
          s.aligned = canvas(r.aligned);
        }
        s.check = r.check;
        s.status = !r.ok ? 'retake' : s.changes[0]?.kind || 'none';
      }
      if (data.failed) {
        console.error(data.failed);
        s.status = 'failed';
      }
      s.done?.();
      show();
    };
    s.worker.onerror = (e) => { console.error(e.message); s.status = 'failed'; s.done?.(); show(); };
  }
  function dismiss(s) {
    s.worker?.terminate();
    s.worker = null;
    s.done?.(); // a comparison that was still running
  }

  const fresh = (s) => s.changes.filter((c) => c.kind === 'new');
  const wider = (s) => s.changes.filter((c) => c.kind === 'wide');
  const total = (s) => fresh(s).reduce((sum, c) => sum + c.length, 0);
  const widest = (list) => Math.max(...list.map((c) => c.width));
  const name = (s) => s.name || T().station(s.number);
  const visit = (s) => s.status === 'new' || s.status === 'wide';
  const again = (s) => s.status === 'retake' || s.status === 'failed';

  /** New cracks first, longest on top; then the ones that opened most; then photos to take again. */
  function ranked() {
    const order = { new: 0, wide: 1, retake: 2, failed: 2, none: 3 };
    const opened = (s) => Math.max(0, ...wider(s).map((c) => c.width - c.from));
    return [...stations].sort((a, b) => order[a.status] - order[b.status] || total(b) - total(a) || opened(b) - opened(a));
  }

  function choose(s) {
    open = s;
    marks = true;
    // Start with every marked crack on the visible "today" side.
    const left = Math.min(...s.changes.flatMap((c) => c.path.map(([x]) => x)));
    $('slide').value = s.changes.length ? Math.max(4, Math.min(50, (100 * left) / s.after.width - 6)) : 50;
  }

  function newExample(seed) {
    stations.forEach(dismiss);
    example = seed;
    const rnd = Vision.random(seed);
    const kinds = Array.from({ length: 6 }, () => {
      const r = rnd();
      return r < 0.26 ? 'new' : r < 0.42 ? 'wide' : r < 0.54 ? 'lost' : r < 0.76 ? 'wet' : 'old';
    });
    if (!kinds.includes('new')) kinds[(rnd() * 3) | 0] = 'new';
    if (!kinds.includes('wide')) kinds[3 + ((rnd() * 3) | 0)] = 'wide';
    last = null;
    stations = kinds.map((kind, i) => {
      const s = station({ number: i + 1, metres: 40 * (i + 1), kind, status: 'drawing', mmPerPixel: (SAMPLE_METRES * 1000) / WIDTH });
      employ(s);
      s.worker.postMessage({ draw: { seed: (seed % 100000) * 10 + i, kind } });
      return s;
    });
    choose(stations[0]);
    show();
  }

  /** Compares one station. Loaded photos are only opened when their turn comes. */
  async function compare(s) {
    s.status = 'busy';
    show();
    if (s.files) {
      try {
        const [before, after] = [await read(s.files[0]), await read(s.files[1])];
        s.before = before.canvas;
        s.after = after.canvas;
        s.mmPerPixel = (s.wide * 1000) / after.w;
        employ(s);
        const plain = ({ w, h, rgba }) => ({ w, h, rgba });
        s.worker.postMessage({ load: { before: plain(before), after: plain(after) } });
      } catch (error) {
        console.error(error);
        s.status = 'failed';
        return;
      }
    }
    await new Promise((resolve) => {
      s.done = () => { s.done = null; resolve(); };
      s.worker.postMessage({ compare: { mmPerPixel: s.mmPerPixel } });
      show();
    });
    if (s.files) dismiss(s);
  }

  async function run() {
    const round = stations;
    last = null;
    const start = performance.now();
    const queue = [...round];
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      while (queue.length && stations === round) await compare(queue.shift());
    }));
    if (stations !== round) return; // another round was opened meanwhile
    last = { seconds: (performance.now() - start) / 1000, at: new Date() };
    choose(ranked()[0]);
    show();
  }

  // ---------- drawing the page ----------

  function el(tag, props = {}, ...children) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) k in e ? (e[k] = v) : e.setAttribute(k, v);
    e.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
    return e;
  }
  const two = (n) => String(n).padStart(2, '0');
  const when = (d) => `${d.getFullYear()}.${two(d.getMonth() + 1)}.${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
  const long = (mm) => (mm >= 995 ? `${(mm / 1000).toFixed(2)} ${T().m}` : `${Math.round(mm / 10)} ${T().cm}`);
  const round = (mm) => Math.max(1, Math.round(mm));
  const wide = (mm) => `${round(mm)} ${T().mm}`;

  function copyTo(target, source) {
    if (!source) { target.width = 4; target.height = 3; return; }
    target.width = source.width;
    target.height = source.height;
    target.getContext('2d').drawImage(source, 0, 0);
  }

  /** Fills a 4:3 thumbnail; what does not fit is cut off, never squeezed. */
  function thumb(source) {
    const c = el('canvas', { width: 240, height: 180 });
    if (source) {
      const scale = Math.max(240 / source.width, 180 / source.height);
      const [w, h] = [source.width * scale, source.height * scale];
      c.getContext('2d').drawImage(source, (240 - w) / 2, (180 - h) / 2, w, h);
    }
    return c;
  }

  /** The drift seen from above, with rough walls and a pin over each station. */
  function plan() {
    $('plan').hidden = !example;
    if (!example) return;
    const width = $('plan').clientWidth;
    const rnd = Vision.random(3);
    const wall = (y, away) => {
      let d = `M0 ${y}`;
      for (let x = 12; x < width + 12; x += 12) d += ` L${x} ${(y + away * 7 * rnd() ** 2).toFixed(1)}`;
      return d;
    };
    const pins = stations.map((s, i) => {
      const x = (width / stations.length) * (i + 0.5);
      return `<g class="pin ${s.status}"><path d="M${x} 44V74"/><circle cx="${x}" cy="32" r="12"/></g>`;
    });
    $('plan').innerHTML = `<svg viewBox="0 0 ${width} 74"><path class="rock" d="${wall(9, -1)} V0 H0 Z"/><path class="rock" d="${wall(58, 1)} V74 H0 Z"/><text x="12" y="38">${T().entry} ▸</text>${pins.join('')}</svg>`;
  }

  function list() {
    const focused = $('stations').contains(document.activeElement);
    $('stations').style.setProperty('--n', Math.min(6, Math.max(3, stations.length)));
    $('stations').replaceChildren(...stations.map((s) => {
      const button = el('button', { type: 'button', className: `station ${s.status}`, onclick: () => { choose(s); show(); } },
        thumb(s.after),
        el('b', {}, el('span', {}, name(s)), s.metres ? el('small', {}, T().metres(s.metres)) : null),
        el('span', { className: 'status' }, T().status[s.status]));
      button.setAttribute('aria-pressed', String(s === open));
      return el('li', {}, button);
    }));
    if (focused) $('stations').querySelector('[aria-pressed=true]').focus();
  }

  function verdict() {
    const box = $('verdict');
    const t = T();
    box.hidden = !last;
    if (!last) return;
    const order = ranked();
    const go = order.filter(visit);
    const retake = order.filter(again);
    const none = stations.filter((s) => s.status === 'none');
    const drawn = order.filter((s) => s.kind === 'new' || s.kind === 'wide');
    const wrong = order.reduce((n, s) => n + (s.check?.wrong ?? 0), 0);
    const line = (s) => [
      fresh(s).length ? t.lineNew(fresh(s).length, long(total(s)), wide(widest(fresh(s)))) : null,
      wider(s).length ? t.lineWide(wide(wider(s)[0].from), wide(wider(s)[0].width)) : null,
    ].filter(Boolean).join('; ');
    box.className = `verdict ${go.length ? 'go' : retake.length ? 'retake' : 'none'}`;
    box.replaceChildren(
      el('div', {}, ...[
        el('h2', {}, go.length ? t.first(go[0].number, name(go[0]).replaceAll('-', '-\u2060')) : retake.length ? t.firstRetake : t.nothing),
        go.length || retake.length ? el('ol', {},
          go.map((s) => el('li', {}, `${name(s)}: ${line(s)}`)),
          retake.map((s) => el('li', { className: 'retake' }, (s.status === 'failed' ? t.lineFailed : t.lineRetake)(name(s))))) : null,
        none.length ? el('p', {}, t.lineNone(none.map(name).join(', '))) : null,
        el('p', { className: 'decides' }, t.decides),
      ].filter(Boolean)),
      el('dl', { className: 'tally' }, [['visit', go], ['retake', retake], ['none', none]].map(([key, of]) =>
        el('div', { className: `${key}${of.length ? '' : ' zero'}` }, el('dt', {}, t.tally[key]), el('dd', {}, String(of.length))))),
      el('div', { className: 'after' },
        el('button', { type: 'button', className: 'plain', onclick: () => print() }, t.print),
        el('button', { type: 'button', className: 'plain', onclick: saveTable }, t.save),
        el('p', { className: 'note' }, t.took(order.length, last.seconds.toFixed(1)), ' ',
          example ? t.truth(drawn.length, drawn.filter((s) => s.check?.found).length, wrong) : null)),
    );
  }

  const outline = (path) => path.filter((_, i) => i % 4 === 0 || i === path.length - 1).map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');

  function look() {
    const s = open;
    const stage = $('stage');
    copyTo($('after'), s.after);
    copyTo($('before'), s.aligned || s.before);
    const w = s.after?.width || 4;
    const h = s.after?.height || 3;
    stage.style.setProperty('--ratio', w / h);
    stage.classList.toggle('blank', !s.after);
    const svg = $('marks');
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.innerHTML = marks ? s.changes.map((c, i) => {
      const [x, y] = c.path[c.path.length >> 1];
      const right = x < w - 90;
      return `<g class="${c.kind}"><path d="${outline(c.path)}"/><g transform="translate(${x + (right ? 44 : -44)} ${Math.max(30, y - 26)})"><circle r="21"/><text dy="9">${i + 1}</text></g></g>`;
    }).join('') : '';
    slide();

    $('look-title').textContent = name(s);
    const t = T();
    const facts = [el('p', { className: `status ${s.status}` }, t.status[s.status])];
    if (s.changes.length) {
      facts.push(
        el('table', {},
          el('thead', {}, el('tr', {}, ['', t.kind, t.length, t.width].map((v) => el('th', { scope: 'col' }, v)))),
          el('tbody', {}, s.changes.map((c, i) => el('tr', {},
            el('td', {}, el('i', { className: `key ${c.kind}` }, String(i + 1))),
            el('td', {}, t.kinds[c.kind]),
            el('td', {}, long(c.length)),
            el('td', {}, c.kind === 'wide' ? `${round(c.from)} → ${wide(c.width)}` : `≈ ${wide(c.width)}`))))),
        el('p', {}, t.ignored));
    }
    if (s.status === 'none') facts.push(el('p', {}, t.noneText));
    if (s.status === 'retake') facts.push(el('p', {}, t.retakeText));
    if (s.status === 'failed') facts.push(el('p', {}, t.failedText));
    if (s.status === 'waiting') facts.push(el('p', {}, t.askRun));
    if (s.seen) facts.push(el('p', { className: 'note' }, t.seen(Math.round(s.seen * 100))));
    if (s.changes.length) facts.push(el('button', { type: 'button', className: 'plain', onclick: () => { marks = !marks; look(); } }, marks ? t.hide : t.show));
    $('facts').replaceChildren(...facts);
  }

  function slide() {
    $('stage').style.setProperty('--at', `${$('slide').value}%`);
  }

  function report() {
    const t = T();
    if (!last) return $('report').replaceChildren();
    const order = ranked();
    const picture = (s) => {
      const c = el('canvas', { width: s.after.width, height: s.after.height });
      const g = c.getContext('2d');
      g.drawImage(s.after, 0, 0);
      g.lineWidth = 16;
      g.lineCap = g.lineJoin = 'round';
      for (const change of s.changes) {
        g.strokeStyle = change.kind === 'new' ? 'rgba(214, 48, 12, .55)' : 'rgba(98, 48, 200, .55)';
        g.stroke(new Path2D(outline(change.path)));
      }
      return el('figure', {}, c, el('figcaption', {}, `${name(s)}: ${t.status[s.status]}`));
    };
    const size = (s) => (wider(s).length ? `${round(wider(s)[0].from)} → ${wide(wider(s)[0].width)}` : fresh(s).length ? `≈ ${wide(widest(fresh(s)))}` : '');
    $('report').replaceChildren(
      el('h1', {}, t.reportTitle),
      el('p', {}, t.reportMade(when(last.at)), example ? ` ${t.drill}` : ''),
      el('table', {},
        el('thead', {}, el('tr', {}, t.reportHead.map((v) => el('th', { scope: 'col' }, v)))),
        el('tbody', {}, order.map((s, i) => el('tr', {},
          [i + 1, `${name(s)}${s.metres ? `, ${t.metres(s.metres)}` : ''}`, t.status[s.status],
            fresh(s).length ? long(total(s)) : '', size(s), s.seen ? `${Math.round(s.seen * 100)}%` : '']
            .map((v) => el('td', {}, String(v))))))),
      el('div', { className: 'pictures' }, order.filter(visit).slice(0, 6).map(picture)),
      el('div', { className: 'sign' }, t.reportSign.map((v) => el('p', {}, v))),
      el('p', { className: 'small' }, `${t.reportNote} ${t.decides}`),
    );
  }

  /** The round as a table that Excel and mine software can open. */
  function saveTable() {
    const t = T();
    const cell = (v) => {
      // A file name that starts like a formula must stay text in Excel.
      const text = /^[=+\-@]/.test(String(v)) ? `'${v}` : String(v);
      return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
    };
    const rows = ranked().map((s, i) => [
      i + 1, name(s), t.status[s.status], again(s) ? '' : fresh(s).length, fresh(s).length ? Math.round(total(s)) : '', fresh(s).length ? round(widest(fresh(s))) : '',
      wider(s).length ? round(wider(s)[0].from) : '', wider(s).length ? round(wider(s)[0].width) : '', s.seen ? Math.round(s.seen * 100) : '', when(last.at),
    ]);
    const text = `\ufeff${[t.csvHead, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
    const link = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/csv' })), download: `uzleg-${when(last.at).replace(/\D/g, '')}.csv` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }

  /** What the published 110 hours are worth, with the three guesses on the sliders. */
  function worth() {
    const t = T();
    const form = $('worth');
    const [walls, skip, part] = ['walls', 'skip', 'part'].map((key) => {
      form[key].previousElementSibling.textContent = `${form[key].value}%`;
      form[key].style.setProperty('--fill', `${(100 * (form[key].value - form[key].min)) / (form[key].max - form[key].min)}%`);
      return form[key].value / 100;
    });
    const hours = 110 * walls * skip;
    const hourly = ((114000 / 92 / 24) * 11843 * 0.5) / 1e6; // million dollars an hour, underground
    const money = hours * 12 * hourly * part;
    $('worth-answer').replaceChildren(
      el('p', { className: 'big' }, t.worthHours(hours < 10 ? Number(hours.toFixed(1)) : Math.round(hours))),
      el('p', {}, t.worthMonth),
      el('p', { className: 'big' }, `≈ ${t.worthMoney(money.toFixed(1))}`),
      el('p', {}, t.worthYear),
      el('p', { className: 'note' }, t.worthNote));
  }

  function show() {
    const t = T();
    const working = stations.some((s) => s.status === 'drawing' || s.status === 'busy');
    document.documentElement.lang = lang;
    document.title = t.title;
    for (const e of document.querySelectorAll('[data-t]')) e.textContent = t[e.dataset.t];
    $('drift-title').textContent = example ? t.driftTitle : t.ownRound;
    $('drift-note').textContent = example ? t.drill : `${t.ownNote(stations.length)} ${leftOut}`;
    $('lang').textContent = t.other_lang;
    $('camera-switch').textContent = stream ? t.cameraOff : t.cameraOn;
    $('camera-switch').setAttribute('aria-expanded', String(Boolean(stream)));
    $('lens').setAttribute('aria-label', t.lens);
    $('slide').setAttribute('aria-label', t.slide);
    $('go').hidden = !example;
    $('go').disabled = working || !stations.some((s) => s.status === 'waiting');
    $('other').textContent = example ? t.other : t.backToDrill;
    $('other').disabled = working;
    for (const which of ['before', 'after']) $(`count-${which}`).textContent = picked[which].length ? t.chosen(picked[which].length) : t.choose;
    $('proof').replaceChildren(
      el('table', {}, el('tbody', {}, t.proof.map(([what, result]) => el('tr', {}, el('th', { scope: 'row' }, what), el('td', {}, result))))),
      el('p', {}, t.proofNote));
    plan();
    list();
    verdict();
    look();
    worth();
    report();
  }

  // ---------- your own photos ----------

  const picked = { before: [], after: [] }; // [{ name, source }]
  const stem = (file) => file.replace(/\.[^.]+$/, '').trim();

  /** Pixels of a file, canvas or video, at the size the detector was measured at. */
  async function read(source) {
    const bitmap = await createImageBitmap(source);
    const scale = Math.min(1, WIDTH / Math.max(bitmap.width, bitmap.height));
    const c = el('canvas', { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(bitmap, 0, 0, c.width, c.height);
    bitmap.close();
    return { canvas: c, w: c.width, h: c.height, rgba: g.getImageData(0, 0, c.width, c.height).data };
  }

  const complain = (text = '') => { $('own-error').textContent = text; };

  /** Takes a set of photos for one side and shows the first of them. */
  async function pick(which, items) {
    picked[which] = items;
    const box = $('own')[which].parentElement;
    let first = null;
    if (items.length) {
      try {
        first = (await read(items[0].source)).canvas;
      } catch {
        picked[which] = [];
        complain(T().ownBad(items[0].name));
      }
    }
    copyTo(box.querySelector('canvas'), first);
    box.classList.toggle('chosen', picked[which].length > 0);
    show();
  }

  for (const input of document.querySelectorAll('.file input')) {
    input.addEventListener('change', async () => {
      const files = [...input.files];
      input.value = ''; // so the same files can be chosen again
      if (!files.length) return;
      complain();
      await pick(input.name, files.map((f) => ({ name: stem(f.name), source: f })));
    });
  }

  /** Pairs by file name. With one photo on each side the names do not matter. */
  function pairs() {
    const { before, after } = picked;
    if (before.length === 1 && after.length === 1) return { found: [[before[0], after[0]]], alone: [] };
    const key = (item) => item.name.toLowerCase();
    const earlier = new Map(before.map((item) => [key(item), item]));
    const today = new Set(after.map(key));
    return {
      found: after.filter((item) => earlier.has(key(item))).map((item) => [earlier.get(key(item)), item])
        .sort((a, b) => a[1].name.localeCompare(b[1].name, undefined, { numeric: true })),
      alone: [...after.filter((item) => !earlier.has(key(item))), ...before.filter((item) => !today.has(key(item)))].map((item) => item.name),
    };
  }

  async function compareOwn() {
    const t = T();
    complain();
    if (!picked.before.length || !picked.after.length) return complain(t.ownMissing);
    const { found, alone } = pairs();
    if (!found.length) return complain(t.ownNoPair);
    const notes = [];
    if (alone.length) notes.push(t.ownUnmatched(alone.slice(0, 6).join(', ') + (alone.length > 6 ? ` +${alone.length - 6}` : '')));
    if (found.length > MOST) notes.push(t.ownMany(MOST));
    stations.forEach(dismiss);
    example = 0;
    leftOut = notes.join(' ');
    stations = found.slice(0, MOST).map(([a, b]) => station({ name: b.name, files: [a.source, b.source], wide: Number($('own').metres.value) }));
    choose(stations[0]);
    show();
    document.querySelector('.drift').scrollIntoView({ block: 'start' });
    await run();
  }
  $('own').addEventListener('submit', (event) => { event.preventDefault(); compareOwn(); });

  // ---------- camera: photograph, let somebody draw a line, photograph again ----------

  let stream = null;

  function closeCamera() {
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    $('camera').hidden = true;
  }
  async function openCamera(id) {
    closeCamera();
    const video = { width: { ideal: 1920 }, height: { ideal: 1440 }, ...(id ? { deviceId: { exact: id } } : { facingMode: 'environment' }) };
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video });
    $('camera').hidden = false;
    $('video').srcObject = stream;
    await $('video').play();
    const now = stream.getVideoTracks()[0].getSettings().deviceId;
    const lenses = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
    $('lens').replaceChildren(...lenses.map((d, i) => el('option', { value: d.deviceId, selected: d.deviceId === now }, d.label || String(i + 1))));
    $('lens').hidden = lenses.length < 2;
  }
  async function camera(id) {
    complain();
    try {
      await openCamera(id);
    } catch (error) {
      console.warn(error);
      closeCamera();
      complain(T().cameraFailed);
    }
    show();
  }

  /** The mean of eight frames: a webcam's grain would otherwise hide thin lines. */
  async function shoot() {
    const video = $('video');
    const c = el('canvas', { width: video.videoWidth, height: video.videoHeight });
    const g = c.getContext('2d');
    for (let k = 0; k < 8; k++) {
      await new Promise((resolve) => video.requestVideoFrameCallback(resolve));
      g.globalAlpha = 1 / (k + 1);
      g.drawImage(video, 0, 0);
    }
    return c;
  }

  $('camera-switch').addEventListener('click', () => (stream ? (closeCamera(), show()) : camera()));
  $('lens').addEventListener('change', (event) => camera(event.target.value));
  for (const button of document.querySelectorAll('[data-shot]')) {
    button.addEventListener('click', async () => {
      const which = button.dataset.shot;
      if (which === 'before') await pick('after', []);
      await pick(which, [{ name: T().camera, source: await shoot() }]);
      complain();
      if (which === 'after') await compareOwn();
    });
  }

  $('go').addEventListener('click', run);
  $('other').addEventListener('click', () => newExample(1 + ((Math.random() * 90000) | 0)));
  $('lang').addEventListener('click', () => { lang = lang === 'mn' ? 'en' : 'mn'; show(); });
  $('slide').addEventListener('input', slide);
  $('worth').addEventListener('input', worth);
  addEventListener('resize', plan);

  newExample(Number(query.get('seed')) || 91);
})();
