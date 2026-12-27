// Maker's side: live tamga, voice recorder, photo resizing, and saving forms
// without losing a recording when the connection fails.
import { tamgaFor, tamgaLabel, tamgaSvg } from './tamga.js';

const $ = (selector) => document.querySelector(selector);

// ---------- the tamga follows the name while it is typed ----------

const nameInput = $('[data-tamga-name]');
if (nameInput) {
  const spots = { seals: document.querySelectorAll('[data-tamga-seal]'), label: $('[data-tamga-label]'), owner: $('[data-tamga-owner]') };
  const first = { seal: spots.seals[0].innerHTML, label: spots.label.textContent, owner: spots.owner?.textContent };
  const show = () => {
    const name = nameInput.value.trim();
    const id = name && tamgaFor(name);
    for (const spot of spots.seals) spot.innerHTML = id ? tamgaSvg(id) : first.seal;
    spots.label.textContent = id ? tamgaLabel(id) : first.label;
    if (spots.owner) spots.owner.textContent = name || first.owner;
    $('[data-tag]')?.classList.toggle('mine', Boolean(name));
  };
  nameInput.addEventListener('input', show);
  if (nameInput.value) show();
}

// ---------- small buttons ----------

$('[data-copy]')?.addEventListener('click', async (event) => {
  const source = $('[data-copy-source]');
  source.select();
  try {
    await navigator.clipboard.writeText(source.value);
    event.target.textContent = 'Хуулсан';
  } catch {
    // The link is selected, so it can still be copied by hand.
  }
});
$('[data-print]')?.addEventListener('click', () => window.print());

// ---------- voice ----------

const MAX_SECONDS = 60;
// AAC plays on every phone. Browsers that cannot record it give WebM, which older
// iPhones cannot play, so that is turned into WAV below.
const FORMATS = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
let recording = null;

const recorderBox = $('[data-recorder]');
if (recorderBox && window.MediaRecorder && navigator.mediaDevices?.getUserMedia) setUpRecorder(recorderBox);

function setUpRecorder(box) {
  const button = box.querySelector('[data-rec]');
  const label = box.querySelector('[data-rec-label]');
  const time = box.querySelector('[data-rec-time]');
  const player = box.querySelector('[data-rec-audio]');
  const error = box.querySelector('[data-rec-error]');
  const mimeType = FORMATS.find((type) => MediaRecorder.isTypeSupported(type));
  let recorder = null;
  box.hidden = false;

  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const fail = (message) => { error.textContent = message; error.hidden = false; };

  async function start() {
    error.hidden = true;
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      fail('Микрофон нээгдсэнгүй. Хөтчийн зөвшөөрлийг шалгаарай, эсвэл утасныхаа бичигчээр бичээд файлаар оруулаарай.');
      return;
    }
    const chunks = [];
    recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 96_000 });
    const began = performance.now();
    const timer = setInterval(() => {
      const seconds = (performance.now() - began) / 1000;
      time.textContent = `${clock(Math.min(seconds, MAX_SECONDS))} / ${clock(MAX_SECONDS)}`;
      if (seconds >= MAX_SECONDS && recorder?.state === 'recording') recorder.stop();
    }, 200);
    recorder.addEventListener('dataavailable', (event) => chunks.push(event.data));
    recorder.addEventListener('stop', async () => {
      clearInterval(timer);
      stream.getTracks().forEach((track) => track.stop());
      const type = recorder.mimeType;
      recorder = null;
      button.classList.remove('on');
      label.textContent = 'Дахин бичих';
      const raw = new Blob(chunks, { type });
      try {
        recording = type.startsWith('audio/mp4') ? raw : await toWav(raw);
      } catch {
        fail('Бичлэгийг боловсруулж чадсангүй. Дахин бичнэ үү.');
        return;
      }
      player.src = URL.createObjectURL(recording);
      player.hidden = false;
    });
    recorder.start();
    player.pause();
    player.hidden = true;
    button.classList.add('on');
    label.textContent = 'Дуусгах';
  }

  button.addEventListener('click', () => (recorder ? recorder.stop() : start()));
}

/** 16 kHz mono WAV: clear enough for speech, and a minute stays under 2 MB. */
async function toWav(blob, rate = 16_000) {
  const sound = await new OfflineAudioContext(1, 1, rate).decodeAudioData(await blob.arrayBuffer());
  const channels = Array.from({ length: sound.numberOfChannels }, (_, i) => sound.getChannelData(i));
  const length = Math.min(sound.length, MAX_SECONDS * rate);
  const view = new DataView(new ArrayBuffer(44 + length * 2));
  const ascii = (at, text) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  ascii(0, 'RIFF'); view.setUint32(4, 36 + length * 2, true); ascii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  ascii(36, 'data'); view.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) {
    const value = channels.reduce((sum, channel) => sum + channel[i], 0) / channels.length;
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, value)) * 32767, true);
  }
  return new Blob([view], { type: 'audio/wav' });
}

// ---------- photo ----------

const photoInput = $('[data-photo]');
photoInput?.addEventListener('change', () => {
  const preview = $('[data-photo-preview]');
  const [file] = photoInput.files;
  if (!file) return;
  preview.src = URL.createObjectURL(file);
  preview.hidden = false;
});

/** At most 1400 px, as JPEG. Drawing it again also drops the GPS position phones store in photos. */
async function shrink(file) {
  const image = new Image();
  image.src = URL.createObjectURL(file);
  await image.decode();
  const scale = Math.min(1, 1400 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(image.src);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
}

// ---------- saving ----------

const form = $('[data-form]');
form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = form.querySelector('button.big');
  const error = $('[data-error]');
  const label = button.textContent;
  error.hidden = true;
  button.disabled = true;
  button.textContent = 'Хадгалж байна';
  try {
    const data = new FormData(form);
    if (recording) data.set('audio', recording, 'voice');
    const [photo] = photoInput?.files ?? [];
    if (photo) {
      const small = await shrink(photo).catch(() => null);
      if (!small) throw new Error('Зургийг нээж чадсангүй. JPG эсвэл PNG зураг сонгоно уу.');
      data.set('photo', small, 'photo.jpg');
    }
    let response;
    try {
      response = await fetch(form.action, { method: 'POST', body: data, headers: { accept: 'application/json' } });
    } catch {
      throw new Error('Интернэт тасарсан байна. Бичсэн зүйл тань хэвээрээ, дахин дарна уу.');
    }
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    location.assign(result.location);
  } catch (problem) {
    error.textContent = problem.message;
    error.hidden = false;
    button.disabled = false;
    button.textContent = label;
  }
});
