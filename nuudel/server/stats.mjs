// The page that shows the counter. Only totals: there is nothing about any one person to show.
const DAY = 24 * 3600e3;
const MOST_DAYS = 30;
const sumOf = (list, get) => list.reduce((n, x) => n + get(x), 0);
const short = (day) => `${Number(day.slice(5, 7))}.${day.slice(8)}`;
/** The top of the scale: an even, round number, so that half of it is a whole number too. */
function roundTop(most) {
  for (let ten = 1; ; ten *= 10) for (const step of [2, 4, 6, 8, 10, 12, 14, 16]) if (step * ten >= most) return step * ten;
}

/** Turns the rows of the table into what the page shows. */
export function summarize(rows, today) {
  const total = (test) => sumOf(rows.filter((r) => test(r.event)), (r) => r.n);
  const ended = (which) => ({ all: total((e) => e.startsWith(which)), kept: total((e) => e === `${which}-master` || e === `${which}-middle`) });
  const days = [];
  if (rows.length) {
    const first = rows.reduce((day, r) => (r.day < day ? r.day : day), today);
    const from = Math.max(Date.parse(first), Date.parse(today) - (MOST_DAYS - 1) * DAY);
    for (let time = from; time <= Date.parse(today); time += DAY) {
      const day = new Date(time).toISOString().slice(0, 10);
      const of = (test) => sumOf(rows.filter((r) => r.day === day && test(r.event)), (r) => r.n);
      days.push({ day, players: of((e) => e === 'new' || e === 'back'), started: of((e) => e === 'start'), ended: of((e) => /^(first|later)-/.test(e)) });
    }
  }
  const [first, later] = [ended('first'), ended('later')];
  return { people: total((e) => e === 'new'), back: total((e) => e === 'back'), started: total((e) => e === 'start'), ended: first.all + later.all, first, later, days };
}

function chart(days) {
  if (days.length < 2) return ''; // one bar says no more than the big number above
  const most = Math.max(...days.map((d) => d.players));
  const top = roundTop(most);
  const last = days.length - 1;
  const highest = days.findIndex((d) => d.players === most);
  const named = new Set([0, last, ...(last >= 8 ? [Math.round(last / 2)] : [])]);
  return `<figure>
    <figcaption>Өдөрт тоглосон хүн</figcaption>
    <div class="plot">
      <p class="scale" aria-hidden="true"><span>${top}</span><span>${top / 2}</span><span>0</span></p>
      <ol class="days">${days.map((d, i) => `<li tabindex="0" class="${i < days.length / 3 ? 'left' : i >= (days.length * 2) / 3 ? 'right' : 'middle'}">
        <span class="room"><i style="height:${(d.players / top) * 100}%">${d.players && (i === highest || i === last) ? `<b aria-hidden="true">${d.players}</b>` : ''}</i></span>
        <span class="name" aria-hidden="true">${named.has(i) ? short(d.day) : ''}</span>
        <span class="tip"><b>${d.players}</b> хүн, ${short(d.day)}</span></li>`).join('')}</ol>
    </div>
  </figure>`;
}

function kept(s) {
  const rows = [['Анхны тоглолт', s.first], ['Дараагийн тоглолтууд', s.later]].filter(([, x]) => x.all);
  if (!rows.length) return '';
  return `<section><h2>Сүрэг, нутаг хоёроо авч үлдсэн тоглолт</h2>
    <dl class="kept">${rows.map(([name, x]) => `<div><dt>${name}</dt><dd><i class="track"><i style="width:${(x.kept / x.all) * 100}%"></i></i><span><b>${x.kept}</b> / ${x.all}</span></dd></div>`).join('')}</dl></section>`;
}

export function statsPage(rows, today) {
  const s = summarize(rows, today);
  const body = s.started || s.people
    ? `<p class="hero"><b>${s.people}</b> хүн тоглосон</p>
    <dl class="tiles">
      <div><dt>Эхэлсэн тоглолт</dt><dd>${s.started}</dd></div>
      <div><dt>Дуусгасан тоглолт</dt><dd>${s.ended}</dd></div>
      <div><dt>Дахин ирсэн</dt><dd>${s.back}</dd></div>
    </dl>
    ${chart(s.days)}
    ${kept(s)}
    <details><summary>Өдөр бүрийн тоо</summary>
      <table><thead><tr><th scope="col">Өдөр</th><th scope="col">Хүн</th><th scope="col">Эхэлсэн</th><th scope="col">Дууссан</th></tr></thead>
      <tbody>${[...s.days].reverse().map((d) => `<tr><th scope="row">${d.day}</th><td>${d.players}</td><td>${d.started}</td><td>${d.ended}</td></tr>`).join('')}</tbody></table></details>`
    : '<p class="hero small">Одоогоор хэн ч тоглоогүй байна.</p>';
  return `<!DOCTYPE html>
<html lang="mn">
<head>
<meta charset="utf-8">
<title>Нүүдэл: хэдэн хүн тоглосон бэ</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#134a7c">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%231c5f9e'/%3E%3Cpath d='M4 17q5-7 9-9h6q4 2 9 9z' fill='%23fff'/%3E%3Cpath d='M5 17h22v9H5z' fill='%23fff'/%3E%3Cpath d='M5 17h22v2H5z' fill='%231c5f9e'/%3E%3Cpath d='M13 19h6v7h-6z' fill='%23d2401d'/%3E%3C/svg%3E">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Alegreya+Sans:wght@500;700;800&amp;display=swap">
<style>
:root { color-scheme: light; --ink: #14283a; --soft: #486073; --seam: #c3d2da; --blue: #1c5f9e; --pale: #dcebf6; }
* { box-sizing: border-box; }
body { margin: 0; background: #fff; color: var(--ink); font: 500 18px/1.4 "Alegreya Sans", "Segoe UI", "Noto Sans", Roboto, system-ui, sans-serif; font-variant-numeric: lining-nums; }
header { padding: 12px 20px 22px; color: #fff; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='18' height='10' viewBox='0 0 18 10'%3E%3Cpath d='M0 9h18M2.5 9V1.5h11V6H6.5V4H10' fill='none' stroke='%23fff' stroke-opacity='.62' stroke-width='1.3'/%3E%3C/svg%3E") 0 100% / 18px 10px repeat-x, var(--blue); }
header div { max-width: 600px; margin: 0 auto; }
main { max-width: 640px; margin: 0 auto; }
h1 { margin: 0; font-size: 24px; line-height: 1.15; font-weight: 800; }
main { padding: 20px 20px 48px; display: grid; gap: 28px; }
h2, figcaption { margin: 0 0 12px; font-size: 20px; line-height: 1.2; font-weight: 800; }
dl, dd, figure, p { margin: 0; }
.hero { font-size: 24px; font-weight: 700; line-height: 1.1; }
.hero b { display: block; font-size: 88px; line-height: 1; font-weight: 800; color: var(--ink); }
.tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; padding: 16px 0; border-block: 2px dashed var(--seam); }
.tiles div { display: grid; align-content: space-between; gap: 2px; }
.tiles dt { font-size: 16px; line-height: 1.2; color: var(--soft); }
.tiles dd { font-size: 34px; line-height: 1.1; font-weight: 800; }
.plot { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 10px; }
.scale { height: 160px; margin: 24px 0 0; display: flex; flex-direction: column; justify-content: space-between; font-size: 14px; line-height: 0; text-align: right; color: var(--soft); font-variant-numeric: lining-nums tabular-nums; }
.days { list-style: none; margin: 24px 0 0; padding: 0; display: flex; background: linear-gradient(var(--seam) 0 0) 0 0 / 100% 1px no-repeat, linear-gradient(var(--seam) 0 0) 0 80px / 100% 1px no-repeat, linear-gradient(var(--ink) 0 0) 0 160px / 100% 1px no-repeat; }
.days li { flex: 1; min-width: 0; padding: 0 1px; position: relative; display: grid; grid-template-columns: minmax(0, 1fr); outline: none; }
.room { height: 160px; display: flex; align-items: flex-end; justify-content: center; }
.room i { display: block; width: 100%; max-width: 24px; background: var(--blue); border-radius: 4px 4px 0 0; position: relative; }
.room b { position: absolute; left: 50%; bottom: 100%; transform: translateX(-50%); font-style: normal; font-size: 16px; font-weight: 800; }
.name { height: 26px; padding-top: 4px; font-size: 14px; color: var(--soft); white-space: nowrap; display: flex; justify-content: center; }
.days li:first-child:not(:last-child) .name { justify-content: flex-start; }
.days li:last-child .name { justify-content: flex-end; }
.tip { position: absolute; z-index: 1; bottom: calc(100% - 24px); padding: 8px 12px; border-radius: 6px; background: var(--ink); color: #fff; font-size: 15px; line-height: 1.3; white-space: nowrap; opacity: 0; pointer-events: none; }
.tip b { font-size: 20px; font-weight: 800; }
.left .tip { left: 0; }
.right .tip { right: 0; }
.middle .tip { left: 50%; transform: translateX(-50%); }
.days li:is(:hover, :focus) .tip { opacity: 1; }
.days li:is(:hover, :focus) i { background: #134a7c; }
.days li:focus-visible .room { outline: 3px solid #f2b632; outline-offset: 1px; }
.kept { display: grid; gap: 14px; }
.kept dd { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 14px; align-items: center; }
.kept .track { display: block; height: 14px; border-radius: 4px; background: var(--pale); overflow: hidden; }
.kept .track i { display: block; height: 100%; background: var(--blue); border-radius: 0 4px 4px 0; }
.kept b { font-size: 22px; font-weight: 800; }
summary { min-height: 44px; display: flex; align-items: center; gap: 8px; font-weight: 700; color: var(--blue); cursor: pointer; }
summary::before { content: "+"; font-size: 24px; line-height: 1; width: 16px; }
details[open] summary::before { content: "−"; }
table { width: 100%; border-collapse: collapse; font-variant-numeric: lining-nums tabular-nums; }
th, td { padding: 8px 0; border-bottom: 1px solid var(--seam); text-align: right; font-weight: 500; }
thead th { font-size: 15px; color: var(--soft); }
tr :first-child { text-align: left; }
.how { font-size: 16px; color: var(--soft); }
a { color: var(--blue); }
.play { justify-self: start; min-height: 48px; display: inline-flex; align-items: center; padding: 8px 22px; border-radius: 6px; background: #d2401d; color: #fff; font-size: 20px; font-weight: 800; text-decoration: none; box-shadow: 0 4px 0 #9d2a0e; }
:focus-visible { outline: 3px solid #f2b632; outline-offset: 2px; }
</style>
</head>
<body>
<header><div><h1>«Нүүдэл» тоглоомыг хэдэн хүн тоглосон бэ?</h1></div></header>
<main>
  ${body}
  <p class="how">«Нүүж эхлэх» товч дарахад тоолно. Хүнийг хөтчөөр нь ялгадаг: нэг утсаар хэд ч тоглосон нэг хүн, хоёр утсаар тоглосон бол хоёр хүн гэж гарна. «Дахин ирсэн» нь өмнө тоглосон хүн өөр өдөр буцаж ирсэн тоо. Нэр, утасны дугаар, байршил хадгалдаггүй.</p>
  <a class="play" href="/">Тоглох</a>
</main>
</body>
</html>`;
}
