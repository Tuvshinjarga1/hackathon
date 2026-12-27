// The page: six stations along a drift, each with a photo from before and after an event.
// Every station has its own worker, so they are compared at the same time.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const query = new URLSearchParams(location.search);
  const WIDTH = 1200;
  const SAMPLE_METRES = 3;

  let lang = query.get('lang') === 'en' ? 'en' : 'mn';
  let stations = [];
  let open = null;
  let marks = true;
  let runs = {}; // finished comparisons, { list, seconds, at }: one for the drill, one for your own photos
  const T = () => TEXT[lang];
  const group = (s) => (s?.own ? 'own' : 'drill');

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
      const fresh = kind === 'new' ? [Synth.crack(rnd, scene.W, scene.H, { length: 260 + 340 * rnd(), width: 2.2 + 2.2 * rnd() })] : [];
      const before = Synth.photo(scene, { seed: seed + 1, move: 0.15 });
      const after = Synth.photo(kind === 'lost' ? Synth.wall(seed + 500000) : scene, {
        fresh, seed: seed + 2, move: 0.4 + 0.6 * rnd(), stains: kind === 'wet' ? 2 : 0, noise: 0.016, soft: 0.8,
      });
      photos = { before: before.image, after: after.image, fresh, place: after.place };
      return { before: tinted(before.image), after: tinted(after.image) };
    }

    function load({ before, after }) {
      const grey = (p) => Vision.fromRGBA(p.rgba, p.w, p.h);
      photos = { before: grey(before), after: grey(after), colour: before };
    }

    function compare({ mmPerPixel }) {
      const start = performance.now();
      const r = Vision.compare(photos.before, photos.after, { mmPerPixel });
      const ms = performance.now() - start;
      if (!r.ok) return { ok: false, reason: r.reason, ms };
      let aligned;
      if (photos.colour) {
        const { w, h, rgba } = photos.colour;
        const moved = [0, 1, 2].map((c) => r.warp({ w, h, d: Float32Array.from({ length: w * h }, (_, i) => rgba[i * 4 + c]) }));
        aligned = pixels(r.after.w, r.after.h, (c, i) => moved[c].d[i], r.valid);
      } else aligned = tinted(r.aligned, r.valid);
      return { ok: true, cracks: r.cracks, seen: r.seen, ms, aligned, check: photos.fresh && Synth.check(r.cracks, photos.fresh, photos.place) };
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

  function station(fields) {
    const s = { status: 'waiting', cracks: [], ...fields, worker: new Worker(code) };
    s.worker.onmessage = ({ data }) => {
      if (data.drawn) {
        s.before = canvas(data.drawn.before);
        s.after = canvas(data.drawn.after);
        s.status = 'waiting';
      }
      if (data.result) {
        const r = data.result;
        s.cracks = r.cracks || [];
        s.seen = r.seen;
        s.check = r.check;
        if (r.aligned) s.aligned = canvas(r.aligned);
        s.status = !r.ok ? 'retake' : s.cracks.length ? 'new' : 'none';
      }
      if (data.failed) {
        console.error(data.failed);
        s.status = 'failed';
      }
      s.done?.();
      show();
    };
    s.worker.onerror = (e) => { console.error(e.message); s.status = 'failed'; s.done?.(); show(); };
    return s;
  }
  const total = (s) => s.cracks.reduce((sum, c) => sum + c.length, 0);
  const widest = (s) => Math.max(...s.cracks.map((c) => c.width));
  const name = (s) => (s.own ? T().own : T().station(s.number));

  /** New cracks first, longest on top; then photos to take again; then the rest. */
  function ranked(list) {
    const order = { new: 0, retake: 1, failed: 1, none: 2 };
    return [...list].sort((a, b) => order[a.status] - order[b.status] || total(b) - total(a));
  }

  function choose(s) {
    open = s;
    marks = true;
    // Start with every marked crack on the visible "after" side.
    const left = Math.min(...s.cracks.flatMap((c) => c.path.map(([x]) => x)));
    $('slide').value = s.cracks.length ? Math.max(4, Math.min(50, (100 * left) / s.after.width - 6)) : 50;
  }

  function newExample(seed) {
    for (const s of stations) s.worker.terminate();
    const rnd = Vision.random(seed);
    const kinds = Array.from({ length: 6 }, () => {
      const r = rnd();
      return r < 0.36 ? 'new' : r < 0.5 ? 'lost' : r < 0.75 ? 'wet' : 'old';
    });
    if (!kinds.includes('new')) kinds[(rnd() * 6) | 0] = 'new';
    runs = {};
    stations = kinds.map((kind, i) => {
      const s = station({ number: i + 1, metres: 40 * (i + 1), kind, status: 'drawing', mmPerPixel: (SAMPLE_METRES * 1000) / WIDTH });
      s.worker.postMessage({ draw: { seed: (seed % 100000) * 10 + i, kind } });
      return s;
    });
    choose(stations[0]);
    show();
  }

  async function run(list) {
    runs[group(list[0])] = null;
    const start = performance.now();
    await Promise.all(list.map((s) => new Promise((resolve) => {
      s.status = 'busy';
      s.done = () => { s.done = null; resolve(); };
      s.worker.postMessage({ compare: { mmPerPixel: s.mmPerPixel } });
      show();
    })));
    runs[group(list[0])] = { list, seconds: (performance.now() - start) / 1000, at: new Date() };
    choose(ranked(list)[0]);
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
  const wide = (mm) => `${mm < 10 ? Math.max(1, Math.round(mm)) : Math.round(mm)} ${T().mm}`;

  function copyTo(target, source) {
    if (!source) { target.width = 4; target.height = 3; return; }
    target.width = source.width;
    target.height = source.height;
    target.getContext('2d').drawImage(source, 0, 0);
  }

  /** The drift seen from above, with rough walls and a pin over each station. */
  function plan() {
    const width = $('plan').clientWidth;
    const rnd = Vision.random(3);
    const wall = (y, away) => {
      let d = `M0 ${y}`;
      for (let x = 12; x < width + 12; x += 12) d += ` L${x} ${(y + away * 7 * rnd() ** 2).toFixed(1)}`;
      return d;
    };
    const pins = stations.map((s, i) => {
      const x = (width / stations.length) * (i + 0.5);
      return s.own ? '' : `<g class="pin ${s.status}"><path d="M${x} 44V74"/><circle cx="${x}" cy="32" r="12"/></g>`;
    });
    $('plan').innerHTML = `<svg viewBox="0 0 ${width} 74"><path class="rock" d="${wall(9, -1)} V0 H0 Z"/><path class="rock" d="${wall(58, 1)} V74 H0 Z"/><text x="12" y="38">${T().entry} ▸</text>${pins.join('')}</svg>`;
  }

  function list() {
    const focused = $('stations').contains(document.activeElement);
    $('stations').style.setProperty('--n', stations.length);
    $('stations').replaceChildren(...stations.map((s) => {
      const thumb = el('canvas', { width: 240, height: 180 });
      if (s.after) thumb.getContext('2d').drawImage(s.after, 0, 0, 240, 180);
      const button = el('button', { type: 'button', className: `station ${s.status}`, onclick: () => { choose(s); show(); } },
        thumb,
        el('b', {}, name(s), s.metres ? el('small', {}, T().metres(s.metres)) : null),
        el('span', { className: 'status' }, T().status[s.status]));
      button.setAttribute('aria-pressed', String(s === open));
      return el('li', {}, button);
    }));
    if (focused) $('stations').querySelector('[aria-pressed=true]').focus();
  }

  function verdict() {
    const box = $('verdict');
    const last = runs[group(open)];
    box.hidden = !last;
    if (!last) return;
    const order = ranked(last.list);
    const fresh = order.filter((s) => s.status === 'new');
    const again = order.filter((s) => s.status === 'retake' || s.status === 'failed');
    const none = order.filter((s) => s.status === 'none').sort((a, b) => a.number - b.number);
    const drawn = order.filter((s) => s.kind === 'new');
    const found = drawn.filter((s) => s.check?.sizes[0].foundLength > 0);
    const wrong = order.reduce((n, s) => n + (s.check?.wrong ?? 0), 0);
    const heading = order[0].own ? (fresh.length ? T().ownNew : T().status[order[0].status]) : fresh.length ? T().first(name(fresh[0])) : again.length ? T().firstRetake : T().nothing;
    box.className = `verdict ${fresh.length ? 'new' : again.length ? 'retake' : 'none'}`;
    box.replaceChildren(...[
      el('h2', {}, heading),
      el('ol', {},
        fresh.map((s) => el('li', { className: 'new' }, T().lineNew(name(s), s.cracks.length, long(total(s)), wide(widest(s))))),
        again.map((s) => el('li', { className: 'retake' }, T().lineRetake(name(s))))),
      none.length ? el('p', {}, T().lineNone(none.map(name).join(', '))) : null,
      el('p', { className: 'decides' }, T().decides),
      el('p', { className: 'note' }, order[0].own ? T().tookOwn(last.seconds.toFixed(1)) : T().took(order.length, last.seconds.toFixed(1)), ' ',
        order[0].kind ? T().truth(drawn.length, found.length, wrong) : null),
      el('button', { type: 'button', className: 'plain', onclick: () => print() }, T().print),
    ].filter(Boolean));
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
    svg.innerHTML = marks ? s.cracks.map((c, i) => {
      const [x, y] = c.path[c.path.length >> 1];
      const right = x < w - 90;
      return `<path d="${outline(c.path)}"/><g transform="translate(${x + (right ? 44 : -44)} ${Math.max(30, y - 26)})"><circle r="21"/><text dy="9">${i + 1}</text></g>`;
    }).join('') : '';
    slide();

    $('look-title').textContent = name(s);
    const t = T();
    const facts = [el('p', { className: `status ${s.status}` }, t.status[s.status])];
    if (s.status === 'new') {
      facts.push(
        el('table', {},
          el('thead', {}, el('tr', {}, [t.crack, t.length, t.width].map((v) => el('th', { scope: 'col' }, v)))),
          el('tbody', {}, s.cracks.map((c, i) => el('tr', {}, el('td', {}, String(i + 1)), el('td', {}, long(c.length)), el('td', {}, `≈ ${wide(c.width)}`))))),
        el('p', {}, t.ignored));
    }
    if (s.status === 'none') facts.push(el('p', {}, t.noneText));
    if (s.status === 'retake') facts.push(el('p', {}, t.retakeText));
    if (s.status === 'failed') facts.push(el('p', {}, t.failedText));
    if (s.status === 'waiting') facts.push(el('p', {}, t.askRun));
    if (s.seen) facts.push(el('p', { className: 'note' }, t.seen(Math.round(s.seen * 100))));
    if (s.status === 'new') facts.push(el('button', { type: 'button', className: 'plain', onclick: () => { marks = !marks; look(); } }, marks ? t.hide : t.show));
    $('facts').replaceChildren(...facts);
  }

  function slide() {
    $('stage').style.setProperty('--at', `${$('slide').value}%`);
  }

  function report() {
    const t = T();
    const last = runs[group(open)];
    if (!last) return $('report').replaceChildren();
    const order = ranked(last.list);
    const picture = (s) => {
      const c = el('canvas', { width: s.after.width, height: s.after.height });
      const g = c.getContext('2d');
      g.drawImage(s.after, 0, 0);
      g.strokeStyle = 'rgba(214, 48, 12, .55)';
      g.lineWidth = 16;
      g.lineCap = g.lineJoin = 'round';
      for (const crack of s.cracks) g.stroke(new Path2D(outline(crack.path)));
      return el('figure', {}, c, el('figcaption', {}, `${name(s)}: ${t.status[s.status]}`));
    };
    $('report').replaceChildren(
      el('h1', {}, t.reportTitle),
      el('p', {}, t.reportMade(when(last.at)), order[0].kind ? ` ${t.drill}` : ''),
      el('table', {},
        el('thead', {}, el('tr', {}, t.reportHead.map((v) => el('th', { scope: 'col' }, v)))),
        el('tbody', {}, order.map((s, i) => el('tr', {},
          [i + 1, `${name(s)}${s.metres ? `, ${t.metres(s.metres)}` : ''}`, t.status[s.status],
            s.cracks.length ? long(total(s)) : '', s.cracks.length ? `≈ ${wide(widest(s))}` : '', s.seen ? `${Math.round(s.seen * 100)}%` : '']
            .map((v) => el('td', {}, String(v))))))),
      el('div', { className: 'pictures' }, order.filter((s) => s.status === 'new').slice(0, 4).map(picture)),
      el('div', { className: 'sign' }, t.reportSign.map((v) => el('p', {}, v))),
      el('p', { className: 'small' }, `${t.reportNote} ${t.decides}`),
    );
  }

  function show() {
    const t = T();
    document.documentElement.lang = lang;
    document.title = t.title;
    for (const e of document.querySelectorAll('[data-t]')) e.textContent = t[e.dataset.t];
    $('lang').textContent = t.other_lang;
    $('camera-switch').textContent = stream ? t.cameraOff : t.cameraOn;
    $('camera-switch').setAttribute('aria-expanded', String(Boolean(stream)));
    $('lens').setAttribute('aria-label', t.lens);
    $('slide').setAttribute('aria-label', t.slide);
    $('go').disabled = !stations.some((s) => s.kind && s.status === 'waiting') || stations.some((s) => s.status === 'drawing' || s.status === 'busy');
    $('other').disabled = stations.some((s) => s.status === 'drawing' || s.status === 'busy');
    $('proof').replaceChildren(
      el('table', {}, el('tbody', {}, t.proof.map(([what, result]) => el('tr', {}, el('th', { scope: 'row' }, what), el('td', {}, result))))),
      el('p', {}, t.proofNote));
    plan();
    list();
    verdict();
    look();
    report();
  }

  // ---------- your own photos ----------

  const picked = {};

  /** Pixels of a file, canvas or video, at the size the detector was measured at. */
  async function read(source) {
    const bitmap = await createImageBitmap(source);
    const scale = Math.min(1, WIDTH / Math.max(bitmap.width, bitmap.height));
    const c = el('canvas', { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(bitmap, 0, 0, c.width, c.height);
    return { canvas: c, w: c.width, h: c.height, rgba: g.getImageData(0, 0, c.width, c.height).data };
  }

  function pick(which, photo) {
    picked[which] = photo;
    const box = $('own')[which].parentElement;
    copyTo(box.querySelector('canvas'), photo?.canvas);
    box.classList.toggle('chosen', Boolean(photo));
  }
  const complain = (key) => { $('own-error').textContent = key ? T()[key] : ''; };

  for (const input of document.querySelectorAll('.file input')) {
    input.addEventListener('change', async () => {
      complain();
      try {
        pick(input.name, input.files[0] ? await read(input.files[0]) : null);
      } catch {
        pick(input.name, null);
        complain('ownBad');
      }
      input.value = ''; // so the same file can be chosen again
    });
  }

  async function compareOwn() {
    const { before, after } = picked;
    complain(before && after ? null : 'ownMissing');
    if (!before || !after || stations.some((s) => s.own && s.status === 'busy')) return;
    for (const s of stations.filter((s) => s.own)) s.worker.terminate();
    const s = station({ own: true, before: before.canvas, after: after.canvas, mmPerPixel: (Number($('own').metres.value) * 1000) / after.w });
    stations = [...stations.filter((s) => !s.own), s];
    choose(s);
    const plainPhoto = ({ w, h, rgba }) => ({ w, h, rgba });
    s.worker.postMessage({ load: { before: plainPhoto(before), after: plainPhoto(after) } });
    $('stage').scrollIntoView({ block: 'center' });
    await run([s]);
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
      complain('cameraFailed');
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
    return read(c);
  }

  $('camera-switch').addEventListener('click', () => (stream ? (closeCamera(), show()) : camera()));
  $('lens').addEventListener('change', (event) => camera(event.target.value));
  for (const button of document.querySelectorAll('[data-shot]')) {
    button.addEventListener('click', async () => {
      const which = button.dataset.shot;
      if (which === 'before') pick('after', null);
      pick(which, await shoot());
      complain();
      if (which === 'after') await compareOwn();
    });
  }

  $('go').addEventListener('click', () => run(stations.filter((s) => s.kind)));
  $('other').addEventListener('click', () => newExample(1 + ((Math.random() * 90000) | 0)));
  $('lang').addEventListener('click', () => { lang = lang === 'mn' ? 'en' : 'mn'; show(); });
  $('slide').addEventListener('input', slide);
  addEventListener('resize', plan);

  newExample(Number(query.get('seed')) || 91);
})();
