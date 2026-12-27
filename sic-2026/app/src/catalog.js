// Fixed lists. Crafts and materials are picked from a list, not typed, so every
// tag page can show them in the buyer's language without a translator.

export const LANGS = ['en', 'ko', 'ja', 'zh', 'ru', 'mn'];
export const STORY_LANGS = LANGS.filter((l) => l !== 'mn');

const table = (rows) =>
  Object.fromEntries(rows.map(([code, mn, en, ko, ja, zh, ru]) => [code, { mn, en, ko, ja, zh, ru }]));

export const CRAFTS = table([
  ['felt', 'Эсгий урлал', 'Felt making', '펠트 공예', 'フェルト工芸', '毛毡工艺', 'Войлочное ремесло'],
  ['knit', 'Сүлжмэл', 'Knitting', '뜨개', '編み物', '编织', 'Вязание'],
  ['sewing', 'Оёдол, монгол хувцас', 'Sewing and traditional dress', '바느질, 전통 의상', '縫製、民族衣装', '缝纫与传统服饰', 'Шитьё и национальная одежда'],
  ['embroidery', 'Зээгт наамал, хатгамал', 'Appliqué and embroidery', '아플리케, 자수', 'アップリケ、刺繍', '贴花与刺绣', 'Аппликация и вышивка'],
  ['leather', 'Арьс, ширэн урлал', 'Leatherwork', '가죽 공예', '革工芸', '皮革工艺', 'Кожевенное ремесло'],
  ['metal', 'Мөнгө, төмөр дархан', 'Silver and metalwork', '은, 금속 공예', '銀細工、金属工芸', '银器与金属工艺', 'Серебро и металл'],
  ['wood', 'Модон урлал, сийлбэр', 'Wood carving', '목공예', '木彫り', '木雕', 'Резьба по дереву'],
  ['instrument', 'Хөгжим урлал', 'Instrument making', '악기 제작', '楽器製作', '乐器制作', 'Изготовление музыкальных инструментов'],
  ['calligraphy', 'Уран бичлэг', 'Mongolian calligraphy', '몽골 서예', 'モンゴル書道', '蒙古文书法', 'Монгольская каллиграфия'],
  ['painting', 'Монгол зураг', 'Mongol zurag painting', '몽골 전통 회화', 'モンゴル画', '蒙古画', 'Живопись монгол зураг'],
  ['bone', 'Яс, эвэр урлал', 'Bone and horn carving', '뼈, 뿔 공예', '骨と角の細工', '骨角工艺', 'Резьба по кости и рогу'],
  ['other', 'Бусад урлал', 'Other craft', '기타 공예', 'その他の工芸', '其他工艺', 'Другое ремесло'],
]);

export const MATERIALS = table([
  ['sheep', 'Хонины ноос', 'Sheep wool', '양모', '羊毛', '羊毛', 'Овечья шерсть'],
  ['cashmere', 'Ноолуур', 'Cashmere', '캐시미어', 'カシミヤ', '羊绒', 'Кашемир'],
  ['camel', 'Тэмээний ноос', 'Camel wool', '낙타털', 'キャメルウール', '驼绒', 'Верблюжья шерсть'],
  ['yak', 'Сарлагийн хөөвөр', 'Yak down', '야크 솜털', 'ヤクの柔毛', '牦牛绒', 'Пух яка'],
  ['leather', 'Арьс, шир', 'Leather', '가죽', '革', '皮革', 'Кожа'],
  ['silver', 'Мөнгө', 'Silver', '은', '銀', '银', 'Серебро'],
  ['copper', 'Зэс, гууль', 'Copper and brass', '구리, 황동', '銅、真鍮', '铜与黄铜', 'Медь и латунь'],
  ['wood', 'Мод', 'Wood', '나무', '木', '木材', 'Дерево'],
  ['bone', 'Яс, эвэр', 'Bone and horn', '뼈와 뿔', '骨と角', '骨与角', 'Кость и рог'],
  ['silk', 'Торго', 'Silk', '비단', '絹', '丝绸', 'Шёлк'],
  ['cotton', 'Даавуу', 'Cotton cloth', '면직물', '綿布', '棉布', 'Хлопковая ткань'],
  ['paper', 'Цаас, бэх', 'Paper and ink', '종이와 먹', '紙と墨', '纸与墨', 'Бумага и тушь'],
  ['stone', 'Чулуу', 'Stone', '돌', '石', '石', 'Камень'],
  ['mixed', 'Холимог', 'Mixed materials', '혼합 재료', '複数の素材', '混合材料', 'Разные материалы'],
]);

// Aimags: Mongolian name, English name, coordinates of the aimag centre. The
// centre stands in for the maker's own soum, so distances are approximate.
export const PLACES = Object.fromEntries(
  [
    ['ub', 'Улаанбаатар', 'Ulaanbaatar', 47.92, 106.92],
    ['arkhangai', 'Архангай', 'Arkhangai', 47.47, 101.45],
    ['bayanulgii', 'Баян-Өлгий', 'Bayan-Ulgii', 48.97, 89.97],
    ['bayankhongor', 'Баянхонгор', 'Bayankhongor', 46.19, 100.72],
    ['bulgan', 'Булган', 'Bulgan', 48.81, 103.53],
    ['govialtai', 'Говь-Алтай', 'Govi-Altai', 46.37, 96.26],
    ['govisumber', 'Говьсүмбэр', 'Govisumber', 46.36, 108.36],
    ['darkhan', 'Дархан-Уул', 'Darkhan-Uul', 49.49, 105.92],
    ['dornogovi', 'Дорноговь', 'Dornogovi', 44.89, 110.14],
    ['dornod', 'Дорнод', 'Dornod', 48.07, 114.53],
    ['dundgovi', 'Дундговь', 'Dundgovi', 45.76, 106.27],
    ['zavkhan', 'Завхан', 'Zavkhan', 47.74, 96.84],
    ['orkhon', 'Орхон', 'Orkhon', 49.03, 104.04],
    ['uvurkhangai', 'Өвөрхангай', 'Uvurkhangai', 46.26, 102.78],
    ['umnugovi', 'Өмнөговь', 'Umnugovi', 43.57, 104.43],
    ['sukhbaatar', 'Сүхбаатар', 'Sukhbaatar', 46.68, 113.28],
    ['selenge', 'Сэлэнгэ', 'Selenge', 50.24, 106.21],
    ['tuv', 'Төв', 'Tuv', 47.71, 106.95],
    ['uvs', 'Увс', 'Uvs', 49.98, 92.07],
    ['khovd', 'Ховд', 'Khovd', 48.01, 91.64],
    ['khuvsgul', 'Хөвсгөл', 'Khuvsgul', 49.63, 100.16],
    ['khentii', 'Хэнтий', 'Khentii', 47.32, 110.66],
  ].map(([code, mn, en, lat, lon]) => [code, { mn, en, lat, lon }])
);

// Cities offered while typing. Any other city can still be typed; it just gets
// no distance.
const CITY_ROWS = `
Seoul|37.57|126.98;Busan|35.18|129.08;Incheon|37.46|126.71;Daegu|35.87|128.60;Daejeon|36.35|127.38;Gwangju|35.16|126.85;Jeju|33.50|126.53
Tokyo|35.68|139.69;Osaka|34.69|135.50;Kyoto|35.01|135.77;Nagoya|35.18|136.91;Sapporo|43.06|141.35;Fukuoka|33.59|130.40;Yokohama|35.44|139.64
Beijing|39.90|116.40;Shanghai|31.23|121.47;Hohhot|40.84|111.75;Guangzhou|23.13|113.26;Shenzhen|22.54|114.06;Chengdu|30.57|104.07;Xi'an|34.34|108.94;Tianjin|39.13|117.20;Erenhot|43.65|111.98;Hong Kong|22.32|114.17;Taipei|25.03|121.57
Moscow|55.76|37.62;Saint Petersburg|59.93|30.34;Irkutsk|52.29|104.28;Ulan-Ude|51.83|107.58;Novosibirsk|55.03|82.92;Krasnoyarsk|56.01|92.87;Yekaterinburg|56.84|60.61;Kazan|55.80|49.11;Vladivostok|43.12|131.89;Kyzyl|51.72|94.44;Barnaul|53.35|83.77
Almaty|43.24|76.89;Astana|51.17|71.43;Bishkek|42.87|74.59;Tashkent|41.30|69.24
Singapore|1.35|103.82;Bangkok|13.76|100.50;Kuala Lumpur|3.14|101.69;Jakarta|-6.21|106.85;Hanoi|21.03|105.85;Ho Chi Minh City|10.82|106.63;Manila|14.60|120.98;New Delhi|28.61|77.21;Mumbai|19.08|72.88;Dubai|25.20|55.27;Istanbul|41.01|28.98;Tel Aviv|32.09|34.78
London|51.51|-0.13;Manchester|53.48|-2.24;Edinburgh|55.95|-3.19;Dublin|53.35|-6.26;Paris|48.86|2.35;Lyon|45.76|4.84;Berlin|52.52|13.41;Hamburg|53.55|9.99;Munich|48.14|11.58;Frankfurt|50.11|8.68;Cologne|50.94|6.96;Leipzig|51.34|12.37
Vienna|48.21|16.37;Zurich|47.38|8.54;Geneva|46.20|6.14;Amsterdam|52.37|4.90;Brussels|50.85|4.35;Luxembourg|49.61|6.13;Copenhagen|55.68|12.57;Oslo|59.91|10.75;Stockholm|59.33|18.07;Helsinki|60.17|24.94;Tallinn|59.44|24.75;Riga|56.95|24.11;Vilnius|54.69|25.28
Prague|50.08|14.44;Warsaw|52.23|21.01;Krakow|50.06|19.94;Budapest|47.50|19.04;Rome|41.90|12.50;Milan|45.46|9.19;Madrid|40.42|-3.70;Barcelona|41.39|2.17;Lisbon|38.72|-9.14;Athens|37.98|23.73
New York|40.71|-74.01;Washington|38.91|-77.04;Boston|42.36|-71.06;Chicago|41.88|-87.63;Denver|39.74|-104.99;Los Angeles|34.05|-118.24;San Francisco|37.77|-122.42;Seattle|47.61|-122.33;Houston|29.76|-95.37;Toronto|43.65|-79.38;Vancouver|49.28|-123.12;Montreal|45.50|-73.57;Mexico City|19.43|-99.13;Sao Paulo|-23.55|-46.63;Buenos Aires|-34.60|-58.38
Sydney|-33.87|151.21;Melbourne|-37.81|144.96;Brisbane|-27.47|153.03;Perth|-31.95|115.86;Auckland|-36.85|174.76;Cairo|30.04|31.24;Nairobi|-1.29|36.82;Cape Town|-33.92|18.42
`;
export const CITIES = new Map(
  CITY_ROWS.trim()
    .split(/[;\n]/)
    .map((row) => row.split('|'))
    .map(([name, lat, lon]) => [name, { lat: Number(lat), lon: Number(lon) }])
);
for (const place of Object.values(PLACES)) CITIES.set(place.mn, place);
CITIES.set('Ulaanbaatar', PLACES.ub);

const cityIndex = new Map([...CITIES].map(([name, at]) => [name.toLowerCase(), at]));

/** Distance in km from the maker's aimag to a listed city, to the nearest 10, or null. */
export function distanceKm(placeCode, city) {
  const a = PLACES[placeCode];
  const b = cityIndex.get(String(city).trim().toLowerCase());
  if (!a || !b) return null;
  const rad = (d) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return Math.round((2 * 6371 * Math.asin(Math.sqrt(h))) / 10) * 10;
}

// Ready phrases a buyer can send with one tap. The maker always reads the
// Mongolian, so a thank-you needs no translator.
export const PHRASES = {
  love: { mn: 'Надад маш их таалагдсан.', en: 'I love it.', ko: '정말 마음에 들어요.', ja: 'とても気に入りました。', zh: '我非常喜欢。', ru: 'Мне очень нравится.' },
  heard: { mn: 'Таны түүхийг сонслоо.', en: 'I listened to your story.', ko: '이야기를 잘 들었습니다.', ja: 'あなたのお話を聞きました。', zh: '我听了您的故事。', ru: 'Я прослушал(а) вашу историю.' },
  gift: { mn: 'Хайртай хүндээ бэлэглэнэ.', en: 'It is a gift for someone I love.', ko: '사랑하는 사람에게 줄 선물입니다.', ja: '大切な人への贈り物です。', zh: '这是送给我爱的人的礼物。', ru: 'Это подарок любимому человеку.' },
  care: { mn: 'Сайн хайрлаж хэрэглэнэ.', en: 'I will take good care of it.', ko: '소중히 간직하겠습니다.', ja: '大切に使います。', zh: '我会好好珍惜它。', ru: 'Я буду его беречь.' },
  thanks: { mn: 'Урласан танд баярлалаа.', en: 'Thank you for your work.', ko: '만들어 주셔서 감사합니다.', ja: '作ってくださってありがとうございます。', zh: '感谢您的手艺。', ru: 'Спасибо за вашу работу.' },
};
