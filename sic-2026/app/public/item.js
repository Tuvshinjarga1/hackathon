// Buyer's page: the voice player, and one count per phone for scans and plays.
const main = document.querySelector('main[data-code]');
const { code } = main.dataset;

function count(what) {
  if ('preview' in main.dataset) return;
  const key = `${what}:${code}`;
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
  } catch {
    // Private browsing without storage: count it anyway.
  }
  fetch(`/t/${code}/${what}`, { method: 'POST', keepalive: true }).catch(() => {});
}
count('scans');

const voice = document.querySelector('[data-voice]');
if (voice) player(voice);

function player(box) {
  const audio = box.querySelector('audio');
  const button = box.querySelector('.play');
  const wave = box.querySelector('[data-wave]');
  const time = box.querySelector('[data-time]');
  const bars = Array.from({ length: 46 }, () => wave.appendChild(document.createElement('i')));

  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const length = () => (Number.isFinite(audio.duration) ? audio.duration : 0);

  function show() {
    const part = length() ? audio.currentTime / length() : 0;
    bars.forEach((bar, i) => bar.classList.toggle('on', part > 0 && i / bars.length <= part));
    time.textContent = length() ? clock(audio.currentTime || length()) : '';
  }
  function state() {
    box.classList.toggle('playing', !audio.paused);
    button.setAttribute('aria-label', audio.paused ? button.dataset.play : button.dataset.pause);
  }

  button.addEventListener('click', () => (audio.paused ? audio.play() : audio.pause()));
  wave.addEventListener('click', (event) => {
    if (!length()) return;
    const area = wave.getBoundingClientRect();
    audio.currentTime = ((event.clientX - area.left) / area.width) * length();
    audio.play();
  });
  audio.addEventListener('play', () => { state(); count('plays'); });
  audio.addEventListener('pause', state);
  audio.addEventListener('ended', () => { audio.currentTime = 0; show(); });
  audio.addEventListener('timeupdate', show);
  audio.addEventListener('loadedmetadata', show);

  audio.controls = false;
  button.hidden = false;
  box.classList.add('ready');
  show();
  draw(audio.src, bars).catch(() => {}); // The bars stay flat if the file cannot be decoded here.
}

/** Sets the bar heights from the recording itself. */
async function draw(src, bars) {
  const data = await (await fetch(src)).arrayBuffer();
  const sound = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(data);
  const samples = sound.getChannelData(0);
  const size = Math.floor(samples.length / bars.length);
  const levels = bars.map((_, i) => {
    let sum = 0;
    for (let j = i * size; j < (i + 1) * size; j++) sum += samples[j] * samples[j];
    return Math.sqrt(sum / size);
  });
  const top = Math.max(...levels) || 1;
  bars.forEach((bar, i) => { bar.style.height = `${Math.max(8, (levels[i] / top) * 100)}%`; });
}
