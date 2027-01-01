// 買取ブログの画像枠（記事「車を高く売る方法は？」用）。
// 画像は Google Flow などで作り直したものを使う前提。ファイルを public/images/kaitori/blog/ に置くと、
// 次のビルドから枠の代わりに画像が表示される。画像はトリミングせず縦横比のまま表示する（車体を切らないため）（ファイルが無いあいだは、ファイル名・サイズ・代替テキストを書いた枠を表示）。
// 旧サイトの車両画像・粗い画像は使わない。実在の車種名・ナンバー・人物の顔が分かる画像は使わない。
import fs from 'node:fs';
import path from 'node:path';

export const BLOG_IMAGE_DIR = '/images/kaitori/blog';

export type BlogImage = {
  key: string;
  file: string;
  /** 推奨サイズ（px） */
  w: number;
  h: number;
  alt: string;
  caption?: string;
  /** 置く場所（記事内の見出し） */
  where: string;
  /** 生成用プロンプト案（日本語の意図＋英語プロンプト） */
  prompt: string;
  /** 提供済みの画像（Google Flow で作り直したもの）。縦横比は元の画像のまま（車体を切らないため） */
  provided?: boolean;
};

const BASE_STYLE = 'clean natural daylight, soft shadows, photorealistic, calm teal and white palette, no text, no logos, no license plate, no brand emblem, no recognizable faces';

export const TAKAKU_URU_IMAGES: BlogImage[] = [
  {
    key: 'hero', file: 'takaku-uru-hero.webp', w: 1264, h: 848, where: '記事の先頭（H1の下）', provided: true,
    alt: '駐車場に停めた白い車の横で、スマートフォンで査定額の目安を確認する女性',
    prompt: `A person standing next to a clean mid-size family car in a bright residential parking lot, looking at a smartphone, seen from behind or side so the face is not visible, generic car with no badge, ${BASE_STYLE}, 16:9`,
  },
  {
    key: 'soba', file: 'takaku-uru-online-check.webp', w: 1600, h: 900, where: '「自分の車がいくらで売れそうか、ネットで調べられる？」',
    alt: 'スマートフォンで車の査定フォームに年式や走行距離を入力している手元',
    caption: '年式・走行距離などを入力すると、目安を確認できます（画面はイメージ）',
    prompt: `Close-up of hands holding a smartphone showing a simple abstract form UI with input fields and selection chips (no readable text, no numbers), car key on a wooden table in background, ${BASE_STYLE}, 16:9`,
  },
  {
    key: 'hyoujun', file: 'takaku-uru-meter.webp', w: 1600, h: 900, where: '「ネット査定の金額は、どんな車を前提にしている？」',
    alt: '車のメーターまわり。走行距離は査定の前提になる項目のひとつ',
    prompt: `Clean car instrument cluster close-up, odometer area softly blurred so no exact numbers are readable, modern interior, ${BASE_STYLE}, 16:9`,
  },
  {
    key: 'shufuku', file: 'takaku-uru-frame.webp', w: 1600, h: 900, where: '「修復歴とは？」',
    alt: '車の骨格部分（フレーム・ピラーなど）を示した図',
    caption: '修復歴は、骨格部分を修理した跡のこと（図はイメージ）',
    prompt: `Simple flat vector illustration of a generic car body in side and three-quarter view, with the structural frame parts (pillars, side members, floor, cross members) highlighted in teal, other panels in light gray, white background, no text labels, no logos, no brand emblem, minimal and clean, 16:9`,
  },
  {
    key: 'junbi', file: 'takaku-uru-prep.webp', w: 1600, h: 900, where: '「売る前にできる準備は？」',
    alt: '整備記録簿とスペアキー、取扱説明書をそろえて机に並べたところ',
    prompt: `Neatly arranged on a light wooden table: a closed maintenance record booklet, a car owner's manual, a spare car key, a microfiber cloth, top-down view, no readable text or logos, ${BASE_STYLE}, 16:9`,
  },
  {
    key: 'satei', file: 'takaku-uru-inspection.webp', w: 1264, h: 848, where: '「状態が良ければ、ネット査定より高くなることはある？」', provided: true,
    alt: '屋内で、担当者がしゃがんで車の状態を確認し、持ち主がそばで見守っている様子',
    caption: '実際の査定では、ネットでは分からない車の状態を確認します',
    prompt: `A staff member in a plain navy polo shirt inspecting the side panel of a clean silver car with a tablet in hand, outdoors, face not visible (shot from behind or cropped), generic car with no badge, ${BASE_STYLE}, 16:9`,
  },
  {
    key: 'soudan', file: 'takaku-uru-consult.webp', w: 1264, h: 848, where: '「買取と自分で出品、どちらがいい？」', provided: true,
    alt: '担当者がスマートフォンの画面を見せながら、車の持ち主の二人に査定の内容を説明している様子',
    caption: '査定額の理由や売り方の違いは、担当者にご相談ください',
    prompt: '（提供画像：Google Flow で作成済み）',
  },
];

function exists(file: string): boolean {
  try {
    return fs.existsSync(path.join(process.cwd(), 'public', BLOG_IMAGE_DIR, file));
  } catch {
    return false;
  }
}

const escAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 画像（ファイルがあれば）または差し込み待ちの枠。 */
export function blogFigure(img: BlogImage, opts: { eager?: boolean } = {}): string {
  const cap = img.caption ? `<figcaption>${escAttr(img.caption)}</figcaption>` : '';
  if (exists(img.file)) {
    return `<figure class="fig" data-img="${img.key}"><img src="${BLOG_IMAGE_DIR}/${img.file}" alt="${escAttr(img.alt)}" width="${img.w}" height="${img.h}" ${opts.eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" />${cap}</figure>`;
  }
  return `<figure class="fig" data-img="${img.key}" data-img-slot><div class="ph" role="img" aria-label="${escAttr(img.alt)}"><b>画像の枠（差し込み待ち）</b><span>public${BLOG_IMAGE_DIR}/${img.file}</span><span>${img.w}×${img.h}・WebP</span><span>代替テキスト：${escAttr(img.alt)}</span></div>${cap}</figure>`;
}

export const imageByKey = (key: string) => {
  const i = TAKAKU_URU_IMAGES.find((x) => x.key === key);
  if (!i) throw new Error(`unknown image ${key}`);
  return i;
};
