// Writes sample.sql: one clearly marked sample maker with one piece, for the front
// page and for trying things out. With a file name it also loads it there:
//   node scripts/sample.js            only writes sample.sql (for Cloudflare)
//   node scripts/sample.js tamga.db   writes it and loads it into the local database
import { readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { SAMPLE_CODE } from '../src/app.js';

const file = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));
const quote = (s) => `'${String(s).replaceAll("'", "''")}'`;
const key = randomBytes(13).toString('hex');
const at = quote(new Date().toISOString());
const photo = readFileSync(file('scripts/sample-photo.webp')).toString('hex');

const TEXTS = {
  mn: ['Ширмэл олбог', 'Энэ олбогийг хонины ноосон эсгийгээр хийж, тэмээний ноосон утсаар гараараа ширсэн. Ирмэгийн алхан хээ нь төгсгөлгүй үргэлжлэхийг бэлгэддэг. Эсгий хийхийг ээжээсээ сурсан. Нэгийг нь гурван өдөр ширдэг. Дээр нь суугаад цай уугаарай.'],
  en: ['Quilted felt mat', 'I made this mat from sheep-wool felt and quilted it by hand with camel-wool thread. The hammer pattern along the edge stands for going on without end. I learned felt making from my mother. One mat takes me three days to stitch. Sit on it and have some tea.'],
  ko: ['누빔 펠트 방석', '양모 펠트로 만들고 낙타털 실로 손수 누빈 방석입니다. 가장자리의 망치 무늬는 끝없이 이어짐을 뜻합니다. 펠트 만드는 법은 어머니께 배웠습니다. 하나를 누비는 데 사흘이 걸립니다. 여기 앉아 차 한잔 드세요.'],
  ja: ['刺し子のフェルト敷物', '羊毛のフェルトを、ラクダの毛の糸で手縫いしました。縁の槌の文様は、終わりなく続くことを表します。フェルト作りは母から習いました。一枚を縫うのに三日かかります。この上に座って、お茶をどうぞ。'],
  zh: ['绗缝毛毡垫', '这块垫子用羊毛毡制成，再用驼绒线手工绗缝。边上的锤形纹样象征绵延不断。做毛毡的手艺是跟母亲学的。缝一块要三天。请坐在上面喝杯茶吧。'],
  ru: ['Стёганый войлочный коврик', 'Этот коврик сделан из войлока из овечьей шерсти и простёган вручную нитью из верблюжьей шерсти. Узор «молоточек» по краю означает бесконечность. Валять войлок меня научила мама. На один коврик уходит три дня. Садитесь на него и пейте чай.'],
};

const maker = `(SELECT id FROM makers WHERE key = ${quote(key)})`;
const item = `(SELECT id FROM items WHERE maker_id = ${maker})`;
const statements = [
  'DELETE FROM makers WHERE is_sample = 1',
  `DELETE FROM blobs WHERE id = 'samplephoto'`,
  `INSERT INTO makers (key, name, place, craft, since_year, contact, tamga, is_sample, consent_at, consent_version, created_at)
   VALUES (${quote(key)}, 'Жишээ урч', 'arkhangai', 'felt', 1998, '-', 'tulga-gal-suuri-o', 1, ${at}, '-', ${at})`,
  `INSERT INTO blobs (id, type, data) VALUES ('samplephoto', 'image/webp', X'${photo}')`,
  `INSERT INTO items (maker_id, title, story, material, hours, price, photo_id, created_at)
   VALUES (${maker}, ${TEXTS.mn.map(quote).join(', ')}, 'sheep', 24, 95000, 'samplephoto', ${at})`,
  ...Object.entries(TEXTS)
    .filter(([lang]) => lang !== 'mn')
    .map(([lang, [title, story]]) => `INSERT INTO texts VALUES (${item}, '${lang}', ${quote(title)}, ${quote(story)}, 'ai')`),
  `INSERT INTO tags (code, item_id, pin, created_at) VALUES ('${SAMPLE_CODE}', ${item}, '2468', ${at})`,
];
const longest = Math.max(...statements.map((s) => Buffer.byteLength(s)));
if (longest > 100_000) throw new Error(`Statement of ${longest} bytes: D1 allows 100 kB`);

const sql = `${statements.join(';\n')};\n`;
writeFileSync(file('sample.sql'), sql);
const [target] = process.argv.slice(2);
if (target) {
  const db = new DatabaseSync(target);
  db.exec(readFileSync(file('schema.sql'), 'utf8') + sql);
  db.close();
}
console.log(`Buyer page:   /t/${SAMPLE_CODE}   (secret code 2468)`);
console.log(`Maker's page: /m/${key}   (keep this private)`);
