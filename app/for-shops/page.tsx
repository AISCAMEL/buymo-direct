import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Phone, MessageCircle, Check, Sparkles, Minus, CircleHelp, Users, Handshake, Building2, RefreshCw, MessagesSquare, Wallet } from 'lucide-react';
import { MockNotice } from '@/components/MockNotice';
import { ShopClassBadge } from '@/components/ShopClassBadge';
import { ActorLegend, MockFlow, CampaignTimeline } from '@/components/MockFlow';
import { PHONE_DISPLAY, PHONE_TEL, PHONE_HOURS, LINE_URL } from '@/lib/contact';
import { LISTING_FLOW, FRANCHISE_FLOW } from '@/lib/shop-flows';
import { SHOP_TABS, SHOP_TAB_LABEL, SHOP_TAB_CONTENT, LISTING_PASONA as LP, shopTabFrom, shopTabHref, type ShopTab } from '@/lib/shop-tabs';

// BUYMO Direct 掲載店募集（第1段階のモック）。上部の種別タブで「BUYMO掲載店（通常の無料会員）」と「BUYMO加盟店」を切り替える。
// 種別は ?type=listing（初期表示）／?type=franchise。タブはリンクなので、JavaScript なしでも切り替わり、URL を共有できる。
// 金額（問い合わせの単価・加盟の費用）は載せない。掲載店側には加盟店の特典を出さない。
// 掲載店タブは PASONA（悩み→共感→解決→提案→対象→行動）の順。加盟店タブは /fc の要約のまま（PASONA にはしていない）。
export const metadata = {
  title: 'BUYMO Direct 掲載店募集｜中古車販売店・買取店の方へ',
  description: 'BUYMO Directに在庫を無料で掲載できます。費用がかかるのは、お客様から問い合わせが届いたときだけの成果課金です。中古車販売店・買取店の方の掲載申込を受け付けています。',
  robots: { index: false, follow: false },
};

const LISTING_FAQ = [
  { q: '掲載に費用はかかりますか？', a: '掲載は無料です。費用がかかるのは、お客様から問い合わせが届いたときだけです（成果課金）。' },
  { q: '問い合わせ1件あたりの費用は？', a: '単価・請求の方法・対象となる問い合わせの条件は、審査の際に個別にご案内します。' },
  { q: '申し込めるのはどんなお店ですか？', a: '中古車の販売店・買取店など、古物商許可をお持ちの事業者の方です。' },
  { q: 'ほかの中古車情報サイトと一緒に使えますか？', a: 'はい。いまお使いの媒体はそのままに、在庫を見てもらう入口のひとつとして追加でお使いいただけます。' },
  { q: '掲載すれば、問い合わせは必ず来ますか？', a: 'お約束はできません。BUYMO Directは、在庫を見てもらえる入口を増やし、問い合わせの機会を広げるためのサービスです。' },
];

function Tabs({ active }: { active: ShopTab }) {
  return (
    <div id="tabs" className="scroll-mt-20 grid grid-cols-2 gap-2" role="tablist" aria-label="お店の種別">
      {SHOP_TABS.map((t) => {
        const on = t === active;
        return (
          <Link
            key={t}
            href={shopTabHref(t)}
            scroll={false}
            role="tab"
            id={`tab-${t}`}
            aria-selected={on}
            aria-controls={`panel-${t}`}
            data-tab={t}
            className={`flex min-w-0 flex-col items-center gap-0.5 rounded-2xl border-2 px-2 py-3 text-center transition-colors ${
              on ? 'border-navy-700 bg-navy-700 text-white' : 'border-navy-200 bg-white text-navy-800 hover:border-navy-400'
            }`}
          >
            <span className="text-[15px] font-black leading-tight sm:text-lg">{SHOP_TAB_LABEL[t].name}</span>
            <span className={`text-[11px] font-bold sm:text-xs ${on ? 'text-white/80' : 'text-slate-500'}`}>{SHOP_TAB_LABEL[t].sub}</span>
          </Link>
        );
      })}
    </div>
  );
}

function H2({ id, children }: { id: string; children: React.ReactNode }) {
  return <h2 id={id} className="text-2xl font-black text-navy-800 sm:text-3xl">{children}</h2>;
}

/** モック用：PASONA のどこに当たるかの小さな印（本番では外す） */
function Pasona({ k, label }: { k: string; label: string }) {
  return (
    <span data-pasona={k} className="w-fit rounded-md border border-dashed border-coral-500 px-2 py-0.5 text-[11px] font-bold text-coral-500">
      構成メモ：{k}｜{label}
    </span>
  );
}

const ENTRANCE_ICON = [Users, Handshake, Building2];
const BALANCE_ICON = [RefreshCw, MessagesSquare, Wallet];

function ListingBody() {
  const c = SHOP_TAB_CONTENT.listing;
  return (
    <>
      {/* P：悩み */}
      <section aria-labelledby="p-h" className="flex flex-col gap-4" data-section="problem">
        <Pasona k="P" label="Problem 悩み" />
        <H2 id="p-h">{LP.problem.title}</H2>
        <ul className="grid gap-3 sm:grid-cols-3">
          {LP.problem.items.map((t) => (
            <li key={t} className="card flex gap-3 p-5">
              <CircleHelp className="mt-0.5 h-5 w-5 shrink-0 text-coral-500" aria-hidden />
              <p className="text-sm font-bold leading-relaxed text-navy-800">{t}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* A：共感 */}
      <section aria-labelledby="a-h" className="flex flex-col gap-4 rounded-[18px] bg-navy-50 p-6 sm:p-8" data-section="affinity">
        <Pasona k="A" label="Affinity 共感" />
        <h2 id="a-h" className="text-xl font-black text-navy-800 sm:text-2xl">{LP.affinity.title}</h2>
        <p className="text-sm leading-relaxed text-slate-700">{LP.affinity.body}</p>
        <ul className="grid gap-3 sm:grid-cols-3">
          {LP.affinity.balance.map((b, i) => {
            const Icon = BALANCE_ICON[i];
            return (
              <li key={b.t} className="flex gap-3 rounded-2xl bg-white p-4">
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-navy-500" aria-hidden />
                <div><p className="font-black text-navy-800">{b.t}</p><p className="mt-1 text-sm text-slate-600">{b.b}</p></div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* S：解決 */}
      <section id="solution" aria-labelledby="s-h" className="scroll-mt-20 flex flex-col gap-4" data-section="solution">
        <Pasona k="S" label="Solution 解決" />
        <H2 id="s-h">{LP.solution.title}</H2>
        <p className="text-sm leading-relaxed text-slate-700">{LP.solution.body}</p>
        <p className="text-sm font-black text-navy-800">在庫を見てもらえる入口</p>
        <ul className="grid gap-3 sm:grid-cols-3" data-entrances>
          {LP.solution.entrances.map((e, i) => {
            const Icon = ENTRANCE_ICON[i];
            return (
              <li key={e.t} className="card flex flex-col gap-2 p-5">
                <Icon className="h-6 w-6 text-accent-600" aria-hidden />
                <p className="font-black text-navy-800">{e.t}</p>
                <p className="text-sm leading-relaxed text-slate-600">{e.b}</p>
              </li>
            );
          })}
        </ul>
        <p className="text-sm text-slate-600">{LP.solution.entrancesNote}</p>
        <p className="w-fit rounded-lg border border-dashed border-coral-500 px-3 py-1.5 text-xs font-bold text-coral-500">要確認：{LP.solution.entrancesTodo}</p>

        <p id="price" className="mt-2 scroll-mt-20 text-sm font-black text-navy-800">費用のしくみ</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {LP.solution.pricing.map((x, i) => (
            <div key={x.t} className={`card p-5 ${i === 1 ? 'border-2 border-accent-200' : ''}`}>
              <p className="text-xs font-bold text-slate-500">{x.t}</p>
              <p className="mt-1 text-2xl font-black text-navy-800">{x.v}</p>
              <p className="mt-2 text-sm text-slate-600">{x.b}</p>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-1 rounded-2xl border-2 border-dashed border-slate-300 p-4" data-stats-placeholder>
          <p className="text-xs font-bold text-slate-500">{LP.solution.stats.label}</p>
          <p className="text-sm font-bold text-slate-500">{LP.solution.stats.placeholder}</p>
        </div>
      </section>

      {/* O：提案 */}
      <section id="offer" aria-labelledby="o-h" className="scroll-mt-20 flex flex-col gap-4" data-section="offer">
        <Pasona k="O" label="Offer 提案" />
        <H2 id="o-h">{LP.offer.title}</H2>
        <div className="flex flex-col gap-3 rounded-2xl bg-navy-700 p-5 text-white sm:flex-row sm:items-center sm:gap-5">
          <p className="text-3xl font-black text-gold-500 sm:text-4xl">掲載無料</p>
          <p className="text-sm leading-relaxed text-white/90">{LP.offer.lead}</p>
        </div>
        <CampaignTimeline />
      </section>

      {/* N：対象を絞る */}
      <section aria-labelledby="n-h" className="flex flex-col gap-4" data-section="narrow">
        <Pasona k="N" label="Narrow 対象" />
        <H2 id="n-h">{LP.narrow.title}</H2>
        <ul className="grid gap-3 sm:grid-cols-3" data-section="whom">
          {c.forWhom.map((w) => <li key={w} className="card px-5 py-4 font-bold text-navy-800">{w}</li>)}
        </ul>
        <p className="text-sm text-slate-600">{c.forWhomNote}</p>
        <ul className="grid gap-3 sm:grid-cols-3" data-section="can">
          {c.can.map((x) => (
            <li key={x.t} className="card flex gap-3 p-5">
              <Check className="mt-0.5 h-5 w-5 shrink-0 text-accent-600" aria-hidden />
              <div><p className="font-black text-navy-800">{x.t}</p><p className="mt-1 text-sm leading-relaxed text-slate-600">{x.b}</p></div>
            </li>
          ))}
        </ul>
        <div className="flex gap-3 rounded-2xl bg-slate-50 p-5" data-section="perks" data-perks="none">
          <Minus className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" aria-hidden />
          <div className="flex flex-col gap-2 text-sm leading-relaxed text-slate-700">
            <p className="font-black text-navy-800">特典なし（無料会員）</p>
            <p>{c.perksNone}</p>
            <p className="flex flex-wrap items-center gap-2">表示例：<ShopClassBadge cls="listing" size="sm" /></p>
          </div>
        </div>
        <p className="text-sm text-slate-600">
          {LP.narrow.note.split('「BUYMO加盟店」')[0]}
          <Link href={shopTabHref('franchise')} scroll={false} className="font-bold text-navy-600 underline">「BUYMO加盟店」</Link>
          {LP.narrow.note.split('「BUYMO加盟店」')[1]}
        </p>
      </section>

      {/* A：行動 */}
      <section aria-labelledby="steps" className="flex flex-col gap-4" data-section="flow">
        <Pasona k="A" label="Action 行動" />
        <H2 id="steps">{LP.action.title}</H2>
        <ol className="flex flex-wrap gap-2" data-action-steps>
          {LP.action.steps.map((t, i) => (
            <li key={t} className="flex items-center gap-2 rounded-full border border-navy-100 bg-white px-3 py-1.5 text-sm font-bold text-navy-800">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-navy-600 text-[11px] text-white">{i + 1}</span>{t}
            </li>
          ))}
        </ol>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href={c.cta.href} data-cta="listing" className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gold-500 px-6 py-4 font-black text-[#2E2408] hover:opacity-90">
            {c.cta.label} <ArrowRight className="h-5 w-5" />
          </Link>
          <Link href={c.flowHref} className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-navy-200 px-6 py-4 font-black text-navy-800 hover:border-navy-400">
            資料・掲載ガイドラインと流れを見る
          </Link>
        </div>
        <div className="card flex flex-col gap-1 p-4 text-sm text-slate-700">
          <p className="font-black text-navy-800">必要書類（予定）</p>
          <ul className="list-disc pl-5">{LP.action.docs.map((d) => <li key={d}>{d}</li>)}</ul>
          <p className="text-xs text-slate-500">{LP.action.docsNote}</p>
        </div>
        <p className="text-sm font-black text-navy-800">くわしい流れ（誰が何をするか）</p>
        <ActorLegend />
        <MockFlow steps={LISTING_FLOW} />
      </section>

      <section aria-labelledby="faq" className="flex flex-col gap-3">
        <H2 id="faq">よくあるご質問</H2>
        {LISTING_FAQ.map((f) => (
          <details key={f.q} className="card p-4">
            <summary className="cursor-pointer font-bold text-navy-800">{f.q}</summary>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{f.a}</p>
          </details>
        ))}
      </section>
    </>
  );
}

export default async function ForShopsPage({ searchParams }: { searchParams: Promise<{ type?: string | string[] }> }) {
  const tab = shopTabFrom((await searchParams).type);
  const c = SHOP_TAB_CONTENT[tab];
  const isFc = tab === 'franchise';
  const other: ShopTab = isFc ? 'listing' : 'franchise';

  return (
    <div className="-mx-4 -mt-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 pt-4">
        <MockNotice>
          申込ボタンは見た目の確認用で、送信はできません。費用の金額は、このページには載せない方針です。
          タブは URL で指定できます（<code className="break-all">?type=listing</code>／<code className="break-all">?type=franchise</code>）。指定がないときは「BUYMO掲載店」を表示します。
        </MockNotice>
        <div className="flex flex-col gap-2">
          <p className="text-sm font-black text-navy-800">BUYMOに参加するお店の方へ｜種別を選んでください</p>
          <Tabs active={tab} />
        </div>
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} data-panel={tab}>
        {/* ヒーロー（種別ごと） */}
        <section className={`relative mt-4 overflow-hidden text-white ${isFc ? 'bg-navy-800' : 'bg-navy-700'}`}>
          <Image src={isFc ? '/images/buymo/dealer-atmosphere.webp' : '/images/buymo/buy-card.webp'} alt="" fill priority className="object-cover opacity-20" sizes="100vw" />
          <div className="relative mx-auto flex max-w-5xl flex-col gap-4 px-5 py-12 sm:py-16">
            <p className="flex flex-wrap items-center gap-2 text-xs font-black tracking-widest text-gold-500 sm:text-sm">
              {isFc ? 'BUYMO加盟店募集' : 'BUYMO Direct 掲載店募集'}
              <span className="font-bold tracking-normal text-white/70">｜{isFc ? '車の買取フランチャイズ' : '中古車販売店・買取店の方へ'}</span>
            </p>
            <h1 className="text-3xl font-black leading-tight sm:text-5xl">{c.lead}</h1>
            <p className="max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base">{c.intro}</p>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link href={c.cta.href} data-cta={tab} className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gold-500 px-6 py-4 text-base font-black text-[#2E2408] hover:opacity-90">
                {c.cta.label} <ArrowRight className="h-5 w-5" />
              </Link>
              <span className="text-center text-xs text-white/80 sm:text-left sm:text-sm">{c.cta.note}</span>
            </div>
          </div>
        </section>

        <div className="mx-auto flex max-w-5xl flex-col gap-14 px-5 py-14">
          {isFc ? (
            <>
          {/* 対象者 */}
          <section aria-labelledby="whom" className="flex flex-col gap-4" data-section="whom">
            <H2 id="whom">対象になる方</H2>
            <ul className="grid gap-3 sm:grid-cols-3">
              {c.forWhom.map((w) => <li key={w} className="card px-5 py-4 font-bold text-navy-800">{w}</li>)}
            </ul>
            <p className="text-sm text-slate-600">{c.forWhomNote}</p>
          </section>

          {/* できること */}
          <section aria-labelledby="can" className="flex flex-col gap-4" data-section="can">
            <H2 id="can">{isFc ? '加盟店になると、できること' : '掲載店になると、できること'}</H2>
            <ul className="grid gap-3 sm:grid-cols-3">
              {c.can.map((x) => (
                <li key={x.t} className="card flex gap-3 p-5">
                  <Check className="mt-0.5 h-5 w-5 shrink-0 text-accent-600" aria-hidden />
                  <div><p className="font-black text-navy-800">{x.t}</p><p className="mt-1 text-sm leading-relaxed text-slate-600">{x.b}</p></div>
                </li>
              ))}
            </ul>
          </section>

          {/* 特典の有無 */}
          <section aria-labelledby="perks" className="flex flex-col gap-4" data-section="perks" data-perks={c.perks ? 'yes' : 'none'}>
            <H2 id="perks">特典</H2>
            {c.perks ? (
              <>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {c.perks.map((p) => (
                    <li key={p.t} className="flex gap-3 rounded-2xl border-2 border-gold-400 bg-gold-50 p-5">
                      <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-gold-600" aria-hidden />
                      <div><p className="font-black text-navy-800">{p.t}</p><p className="mt-1 text-sm leading-relaxed text-slate-700">{p.b}</p></div>
                    </li>
                  ))}
                </ul>
                <p className="flex flex-wrap items-center gap-2 text-sm text-slate-700">表示例：<ShopClassBadge cls="franchise" size="sm" /></p>
              </>
            ) : (
              <div className="flex gap-3 rounded-2xl bg-slate-50 p-5">
                <Minus className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" aria-hidden />
                <div className="flex flex-col gap-2 text-sm leading-relaxed text-slate-700">
                  <p className="font-black text-navy-800">特典なし（無料会員）</p>
                  <p>{c.perksNone}</p>
                  <p className="flex flex-wrap items-center gap-2">表示例：<ShopClassBadge cls="listing" size="sm" /></p>
                </div>
              </div>
            )}
          </section>

          {/* 費用のしくみ（金額は載せない） */}
          <section id="price" aria-labelledby="price-h" className="scroll-mt-20 flex flex-col gap-4">
            <H2 id="price-h">費用のしくみ</H2>
            {isFc ? (
              <div className="card p-5 text-sm text-slate-700">加盟の費用・契約の条件は、資料とセミナー、個別相談でくわしくご説明します。このページには金額を載せていません。</div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="card p-5"><p className="text-xs font-bold text-slate-500">在庫の掲載</p><p className="mt-1 text-2xl font-black text-navy-800">無料</p><p className="mt-2 text-sm text-slate-600">掲載は無料です。台数や期間で費用はかかりません。</p></div>
                <div className="card border-2 border-accent-200 p-5"><p className="text-xs font-bold text-slate-500">お客様からの問い合わせ</p><p className="mt-1 text-2xl font-black text-navy-800">成果課金</p><p className="mt-2 text-sm text-slate-600">問い合わせが届いたときだけ、1件ごとに費用がかかります。</p></div>
                <div className="card p-5"><p className="text-xs font-bold text-slate-500">単価・請求の方法</p><p className="mt-1 text-2xl font-black text-navy-800">個別にご案内</p><p className="mt-2 text-sm text-slate-600">審査の際に、単価と対象となる問い合わせの条件をご説明します。</p></div>
              </div>
            )}
            <CampaignTimeline />
          </section>

          {/* 申込後の流れ */}
          <section aria-labelledby="steps" className="flex flex-col gap-4" data-section="flow">
            <H2 id="steps">{isFc ? '資料請求から開始までの流れ' : '申込から掲載開始までの流れ'}</H2>
            <ActorLegend />
            <MockFlow steps={isFc ? FRANCHISE_FLOW : LISTING_FLOW} perkLabel={isFc ? 'ここから加盟店だけの特典：研修・買取案件の配分・優先表示' : undefined} />
            <Link href={c.flowHref} className="inline-flex w-fit items-center gap-1 font-bold text-navy-600 underline underline-offset-4">
              流れだけを1ページで見る<ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </section>

            </>
          ) : (
            <ListingBody />
          )}

          {/* CTA */}
          <section aria-labelledby="cta" className="flex flex-col items-center gap-4 rounded-[18px] bg-navy-700 px-6 py-10 text-center text-white">
            <h2 id="cta" className="text-2xl font-black">{isFc ? 'まずは資料請求・セミナーから' : 'まずは掲載のお申し込みから'}</h2>
            <p className="text-sm text-white/80">{c.cta.note}</p>
            <Link href={c.cta.href} data-cta={tab} className="inline-flex items-center gap-2 rounded-2xl bg-gold-500 px-6 py-4 font-black text-[#2E2408] hover:opacity-90">
              {c.cta.label} <ArrowRight className="h-5 w-5" />
            </Link>
            {isFc && <Link href="/fc" className="text-sm font-bold text-white/90 underline underline-offset-4">加盟店募集ページ（くわしい説明）を見る</Link>}
            <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
              <a href={PHONE_TEL} className="inline-flex items-center gap-1 font-bold text-white/90 underline underline-offset-4"><Phone className="h-4 w-4" aria-hidden />{PHONE_DISPLAY}（{PHONE_HOURS}）</a>
              <a href={LINE_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-white/90 underline underline-offset-4"><MessageCircle className="h-4 w-4" aria-hidden />LINEで相談</a>
            </div>
          </section>

          <p className="text-center text-xs text-slate-500">
            {isFc ? '在庫を載せて問い合わせを受けたいだけの方は、' : 'BUYMOの看板で車の買取を始めたい方は、'}
            <Link href={shopTabHref(other)} className="font-bold text-navy-600 underline">{SHOP_TAB_LABEL[other].name}のタブ</Link>
            をご覧ください（別の窓口です）。
          </p>
        </div>
      </div>
    </div>
  );
}
