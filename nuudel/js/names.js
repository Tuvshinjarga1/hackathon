// Names on the board of the best herders. The same rules run in the browser and on the server.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Names = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const LONGEST = 20; // the same as maxlength in index.html
  const WORDS = {
    mn: [
      ['Хурдан', 'Цовоо', 'Сэргэлэн', 'Омголон', 'Номхон', 'Шаламгай', 'Зоригтой', 'Хөгжилтэй', 'Овсгоотой', 'Даруухан', 'Дөлгөөн', 'Тэнхлүүн'],
      ['Бүргэд', 'Шонхор', 'Янгир', 'Аргаль', 'Хулан', 'Зээр', 'Ирвэс', 'Үнэг', 'Тарвага', 'Унага', 'Даага', 'Ботго', 'Тугал', 'Хурга', 'Ишиг', 'Тогоруу'],
    ],
    en: [
      ['Swift', 'Lively', 'Bright', 'Bold', 'Gentle', 'Nimble', 'Brave', 'Merry', 'Clever', 'Quiet', 'Calm', 'Sturdy'],
      ['Eagle', 'Falcon', 'Ibex', 'Argali', 'Khulan', 'Gazelle', 'Leopard', 'Fox', 'Marmot', 'Foal', 'Colt', 'Camel', 'Calf', 'Lamb', 'Kid', 'Crane'],
    ],
  };
  /** One line without hidden characters or piles of accents. Empty when nothing is left to read. */
  function clean(name) {
    if (typeof name !== 'string') return '';
    const line = name.slice(0, 200).normalize('NFC').replace(/\s+/g, ' ').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/(\p{M})\p{M}+/gu, '$1').trim();
    const short = [...line].slice(0, LONGEST).join('').trim();
    return /[\p{L}\p{N}]/u.test(short) ? short : '';
  }
  function random(lang, rnd = Math.random) {
    return (WORDS[lang] || WORDS.mn).map((list) => list[Math.floor(rnd() * list.length)]).join(' ');
  }
  return { LONGEST, WORDS, clean, random };
});
