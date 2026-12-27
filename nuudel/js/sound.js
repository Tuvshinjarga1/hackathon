// Sound made on the spot, so there is nothing to download: a plucked string that
// wanders over the five-note scale of the long song, wind, and hooves.
(function (root) {
  const SCALE = [0, 2, 4, 7, 9]; // do re mi sol la
  let ctx = null;
  let out, wind, windTone, noise;
  let on = true;
  let mood = { season: 'summer', weather: null };
  let step = 7;
  let timer = 0;

  function open() {
    if (ctx) return;
    const Audio = root.AudioContext || root.webkitAudioContext;
    if (!Audio) return;
    ctx = new Audio();
    out = ctx.createGain();
    out.gain.value = 0;
    out.connect(ctx.destination);

    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0, last = 0; i < data.length; i++) { last = last * 0.97 + (Math.random() * 2 - 1) * 0.03; data[i] = last * 6; }
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    windTone = ctx.createBiquadFilter();
    windTone.type = 'bandpass';
    windTone.frequency.value = 420;
    windTone.Q.value = 0.7;
    wind = ctx.createGain();
    wind.gain.value = 0;
    source.connect(windTone).connect(wind).connect(out);
    source.start();
  }

  function pluck(note, when, loud = 0.16, length = 2.2) {
    const f = 146.8 * 2 ** ((Math.floor(note / 5) * 12 + SCALE[((note % 5) + 5) % 5]) / 12);
    const gain = ctx.createGain();
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.setValueAtTime(f * 7, when);
    tone.frequency.exponentialRampToValueAtTime(f * 1.6, when + length * 0.5);
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(loud, when + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0006, when + length);
    for (const [type, detune] of [['triangle', 0], ['sawtooth', 5]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = f;
      o.detune.value = detune;
      g.gain.value = type === 'sawtooth' ? 0.16 : 0.9;
      o.connect(g).connect(tone);
      o.start(when);
      o.stop(when + length);
    }
    tone.connect(gain).connect(out);
  }

  /** A short phrase now and then, quieter and lower in winter. */
  function phrase() {
    clearTimeout(timer);
    if (!ctx || !on) return;
    const cold = mood.season === 'winter';
    let when = ctx.currentTime + 0.1;
    const n = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      step = Math.max(cold ? 0 : 3, Math.min(cold ? 8 : 12, step + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]));
      pluck(step, when, cold ? 0.15 : 0.2, 2.6);
      when += [0.36, 0.36, 0.72, 1.08][Math.floor(Math.random() * 4)];
    }
    timer = setTimeout(phrase, 7000 + Math.random() * 6000);
  }

  function settle() {
    if (!ctx) return;
    const now = ctx.currentTime;
    const level = { storm: 0.5, white: 0.42, cold: 0.3, black: 0.16 }[mood.weather] ?? (mood.season === 'winter' ? 0.1 : 0.05);
    wind.gain.setTargetAtTime(level, now, 0.8);
    windTone.frequency.setTargetAtTime(mood.weather === 'storm' ? 620 : 400, now, 1);
    out.gain.setTargetAtTime(on ? 0.6 : 0, now, 0.15);
  }

  root.Sound = {
    get on() { return on; },
    /** Browsers only allow sound after a tap, so call this from a click. */
    wake() { if (!on) return; open(); if (!ctx) return; ctx.resume?.(); settle(); clearTimeout(timer); timer = setTimeout(phrase, 400); },
    set(value) { on = value; if (on) this.wake(); else { clearTimeout(timer); settle(); } },
    mood(season, weather) { mood = { season, weather }; settle(); },
    hooves(seconds) {
      if (!ctx || !on) return;
      for (let t = 0.05, i = 0; t < seconds * 0.95; t += i % 3 === 2 ? 0.2 : 0.11, i++) {
        const when = ctx.currentTime + t;
        const s = ctx.createBufferSource();
        s.buffer = noise;
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 260 + (i % 2) * 90;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.5 * Math.sin((t / seconds) * Math.PI), when);
        g.gain.exponentialRampToValueAtTime(0.001, when + 0.07);
        s.connect(f).connect(g).connect(out);
        s.start(when, Math.random() * 2, 0.09);
      }
    },
    /** One short noise for one movement of the hand. A step gives it a note, higher as things go well. */
    hit(kind, step = null) {
      if (!ctx || !on) return;
      const now = ctx.currentTime;
      const [type, from, to, loud, length] = {
        snip: ['highpass', 3200, 5200, 0.5, 0.05], swish: ['bandpass', 900, 3000, 0.9, 0.14], comb: ['bandpass', 1500, 2400, 0.5, 0.07], chop: ['lowpass', 900, 160, 1.6, 0.13], step: ['lowpass', 420, 200, 0.7, 0.07],
        dig: ['bandpass', 500, 900, 0.8, 0.09], pour: ['bandpass', 700, 1300, 0.7, 0.4], thud: ['lowpass', 300, 90, 1.8, 0.2], pop: ['bandpass', 1200, 500, 0.6, 0.05],
      }[kind];
      const s = ctx.createBufferSource();
      s.buffer = noise;
      s.playbackRate.value = 2;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.setValueAtTime(from, now);
      f.frequency.exponentialRampToValueAtTime(to, now + length);
      const g = ctx.createGain();
      g.gain.setValueAtTime(loud, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + length);
      s.connect(f).connect(g).connect(out);
      s.start(now, Math.random() * 2, length + 0.02);
      if (step !== null) pluck(step, now, 0.2, 0.9);
    },
    play(kind) {
      if (!ctx || !on) return;
      const now = ctx.currentTime + 0.02;
      const notes = { pick: [[9, 0]], good: [[7, 0], [9, 0.12], [12, 0.24]], bad: [[4, 0], [1, 0.26]], learn: [[10, 0], [12, 0.1]], right: [[9, 0], [12, 0.09], [14, 0.18]], wrong: [[5, 0], [4, 0.16]], star: [[12, 0]], end: [[5, 0], [7, 0.2], [9, 0.4], [10, 0.6], [12, 0.9]] }[kind] || [];
      for (const [note, after] of notes) pluck(note, now + after, kind === 'pick' ? 0.14 : 0.22, 1.6);
    },
  };
})(typeof self !== 'undefined' ? self : this);
