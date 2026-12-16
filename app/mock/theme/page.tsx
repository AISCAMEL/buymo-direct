import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Search, Car, Store, ClipboardCheck, Handshake, GraduationCap, MessagesSquare, Megaphone, MapPin } from 'lucide-react';
import { MockNotice } from '@/components/MockNotice';
import {
  THEME_KEYS, THEME_VARIANTS, YELLOW_CANDIDATES, ON_YELLOW_TEXT, BASE_COLORS,
  themeFrom, yellowFrom, variantSpec, contrast, type ThemeVariant, type YellowKey,
} from '@/lib/theme-mock';

// 全体の配色モック：マスタードイエローを差し色として入れた 3 案を、同じページで切り替えて比べる。
// 本番のページ（ヘッダー・フッター・各ページ）の見た目は変えない。ここに描いているのは見本の枠。
export const metadata = { title: '配色モック（イエローの差し色）｜BUYMO', robots: { index: false, follow: false } };

type P = { v: ThemeVariant; y: { code: string; soft: string } };

const href = (v: string, c: YellowKey) => `/mock/theme?v=${v}&c=${c}#compare`;

/* ---------- 見本の部品（案ごとに太さ・濃さだけが変わる） ---------- */

function H2({ v, y, children }: P & { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xl font-black leading-snug text-navy-800 sm:text-2xl">{children}</h3>
      <span data-h2-line aria-hidden className="block rounded-full" style={{ width: v.h2Line.w, height: v.h2Line.px, background: y.code }} />
    </div>
  );
}

function Card({ v, y, children, className = '' }: P & { children: React.ReactNode; className?: string }) {
  return (
    <div data-card-top={v.cardTop} className={`overflow-hidden rounded-2xl border border-slate-200 bg-white ${className}`} style={v.cardTop ? { borderTop: `${v.cardTop}px solid ${y.code}` } : undefined}>
      {children}
    </div>
  );
}

function Badge({ v, y, children }: P & { children: React.ReactNode }) {
  const style =
    v.badge === 'solid' ? { background: y.code, color: ON_YELLOW_TEXT, borderColor: y.code }
    : v.badge === 'soft' ? { background: y.soft, color: ON_YELLOW_TEXT, borderColor: y.soft }
    : { background: '#fff', color: ON_YELLOW_TEXT, borderColor: y.code };
  return <span data-badge={v.badge} className="inline-flex w-fit items-center rounded-full border px-2.5 py-0.5 text-xs font-black" style={style}>{children}</span>;
}

function CtaPair({ v, y, main, sub, dark = false }: P & { main: string; sub: string; dark?: boolean }) {
  const subEl =
    v.ctaSub === 'solid' ? (
      <span data-cta-sub="solid" className="inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3.5 font-black" style={{ background: y.code, color: ON_YELLOW_TEXT }}>{sub}</span>
    ) : v.ctaSub === 'outline' ? (
      <span data-cta-sub="outline" className={`inline-flex items-center justify-center gap-2 rounded-2xl border-2 px-5 py-3 font-black ${dark ? 'bg-white' : 'bg-white'}`} style={{ borderColor: y.code, color: ON_YELLOW_TEXT }}>{sub}</span>
    ) : (
      <span data-cta-sub="link" className={`inline-flex items-center justify-center px-1 py-2 font-black underline decoration-2 underline-offset-[6px] ${dark ? 'text-white' : 'text-navy-800'}`} style={{ textDecorationColor: y.code }}>{sub}</span>
    );
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <span className="inline-flex items-center justify-center gap-2 rounded-2xl bg-navy-500 px-5 py-3.5 font-black text-white">{main}<ArrowRight className="h-4 w-4" aria-hidden /></span>
      {subEl}
    </div>
  );
}

function StepDot({ v, y, n }: P & { n: number }) {
  return v.stepDot
    ? <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-black" style={{ background: y.code, color: ON_YELLOW_TEXT }}>{n}</span>
    : <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy-500 text-sm font-black text-white">{n}</span>;
}

function Placeholder({ label }: { label: string }) {
  return <div className="flex aspect-[4/3] items-center justify-center bg-navy-50 text-xs font-bold text-slate-500">{label}</div>;
}

/** 各ページの見本の見出し（どのページの見本か、と実際のページへのリンク） */
function PageLabel({ name, path }: { name: string; path: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-dashed border-slate-300 pb-2">
      <p className="text-xs font-black tracking-widest text-slate-500">見本｜{name}</p>
      <Link href={path} className="text-xs font-bold text-navy-600 underline underline-offset-4">今のページ（{path}）を見る</Link>
    </div>
  );
}

/* ---------- ページ ---------- */

export default async function ThemeMockPage({ searchParams }: { searchParams: Promise<{ v?: string | string[]; c?: string | string[] }> }) {
  const sp = await searchParams;
  const v = themeFrom(sp.v);
  const ck = yellowFrom(sp.c);
  const y = YELLOW_CANDIDATES[ck];
  const p: P = { v, y };

  return (
    <div className="-mx-4 -mt-6 bg-[#F4F8F7] pb-14" data-theme-variant={v.key} data-yellow={ck}>
      <div className="mx-auto flex max-w-5xl flex-col gap-5 px-4 pt-4">
        <MockNotice>
          本番のページの見た目は変えていません。ここに並べたのは各ページの見本です。イエローの色は<b>仮置き</b>です（指定色のカラーコードが資料・現行コードで確認できなかったため）。車両・店舗はサンプルです。
        </MockNotice>

        <div>
          <h1 className="text-2xl font-black text-navy-800 sm:text-3xl">配色モック：マスタードイエローの差し色</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">
            土台は今のBUYMOの色（白〜淡いミントグレーの背景、ダークティールの文字、ティールグリーンの主ボタン）。イエローは線・バッジ・補助ボタンなど、効く場所にだけ使います。白文字をイエローの上に置く組み合わせは使っていません。
          </p>
        </div>

        {/* 切り替え */}
        <div id="compare" className="flex scroll-mt-20 flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-sm font-black text-navy-800">案を切り替える（URL：<code className="break-all">?v=a|b|c</code>）</p>
          <nav aria-label="案の切り替え" className="grid grid-cols-3 gap-2" data-variant-switch>
            {THEME_KEYS.map((k) => {
              const on = k === v.key;
              return (
                <Link key={k} href={href(k, ck)} scroll={false} aria-current={on ? 'page' : undefined} data-variant-link={k}
                  className={`rounded-xl border-2 px-2 py-2.5 text-center text-sm font-black leading-tight ${on ? 'border-navy-700 bg-navy-700 text-white' : 'border-slate-200 bg-white text-navy-800 hover:border-navy-400'}`}>
                  {THEME_VARIANTS[k].name.replace('：', '\n').split('\n').map((s, i) => <span key={i} className={i ? 'block text-[11px] font-bold sm:text-xs' : 'block'}>{s}</span>)}
                </Link>
              );
            })}
          </nav>
          <p className="text-sm font-black text-navy-800">イエローの候補（URL：<code className="break-all">?c=mustard|lp</code>）</p>
          <nav aria-label="色の候補" className="grid grid-cols-2 gap-2" data-yellow-switch>
            {(Object.keys(YELLOW_CANDIDATES) as YellowKey[]).map((k) => {
              const on = k === ck; const c = YELLOW_CANDIDATES[k];
              return (
                <Link key={k} href={href(v.key, k)} scroll={false} aria-current={on ? 'page' : undefined} data-yellow-link={k}
                  className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-bold ${on ? 'border-navy-700 text-navy-800' : 'border-slate-200 text-slate-600'}`}>
                  <span aria-hidden className="h-5 w-5 shrink-0 rounded-full border border-black/10" style={{ background: c.code }} />
                  <span className="min-w-0">{c.label}<span className="block text-xs font-normal">{c.code}（仮置き）</span></span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* いまの案の説明 */}
        <section aria-labelledby="spec" className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4" data-spec>
          <h2 id="spec" className="text-lg font-black text-navy-800">{v.name}</h2>
          <p className="text-sm text-slate-700">{v.summary}</p>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {variantSpec(v).map((s) => (
              <div key={s.where} className="flex flex-col border-b border-slate-100 pb-2">
                <dt className="text-xs font-bold text-slate-500">{s.where}</dt>
                <dd className="font-bold text-navy-800">{s.how}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {/* ===== 共通ヘッダーの見本 ===== */}
      <div className="mx-auto mt-8 max-w-5xl px-4">
        <PageLabel name="共通ヘッダー（全ページ）" path="/" />
      </div>
      <div className="mx-auto mt-3 max-w-5xl px-4">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex h-14 items-center justify-between gap-2 px-4">
            <Image src="/brand/buymo-logo.png" alt="BUYMO" width={1089} height={559} className="h-8 w-auto" />
            <div className="flex items-center gap-3 text-sm font-bold text-navy-800">
              <span className="hidden sm:inline">車をさがす</span>
              <span className="hidden sm:inline">売る</span>
              <span>ログイン</span>
              <span className="rounded-full bg-navy-500 px-3 py-1.5 text-xs text-white sm:text-sm">無料で査定する</span>
            </div>
          </div>
          <div data-header-line aria-hidden style={{ height: v.headerLine.px, background: y.code, opacity: v.headerLine.opacity }} />
        </div>
      </div>

      <div className="mx-auto mt-10 flex max-w-5xl flex-col gap-14 px-4">
        {/* ===== トップページ ===== */}
        <section className="flex flex-col gap-5" data-sample="top">
          <PageLabel name="トップページ" path="/" />
          <div className="flex flex-col gap-4 rounded-[18px] bg-navy-900 p-6 text-white sm:p-10">
            <Badge {...p}>車の個人売買・買取・掲載</Badge>
            <p className="text-2xl font-black leading-tight sm:text-4xl">車を売る人と、買う人を、まっすぐつなぐ。</p>
            <p className="max-w-xl text-sm text-white/85">（見本の文言）探す・売る・査定する、をひとつの場所で。</p>
            <CtaPair {...p} main="無料で査定する" sub="車をさがす" dark />
          </div>
          <H2 {...p}>BUYMOでできること</H2>
          <div className="grid gap-3 sm:grid-cols-3">
            {[{ i: Search, t: '車をさがす', b: '個人・販売店の車をまとめて検索' }, { i: ClipboardCheck, t: '無料で査定', b: '目安の金額を、まずは無料で' }, { i: Store, t: '店舗をさがす', b: '近くの掲載店・加盟店を見る' }].map((x) => (
              <Card key={x.t} {...p} className="flex gap-3 p-5">
                <x.i className="mt-0.5 h-5 w-5 shrink-0 text-navy-500" aria-hidden />
                <div><p className="font-black text-navy-800">{x.t}</p><p className="mt-1 text-sm text-slate-600">{x.b}</p></div>
              </Card>
            ))}
          </div>
        </section>

        {/* ===== 車両検索 ===== */}
        <section className="flex flex-col gap-5" data-sample="search">
          <PageLabel name="車両検索" path="/listings" />
          <H2 {...p}>車をさがす</H2>
          <div className="flex flex-wrap gap-2">
            {['軽自動車', 'SUV', 'ミニバン', '〜100万円', '福島県'].map((t, i) => (
              <span key={t} className={`rounded-full border px-3 py-1.5 text-sm font-bold ${i === 1 ? 'border-navy-500 bg-navy-50 text-navy-800' : 'border-slate-200 bg-white text-slate-700'}`}>{t}</span>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {['A', 'B', 'C'].map((s, i) => (
              <Card key={s} {...p}>
                <Placeholder label={`車両画像（サンプル${s}）`} />
                <div className="flex flex-col gap-2 p-4">
                  <Badge {...p}>{i === 2 ? 'BUYMO加盟店' : 'BUYMO掲載店'}</Badge>
                  <p className="font-black text-navy-800">車両サンプル{s}</p>
                  <p className="text-sm text-slate-600">年式・走行距離（サンプル）</p>
                  <p className="text-lg font-black text-navy-800">価格（サンプル）</p>
                </div>
              </Card>
            ))}
          </div>
        </section>

        {/* ===== 無料査定 ===== */}
        <section className="flex flex-col gap-5" data-sample="satei">
          <PageLabel name="無料査定" path="/sell" />
          <H2 {...p}>かんたん無料査定</H2>
          <ol className="grid gap-3 sm:grid-cols-3">
            {['車の情報を入力', '目安の金額を確認', '担当者と相談'].map((t, i) => (
              <li key={t}><Card {...p} className="flex items-center gap-3 p-4"><StepDot {...p} n={i + 1} /><span className="font-bold text-navy-800">{t}</span></Card></li>
            ))}
          </ol>
          <Card {...p} className="flex flex-col gap-3 p-5">
            {['メーカー', '車種', '年式', '走行距離'].map((l) => (
              <div key={l} className="flex flex-col gap-1">
                <span className="text-xs font-bold text-slate-500">{l}</span>
                <span className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-400">選択してください（見本）</span>
              </div>
            ))}
            <CtaPair {...p} main="査定の目安を見る" sub="チャットで相談する" />
          </Card>
        </section>

        {/* ===== 掲載店募集 ===== */}
        <section className="flex flex-col gap-5" data-sample="for-shops">
          <PageLabel name="掲載店募集" path="/for-shops" />
          <div className="flex flex-col gap-3 rounded-[18px] bg-navy-700 p-6 text-white sm:p-8">
            <Badge {...p}>BUYMO Direct 掲載店募集</Badge>
            <p className="text-2xl font-black leading-tight sm:text-3xl">媒体費を増やさずに、在庫を見てもらう入口を増やす。</p>
            <CtaPair {...p} main="掲載を申し込む" sub="流れ・必要書類を見る" dark />
          </div>
          <H2 {...p}>費用のしくみ</H2>
          <div className="grid gap-3 sm:grid-cols-3">
            {[['在庫の掲載', '無料'], ['お客様からの問い合わせ', '成果課金'], ['単価・請求の方法', '個別にご案内']].map(([t, val]) => (
              <Card key={t} {...p} className="p-5"><p className="text-xs font-bold text-slate-500">{t}</p><p className="mt-1 text-2xl font-black text-navy-800">{val}</p></Card>
            ))}
          </div>
        </section>

        {/* ===== 加盟店LP ===== */}
        <section className="flex flex-col gap-5" data-sample="fc">
          <PageLabel name="加盟店LP" path="/fc" />
          <H2 {...p}>加盟店だけの特典</H2>
          <div className="grid gap-3 sm:grid-cols-2">
            {[{ i: GraduationCap, t: '研修' }, { i: Handshake, t: '買取案件の配分' }, { i: Megaphone, t: '優先表示' }, { i: MessagesSquare, t: '加盟店バッジ' }].map((x) => (
              <Card key={x.t} {...p} className="flex items-center gap-3 p-5">
                <x.i className="h-5 w-5 shrink-0 text-navy-500" aria-hidden />
                <p className="font-black text-navy-800">{x.t}</p>
              </Card>
            ))}
          </div>
          <CtaPair {...p} main="資料請求・セミナーに申し込む" sub="加盟までの流れを見る" />
        </section>

        {/* ===== 店舗一覧 ===== */}
        <section className="flex flex-col gap-5" data-sample="dealers">
          <PageLabel name="店舗一覧" path="/dealers" />
          <H2 {...p}>店舗をさがす</H2>
          <div className="grid gap-3 sm:grid-cols-2">
            {[{ n: '店舗サンプルA', b: 'BUYMO加盟店' }, { n: '店舗サンプルB', b: 'BUYMO掲載店' }].map((s) => (
              <Card key={s.n} {...p} className="flex flex-col gap-2 p-5">
                <Badge {...p}>{s.b}</Badge>
                <p className="flex items-center gap-2 font-black text-navy-800"><Car className="h-5 w-5 text-navy-500" aria-hidden />{s.n}</p>
                <p className="flex items-center gap-1 text-sm text-slate-600"><MapPin className="h-4 w-4" aria-hidden />所在地（サンプル）</p>
              </Card>
            ))}
          </div>
        </section>
      </div>

      {/* ===== 共通フッターの見本 ===== */}
      <div className="mx-auto mt-14 max-w-5xl px-4">
        <PageLabel name="共通フッター（全ページ）" path="/" />
        <div className="mt-3 overflow-hidden rounded-2xl bg-navy-700 px-5 py-8 text-sm text-navy-200">
          <div className="flex flex-wrap gap-x-6 gap-y-2 font-bold text-white"><span>会社概要</span><span>よくある質問</span><span>お問い合わせ</span></div>
          <div data-footer-line aria-hidden className="my-6" style={{ height: v.footerLine, background: y.code }} />
          <p>© BUYMO（見本）</p>
        </div>
      </div>

      {/* ===== 3案の違い・色と読みやすさ ===== */}
      <div className="mx-auto mt-14 flex max-w-5xl flex-col gap-6 px-4">
        <section aria-labelledby="diff" className="flex flex-col gap-3" data-diff>
          <h2 id="diff" className="text-xl font-black text-navy-800">3案の違い（どこに・どの太さ／濃さ）</h2>
          <div className="grid gap-3 md:grid-cols-3">
            {THEME_KEYS.map((k) => (
              <div key={k} className={`flex flex-col gap-2 rounded-2xl border-2 bg-white p-4 ${k === v.key ? 'border-navy-700' : 'border-slate-200'}`}>
                <p className="font-black text-navy-800">{THEME_VARIANTS[k].name}{k === v.key && <span className="ml-2 text-xs text-navy-500">表示中</span>}</p>
                <ul className="flex flex-col gap-1 text-sm text-slate-700">
                  {variantSpec(THEME_VARIANTS[k]).map((s) => <li key={s.where}><b className="text-navy-800">{s.where}：</b>{s.how}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="colors" className="flex flex-col gap-3" data-colors>
          <h2 id="colors" className="text-xl font-black text-navy-800">使った色（イエローは仮置き）と読みやすさ</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {[...BASE_COLORS.map((c) => ({ ...c, note: '現行の色' })),
              ...Object.values(YELLOW_CANDIDATES).flatMap((c) => [
                { label: `${c.label}（線・バッジ地）`, code: c.code, note: `${c.note}／濃い文字 ${ON_YELLOW_TEXT} とのコントラスト ${contrast(c.code, ON_YELLOW_TEXT)}:1` },
                { label: `${c.label}（淡い地）`, code: c.soft, note: `濃い文字とのコントラスト ${contrast(c.soft, ON_YELLOW_TEXT)}:1` },
              ])].map((c) => (
              <li key={c.label + c.code} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
                <span aria-hidden className="h-9 w-9 shrink-0 rounded-lg border border-black/10" style={{ background: c.code }} />
                <span className="min-w-0 text-sm"><b className="text-navy-800">{c.label}</b> <code>{c.code}</code><span className="block text-xs text-slate-600">{c.note}</span></span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-slate-600">イエローは文字色には使っていません（白地のイエロー文字は読みにくいため）。イエロー地・淡いイエロー地の上は、すべて濃い文字 {ON_YELLOW_TEXT} です。読みやすさの目安は 4.5:1 以上です。</p>
        </section>

        <Link href="/mock" className="inline-flex w-fit items-center gap-1 font-bold text-navy-600 underline underline-offset-4">モック目次へ戻る<ArrowRight className="h-4 w-4" aria-hidden /></Link>
      </div>
    </div>
  );
}
