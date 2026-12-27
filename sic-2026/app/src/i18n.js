// Every word a buyer sees, in the six languages of the tag page.
// Order of the values: en, ko, ja, zh, ru, mn.
import { LANGS } from './catalog.js';

export const LANG_NAMES = { en: 'English', ko: '한국어', ja: '日本語', zh: '中文', ru: 'Русский', mn: 'Монгол' };

const ROWS = {
  voice: ["In the maker's own voice", '만든 이의 목소리', '作り手本人の声', '手艺人本人的声音', 'Голосом самого мастера', 'Урчийн өөрийнх нь хоолой'],
  in_mongolian: ['Recorded in Mongolian', '몽골어 녹음', 'モンゴル語の録音', '蒙古语录音', 'Запись на монгольском языке', 'Монгол хэлээр'],
  play: ['Play', '재생', '再生', '播放', 'Слушать', 'Сонсох'],
  pause: ['Pause', '일시정지', '一時停止', '暂停', 'Пауза', 'Зогсоох'],
  no_voice: ['No voice recording yet.', '아직 음성 녹음이 없습니다.', '音声はまだありません。', '还没有录音。', 'Аудиозаписи пока нет.', 'Дуу хараахан бичээгүй байна.'],
  by_ai: ['Translated from Mongolian by AI.', '몽골어 원문을 AI가 번역했습니다.', 'モンゴル語の原文をAIが翻訳しました。', '由 AI 译自蒙古语原文。', 'Перевод с монгольского выполнен ИИ.', ''],
  by_human: ['Translated from Mongolian.', '몽골어 원문을 번역했습니다.', 'モンゴル語の原文を翻訳しました。', '译自蒙古语原文。', 'Перевод с монгольского.', ''],
  untranslated: ['Not translated yet. This is the original in Mongolian.', '아직 번역되지 않았습니다. 몽골어 원문입니다.', 'まだ翻訳されていません。モンゴル語の原文です。', '尚未翻译，以下为蒙古语原文。', 'Перевода пока нет. Это оригинал на монгольском.', ''],
  made_in: ['Made in', '만든 곳', '作られた場所', '制作地', 'Где сделано', 'Хийсэн газар'],
  craft: ['Craft', '공예', '工芸', '工艺', 'Ремесло', 'Урлал'],
  material: ['Material', '재료', '素材', '材料', 'Материал', 'Материал'],
  time: ['Time to make', '제작 시간', '制作時間', '制作用时', 'Время работы', 'Зарцуулсан цаг'],
  hours: ['{n} hours', '{n}시간', '{n}時間', '{n} 小时', '{n} ч', '{n} цаг'],
  since: ['Making since', '제작 시작', '制作を始めた年', '从业始于', 'В ремесле с', 'Урлаж эхэлсэн'],
  price: ['Price', '가격', '価格', '价格', 'Цена', 'Үнэ'],
  claim_title: ['Is this yours now?', '이제 당신의 것인가요?', 'これはあなたのものになりましたか？', '它现在是您的了吗？', 'Теперь это ваша вещь?', 'Энэ одоо таных болсон уу?'],
  claim_body: [
    'Let {maker} know where it lives. Each piece can be registered only once, so a copied tag gives itself away.',
    '{maker} 님에게 이 작품이 어디로 갔는지 알려 주세요. 작품마다 한 번만 등록할 수 있어 복제된 태그는 바로 드러납니다.',
    'この作品がどこへ行ったのか、{maker}さんに知らせてください。登録は一点につき一度だけなので、複製されたタグはすぐに分かります。',
    '告诉 {maker} 它去了哪里。每件作品只能登记一次，复制的标签会立刻露馅。',
    'Расскажите мастеру ({maker}), где теперь живёт эта вещь. Зарегистрировать её можно только один раз, поэтому скопированная бирка сразу выдаст себя.',
    'Бүтээл нь хаана очсоныг урчид ({maker}) мэдэгдээрэй. Нэг бүтээлийг нэг л удаа бүртгэдэг тул хуулбар тамга шууд илэрнэ.',
  ],
  first_name: ['First name', '이름', 'お名前', '名字', 'Имя', 'Нэр'],
  city: ['City', '도시', '都市', '城市', 'Город', 'Хот'],
  pin: ['4-digit code inside the tag', '태그 안쪽의 4자리 코드', 'タグの内側にある4桁の番号', '标签内侧的 4 位数字', '4 цифры на внутренней стороне бирки', 'Тамганы дотор талын 4 оронтой код'],
  claim_button: ['Register it as mine', '내 것으로 등록', '自分のものとして登録', '登记为我的', 'Записать на меня', 'Миний нэрээр бүртгэх'],
  bad_pin: ['That code does not match this tag. Check the inside of the tag.', '코드가 이 태그와 맞지 않습니다. 태그 안쪽을 확인해 주세요.', '番号がこのタグと一致しません。タグの内側をご確認ください。', '代码与此标签不符，请查看标签内侧。', 'Код не подходит к этой бирке. Посмотрите на внутренней стороне.', 'Код таарахгүй байна. Тамганы дотор талыг шалгана уу.'],
  locked: ['Too many wrong codes. Ask the seller or the maker for help.', '코드를 너무 많이 틀렸습니다. 판매자나 만든 이에게 문의하세요.', '番号の誤りが続いたため受け付けられません。販売者か作り手にお問い合わせください。', '错误次数过多，请联系卖家或手艺人。', 'Слишком много неверных попыток. Обратитесь к продавцу или мастеру.', 'Код хэт олон удаа буруу байлаа. Борлуулагч эсвэл урчид хандана уу.'],
  home_title: ['This piece has a home', '이 작품은 집을 찾았습니다', 'この作品には家があります', '这件作品有家了', 'У этой вещи есть дом', 'Энэ бүтээл эзэнтэй болсон'],
  home_body: ['Registered in {city} on {date}.', '{date}, {city}에서 등록되었습니다.', '{date}、{city}で登録されました。', '{date} 于 {city} 登记。', 'Город: {city}. Дата регистрации: {date}.', '{date}, {city} хотод бүртгэгдсэн.'],
  distance: ['{km} km from where it was made', '만들어진 곳에서 {km} km', '生まれた場所から{km} km', '距诞生地 {km} 公里', '{km} км от места, где её сделали', 'Төрсөн нутгаасаа {km} км'],
  copied: ['Bought it as new, but it is not registered to you? The tag may be a copy.', '새것으로 샀는데 본인이 등록한 것이 아닌가요? 복제된 태그일 수 있습니다.', '新品で買ったのに、ご自身の登録ではありませんか。タグが複製された可能性があります。', '买的是新品，却不是您登记的？标签可能是复制的。', 'Купили новую вещь, а регистрировали её не вы? Возможно, бирку скопировали.', 'Шинээр авсан мөртөө та бүртгүүлээгүй юу? Тамгыг хуулсан байж магадгүй.'],
  alert_button: ['Tell the maker', '만든 이에게 알리기', '作り手に知らせる', '告诉手艺人', 'Сообщить мастеру', 'Урчид мэдэгдэх'],
  thanks_title: ['Say something to the maker', '만든 이에게 한마디', '作り手にひとこと', '对手艺人说句话', 'Напишите мастеру пару слов', 'Урчид үг үлдээх'],
  thanks_body: ['The maker will read it in Mongolian.', '만든 이는 몽골어로 읽게 됩니다.', '作り手はモンゴル語で読みます。', '手艺人会读到蒙古语版本。', 'Мастер прочтёт это на монгольском.', ''],
  own_words: ['Or in your own words', '직접 쓰기', '自分の言葉で', '或用您自己的话', 'Или своими словами', 'Эсвэл өөрийн үгээр'],
  send: ['Send', '보내기', '送る', '发送', 'Отправить', 'Илгээх'],
  order_title: ['Order another one', '하나 더 주문하기', 'もう一つ注文する', '再订一件', 'Заказать ещё', 'Дахин захиалах'],
  order_body: ['Nothing to pay now. The request goes straight to the maker, who will contact you.', '지금 결제하지 않습니다. 요청은 만든 이에게 바로 전달되고, 만든 이가 연락드립니다.', '今はお支払い不要です。ご希望は作り手に直接届き、作り手からご連絡します。', '现在无需付款。请求会直接发给手艺人，由手艺人与您联系。', 'Сейчас платить не нужно. Заявка придёт прямо мастеру, и он свяжется с вами.', 'Одоо төлбөр төлөхгүй. Хүсэлт шууд урчид очиж, урч өөрөө холбогдоно.'],
  order_note: ['What would you like? Colour, size, quantity', '원하는 색상, 크기, 수량', 'ご希望の色、サイズ、数量', '想要的颜色、尺寸、数量', 'Что вам нужно: цвет, размер, количество', 'Ямар өнгө, хэмжээ, хэдэн ширхэг вэ?'],
  contact: ['Email, WhatsApp, KakaoTalk or LINE', '이메일, 카카오톡, WhatsApp 또는 LINE', 'メール、LINE、WhatsApp、カカオトーク', '邮箱、微信或 WhatsApp', 'Почта, Telegram или WhatsApp', 'Утас эсвэл имэйл'],
  contact_private: ['Only the maker sees this.', '만든 이에게만 보입니다.', '作り手だけに表示されます。', '只有手艺人能看到。', 'Это увидит только мастер.', 'Зөвхөн урчид харагдана.'],
  order_button: ['Send the request', '요청 보내기', '依頼を送る', '发送请求', 'Отправить заявку', 'Хүсэлт илгээх'],
  done_claim: ['Registered. Thank you for giving it a home.', '등록되었습니다. 좋은 집이 되어 주셔서 감사합니다.', '登録しました。迎えてくださってありがとうございます。', '登记成功，谢谢您给它一个家。', 'Готово. Спасибо, что приютили эту вещь.', 'Бүртгэгдлээ. Баярлалаа.'],
  done_note: ['Sent to the maker.', '만든 이에게 전달했습니다.', '作り手に送りました。', '已发送给手艺人。', 'Отправлено мастеру.', 'Урчид илгээлээ.'],
  failed: ['That did not go through. Please check the form and try again.', '전송되지 않았습니다. 입력 내용을 확인하고 다시 시도해 주세요.', '送信できませんでした。入力内容を確認して、もう一度お試しください。', '没有发送成功，请检查填写内容后重试。', 'Не получилось отправить. Проверьте поля и попробуйте ещё раз.', 'Илгээж чадсангүй. Бөглөсөн зүйлээ шалгаад дахин оролдоно уу.'],
  sample: ['Sample page. The maker and the product are not real.', '예시 페이지입니다. 실제 제작자나 상품이 아닙니다.', '見本のページです。作り手も商品も実在しません。', '示例页面，手艺人与商品均非真实。', 'Это образец страницы. Мастер и изделие вымышлены.', 'Жишээ хуудас. Урч, бүтээл нь бодит биш.'],
  sample_maker: ['Sample maker', '예시 제작자', '見本の作り手', '示例手艺人', 'Мастер для примера', 'Жишээ урч'],
  missing_title: ['We do not know this tamga', '등록되지 않은 탐가입니다', 'このタムガは見つかりません', '找不到这个印记', 'Мы не знаем такой тамги', 'Ийм тамга бүртгэлгүй байна'],
  missing_body: ['The link may be mistyped, or the tag may be a fake.', '주소가 잘못되었거나 가짜 태그일 수 있습니다.', 'アドレスの誤りか、偽のタグの可能性があります。', '链接可能有误，或标签是假的。', 'Возможно, в ссылке ошибка или бирка поддельная.', 'Холбоос буруу, эсвэл хуурамч тамга байж магадгүй.'],
};

/** Returns t(key, values) for one language. */
export function translator(lang) {
  const at = LANGS.indexOf(lang);
  return (key, values = {}) =>
    ROWS[key][at].replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
}

export const TEXT_KEYS = Object.keys(ROWS);
export const TEXT_ROWS = ROWS;

// Mongolian Cyrillic as it is written in passports, so buyers can read a name.
const LATIN = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'ye', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n',
  о: 'o', ө: 'u', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ү: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh',
  ъ: '', ы: 'y', ь: 'i', э: 'e', ю: 'yu', я: 'ya',
};
export const latin = (text) =>
  text.replace(/[а-яёөү]/gi, (c) => {
    const out = LATIN[c.toLowerCase()];
    return c === c.toLowerCase() ? out : out.charAt(0).toUpperCase() + out.slice(1);
  });

/** The language to show: an explicit choice first, then what the phone asks for. */
export function pickLang(chosen, acceptLanguage) {
  if (LANGS.includes(chosen)) return chosen;
  const wanted = String(acceptLanguage || '')
    .split(',')
    .map((part) => {
      const [tag, q] = part.trim().split(';q=');
      return { code: tag.slice(0, 2).toLowerCase(), q: q === undefined ? 1 : Number(q) || 0 };
    })
    .sort((a, b) => b.q - a.q);
  return wanted.find((w) => LANGS.includes(w.code))?.code ?? 'en';
}

const LOCALES = { en: 'en-GB', ko: 'ko-KR', ja: 'ja-JP', zh: 'zh-CN', ru: 'ru-RU' };
export function formatDate(iso, lang) {
  if (lang === 'mn') return iso.slice(0, 10).replaceAll('-', '.');
  return new Intl.DateTimeFormat(LOCALES[lang], { dateStyle: 'long', timeZone: 'Asia/Ulaanbaatar' }).format(new Date(iso));
}
