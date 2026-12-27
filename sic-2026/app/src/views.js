// Pages. The maker's pages are in Mongolian; the tag page is in the buyer's language.
import { tamgaFor, tamgaLabel, tamgaSvg } from '../public/tamga.js';
import { CITIES, CRAFTS, LANGS, MATERIALS, PHRASES, PLACES, STORY_LANGS } from './catalog.js';
import { html, raw } from './html.js';
import { LANG_NAMES, formatDate, latin } from './i18n.js';

const HEARTH = 'tulga-gal-suuri-o'; // our own sign: a hearth with fire
const seal = (id, className = 'tamga') => raw(tamgaSvg(id, className));
const grouped = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const money = (n) => `${grouped(n)}₮`;
const today = (iso) => formatDate(iso, 'mn');

const layout = ({ title, lang = 'mn', className = '', script, index = false }, ...body) => html`<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
${!index && html`<meta name="robots" content="noindex">`}
<meta name="theme-color" content="#0f62a8">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/style.css">
${script && html`<script type="module" src="/${script}"></script>`}
</head>
<body class="${className}">
${body}
</body>
</html>`;

const options = (table, chosen) => html`
  <option value="">Сонгох</option>
  ${Object.entries(table).map(([code, names]) => html`<option value="${code}" ${code === chosen && raw('selected')}>${names.mn}</option>`)}`;

const makerBar = (maker) => html`
<header class="bar">
  <a class="bar-home" href="/m/${maker.key}">${seal(maker.tamga)}<span>${maker.name}</span></a>
</header>`;

const PLAY_ICONS = raw(
  '<svg class="i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>' +
    '<svg class="i-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4.2v14H6zM13.8 5H18v14h-4.2z"/></svg>'
);

// ---------- front page ----------

export function landing({ featured, qr }) {
  const link = featured && `/t/${featured.code}`;
  return layout(
    { title: 'Тамга · Бүтээл бүрд урчийнх нь дуу хоолой', className: 'landing', script: 'maker.js', index: true },
    html`
<main>
<section class="hero">
  <div class="hero-text">
    <p class="wordmark">Тамга</p>
    <h1>Бүтээл бүрд урчийнх нь дуу хоолой</h1>
    <p class="lead">Урч түүхээ өөрийн хоолойгоор ярина. Худалдан авагч шошгыг утсаараа уншуулаад сонсож, эх хэлээрээ уншиж, дахин захиалгаа шууд урчид өгнө.</p>
    <form class="try" action="/new" method="get">
      <label for="name">Нэрээ бичээд тамгаа хараарай</label>
      <div class="try-row">
        <span class="try-seal" data-tamga-seal>${seal(featured?.tamga ?? HEARTH)}</span>
        <input id="name" name="name" maxlength="60" autocomplete="off" data-tamga-name>
        <button>Тамгаа авах</button>
      </div>
    </form>
  </div>
  <div class="hang">
    <div class="paper" data-tag>
      <span class="hole" aria-hidden="true"></span>
      <div class="paper-seal" data-tamga-seal>${seal(featured?.tamga ?? HEARTH)}</div>
      <p class="paper-name" data-tamga-owner>${featured?.maker ?? 'Таны нэр'}</p>
      <p class="paper-label" data-tamga-label>${tamgaLabel(featured?.tamga ?? HEARTH)}</p>
      ${featured && html`
      <a class="paper-qr" href="${link}" aria-label="Жишээ хуудсыг нээх">${raw(qr)}</a>
      <p class="paper-hint">Утсаараа уншуулаад үзээрэй</p>`}
    </div>
  </div>
</section>

<section class="steps">
  <h2>Урчаас худалдан авагч хүртэл</h2>
  <ol>
    <li><h3>Урч ярина</h3><p>Утсаараа нэг минут хүртэл бичнэ. Хэнээс сурснаа, яаж хийснээ өөрийнхөөрөө.</p></li>
    <li><h3>Шошгоо уяна</h3><p>Бүтээл бүр өөрийн QR, нууц кодтой шошготой. A4 цаасан дээр хэвлэнэ.</p></li>
    <li><h3>Худалдан авагч сонсоно</h3><p>Апп суулгахгүй. Англи, солонгос, япон, хятад, орос орчуулга нь хоолойтой нь хамт гарна.</p></li>
    <li><h3>Захиалга буцаж ирнэ</h3><p>«Дахин захиалах» хүсэлт дэлгүүрт биш, урчид шууд очно.</p></li>
  </ol>
</section>

<section class="copy">
  <h2>Хуулбар шошго өөрөө илэрнэ</h2>
  <p>Шошгоны дотор талын кодоор бүтээлийг нэг л удаа бүртгэнэ. «Шинэ» гэж зарж байгаа бараа аль хэдийн өөр хотод бүртгэлтэй байвал худалдан авагч тэр дор нь харж, урчид мэдэгдэнэ.</p>
</section>
</main>
<footer class="foot">
  ${featured && html`<p><a href="${link}">Худалдан авагчийн хардаг хуудсыг үзэх</a></p>`}
  <p>Туршилтын хувилбар, 2026 · <a href="/privacy">Хувийн мэдээлэл</a></p>
</footer>`
  );
}

// ---------- consent ----------

// What the Law on Protection of Personal Information (art. 8.2, 14) says a person must
// be told before agreeing. Change the version whenever the wording changes.
export const CONSENT_VERSION = '2026-12-25';
const consentTerms = (team) => html`
<dl class="terms">
  <div><dt>Ямар мэдээлэл</dt><dd>Нэр, аймаг, сум, урлал, дуу бичлэг, зураг, бүтээлийн түүх, утас.</dd></div>
  <div><dt>Юунд хэрэглэх</dt><dd>Бүтээлийг тань худалдан авагчид танилцуулах, захиалга дамжуулахад. Дуу хоолойгоор тань хүн таних, хоолойг тань дуурайлгахад хэрэглэхгүй.</dd></div>
  <div><dt>Нийтэд ил болох</dt><dd>Утаснаас бусад нь бүгд. Шошгыг уншуулсан хэн ч харж, сонсоно.</dd></div>
  <div><dt>Хэнд дамжих</dt><dd>Гадаад дахь Cloudflare серверт хадгална. Түүхийн бичвэрийг орчуулахад Anthropic-ийн AI хэрэглэж болно, дууг тань илгээхгүй.</dd></div>
  <div><dt>Хугацаа</dt><dd>3 жил, эсвэл таныг устгах хүртэл.</dd></div>
  <div><dt>Хэрхэн цуцлах</dt><dd>Хуудасныхаа доод талын «Бүртгэлээ устгах», эсвэл доорх утсаар хэлнэ. Тэр дороо устана.</dd></div>
  <div><dt>Хариуцах баг</dt><dd>${team || html`<strong class="error">Багийн нэр, утас тохируулаагүй байна</strong>`}</dd></div>
</dl>`;

export const privacy = ({ team }) =>
  layout(
    { title: 'Хувийн мэдээлэл · Privacy', className: 'maker' },
    html`
<main class="sheet">
  <h1>Хувийн мэдээлэл</h1>
  <h2>Урчдын мэдээлэл</h2>
  ${consentTerms(team)}
  <section lang="en">
    <h2>If you bought a piece</h2>
    <p>The first name, city, message and contact you type are used only to tell the maker about you and to pass on your order. The city is shown to anyone who scans the tag. Your name, message and contact are shown only to the maker. We count scans and plays once per phone, without names, and we use no advertising or tracking.</p>
    <p>Data is stored on Cloudflare servers outside Mongolia for up to 3 years. To have yours deleted, contact the team above.</p>
  </section>
</main>`
  );

// ---------- maker: joining ----------

export function newMaker({ name, team }) {
  const id = name ? tamgaFor(name) : HEARTH;
  return layout(
    { title: 'Тамгаа авах', className: 'maker', script: 'maker.js' },
    html`
<main class="sheet">
  <h1>Тамгаа авах</h1>
  <div class="live-seal">
    <div data-tamga-seal>${seal(id)}</div>
    <p data-tamga-label>${tamgaLabel(id)}</p>
  </div>
  <form method="post" action="/new" data-form>
    <label>Нэр
      <small>Худалдан авагчид ингэж харагдана</small>
      <input name="name" value="${name}" maxlength="60" required autocomplete="name" data-tamga-name></label>
    <label>Аймаг, хот
      <select name="place" required>${options(PLACES)}</select></label>
    <label>Сум, дүүрэг <small>Заавал биш</small>
      <input name="soum" maxlength="60"></label>
    <label>Урлал
      <select name="craft" required>${options(CRAFTS)}</select></label>
    <label>Хэдэн оноос урлаж байна вэ? <small>Заавал биш</small>
      <input name="since" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" placeholder="1998"></label>
    <label>Утас
      <small>Нийтэд харагдахгүй. Захиалга ирэхэд танд хэлэхэд л хэрэглэнэ</small>
      <input name="contact" type="tel" maxlength="120" required autocomplete="tel"></label>
    <fieldset>
      <legend>Зөвшөөрөл</legend>
      ${consentTerms(team)}
      <label class="check"><input type="checkbox" name="consent" value="yes" required>
        <span>Дээрхийг уншиж, мэдээллээ ингэж ашиглуулахыг зөвшөөрч байна.</span></label>
    </fieldset>
    <p class="error" role="alert" data-error hidden></p>
    <button class="big">Тамгаа авах</button>
  </form>
</main>`
  );
}

// ---------- maker: own page ----------

const NOTE_TITLES = { order: 'Захиалга', thanks: 'Үг', alert: 'Анхааруулга' };

const note = (n) => html`
<li class="note note-${n.kind}">
  <p class="note-top"><strong>${NOTE_TITLES[n.kind]}</strong> · ${n.title} · ${today(n.created_at)}</p>
  <p class="note-body">${n.body}</p>
  ${(n.name || n.contact) && html`<p class="note-from">${[n.name, n.contact].filter(Boolean).join(' · ')}</p>`}
</li>`;

export function dashboard({ maker, items, homes, notes, welcome, link }) {
  const sum = (key) => items.reduce((total, item) => total + item[key], 0);
  const orders = notes.filter((n) => n.kind === 'order').length;
  return layout(
    { title: `${maker.name} · Тамга`, className: 'maker', script: 'maker.js' },
    html`
<main class="sheet">
  <section class="own-seal">
    ${seal(maker.tamga)}
    <div>
      <h1>${maker.name}</h1>
      <p>${tamgaLabel(maker.tamga)}</p>
      <p class="mute">${[PLACES[maker.place].mn, maker.soum, CRAFTS[maker.craft].mn].filter(Boolean).join(' · ')}</p>
    </div>
  </section>

  ${welcome && html`
  <section class="notice">
    <h2>Энэ холбоосыг хадгалаарай</h2>
    <p>Нууц үг байхгүй. Энэ хуудсанд зөвхөн энэ холбоосоор орно, тиймээс өөр хүнд бүү өгөөрэй.</p>
    <p class="link-box"><input value="${link}" readonly aria-label="Таны хувийн холбоос" data-copy-source><button type="button" data-copy>Хуулах</button></p>
    ${welcome === 'mark' && html`<p>Ижил тамга өмнө нь бүртгэгдсэн тул таныхыг ялгах тэмдэгтэй болголоо.</p>`}
  </section>`}

  ${items.length > 0 && html`
  <dl class="counts">
    <div><dt>Уншуулсан</dt><dd>${sum('scans')}</dd></div>
    <div><dt>Сонссон</dt><dd>${sum('plays')}</dd></div>
    <div><dt>Эзэнтэй</dt><dd>${homes.length}</dd></div>
    <div><dt>Захиалга</dt><dd>${orders}</dd></div>
  </dl>`}

  ${notes.length > 0 && html`<section><h2>Танд ирсэн</h2><ul class="notes">${notes.map(note)}</ul></section>`}

  <section>
    <h2>Бүтээлүүд</h2>
    ${items.length === 0 && html`<p>Одоогоор бүтээл алга. Эхнийхээ түүхийг ярьж өгөөрэй.</p>`}
    <ul class="items">${items.map((item) => html`
      <li><a href="/m/${maker.key}/i/${item.id}">
        ${item.photo_id ? html`<img src="/f/${item.photo_id}" alt="" loading="lazy">` : html`<span class="no-photo">${seal(maker.tamga)}</span>`}
        <span><strong>${item.title}</strong>
        <span class="mute">${item.tags} шошго · ${item.scans} уншуулсан${item.audio_id ? '' : ' · дуугүй'}</span></span>
      </a></li>`)}
    </ul>
    <a class="button big" href="/m/${maker.key}/item">Бүтээл нэмэх</a>
  </section>

  ${homes.length > 0 && html`
  <section>
    <h2>Бүтээлүүд тань хаана байна</h2>
    <ul class="homes">${homes.map((h) => html`
      <li><strong>${h.owner_city}</strong><span>${h.title}, ${h.owner_name}</span>
      <span class="mute">${[h.owner_km && `${grouped(h.owner_km)} км`, today(h.claimed_at)].filter(Boolean).join(' · ')}</span></li>`)}
    </ul>
  </section>`}

  <details class="danger">
    <summary>Бүртгэлээ устгах</summary>
    <form method="post" action="/m/${maker.key}/delete">
      <p>Бүх бүтээл, дуу, зураг, захиалга устана. Хэвлэсэн шошгонууд ажиллахаа болино. Буцаах боломжгүй.</p>
      <label>Баталгаажуулахын тулд «${maker.name}» гэж бичнэ үү <input name="confirm" autocomplete="off" required></label>
      <button class="danger-button">Бүгдийг устгах</button>
    </form>
  </details>
</main>`
  );
}

// ---------- maker: adding and editing a piece ----------

export function itemForm({ maker, item }) {
  const heading = item ? 'Бүтээлээ засах' : 'Бүтээл нэмэх';
  const path = item ? `i/${item.id}/edit` : 'item';
  return layout(
    { title: heading, className: 'maker', script: 'maker.js' },
    makerBar(maker),
    html`
<main class="sheet">
  <h1>${heading}</h1>
  ${item && html`<p>Хэвлэсэн шошгонууд тань хэвээр ажиллана.</p>`}
  <form method="post" action="/m/${maker.key}/${path}" enctype="multipart/form-data" data-form>
    <fieldset class="recorder">
      <legend>Дуу хоолой</legend>
      ${item?.audio_id && html`<audio controls preload="metadata" src="/f/${item.audio_id}"></audio><p>Шинээр бичвэл энэ бичлэгийг солино.</p>`}
      <p>Нэг минут хүртэл, найздаа ярьж байгаа юм шиг. Эдгээрийг хэлж болно:</p>
      <ul class="prompts">
        <li>Би хэн бэ, хаана амьдардаг вэ</li>
        <li>Энэ урлалыг хэнээс сурсан бэ</li>
        <li>Үүнийг юугаар, яаж, хэдэн өдөр хийсэн бэ</li>
        <li>Авсан хүндээ юу хэлмээр байна вэ</li>
      </ul>
      <div class="rec" data-recorder hidden>
        <button type="button" class="rec-button" data-rec aria-describedby="rec-time"><span data-rec-label>Бичиж эхлэх</span></button>
        <span id="rec-time" class="rec-time" data-rec-time>0:00 / 1:00</span>
        <audio controls data-rec-audio hidden></audio>
        <p class="error" role="alert" data-rec-error hidden></p>
      </div>
      <label>Эсвэл бэлэн дууны файл <input type="file" name="audio" accept="audio/*" data-audio-file></label>
    </fieldset>

    <label>Зураг <small>Өдрийн гэрэлд, ойроос</small>
      <input type="file" name="photo" accept="image/*" data-photo></label>
    <img class="photo-preview" alt="Сонгосон зураг" ${item?.photo_id ? html`src="/f/${item.photo_id}"` : raw('hidden')} data-photo-preview>

    <label>Бүтээлийн нэр <input name="title" maxlength="80" value="${item?.title}" required></label>
    <label>Түүх
      <small>Бичлэгт ярьсныг тань бичвэрээр. Орчуулга үүнээс гарна</small>
      <textarea name="story" rows="7" maxlength="1200" required>${item?.story}</textarea></label>
    <label>Материал <select name="material" required>${options(MATERIALS, item?.material)}</select></label>
    <div class="pair">
      <label>Хэдэн цаг хийсэн <small>Заавал биш</small><input name="hours" inputmode="decimal" maxlength="6" value="${item?.hours}"></label>
      <label>Үнэ, төгрөг <small>Заавал биш</small><input name="price" inputmode="numeric" maxlength="14" value="${item?.price}"></label>
    </div>
    ${!item && html`
    <label>Ийм бүтээл хэдэн ширхэг байна вэ? <small>Ширхэг бүрд тусдаа шошго гарна</small>
      <input name="count" inputmode="numeric" value="1" maxlength="2" required></label>`}
    <p class="error" role="alert" data-error hidden></p>
    <button class="big">Хадгалах</button>
  </form>
</main>`
  );
}

// ---------- maker: one piece ----------

const translation = (lang, text) => html`
<details class="translation">
  <summary>${LANG_NAMES[lang]} <span class="state">${text ? (text.source === 'human' ? 'Хүн шалгасан' : 'Хүн шалгаагүй') : 'Хоосон'}</span></summary>
  <label>Нэр <input name="title_${lang}" lang="${lang}" maxlength="200" value="${text?.title}"></label>
  <label>Түүх <textarea name="story_${lang}" lang="${lang}" rows="6" maxlength="4000">${text?.story}</textarea></label>
  <label class="check"><input type="checkbox" name="checked_${lang}" value="yes" ${text?.source === 'human' && raw('checked')}>
    <span>Энэ хэлийг мэддэг хүн шалгасан</span></label>
</details>`;

export function item({ maker, item, tags, texts, canTranslate, saved }) {
  const base = `/m/${maker.key}/i/${item.id}`;
  const free = tags.filter((t) => !t.claimed_at).length;
  return layout(
    { title: item.title, className: 'maker', script: 'maker.js' },
    makerBar(maker),
    html`
<main class="sheet">
  <h1>${item.title}</h1>
  ${saved === 'item' && html`<p class="ok" role="status">Хадгаллаа. Түүхээ өөрчилсөн бол орчуулгаа бас шинэчлээрэй.</p>`}
  ${item.photo_id && html`<img class="item-photo" src="/f/${item.photo_id}" alt="${item.title}">`}
  ${item.audio_id
    ? html`<audio controls preload="metadata" src="/f/${item.audio_id}"></audio>`
    : html`<p class="mute">Энэ бүтээлд дуу бичээгүй байна.</p>`}
  <p class="story">${item.story}</p>
  <div class="actions">
    ${free > 0 && html`<a class="button" href="${base}/print">Шошго хэвлэх (${free})</a>`}
    ${tags[0] && html`<a class="button quiet" href="/t/${tags[0].code}?lang=en&amp;preview=1">Худалдан авагчийн хуудас</a>`}
    <a class="button quiet" href="${base}/edit">${item.audio_id ? 'Засах' : 'Дуу бичих, засах'}</a>
  </div>

  <section id="texts">
    <h2>Орчуулга</h2>
    ${saved === 'texts' && html`<p class="ok" role="status">Орчуулгыг хадгаллаа.</p>`}
    ${saved === 'translated' && html`<p class="ok" role="status">Автоматаар орчууллаа. Хэл мэддэг хүнээр шалгуулаарай.</p>`}
    ${canTranslate && html`<form method="post" action="${base}/translate"><button class="quiet">Таван хэл рүү автоматаар орчуулах</button></form>`}
    <form method="post" action="${base}/texts">
      ${STORY_LANGS.map((lang) => translation(lang, texts[lang]))}
      <button>Орчуулгыг хадгалах</button>
    </form>
  </section>

  <section id="tags">
    <h2>Шошгонууд</h2>
    <ul class="tag-list">${tags.map((t) => html`
      <li>
        <p><a href="/t/${t.code}?preview=1"><code>${t.code}</code></a> <span class="mute">код ${t.pin} · ${t.scans} уншуулсан · ${t.plays} сонссон</span></p>
        ${t.claimed_at && html`<p>${t.owner_city}, ${t.owner_name}, ${today(t.claimed_at)}</p>`}
        ${(t.claimed_at || t.pin_fails > 0) && html`<form method="post" action="${base}/reset/${t.code}"><button class="link">Бүртгэлийг цуцлах</button></form>`}
      </li>`)}
    </ul>
    <form class="inline" method="post" action="${base}/tags">
      <label>Нэмж хэвлэх тоо <input name="count" inputmode="numeric" value="6" maxlength="2" required></label>
      <button class="quiet">Шошго нэмэх</button>
    </form>
  </section>

  <details class="danger">
    <summary>Энэ бүтээлийг устгах</summary>
    <form method="post" action="${base}/delete">
      <p>Дуу, зураг, орчуулга, ирсэн захиалга хамт устана. Хэвлэсэн шошго нь ажиллахаа болино.</p>
      <button class="danger-button">Устгах</button>
    </form>
  </details>
</main>`
  );
}

// ---------- print sheet ----------
// One side of A4, six tags. Each tag is 60 x 135 mm: 85 mm that stays visible, then
// 50 mm that folds shut over the secret code. The outside of the closed flap is
// blank paper, where the maker signs by hand.

export function print({ maker, item, englishTitle, tags, isLocal, host }) {
  const sheets = [];
  for (let i = 0; i < tags.length; i += 6) sheets.push(tags.slice(i, i + 6));
  return layout(
    { title: `Шошго: ${item.title}`, className: 'printing', script: 'maker.js' },
    html`
<div class="print-help">
  <p><a href="/m/${maker.key}/i/${item.id}">${item.title}</a></p>
  <h1>Шошго хэвлэх</h1>
  ${isLocal && html`<p class="warn">QR код одоо «${host}» хаяг руу заана. Энэ хаяг зөвхөн энэ компьютерт нээгдэх тул зах зээлд гаргах шошгыг апп интернэтэд байрласны дараа хэвлээрэй.</p>`}
  <ol>
    <li>A4, 200 граммаас зузаан цаас, 100% хэмжээгээр хэвлэнэ.</li>
    <li>Гадна шугамаар хайчилж, дээд дугуйг цоолно.</li>
    <li>Доод хэсгийг тасархай зураасаар дотогш нугалж, кодыг халхална.</li>
    <li>Хаагдсан цагаан тал дээр урч гарын үсгээ зурж, ирмэгийг нь наана.</li>
  </ol>
  <button type="button" data-print>Хэвлэх</button>
</div>
${sheets.map((sheet) => html`
<div class="a4">${sheet.map((t) => html`
  <article class="ticket">
    <div class="ticket-front">
      <span class="punch"></span>
      ${seal(maker.tamga)}
      <p class="ticket-title">${item.title}</p>
      <p class="ticket-by">${maker.name}, ${PLACES[maker.place].mn}</p>
      <p class="ticket-maker" lang="en">${[englishTitle, latin(maker.name), PLACES[maker.place].en].filter(Boolean).join(' · ')}</p>
      <div class="ticket-qr">${raw(t.qr)}</div>
      <p class="ticket-scan" lang="en">Scan to hear the maker</p>
      <p class="ticket-langs"><span lang="ko">만든 이의 목소리</span> · <span lang="ja">作り手の声</span><br><span lang="zh">听手艺人讲述</span> · <span lang="ru">Голос мастера</span></p>
    </div>
    <div class="ticket-hidden">
      <p lang="en">Yours now? Register it with this code.</p>
      <p lang="ko">이제 당신의 것이라면 이 코드로 등록하세요.</p>
      <p lang="ja">この番号で登録してください。</p>
      <p lang="zh">请用此代码登记。</p>
      <p lang="ru">Зарегистрируйте вещь этим кодом.</p>
    </div>
    <div class="ticket-flap">
      <p class="ticket-pin">${t.pin}</p>
      <p class="ticket-code">${t.code}</p>
    </div>
  </article>`)}
</div>`)}
${tags.length === 0 && html`<p class="print-help">Хэвлэх шошго алга. Бүх шошго эзэнтэй болсон байна.</p>`}`
  );
}

// ---------- the buyer's page ----------

const languageNav = (lang, path) => html`
<nav class="langs" aria-label="Language">${LANGS.map((code) =>
  code === lang
    ? html`<span lang="${code}" aria-current="true">${LANG_NAMES[code]}</span>`
    : html`<a href="${path}lang=${code}" lang="${code}" hreflang="${code}">${LANG_NAMES[code]}</a>`
)}</nav>`;

export function tag({ lang, t, tag, translated, error, doneWith, preview, locked }) {
  const title = translated?.title ?? tag.title;
  const story = translated?.story ?? tag.story;
  const textLang = translated ? lang : 'mn';
  const storyNote = lang !== 'mn' && t(translated ? (translated.source === 'ai' ? 'by_ai' : 'by_human') : 'untranslated');
  const place = PLACES[tag.place];
  const maker = tag.is_sample ? t('sample_maker') : ['mn', 'ru'].includes(lang) ? tag.maker : latin(tag.maker);
  const where = lang === 'mn' ? [place.mn, tag.soum].filter(Boolean).join(', ') : `${place.en}, Mongolia`;
  const action = (name) => `/t/${tag.code}/${name}?lang=${lang}`;
  const facts = [
    ['made_in', where],
    ['craft', CRAFTS[tag.craft][lang]],
    ['material', MATERIALS[tag.material][lang]],
    ['time', tag.hours && t('hours', { n: tag.hours })],
    ['since', tag.since_year],
    ['price', tag.price && money(tag.price)],
  ].filter(([, value]) => value);
  const done = { claim: 'done_claim', note: 'done_note' }[doneWith];

  return layout(
    { title: `${title} · ${maker}`, lang, className: 'buyer', script: 'item.js' },
    html`
<main data-code="${tag.code}" ${preview && raw('data-preview')}>
  ${languageNav(lang, `/t/${tag.code}?${preview ? 'preview=1&' : ''}`)}
  ${tag.is_sample ? html`<p class="sample">${t('sample')}</p>` : ''}
  <div class="photo${tag.photo_id ? '' : ' photo-none'}">
    ${tag.photo_id && html`<img src="/f/${tag.photo_id}" alt="${title}" lang="${textLang}">`}
    <div class="stamp">${seal(tag.tamga)}</div>
  </div>

  <div class="column">
  <h1 lang="${textLang}">${title}</h1>
  <p class="by">${maker} · ${where}</p>

  ${tag.audio_id
    ? html`
  <section class="voice" data-voice>
    <button type="button" class="play" aria-label="${t('play')}" data-play="${t('play')}" data-pause="${t('pause')}" hidden>${PLAY_ICONS}</button>
    <div class="voice-main">
      <p class="voice-title">${t('voice')}</p>
      <div class="wave" data-wave aria-hidden="true"></div>
      <p class="voice-sub"><span>${t('in_mongolian')}</span> <span data-time></span></p>
      <audio controls preload="metadata" src="/f/${tag.audio_id}"></audio>
    </div>
  </section>`
    : html`<p class="mute">${t('no_voice')}</p>`}

  <p class="story" lang="${textLang}">${story}</p>
  ${storyNote && html`<p class="fine">${storyNote}</p>`}

  <dl class="facts">${facts.map(([key, value]) => html`<div><dt>${t(key)}</dt><dd>${value}</dd></div>`)}</dl>

  <section class="home" id="home">
    ${doneWith === 'claim' && html`<p class="ok" role="status">${t(done)}</p>`}
    ${error && html`<p class="error" role="alert">${error}</p>`}
    ${tag.claimed_at
      ? html`
    <h2>${t('home_title')}</h2>
    <p class="route"><span>${where}</span><i aria-hidden="true"></i><span>${tag.owner_city}</span></p>
    <p>${t('home_body', { city: tag.owner_city, date: formatDate(tag.claimed_at, lang) })}
      ${tag.owner_km > 0 && html`<strong>${t('distance', { km: `≈ ${grouped(tag.owner_km)}` })}.</strong>`}</p>
    ${doneWith !== 'claim' && html`
    <div class="copied">
      <p>${t('copied')}</p>
      <form method="post" action="${action('note')}"><input type="hidden" name="kind" value="alert"><button class="quiet">${t('alert_button')}</button></form>
    </div>`}`
      : locked
        ? html`<h2>${t('claim_title')}</h2><p>${t('locked')}</p>`
        : html`
    <h2>${t('claim_title')}</h2>
    <p>${t('claim_body', { maker })}</p>
    <form method="post" action="${action('claim')}">
      <div class="pair">
        <label>${t('first_name')} <input name="name" maxlength="40" autocomplete="given-name" required></label>
        <label>${t('city')} <input name="city" maxlength="60" list="cities" autocomplete="address-level2" required></label>
      </div>
      <label>${t('pin')} <input class="pin" name="pin" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" required></label>
      <button class="big">${t('claim_button')}</button>
    </form>
    <datalist id="cities">${[...CITIES.keys()].map((name) => html`<option value="${name}">`)}</datalist>`}
  </section>

  <section class="say" id="say">
    ${doneWith === 'note' && html`<p class="ok" role="status">${t(done)}</p>`}
    <h2>${t('thanks_title')}</h2>
    <p>${t('thanks_body')}</p>
    <form method="post" action="${action('note')}">
      <input type="hidden" name="kind" value="thanks">
      <div class="phrases">${Object.entries(PHRASES).map(([code, names], i) => html`
        <label><input type="radio" name="phrase" value="${code}" ${i === 0 && raw('checked')}><span>${names[lang]}</span></label>`)}
      </div>
      <label>${t('own_words')} <textarea name="body" rows="2" maxlength="600"></textarea></label>
      <label>${t('first_name')} <input name="name" maxlength="40" autocomplete="given-name"></label>
      <button>${t('send')}</button>
    </form>
  </section>

  <section class="order" id="order">
    <h2>${t('order_title')}</h2>
    <p>${t('order_body')}</p>
    <form method="post" action="${action('note')}">
      <input type="hidden" name="kind" value="order">
      <label>${t('order_note')} <textarea name="body" rows="3" maxlength="600" required></textarea></label>
      <label>${t('first_name')} <input name="name" maxlength="40" autocomplete="given-name"></label>
      <label>${t('contact')} <small>${t('contact_private')}</small> <input name="contact" maxlength="120" required></label>
      <button class="big">${t('order_button')}</button>
    </form>
  </section>
  </div>
</main>
<footer class="foot"><p><a href="/" lang="mn">Тамга</a> · <a href="/privacy" lang="en">Privacy</a></p></footer>`
  );
}

export const unknownTag = ({ lang, t }) =>
  layout(
    { title: t('missing_title'), lang, className: 'buyer' },
    html`<main>${languageNav(lang, '?')}<div class="column"><h1>${t('missing_title')}</h1><p>${t('missing_body')}</p></div></main>`
  );

// ---------- team ----------

export const stats = (s) =>
  layout(
    { title: 'Туршилтын тоо', className: 'maker' },
    html`
<main class="sheet">
  <h1>Туршилтын тоо</h1>
  <p class="mute">${today(s.at)}. Жишээ өгөгдөл ороогүй.</p>
  <dl class="counts wide">
    ${[
      ['Урч', s.makers], ['Аймаг, хот', s.places], ['Бүтээл', s.items], ['Дуутай', s.voiced], ['Шошго', s.tags],
      ['Уншуулсан', s.scans], ['Сонссон', s.plays], ['Эзэнтэй', s.homes], ['Үг', s.thanks], ['Захиалга', s.orders],
    ].map(([name, n]) => html`<div><dt>${name}</dt><dd>${n}</dd></div>`)}
  </dl>
  <h2>Урчид дамжуулах захиалга</h2>
  ${s.latest.length === 0 && html`<p>Захиалга алга.</p>`}
  <ul class="notes">${s.latest.map((o) => html`
    <li class="note"><p class="note-top">${today(o.created_at)}</p><p>${o.title}: <strong>${o.maker}</strong>, ${o.contact}</p></li>`)}
  </ul>
</main>`
  );

export const problem = ({ message }) =>
  layout(
    { title: 'Тамга', className: 'maker' },
    html`<main class="sheet"><h1>Болсонгүй</h1><p>${message}</p><p><a href="/">Нүүр хуудас</a></p></main>`
  );
