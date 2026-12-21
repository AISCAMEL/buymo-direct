// /mock/fc-leads-flow の単体HTML（確認用モック）。
// 管理画面「加盟店・プロ希望」の申込カードに「今の段階」「次にやること」「滞留日数」を出し、
// ボタン1つで段取りを進める案。データはダミーで、操作はブラウザ内（localStorage）にだけ残る。
// メール・LINE・DB には何も送らない（fetch / XHR を使わない）。
//
// 注意：このファイルはテンプレートリテラル1つで HTML を返す。中のスクリプトでは
// バッククォート・ドル記号＋波かっこ・バックスラッシュを使わない（改行は NL 変数で作る）。

export const FC_LEADS_FLOW_MOCK_HTML = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow, noarchive, nosnippet">
<title>【モック】加盟店・プロ希望：段取りの見える化</title>
<style>
*{box-sizing:border-box}
body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Hiragino Sans","Noto Sans JP",sans-serif;background:#f1f5f9;color:#0f172a;font-size:14px;line-height:1.6}
button{font:inherit;cursor:pointer}
.mockbar{position:sticky;top:0;z-index:40;background:#fbbf24;color:#78350f;font-weight:700;padding:8px 16px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:13px}
.mockbar .sp{margin-left:auto}
.mockbar button{border:1px solid #92400e;background:#fff7ed;color:#92400e;border-radius:6px;padding:3px 10px;font-size:12px;font-weight:700}
.wrap{max-width:1080px;margin:0 auto;padding:16px}
h1{font-size:22px;font-weight:900;margin:8px 0 4px}
.sub{color:#64748b;font-size:12px;margin:0 0 12px}
.tabs{display:flex;gap:4px;border-bottom:2px solid #cbd5e1;margin-bottom:14px;flex-wrap:wrap}
.tabs button{border:0;background:transparent;padding:8px 14px;font-weight:700;color:#475569;border-bottom:3px solid transparent;margin-bottom:-2px}
.tabs button[aria-selected="true"]{color:#1e3a8a;border-bottom-color:#1e3a8a}
.panel{display:none}.panel.on{display:block}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:14px;box-shadow:0 1px 2px rgba(0,0,0,.04)}
.pipe{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}
.pipe button{border:1px solid #cbd5e1;background:#fff;border-radius:999px;padding:4px 12px;font-size:12px;font-weight:700;color:#334155}
.pipe button.on{background:#1e3a8a;color:#fff;border-color:#1e3a8a}
.pipe .cnt{display:inline-block;min-width:18px;text-align:center;margin-left:4px;background:#e2e8f0;color:#0f172a;border-radius:999px;padding:0 5px;font-size:11px}
.pipe button.on .cnt{background:#fff;color:#1e3a8a}
.pipe .warn .cnt{background:#fee2e2;color:#b91c1c}
.alert{border:1px solid #fde68a;background:#fffbeb;color:#92400e;border-radius:8px;padding:8px 12px;font-weight:700;margin-bottom:12px}
ul.leads{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.lead{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:14px}
@media (max-width:820px){.lead{grid-template-columns:1fr}}
.who b{font-size:16px}
.badge{display:inline-block;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:700;margin-left:4px;vertical-align:middle}
.b-amber{background:#fef3c7;color:#b45309}.b-blue{background:#dbeafe;color:#1d4ed8}.b-green{background:#d1fae5;color:#047857}.b-gray{background:#f1f5f9;color:#64748b}.b-red{background:#fee2e2;color:#b91c1c}.b-teal{background:#ccfbf1;color:#0f766e}
.meta{color:#64748b;font-size:12px}
.steps{display:flex;gap:3px;margin:10px 0 4px}
.steps span{flex:1;height:6px;border-radius:3px;background:#e2e8f0}
.steps span.done{background:#1e3a8a}.steps span.cur{background:#f59e0b}
.steplbl{display:flex;gap:3px;font-size:10px;color:#94a3b8}.steplbl span{flex:1;text-align:center}
.steplbl span.cur{color:#b45309;font-weight:700}
.hist{margin:8px 0 0;padding:0;list-style:none;font-size:12px;color:#475569;border-top:1px dashed #e2e8f0;padding-top:6px}
.hist li{padding:1px 0}.hist time{color:#94a3b8;margin-right:6px}
details.old{margin-top:8px;font-size:12px;color:#475569;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:6px 10px}
details.old summary{cursor:pointer;font-weight:700;color:#334155}
.act{border-left:1px solid #e2e8f0;padding-left:14px}
@media (max-width:820px){.act{border-left:0;padding-left:0;border-top:1px solid #e2e8f0;padding-top:10px}}
.now{font-size:12px;color:#64748b;font-weight:700}
.stage{font-size:20px;font-weight:900;color:#1e3a8a;margin:0 0 2px}
.stage.side{color:#64748b}
.stay{display:inline-block;font-size:12px;font-weight:700;border-radius:6px;padding:1px 8px;margin-bottom:8px}
.stay.ok{background:#ecfdf5;color:#047857}.stay.mid{background:#fffbeb;color:#b45309}.stay.bad{background:#fef2f2;color:#b91c1c}
.next{background:#eff6ff;border:2px solid #93c5fd;border-radius:10px;padding:10px 12px;margin-bottom:8px}
.next .lbl{font-size:11px;font-weight:700;color:#1d4ed8}
.next .what{font-size:17px;font-weight:900;color:#0f172a;margin:2px 0}
.next .why{font-size:12px;color:#475569}
.next.side{background:#f8fafc;border-color:#cbd5e1}
.primary{display:block;width:100%;background:#1e3a8a;color:#fff;border:0;border-radius:8px;padding:10px;font-weight:900;font-size:15px}
.primary:hover{background:#1e40af}
.primary:disabled{opacity:.4;cursor:not-allowed}
.row{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.sec{border:1px solid #cbd5e1;background:#fff;border-radius:6px;padding:4px 10px;font-size:12px;font-weight:700;color:#334155}
.sec:hover{background:#f8fafc}
.sec.tpl{border-color:#5eead4;color:#0f766e}
.sec.lost{color:#64748b}.sec.unr{color:#b45309;border-color:#fcd34d}
.sec.resume{border-color:#34d399;color:#047857}
.legacy{display:inline-block;font-size:10px;font-weight:700;border-radius:4px;padding:0 4px;margin-left:4px;vertical-align:middle}
.lg-keep{background:#d1fae5;color:#047857}.lg-new{background:#dbeafe;color:#1d4ed8}.lg-repl{background:#fee2e2;color:#b91c1c}
form.rec{margin-top:8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px;display:grid;gap:6px}
form.rec label{font-size:12px;font-weight:700;color:#334155;display:grid;gap:2px}
form.rec input,form.rec select,form.rec textarea{font:inherit;font-weight:400;border:1px solid #cbd5e1;border-radius:6px;padding:5px 8px;background:#fff;width:100%}
form.rec .chk{display:flex;gap:6px;align-items:center;font-weight:400}
form.rec .chk input{width:auto}
form.rec .err{color:#b91c1c;font-size:12px;font-weight:700;min-height:1em}
form.rec .btns{display:flex;gap:6px}
form.rec .btns .primary{flex:1;font-size:14px;padding:8px}
.note{font-size:11px;color:#94a3b8;margin-top:6px}
table.t{border-collapse:collapse;width:100%;font-size:13px;background:#fff}
table.t th,table.t td{border:1px solid #e2e8f0;padding:6px 8px;text-align:left;vertical-align:top}
table.t th{background:#f8fafc;white-space:nowrap}
.flow{display:grid;gap:8px}
.flow .st{display:grid;grid-template-columns:44px 1fr;gap:10px;align-items:start}
.flow .no{width:44px;height:44px;border-radius:50%;background:#1e3a8a;color:#fff;font-weight:900;display:flex;align-items:center;justify-content:center;font-size:18px}
.flow .no.side{background:#94a3b8}
h2{font-size:17px;margin:18px 0 8px}
h3{font-size:15px;margin:14px 0 6px}
.tplbox{display:grid;grid-template-columns:1fr 1fr;gap:10px}
@media (max-width:820px){.tplbox{grid-template-columns:1fr}}
pre.msg{white-space:pre-wrap;font-family:inherit;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px;margin:4px 0 0;font-size:13px}
pre.msg.line{background:#f0fdf4;border-color:#bbf7d0}
.kind{font-size:11px;font-weight:700;color:#64748b}
dialog{border:0;border-radius:12px;padding:0;max-width:640px;width:94vw;box-shadow:0 20px 60px rgba(0,0,0,.3)}
dialog::backdrop{background:rgba(15,23,42,.5)}
.dlg-h{background:#1e3a8a;color:#fff;padding:10px 14px;font-weight:900;display:flex;align-items:center}
.dlg-h button{margin-left:auto;background:transparent;border:0;color:#fff;font-size:20px}
.dlg-b{padding:14px;max-height:70vh;overflow:auto}
.nosend{background:#fef2f2;color:#b91c1c;font-weight:700;font-size:12px;border-radius:6px;padding:4px 8px;margin-bottom:8px}
.toast{position:fixed;bottom:16px;left:50%;transform:translateX(-50%);background:#0f172a;color:#fff;padding:8px 16px;border-radius:8px;font-weight:700;opacity:0;transition:opacity .2s;pointer-events:none;z-index:60}
.toast.on{opacity:1}
code{background:#f1f5f9;border-radius:4px;padding:0 4px;font-size:12px}
.small{font-size:12px;color:#475569}
</style>
</head>
<body>
<div class="mockbar" data-part="mockbar">
  <span>確認用モック — データはダミーです。DB・メール・LINE には何も送りません（操作はこのブラウザ内だけに残ります）。</span>
  <span class="sp"></span>
  <button type="button" id="reset">ダミーデータに戻す</button>
</div>
<div class="wrap">
  <h1>加盟店・プロ希望 <span class="badge b-amber">モック案</span></h1>
  <p class="sub">本番の管理画面（/admin/leads）に「今の段階」「次にやること」「この段階に何日いるか」を足し、ボタン1つで次へ進める案です。</p>

  <div class="tabs" role="tablist">
    <button type="button" role="tab" data-tab="board" aria-selected="true">申込ボード</button>
    <button type="button" role="tab" data-tab="flow" aria-selected="false">段取りの流れと既存ボタン</button>
    <button type="button" role="tab" data-tab="tpl" aria-selected="false">文面テンプレート</button>
    <button type="button" role="tab" data-tab="now" aria-selected="false">今の仕組み（調査）</button>
  </div>

  <section class="panel on" id="p-board" data-panel="board">
    <div id="alert"></div>
    <div class="pipe" id="pipe"></div>
    <ul class="leads" id="leads"></ul>
  </section>

  <section class="panel" id="p-flow" data-panel="flow">
    <div class="card">
      <h2 style="margin-top:0">段取りの流れ（8段階＋見送り・連絡つかず）</h2>
      <div class="flow" id="flowlist"></div>
      <h3>見送り・連絡つかず</h3>
      <div class="flow">
        <div class="st"><div class="no side">×</div><div><b>見送り</b>：どの段階からでも入れる。理由（条件が合わない・時期・資金など）を残す。<b>「再開」で元の段階に戻る</b>（記録は消えない）。</div></div>
        <div class="st"><div class="no side">?</div><div><b>連絡つかず</b>：電話・メールに反応がないとき。連絡した回数を残し、次にやることは「◯日後にもう一度連絡する」。<b>「つながった → 再開」で元の段階に戻る</b>。面談に来なかったときもここへ。</div></div>
      </div>

      <h2>既存の表示・ボタンとの関係</h2>
      <table class="t" data-part="legacy-map">
        <tr><th>今の管理画面</th><th>この案での扱い</th><th>理由</th></tr>
        <tr><td>バッジ「新規／連絡済み／加盟／見送り」</td><td><span class="legacy lg-repl">置き換え</span> 「今の段階（①〜⑧・見送り・連絡つかず）」の大きな表示にする</td><td>4種類では「次に何をするか」が分からないため。DB の status は残し、段階から自動で決める（下の表）。</td></tr>
        <tr><td>ボタン「連絡済み」</td><td><span class="legacy lg-repl">置き換え</span> ②で「資料を送った」を記録すると自動で連絡済み扱い</td><td>押し忘れ・押しっぱなしをなくす。</td></tr>
        <tr><td>ボタン「加盟」</td><td><span class="legacy lg-repl">置き換え</span> ⑦「加盟店として発行」で自動で加盟扱い</td><td>「加盟」と「発行」が別ボタンで、どちらを押すか迷うため。</td></tr>
        <tr><td>ボタン「加盟店として発行」</td><td><span class="legacy lg-keep">残す</span> ⑦の大きなボタンになる。⑥（契約）が済むまでは出さない</td><td>今は申込直後から押せてしまう。本人の会員登録が必要な点もここで表示。</td></tr>
        <tr><td>ボタン「見送り」</td><td><span class="legacy lg-keep">残す</span> 理由を残せるようにし、「再開」で戻せる</td><td>今は見送りにすると戻すボタンがない。</td></tr>
        <tr><td>（なし）</td><td><span class="legacy lg-new">新規</span> 「連絡つかず」</td><td>反応がない人を「新規」のまま埋もれさせない。</td></tr>
        <tr><td>バッジ「ローンチ：配信中 0/4」とボタン「ローンチ停止／再開」</td><td><span class="legacy lg-keep">残す（小さく）</span> 名前を「ステップメール（自動）」に変え、カード内の「既存の表示」に移す。次に届く日も出す</td><td>FC・掲載店のステップメールは、①から先へ進めると毎日の自動処理で止まる仕組み（今と同じ）。担当の主な操作ではないため目立たせない。</td></tr>
      </table>

      <h3>段階と、今の DB の status の対応（DB を変えない場合の案）</h3>
      <table class="t" data-part="status-map">
        <tr><th>段階</th><th>status（今の列）</th><th>ステップメール</th></tr>
        <tr><td>① 新規受付</td><td>new</td><td>配信中（申込1・3・7・14日後）</td></tr>
        <tr><td>②〜⑥</td><td>contacted</td><td>自動で停止（status が new 以外になるため）</td></tr>
        <tr><td>⑦ 発行・⑧ 研修・開始</td><td>converted</td><td>停止（加盟済み）</td></tr>
        <tr><td>見送り</td><td>closed</td><td>停止</td></tr>
        <tr><td>連絡つかず</td><td>contacted（または新しい値）</td><td>停止（要判断：連絡つかずの間も自動配信を続けるか）</td></tr>
      </table>
      <p class="small">段階そのもの・日時・経路・候補日・面談メモは、今の dealer_leads に入れる列がないため、本番では列かテーブルの追加が必要です（最後の「本番反映に必要な判断」参照）。</p>
    </div>
  </section>

  <section class="panel" id="p-tpl" data-panel="tpl">
    <div class="card">
      <h2 style="margin-top:0">文面テンプレート案（メール用・LINE用）</h2>
      <div class="nosend">実送信はしません。文面の確認用です。｛ ｝はシステムが差し込む項目です。</div>
      <div id="tpllist"></div>
      <h2>今ある文面（参考）</h2>
      <table class="t" data-part="existing-templates">
        <tr><th>文面</th><th>場所</th><th>中身</th></tr>
        <tr><td>申込直後の自動返信（メール）</td><td><code>buymo-direct: app/join/actions.ts</code> notifyLead()</td><td>/lp/fc：「資料請求・個別相談を受け付けました。1〜3営業日でご連絡し、資料のお送りや個別相談の日程をご案内」。/fc・掲載店：「1〜3営業日でご連絡し、審査に必要な書類をご案内。資料は最初から送らない」。</td></tr>
        <tr><td>運営への通知（メール）</td><td>同上</td><td>申込内容の表と「管理画面でリードを見る」ボタン。自動返信の失敗も書く。</td></tr>
        <tr><td>FC加盟店ステップメール4通</td><td><code>buymo-direct: lib/lead-campaign.ts</code> FRANCHISE_STEPS</td><td>1日後：審査書類のご案内／3日後：案件配分と研修／7日後：ご不明点は？／14日後：その後いかがですか。</td></tr>
        <tr><td>掲載店ステップメール4通</td><td>同上 LISTING_STEPS</td><td>1日後：審査書類／3日後：掲載開始までの準備／7日後：ご不明点／14日後：その後いかが。</td></tr>
        <tr><td>プロ（無料）向けオファー4通</td><td>同上 OFFER_STEPS</td><td>30・90・180・365日後に買取加盟へのご案内。</td></tr>
        <tr><td>個別相談の前日・10分前のお知らせ（LINE・メール）</td><td><code>buymo: BUYMO_オルタナティブライフ_セミナー.gs</code></td><td>LINE の動画説明会から予約した人向け（別の仕組み・スプレッドシート管理）。前日20:00「明日は個別相談の日です」、10分前「まもなく始まります（Meet 入室ボタン）」。</td></tr>
        <tr><td>加盟決定〜開業の案内（LINE・メール）</td><td><code>buymo: BUYMO_オルタナティブライフ_加盟手続き.gs</code></td><td>仮契約→本審査（書類）→エリア→電子契約→研修（福島・3日間）→開業。研修2週間前・前日のお知らせ、開業後フォロー。</td></tr>
        <tr><td>旧サイトの加盟店申込の自動返信</td><td><code>buymo: BUYMO_加盟店申込メール_文面とGAS.md</code></td><td>「3営業日以内に資料をお送り」＋7段階の流れ。</td></tr>
      </table>
      <p class="small">足りないのは、管理画面から担当が送る「資料送付」「候補日のご提示」「日時の確定」「面談前のリマインド」「連絡がつかないときの再連絡」です。上の案はこの5つです。</p>
    </div>
  </section>

  <section class="panel" id="p-now" data-panel="now">
    <div class="card small" data-part="current">
      <h2 style="margin-top:0">今の仕組み（コードで確認した内容）</h2>
      <p><b>画面</b>：buymo-direct の <code>app/admin/leads/page.tsx</code>。データは <code>dealer_leads</code> テーブル（<code>supabase/migrations/20240741_membership_leads.sql</code>・<code>20240768_lead_campaign.sql</code>）。buymo（静的サイト・GAS）側にこの画面はない。</p>
      <p><b>申込の入口</b>：<code>app/join/actions.ts</code> submitLead()。/lp/fc は <code>app/lp/fc/apply/route.ts</code> から source=fc-lp で呼ぶ。</p>
      <p><b>自動返信</b>：あり（メールのみ。LINE は送らない）。申込者へ自動返信、運営へ通知メール、ログイン済みならマイページ通知。</p>
      <p><b>「ローンチ配信中 0/4」</b>：<code>app/api/lead-campaign/route.ts</code>（毎日 <code>/api/cron/daily</code> から呼ばれる）が送るステップメールの送信数。経路はメール（ログイン済みならマイページ通知も）。FC・掲載店は申込1・3・7・14日後の4通、プロ（無料）は30・90・180・365日後の4通。止まる条件：status が new 以外（FC・掲載店）／買取加盟に変わった／4通送り終えた／「ローンチ停止」を押した。/lp/fc の申込は申込直後に停止にしている。</p>
      <p><b>ステータス</b>：new（新規）／contacted（連絡済み）／converted（加盟）／closed（見送り）の4つ（<code>lib/membership.ts</code>）。ステップメールの状態は active／stopped／converted／done。</p>
      <p><b>記録の場所</b>：資料送付・日程調整・面談メモを残す列や画面はない。申込時の会社名・エリアは message 列の先頭にまとめて入れている。「加盟店として発行」で note 列に書く処理があるが、マイグレーションに note 列は見当たらない。</p>
    </div>
  </section>
</div>

<dialog id="dlg"><div class="dlg-h"><span id="dlg-t"></span><button type="button" id="dlg-x" aria-label="閉じる">×</button></div><div class="dlg-b" id="dlg-b"></div></dialog>
<div class="toast" id="toast"></div>

<script>
(function () {
  'use strict';
  var KEY = 'buymo-mock-fc-leads-v1';
  var DAY = 86400000;
  var NL = String.fromCharCode(10);
  var STAFF = '吉田';

  var STAGES = [
    { k: 'new', no: 1, label: '新規受付', short: '受付' },
    { k: 'docs', no: 2, label: '資料送付', short: '資料' },
    { k: 'schedule', no: 3, label: 'オンライン相談の日程調整', short: '日程' },
    { k: 'meeting', no: 4, label: '面談実施', short: '面談' },
    { k: 'review', no: 5, label: '審査・条件確認', short: '審査' },
    { k: 'contract', no: 6, label: '契約（電子契約）', short: '契約' },
    { k: 'issue', no: 7, label: '加盟店として発行', short: '発行' },
    { k: 'training', no: 8, label: '研修・開始', short: '研修' }
  ];
  var SIDE = { lost: '見送り', unreachable: '連絡つかず' };
  // この段階に何日いたら「急ぎ」にするか（mid＝黄色・bad＝赤）
  var STALE = { new: [1, 2], docs: [3, 5], schedule: [3, 5], meeting: [2, 4], review: [5, 10], contract: [5, 10], issue: [2, 4], training: [14, 30], unreachable: [3, 7] };
  var STEP_DAYS = [1, 3, 7, 14];
  var SOURCE_LABEL = { 'fc-lp': 'バイモFC LP（/lp/fc）', fc: 'FCページ（/fc）', 'fc-seminar': '説明会ページ', 'for-shops': '掲載店ページ' };

  function idx(k) { for (var i = 0; i < STAGES.length; i++) if (STAGES[i].k === k) return i; return -1; }
  function stageOf(k) { return STAGES[idx(k)]; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(ms) { if (!ms) return '—'; var d = new Date(ms); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function fmtDay(ms) { var d = new Date(ms); var w = '日月火水木金土'.charAt(d.getDay()); return (d.getMonth() + 1) + '月' + d.getDate() + '日（' + w + '）'; }
  function fmtLong(ms) { if (!ms) return '｛日時｝'; var d = new Date(ms); return fmtDay(ms) + ' ' + d.getHours() + ':' + pad(d.getMinutes()); }
  function toLocalInput(ms) { var d = new Date(ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function fromLocalInput(v) { if (!v) return 0; var t = new Date(v).getTime(); return isFinite(t) ? t : 0; }
  function daysSince(ms) { return Math.max(0, Math.floor((Date.now() - ms) / DAY)); }
  function at(daysAgo, hour) { var d = new Date(Date.now() - daysAgo * DAY); d.setHours(hour == null ? 10 : hour, 0, 0, 0); return d.getTime(); }
  function future(days, hour) { var d = new Date(Date.now() + days * DAY); d.setHours(hour, 0, 0, 0); return d.getTime(); }

  // ── ダミーデータ ──────────────────────────────
  function seed() {
    var L = [];
    function add(o) {
      var base = { id: 'L' + (L.length + 1), wish: 'dealer_franchise', email: 'demo' + (L.length + 1) + '@example.com', phone: '090-0000-00' + pad(L.length + 1), userId: true, rec: {}, hist: [], side: null, prev: null, campaign: 'active', sent: 0, contactTries: 0 };
      for (var k in o) base[k] = o[k];
      if (!base.hist.length) base.hist.push({ at: base.created, t: '申込（' + (SOURCE_LABEL[base.source] || base.source) + '）・自動返信メール送信' });
      L.push(base);
    }
    add({ name: '佐藤 健一', company: '', area: '福島県いわき市', source: 'fc-lp', created: at(0, 9), stage: 'new', stageAt: at(0, 9), campaign: 'stopped', userId: false, msg: '副業から始められるか知りたいです。' });
    add({ name: '高橋 美咲', company: '株式会社たかはしモータース', area: '宮城県仙台市', source: 'fc', created: at(3, 14), stage: 'new', stageAt: at(3, 14), sent: 2, msg: '既存の整備工場に買取を足したい。' });
    add({ name: '田中 誠', company: '', area: '茨城県水戸市', source: 'fc-lp', created: at(4), stage: 'docs', stageAt: at(2, 11), campaign: 'stopped', userId: false,
      rec: { docs: { at: at(2, 11), via: 'メール', what: 'バイモFC 事業資料（PDF）' } }, hist: [{ at: at(4), t: '申込（バイモFC LP（/lp/fc））・自動返信メール送信' }, { at: at(2, 11), t: '②資料を送った（メール）' }] });
    add({ name: '伊藤 涼子', company: 'いとう商事', area: '栃木県宇都宮市', source: 'fc', created: at(9), stage: 'schedule', stageAt: at(4, 15), sent: 1,
      rec: { docs: { at: at(7), via: 'LINE', what: 'バイモFC 事業資料（PDF）' }, cand: { at: at(4, 15), via: 'メール', list: [future(2, 10), future(2, 15), future(3, 19)] } },
      hist: [{ at: at(9), t: '申込（FCページ（/fc））・自動返信メール送信' }, { at: at(7), t: '②資料を送った（LINE）' }, { at: at(4, 15), t: '③候補日を3つ送った（メール）' }] });
    add({ name: '渡辺 大輔', company: '', area: '福島県郡山市', source: 'fc-lp', created: at(8), stage: 'schedule', stageAt: at(5), campaign: 'stopped',
      rec: { docs: { at: at(7), via: 'メール', what: 'バイモFC 事業資料（PDF）' }, cand: { at: at(5), via: 'メール', list: [future(1, 19), future(2, 10), future(3, 14)] }, fix: { at: future(1, 19), method: 'Google Meet', url: 'https://meet.google.com/xxx-xxxx-xxx', setAt: at(3) } },
      hist: [{ at: at(8), t: '申込（バイモFC LP（/lp/fc））・自動返信メール送信' }, { at: at(7), t: '②資料を送った（メール）' }, { at: at(5), t: '③候補日を3つ送った（メール）' }, { at: at(3), t: '③日時が確定（' + fmt(future(1, 19)) + '・Google Meet）' }] });
    add({ name: '山本 拓也', company: 'やまもとオート', area: '新潟県新潟市', source: 'fc', created: at(12), stage: 'meeting', stageAt: at(1, 11), sent: 1,
      rec: { docs: { at: at(10), via: 'メール', what: 'バイモFC 事業資料（PDF）' }, cand: { at: at(8), via: 'LINE', list: [at(1, 10), at(1, 14), at(0, 19)] }, fix: { at: at(1, 10), method: 'Google Meet', url: '', setAt: at(6) } },
      hist: [{ at: at(12), t: '申込（FCページ（/fc））・自動返信メール送信' }, { at: at(10), t: '②資料を送った（メール）' }, { at: at(8), t: '③候補日を3つ送った（LINE）' }, { at: at(6), t: '③日時が確定（' + fmt(at(1, 10)) + '・Google Meet）' }, { at: at(1, 11), t: '④面談した（メモ待ち）' }] });
    add({ name: '中村 恵', company: '合同会社なかむら', area: '山形県山形市', source: 'fc', created: at(20), stage: 'review', stageAt: at(6), sent: 1,
      rec: { memo: { at: at(6), text: '整備工場と兼業。エリアは山形市内希望。費用は確認済み、前向き。', temp: '高い' } },
      hist: [{ at: at(20), t: '申込（FCページ（/fc））' }, { at: at(18), t: '②資料を送った（メール）' }, { at: at(14), t: '③日時が確定' }, { at: at(6), t: '④面談メモを残した（温度感：高い）' }] });
    add({ name: '小林 翔', company: '', area: '千葉県柏市', source: 'fc-lp', created: at(30), stage: 'contract', stageAt: at(3), campaign: 'stopped',
      rec: { review: { at: at(3), area: '柏市・松戸市', checks: ['本人確認書類', '活動エリアの確定', '条件（費用・契約内容）の合意'] } },
      hist: [{ at: at(30), t: '申込（バイモFC LP（/lp/fc））' }, { at: at(21), t: '④面談メモを残した' }, { at: at(3), t: '⑤審査OK・条件確定（エリア：柏市・松戸市）' }] });
    add({ name: '加藤 浩二', company: 'かとう自動車', area: '群馬県高崎市', source: 'fc', created: at(40), stage: 'issue', stageAt: at(1), userId: false, campaign: 'stopped', sent: 1,
      rec: { contract: { sentAt: at(6), service: '（電子契約サービス未選定）', signedAt: at(1) } },
      hist: [{ at: at(40), t: '申込（FCページ（/fc））' }, { at: at(6), t: '⑥電子契約を送った' }, { at: at(1), t: '⑥契約の締結を確認した' }] });
    add({ name: '吉田 由美', company: '', area: '福島県福島市', source: 'fc-lp', created: at(55), stage: 'training', stageAt: at(10), campaign: 'converted',
      rec: { training: { date: future(9, 9) } },
      hist: [{ at: at(55), t: '申込（バイモFC LP（/lp/fc））' }, { at: at(10), t: '⑦加盟店として発行' }, { at: at(8), t: '⑧研修日を決めた（' + fmtDay(future(9, 9)) + '〜3日間）' }] });
    add({ name: '山田 太郎', company: '', area: '埼玉県川越市', source: 'fc', created: at(6), stage: 'new', stageAt: at(6), side: 'unreachable', prev: 'new', sideAt: at(2), contactTries: 3, sent: 3,
      rec: { side: { reason: '電話3回・メール1回、反応なし', at: at(2) } },
      hist: [{ at: at(6), t: '申込（FCページ（/fc））・自動返信メール送信' }, { at: at(2), t: '連絡つかず（電話3回・メール1回、反応なし）' }] });
    add({ name: '松本 剛', company: 'まつもと商会', area: '長野県松本市', source: 'fc-lp', created: at(25), stage: 'meeting', stageAt: at(15), side: 'lost', prev: 'review', sideAt: at(9), campaign: 'stopped',
      rec: { side: { reason: '時期が合わない（来年春に再検討）', at: at(9) } },
      hist: [{ at: at(25), t: '申込（バイモFC LP（/lp/fc））' }, { at: at(15), t: '④面談メモを残した' }, { at: at(9), t: '見送り（時期が合わない（来年春に再検討））' }] });
    return L;
  }

  var leads;
  function load() {
    try { var s = localStorage.getItem(KEY); if (s) { var v = JSON.parse(s); if (v && v.length) return v; } } catch (e) { /* 読めないときはダミーから */ }
    return seed();
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(leads)); } catch (e) { /* 保存できなくても表示は続ける */ } }
  function find(id) { for (var i = 0; i < leads.length; i++) if (leads[i].id === id) return leads[i]; return null; }
  function log(l, t) { l.hist.push({ at: Date.now(), t: t }); }
  function moveTo(l, k, t) { l.stage = k; l.stageAt = Date.now(); if (t) log(l, t); if (idx(k) >= 1) { if (l.campaign === 'active') { l.campaign = 'stopped'; log(l, 'ステップメール（自動）が止まる（①から先へ進んだため）'); } } if (idx(k) >= 6) l.campaign = 'converted'; }

  // ── 段階ごとの「次にやること」 ─────────────────────
  // 戻り値：{ what, why, btn, form, extra:[{label, act, cls}], tpl:[tplKey] }
  function nextOf(l) {
    var r = l.rec || {};
    if (l.side === 'lost') return { what: '対応なし（見送り中）', why: '理由：' + ((r.side && r.side.reason) || '—') + '。状況が変わったら「再開」で元の段階に戻せます。', btn: null };
    if (l.side === 'unreachable') {
      var d = daysSince(l.sideAt);
      return { what: d >= 3 ? 'もう一度連絡する' : (3 - d) + '日後にもう一度連絡する', why: '連絡した回数：' + l.contactTries + '回。つながったら「つながった → 再開」で元の段階へ。', btn: { label: 'もう一度連絡した（回数を記録）', act: 'retry' }, tpl: ['retry'] };
    }
    switch (l.stage) {
      case 'new': return { what: '資料を送る', why: '申込から1〜3営業日以内にご連絡する約束（自動返信）です。メールかLINEで資料を送り、その日時と経路を記録します。', btn: { label: '資料を送った → 記録して次へ', act: 'f-docs' }, tpl: ['docs'] };
      case 'docs': return { what: 'オンライン相談の候補日を3つ送る', why: '資料送付から2〜3日以内に、相談（30分・Google Meet など）の候補日を3つご提示します。', btn: { label: '候補日を送った → 記録して次へ', act: 'f-cand' }, tpl: ['cand'] };
      case 'schedule':
        if (r.fix && r.fix.at) {
          var until = r.fix.at - Date.now();
          var rem = r.remind ? '前日リマインド送信済み（' + fmt(r.remind.at) + '）。' : (until > 0 && until < 2 * DAY ? '前日のリマインドを送りましょう。' : '');
          return { what: until > 0 ? '面談する（' + fmt(r.fix.at) + '）' : '面談した？ → 面談メモを残す', why: '確定：' + fmtLong(r.fix.at) + '・' + r.fix.method + '。' + rem, btn: { label: '面談した → メモを残して次へ', act: 'f-memo' }, extra: [{ label: r.remind ? 'リマインド送信済み' : '前日リマインドを送った（記録）', act: 'remind', dis: !!r.remind }, { label: '日程を変更する', act: 'reschedule' }], tpl: ['remind', 'fixed'] };
        }
        return { what: '確定日時を入れる', why: '候補日：' + ((r.cand && r.cand.list) || []).map(fmt).join('／') + '（' + ((r.cand && r.cand.via) || '') + 'で送付）。返事が来たら確定日時を入れ、確定のご連絡をします。', btn: { label: '確定日時を入れる', act: 'f-fix' }, extra: [{ label: '候補日を出し直す', act: 'f-cand' }], tpl: ['fixed'] };
      case 'meeting': return { what: '面談メモを残す', why: '面談で聞いたこと（兼業・資金・エリア・温度感・宿題）を残し、審査・条件確認へ進めます。', btn: { label: '面談メモを残して次へ', act: 'f-memo' } };
      case 'review': return { what: '審査書類と条件を確認する', why: '本人確認書類（法人は登記簿・印鑑証明）・古物商許可（未取得なら後日）・活動エリア・費用と契約内容の合意を確認します。', btn: { label: '審査OK・条件確定 → 契約へ', act: 'f-review' } };
      case 'contract':
        if (r.contract && r.contract.sentAt) return { what: '契約の締結を確認する', why: '電子契約を送付済み（' + fmt(r.contract.sentAt) + '）。署名が済んだら締結日を記録します。', btn: { label: '締結を確認した → 発行へ', act: 'f-signed' } };
        return { what: '電子契約を送る', why: '条件が確定した内容で電子契約を送ります（電子契約サービスは未選定）。', btn: { label: '電子契約を送った（記録）', act: 'f-contract' } };
      case 'issue': return { what: l.userId ? '加盟店として発行する' : '会員登録をお願いする', why: l.userId ? '加盟店アカウントを作成し、業者メニューを開放します（今の「加盟店として発行」と同じ処理）。' : '発行には本人の会員登録が必要です。登録の案内を送り、登録が済んだら発行します。', btn: { label: '加盟店として発行', act: 'issue', dis: !l.userId, legacy: true }, extra: l.userId ? [] : [{ label: '（モック）本人が会員登録した', act: 'registered' }] };
      case 'training':
        if (r.training && r.training.start) return { what: '開始済み', why: '開始日：' + fmtDay(r.training.start) + '。', btn: null };
        if (r.training && r.training.date) return { what: '研修後に開始日を入れる', why: '研修：' + fmtDay(r.training.date) + '〜（福島・3日間）。終わったら開始日を記録します。', btn: { label: '開始日を入れる → 完了', act: 'f-start' } };
        return { what: '研修日を決める', why: '研修は毎月月末の金曜〜日曜（福島・3日間）。参加する回を決めて記録します。', btn: { label: '研修日を入れる', act: 'f-training' } };
    }
    return { what: '—', why: '', btn: null };
  }

  function stayInfo(l) {
    var k = l.side === 'unreachable' ? 'unreachable' : l.side === 'lost' ? null : l.stage;
    var since = l.side ? l.sideAt : l.stageAt;
    var d = daysSince(since);
    if (!k) return { d: d, cls: 'ok', text: '見送りから ' + d + '日' };
    if (l.stage === 'schedule' && !l.side && l.rec.fix && l.rec.fix.at > Date.now()) {
      var left = Math.ceil((l.rec.fix.at - Date.now()) / DAY);
      return { d: d, cls: 'ok', text: '面談まであと ' + left + '日（この段階に ' + d + '日）' };
    }
    if (l.stage === 'training' && l.rec.training && l.rec.training.start) return { d: d, cls: 'ok', text: '開始済み' };
    var th = STALE[k] || [5, 10];
    var cls = d >= th[1] ? 'bad' : d >= th[0] ? 'mid' : 'ok';
    return { d: d, cls: cls, text: 'この段階に ' + d + '日' + (cls === 'bad' ? '（急ぎ）' : cls === 'mid' ? '（そろそろ）' : '') };
  }
  function needsAction(l) { if (l.side === 'lost') return false; var s = stayInfo(l); return s.cls !== 'ok'; }

  function campaignText(l) {
    if (l.campaign === 'converted') return '加盟済み（停止）';
    if (l.campaign === 'stopped') return l.source === 'fc-lp' && l.stage === 'new' && !l.side ? '停止中（/lp/fc の申込は最初から止めている）' : '停止中';
    if (l.sent >= 4) return '配信完了';
    var nextAt = l.created + STEP_DAYS[l.sent] * DAY;
    return '配信中 ' + l.sent + '/4・次は申込' + STEP_DAYS[l.sent] + '日後（' + fmtDay(nextAt) + '）';
  }

  // ── 描画 ─────────────────────────────────
  var filter = 'all';
  function render() {
    var counts = { all: leads.length, need: 0, lost: 0, unreachable: 0 };
    STAGES.forEach(function (s) { counts[s.k] = 0; });
    leads.forEach(function (l) { if (l.side) counts[l.side]++; else counts[l.stage]++; if (needsAction(l)) counts.need++; });
    var chips = [['all', 'すべて'], ['need', '要対応']].concat(STAGES.map(function (s) { return [s.k, String.fromCharCode(9311 + s.no) + s.short]; })).concat([['unreachable', '連絡つかず'], ['lost', '見送り']]);
    document.getElementById('pipe').innerHTML = chips.map(function (c) {
      return '<button type="button" data-filter="' + c[0] + '" class="' + (filter === c[0] ? 'on ' : '') + (c[0] === 'need' ? 'warn' : '') + '">' + c[1] + '<span class="cnt">' + counts[c[0]] + '</span></button>';
    }).join('');
    document.getElementById('alert').innerHTML = counts.need ? '<p class="alert" data-part="need-alert">急ぎ・そろそろ対応が必要な申込が ' + counts.need + ' 件あります（「要対応」で絞り込めます）</p>' : '';
    var list = leads.filter(function (l) {
      if (filter === 'all') return true;
      if (filter === 'need') return needsAction(l);
      if (filter === 'lost' || filter === 'unreachable') return l.side === filter;
      return !l.side && l.stage === filter;
    });
    list.sort(function (a, b) { return b.created - a.created; });
    document.getElementById('leads').innerHTML = list.length ? list.map(card).join('') : '<li class="card" style="text-align:center;color:#64748b">この条件の申込はありません。</li>';
  }

  function card(l) {
    var i = idx(l.stage);
    var st = stageOf(l.stage);
    var n = nextOf(l);
    var stay = stayInfo(l);
    var bars = STAGES.map(function (s, j) { var c = l.side ? (j < i ? 'done' : '') : (j < i ? 'done' : j === i ? 'cur' : ''); if (l.stage === 'training' && l.rec.training && l.rec.training.start) c = 'done'; return '<span class="' + c + '"></span>'; }).join('');
    var lbls = STAGES.map(function (s, j) { return '<span class="' + (!l.side && j === i ? 'cur' : '') + '">' + s.short + '</span>'; }).join('');
    var stageTitle = l.side ? SIDE[l.side] : (String.fromCharCode(9311 + st.no) + ' ' + st.label + (l.stage === 'schedule' ? (l.rec.fix && l.rec.fix.at ? '（確定済み）' : '（返事待ち）') : l.stage === 'docs' && l.rec.docs ? '済み（' + fmt(l.rec.docs.at) + '・' + l.rec.docs.via + '）' : ''));
    var sideFrom = l.side ? '<div class="meta">止めた段階：' + String.fromCharCode(9311 + stageOf(l.prev || l.stage).no) + ' ' + stageOf(l.prev || l.stage).label + '</div>' : '';
    var h = '';
    h += '<li class="card lead" data-lead="' + l.id + '" data-stage="' + (l.side || l.stage) + '">';
    h += '<div>';
    h += '<div class="who"><b>' + esc(l.name) + '</b>' + (l.company ? ' <span class="meta">' + esc(l.company) + '</span>' : '') + ' <span class="badge b-blue">FC加盟店希望</span>' + (l.userId ? '' : ' <span class="badge b-gray">会員登録なし</span>') + '</div>';
    h += '<div class="meta">申込 ' + fmt(l.created) + '（' + daysSince(l.created) + '日前）・流入元：' + esc(SOURCE_LABEL[l.source] || l.source) + '・エリア：' + esc(l.area) + '</div>';
    h += '<div class="small">' + esc(l.email) + ' ／ ' + esc(l.phone) + '</div>';
    if (l.msg) h += '<div class="small" style="margin-top:2px">「' + esc(l.msg) + '」</div>';
    h += '<div class="steps" aria-hidden="true">' + bars + '</div><div class="steplbl">' + lbls + '</div>';
    h += '<ul class="hist" data-part="history">' + l.hist.slice().reverse().slice(0, 6).map(function (x) { return '<li><time>' + fmt(x.at) + '</time>' + esc(x.t) + '</li>'; }).join('') + '</ul>';
    h += '<details class="old"><summary>既存の表示・ボタン：ステップメール（旧ローンチ）' + esc(campaignText(l).split('・')[0]) + '</summary>';
    h += '<div>ステップメール（自動・旧「ローンチ」）：<b data-part="campaign">' + esc(campaignText(l)) + '</b> <span class="legacy lg-keep">残す（小さく）</span></div>';
    if (l.campaign === 'active') h += '<div class="row"><button type="button" class="sec" data-act="camp-stop" data-id="' + l.id + '">ステップメールを止める</button></div>';
    else if (l.campaign === 'stopped' && !l.side && l.stage === 'new') h += '<div class="row"><button type="button" class="sec" data-act="camp-start" data-id="' + l.id + '">ステップメールを再開</button></div>';
    h += '<div style="margin-top:4px">「連絡済み」「加盟」ボタン <span class="legacy lg-repl">置き換え</span>：段階を進めると自動で同じ扱いになります。今の status：<b>' + statusOf(l) + '</b></div>';
    h += '</details>';
    h += '</div>';
    // 右：今の段階と次にやること
    h += '<div class="act">';
    h += '<div class="now">今の段階</div><p class="stage' + (l.side ? ' side' : '') + '" data-part="stage">' + esc(stageTitle) + '</p>' + sideFrom;
    h += '<span class="stay ' + stay.cls + '" data-part="stay">' + esc(stay.text) + '</span>';
    h += '<div class="next' + (l.side ? ' side' : '') + '"><div class="lbl">次にやること</div><div class="what" data-part="next">' + esc(n.what) + '</div><div class="why">' + esc(n.why) + '</div></div>';
    if (n.btn) h += '<button type="button" class="primary" data-act="' + n.btn.act + '" data-id="' + l.id + '"' + (n.btn.dis ? ' disabled title="発行には本人の会員登録が必要です"' : '') + '>' + esc(n.btn.label) + (n.btn.legacy ? ' <span class="legacy lg-keep">既存ボタン</span>' : '') + '</button>';
    h += '<div class="row">';
    (n.extra || []).forEach(function (x) { h += '<button type="button" class="sec" data-act="' + x.act + '" data-id="' + l.id + '"' + (x.dis ? ' disabled' : '') + '>' + esc(x.label) + '</button>'; });
    (n.tpl || []).forEach(function (t) { h += '<button type="button" class="sec tpl" data-act="tpl" data-tpl="' + t + '" data-id="' + l.id + '">文面：' + esc(TPL[t].name) + '</button>'; });
    h += '</div><div class="row">';
    if (l.side) {
      h += '<button type="button" class="sec resume" data-act="resume" data-id="' + l.id + '">' + (l.side === 'unreachable' ? 'つながった → 再開' : '再開する') + '</button>';
      if (l.side === 'unreachable') h += '<button type="button" class="sec lost" data-act="f-lost" data-id="' + l.id + '">見送りにする</button>';
    } else if (!(l.stage === 'training' && l.rec.training && l.rec.training.start)) {
      h += '<button type="button" class="sec unr" data-act="f-unr" data-id="' + l.id + '">連絡つかず <span class="legacy lg-new">新規</span></button>';
      h += '<button type="button" class="sec lost" data-act="f-lost" data-id="' + l.id + '">見送り <span class="legacy lg-keep">既存</span></button>';
      if (i > 0) h += '<button type="button" class="sec" data-act="back" data-id="' + l.id + '">1つ前に戻す</button>';
    }
    h += '</div><div class="formslot" data-slot="' + l.id + '"></div>';
    h += '</div></li>';
    return h;
  }

  function statusOf(l) {
    if (l.side === 'lost') return 'closed（見送り）';
    if (l.side === 'unreachable') return 'contacted（連絡済み）※要判断';
    var i = idx(l.stage);
    if (i === 0) return 'new（新規）';
    if (i >= 6) return 'converted（加盟）';
    return 'contacted（連絡済み）';
  }

  // ── 記録フォーム ─────────────────────────────
  var VIA = ['メール', 'LINE', '電話で口頭', '郵送'];
  function sel(name, opts, v) { return '<select name="' + name + '">' + opts.map(function (o) { return '<option' + (o === v ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>'; }
  function dt(name, v) { return '<input type="datetime-local" name="' + name + '" value="' + (v ? toLocalInput(v) : '') + '">'; }
  var FORMS = {
    'f-docs': { title: '②資料送付の記録', body: function () { return '<label>送った日時' + dt('at', Date.now()) + '</label><label>経路' + sel('via', VIA, 'メール') + '</label><label>送った資料<input name="what" value="バイモFC 事業資料（PDF）"></label>'; } },
    'f-cand': { title: '③候補日を送った記録', body: function (l) { var c = (l.rec.cand && l.rec.cand.list) || [future(2, 10), future(3, 14), future(4, 19)]; return '<label>候補1' + dt('c1', c[0]) + '</label><label>候補2' + dt('c2', c[1]) + '</label><label>候補3' + dt('c3', c[2]) + '</label><label>経路' + sel('via', VIA, 'メール') + '</label>'; } },
    'f-fix': { title: '③確定日時の記録', body: function (l) { var c = (l.rec.cand && l.rec.cand.list) || []; return '<label>確定日時' + dt('at', c[0]) + '</label><label>方法' + sel('method', ['Google Meet', 'Zoom', '電話', '来社'], 'Google Meet') + '</label><label>URL（任意）<input name="url" placeholder="https://meet.google.com/..."></label>'; } },
    'f-memo': { title: '④面談メモ', body: function () { return '<label>面談メモ（必須）<textarea name="text" rows="3" placeholder="兼業の有無・資金・希望エリア・不安な点・宿題など"></textarea></label><label>温度感' + sel('temp', ['高い', 'ふつう', '低い'], 'ふつう') + '</label>'; } },
    'f-review': { title: '⑤審査・条件確認', body: function () { return ['本人確認書類（法人は登記簿・印鑑証明）', '古物商許可（未取得なら取得予定を確認）', '活動エリアの確定', '条件（費用・契約内容）の合意'].map(function (c, i) { return '<label class="chk"><input type="checkbox" name="chk" value="' + esc(c) + '"' + (i === 1 ? '' : '') + '>' + esc(c) + '</label>'; }).join('') + '<label>活動エリア<input name="area" placeholder="例：いわき市・双葉郡"></label><div class="small">「活動エリアの確定」と「条件の合意」は必須にしています。</div>'; } },
    'f-contract': { title: '⑥電子契約の送付', body: function () { return '<label>送った日時' + dt('at', Date.now()) + '</label><label>電子契約サービス<input name="service" value="（未選定）"></label>'; } },
    'f-signed': { title: '⑥締結の確認', body: function () { return '<label>締結日' + dt('at', Date.now()) + '</label>'; } },
    'f-training': { title: '⑧研修日', body: function () { return '<label>研修の初日' + dt('at', future(10, 9)) + '</label>'; } },
    'f-start': { title: '⑧開始日', body: function () { return '<label>開始日' + dt('at', Date.now()) + '</label>'; } },
    'f-lost': { title: '見送りにする', body: function () { return '<label>理由' + sel('reason', ['条件が合わない', '時期が合わない', '資金の都合', '他社に決めた', 'その他'], '条件が合わない') + '</label><label>メモ（任意）<input name="memo" placeholder="例：来年春に再検討"></label>'; } },
    'f-unr': { title: '連絡つかずにする', body: function () { return '<label>連絡した回数<input type="number" name="tries" min="1" value="2"></label><label>メモ（任意）<input name="memo" placeholder="例：電話2回・メール1回、反応なし"></label>'; } }
  };

  function openForm(act, l) {
    var slot = document.querySelector('[data-slot="' + l.id + '"]');
    if (!slot) return;
    var f = FORMS[act];
    slot.innerHTML = '<form class="rec" data-form="' + act + '" data-id="' + l.id + '"><b>' + esc(f.title) + '</b>' + f.body(l) + '<div class="err" data-part="err"></div><div class="btns"><button type="submit" class="primary">記録する</button><button type="button" class="sec" data-act="cancel">やめる</button></div><div class="note">モックのため、記録はこのブラウザ内だけに残ります。送信はしません。</div></form>';
    var first = slot.querySelector('input,select,textarea');
    if (first) first.focus();
  }

  function submitForm(form) {
    var act = form.getAttribute('data-form');
    var l = find(form.getAttribute('data-id'));
    if (!l) return;
    var v = function (n) { var el = form.elements[n]; return el ? String(el.value || '').trim() : ''; };
    var err = function (m) { form.querySelector('[data-part="err"]').textContent = m; };
    var r = l.rec;
    switch (act) {
      case 'f-docs': { var t = fromLocalInput(v('at')); if (!t) return err('送った日時を入れてください。'); r.docs = { at: t, via: v('via'), what: v('what') }; moveTo(l, 'docs', '②資料を送った（' + v('via') + '・' + v('what') + '）'); break; }
      case 'f-cand': { var list = [fromLocalInput(v('c1')), fromLocalInput(v('c2')), fromLocalInput(v('c3'))].filter(Boolean); if (list.length < 1) return err('候補日を1つ以上入れてください。'); r.cand = { at: Date.now(), via: v('via'), list: list }; delete r.fix; delete r.remind; moveTo(l, 'schedule', '③候補日を' + list.length + 'つ送った（' + v('via') + '）'); break; }
      case 'f-fix': { var ft = fromLocalInput(v('at')); if (!ft) return err('確定日時を入れてください。'); r.fix = { at: ft, method: v('method'), url: v('url'), setAt: Date.now() }; l.stageAt = Date.now(); log(l, '③日時が確定（' + fmt(ft) + '・' + v('method') + '）'); break; }
      case 'f-memo': { if (!v('text')) return err('面談メモを入れてください。'); r.memo = { at: Date.now(), text: v('text'), temp: v('temp') }; moveTo(l, 'review', '④面談メモを残した（温度感：' + v('temp') + '）：' + v('text')); break; }
      case 'f-review': {
        var checks = Array.prototype.slice.call(form.querySelectorAll('input[name="chk"]:checked')).map(function (x) { return x.value; });
        if (checks.indexOf('活動エリアの確定') < 0 || checks.indexOf('条件（費用・契約内容）の合意') < 0) return err('「活動エリアの確定」と「条件の合意」にチェックしてください。');
        r.review = { at: Date.now(), area: v('area'), checks: checks }; moveTo(l, 'contract', '⑤審査OK・条件確定' + (v('area') ? '（エリア：' + v('area') + '）' : '')); break;
      }
      case 'f-contract': { var ct = fromLocalInput(v('at')); if (!ct) return err('送った日時を入れてください。'); r.contract = { sentAt: ct, service: v('service') }; l.stageAt = Date.now(); log(l, '⑥電子契約を送った（' + v('service') + '）'); break; }
      case 'f-signed': { var st = fromLocalInput(v('at')); if (!st) return err('締結日を入れてください。'); r.contract = r.contract || {}; r.contract.signedAt = st; moveTo(l, 'issue', '⑥契約の締結を確認した'); break; }
      case 'f-training': { var tt = fromLocalInput(v('at')); if (!tt) return err('研修の初日を入れてください。'); r.training = { date: tt }; l.stageAt = Date.now(); log(l, '⑧研修日を決めた（' + fmtDay(tt) + '〜）'); break; }
      case 'f-start': { var s2 = fromLocalInput(v('at')); if (!s2) return err('開始日を入れてください。'); r.training = r.training || {}; r.training.start = s2; log(l, '⑧開始（' + fmtDay(s2) + '）'); break; }
      case 'f-lost': { var reason = v('reason') + (v('memo') ? '（' + v('memo') + '）' : ''); l.prev = l.stage; l.side = 'lost'; l.sideAt = Date.now(); r.side = { reason: reason, at: Date.now() }; if (l.campaign === 'active') l.campaign = 'stopped'; log(l, '見送り（' + reason + '）'); break; }
      case 'f-unr': { var n = parseInt(v('tries'), 10); if (!(n >= 1)) return err('連絡した回数を1以上で入れてください。'); l.prev = l.stage; l.side = 'unreachable'; l.sideAt = Date.now(); l.contactTries = n; r.side = { reason: v('memo') || ('連絡' + n + '回、反応なし'), at: Date.now() }; if (l.campaign === 'active') l.campaign = 'stopped'; log(l, '連絡つかず（' + r.side.reason + '）'); break; }
    }
    save(); render(); toast('記録しました（ブラウザ内のみ）');
  }

  function doAct(act, l, btn) {
    if (FORMS[act]) return openForm(act, l);
    switch (act) {
      case 'cancel': { var slot = btn.closest('.formslot'); if (slot) slot.innerHTML = ''; return; }
      case 'tpl': return showTpl(btn.getAttribute('data-tpl'), l);
      case 'remind': l.rec.remind = { at: Date.now() }; log(l, '③前日リマインドを送った（記録）'); break;
      case 'reschedule': delete l.rec.fix; delete l.rec.remind; l.stageAt = Date.now(); log(l, '③日程を変更（確定日時を取り消し、返事待ちに戻した）'); break;
      case 'issue': if (!l.userId) return; moveTo(l, 'training', '⑦加盟店として発行（加盟店アカウント作成・status=converted）'); break;
      case 'registered': l.userId = true; log(l, '（モック）本人が会員登録した'); break;
      case 'retry': l.contactTries++; l.sideAt = Date.now(); log(l, 'もう一度連絡した（' + l.contactTries + '回目）'); break;
      case 'resume': { var back = l.prev || l.stage; var was = SIDE[l.side]; l.side = null; l.stage = back; l.stageAt = Date.now(); l.prev = null; log(l, was + 'から再開（' + String.fromCharCode(9311 + stageOf(back).no) + ' ' + stageOf(back).label + 'に戻した）'); break; }
      case 'back': { var i = idx(l.stage); if (i <= 0) return; var to = STAGES[i - 1].k; l.stage = to; l.stageAt = Date.now(); log(l, '1つ前に戻した（' + String.fromCharCode(9311 + i) + ' ' + STAGES[i - 1].label + '）'); break; }
      case 'camp-stop': l.campaign = 'stopped'; log(l, 'ステップメールを止めた'); break;
      case 'camp-start': l.campaign = 'active'; log(l, 'ステップメールを再開した'); break;
      default: return;
    }
    save(); render(); toast('更新しました（ブラウザ内のみ）');
  }

  // ── 文面テンプレート ─────────────────────────────
  function sig() { return ['', '──────────', 'BUYMO（バイモ）FC 本部　担当：{担当者名}', '電話：050-1721-5674（24時間受付）', '運営：合同会社アイズ（福島県いわき市）'].join(NL); }
  var TPL = {
    docs: { name: '資料送付', when: '②資料を送るとき',
      mailSubject: '【BUYMO】バイモFCの資料をお送りします',
      mail: function (d) { return [d.name + ' 様', '', 'バイモFC（車買取フランチャイズ）の資料請求をいただき、ありがとうございます。担当の' + d.staff + 'です。', 'ご請求いただいた資料をお送りします。', '', '▼ 資料（PDF）', '｛資料のURL｝', '', '事業の仕組み・本部のサポート・開業までの流れをまとめています。', 'ご不明な点は、30分ほどのオンライン相談（Google Meet）で詳しくご説明します。', '数日以内に、相談の候補日をお送りします。ご希望の日時があれば、このメールにご返信ください。', '', 'お申し込みは加盟の申し込みではありません。相談だけでも大丈夫です。', sig().split('{担当者名}').join(d.staff)].join(NL); },
      line: function (d) { return [d.name + ' 様', 'バイモFCの資料請求ありがとうございます。担当の' + d.staff + 'です。', '資料をお送りします👇', '｛資料のURL｝', '', 'ご不明な点は、30分ほどのオンライン相談でご説明します。数日以内に候補日をお送りしますね。', '相談だけでも大丈夫です。'].join(NL); } },
    cand: { name: '候補日のご提示', when: '③候補日を送るとき',
      mailSubject: '【BUYMO】オンライン相談の候補日のご案内',
      mail: function (d) { return [d.name + ' 様', '', 'バイモFCの担当、' + d.staff + 'です。資料はご覧いただけましたでしょうか。', 'オンライン相談（Google Meet・30分ほど）の候補日をお送りします。', '', '1. ' + d.c[0], '2. ' + d.c[1], '3. ' + d.c[2], '', 'ご都合のよい番号を、このメールにご返信ください。', 'いずれも合わない場合は、ご都合のよい曜日・時間帯をお知らせいただければ調整します。', '当日はカメラなしでも大丈夫です。その場で決めていただく必要はありません。', sig().split('{担当者名}').join(d.staff)].join(NL); },
      line: function (d) { return [d.name + ' 様', 'オンライン相談（30分ほど）の候補日です。', '', '1. ' + d.c[0], '2. ' + d.c[1], '3. ' + d.c[2], '', 'ご都合のよい番号を返信してください（例：「2」）。', '合わない場合は、ご都合のよい曜日・時間帯を教えてください。'].join(NL); } },
    fixed: { name: '日時の確定', when: '③確定日時を入れたとき',
      mailSubject: '【BUYMO】オンライン相談の日時が決まりました',
      mail: function (d) { return [d.name + ' 様', '', 'オンライン相談の日時が決まりました。ありがとうございます。', '', '■ 日時：' + d.fix, '■ 方法：' + d.method + '（30分ほど）', '■ 参加URL：' + d.url, '', '前日にあらためてご案内します。', 'ご都合が悪くなったときは、このメールへのご返信かお電話でお知らせください。', sig().split('{担当者名}').join(d.staff)].join(NL); },
      line: function (d) { return [d.name + ' 様', 'オンライン相談の日時が決まりました✅', '', '日時：' + d.fix, '方法：' + d.method + '（30分ほど）', '参加URL：' + d.url, '', '前日にもお知らせします。変更したいときは、このトークで教えてください。'].join(NL); } },
    remind: { name: '面談前リマインド', when: '③面談の前日（夕方）',
      mailSubject: '【明日】オンライン相談のご案内（BUYMO）',
      mail: function (d) { return [d.name + ' 様', '', '明日はオンライン相談の日です。', '', '■ 日時：' + d.fix, '■ 方法：' + d.method + '（30分ほど）', '■ 参加URL：' + d.url, '', '気になっていることを、そのまま聞いてください。資料をお手元にご用意いただくと話が早く進みます。', 'ご都合が悪くなったときは、このメールへのご返信かお電話でお知らせください。', sig().split('{担当者名}').join(d.staff)].join(NL); },
      line: function (d) { return [d.name + ' 様', '明日はオンライン相談の日です。', '', '日時：' + d.fix, '参加URL：' + d.url, '', '時間になったら、上のURLから入ってください。変更したいときは、このトークで教えてください。'].join(NL); } },
    retry: { name: '連絡がつかないときの再連絡', when: '連絡つかずのとき',
      mailSubject: '【BUYMO】バイモFCの資料請求の件でご連絡しました',
      mail: function (d) { return [d.name + ' 様', '', 'バイモFCの担当、' + d.staff + 'です。資料請求の件で、お電話を差し上げましたがつながらなかったため、メールでご連絡しました。', '', 'ご都合のよい連絡方法（電話・メール・LINE）と時間帯を、このメールにご返信いただけますか。', 'ご検討をやめられた場合も、ひとことご返信いただければ、こちらからのご連絡を止めます。', sig().split('{担当者名}').join(d.staff)].join(NL); },
      line: function (d) { return [d.name + ' 様', 'バイモFCの担当、' + d.staff + 'です。資料請求の件でお電話しましたが、つながらなかったのでこちらでご連絡しました。', 'ご都合のよい連絡方法と時間帯を教えてください。', 'ご検討をやめられた場合も、ひとこと返信いただければご連絡を止めます。'].join(NL); } }
  };
  var TPL_ORDER = ['docs', 'cand', 'fixed', 'remind', 'retry'];

  function tplData(l) {
    var r = (l && l.rec) || {};
    var c = (r.cand && r.cand.list) || [];
    return {
      name: l ? l.name : '｛お名前｝',
      staff: l ? STAFF : '｛担当者名｝',
      c: [0, 1, 2].map(function (i) { return c[i] ? fmtLong(c[i]) : '｛候補' + (i + 1) + '｝'; }),
      fix: r.fix && r.fix.at ? fmtLong(r.fix.at) : '｛確定日時｝',
      method: r.fix && r.fix.method ? r.fix.method : 'Google Meet',
      url: r.fix && r.fix.url ? r.fix.url : '｛参加URL｝'
    };
  }
  function tplHtml(key, l) {
    var t = TPL[key], d = tplData(l);
    return '<div class="tplbox" data-tpl-box="' + key + '"><div><div class="kind">メール</div><pre class="msg" data-part="mail">件名：' + esc(t.mailSubject) + NL + NL + esc(t.mail(d)) + '</pre></div>' +
      '<div><div class="kind">LINE</div><pre class="msg line" data-part="line">' + esc(t.line(d)) + '</pre></div></div>';
  }
  function showTpl(key, l) {
    document.getElementById('dlg-t').textContent = '文面：' + TPL[key].name + '（' + l.name + ' 様）';
    document.getElementById('dlg-b').innerHTML = '<div class="nosend">実送信はしません。文面の確認用です（このモックには送信機能がありません）。</div>' + tplHtml(key, l) +
      '<p class="small">LINE で送れるのは、本人が LINE でログイン（会員登録）している場合だけです（今の申込データに LINE の宛先はありません）。</p>';
    var dlg = document.getElementById('dlg');
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }

  function renderStatic() {
    document.getElementById('tpllist').innerHTML = TPL_ORDER.map(function (k) { return '<h3>' + esc(TPL[k].name) + ' <span class="meta">（' + esc(TPL[k].when) + '）</span></h3>' + tplHtml(k, null); }).join('');
    var FLOWTXT = {
      new: ['申込が入った状態（自動返信は送信済み）。', '次にやること：資料を送る（1〜3営業日以内）。'],
      docs: ['記録：送った日時・経路（メール/LINE/郵送）・送った資料。', '次にやること：候補日を3つ送る。'],
      schedule: ['記録：候補日を送った日時と候補日／確定日時と方法・URL／前日リマインドを送ったか。', '次にやること：確定日時を入れる → 前日リマインド → 面談。'],
      meeting: ['記録：面談メモ・温度感。', '次にやること：面談メモを残す。'],
      review: ['記録：審査書類・古物商許可・活動エリア・条件の合意のチェック。', '次にやること：審査OK・条件確定を記録。'],
      contract: ['記録：電子契約を送った日時・締結日。', '次にやること：電子契約を送る → 締結を確認。'],
      issue: ['今の「加盟店として発行」ボタン。本人の会員登録が必要。', '次にやること：発行する（未登録なら登録をお願いする）。'],
      training: ['記録：研修日・開始日。', '次にやること：研修日を決める → 開始日を入れる。']
    };
    document.getElementById('flowlist').innerHTML = STAGES.map(function (s) { return '<div class="st" data-flow="' + s.k + '"><div class="no">' + s.no + '</div><div><b>' + esc(s.label) + '</b><br><span class="small">' + esc(FLOWTXT[s.k][0]) + '<br>' + esc(FLOWTXT[s.k][1]) + '</span></div></div>'; }).join('');
  }

  var tt;
  function toast(m) { var el = document.getElementById('toast'); el.textContent = m; el.classList.add('on'); clearTimeout(tt); tt = setTimeout(function () { el.classList.remove('on'); }, 1600); }

  document.addEventListener('click', function (e) {
    var tab = e.target.closest('[data-tab]');
    if (tab) {
      var name = tab.getAttribute('data-tab');
      Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (b) { b.setAttribute('aria-selected', b === tab ? 'true' : 'false'); });
      Array.prototype.forEach.call(document.querySelectorAll('[data-panel]'), function (p) { p.classList.toggle('on', p.getAttribute('data-panel') === name); });
      return;
    }
    var f = e.target.closest('[data-filter]');
    if (f) { filter = f.getAttribute('data-filter'); render(); return; }
    var b = e.target.closest('[data-act]');
    if (b && !b.disabled) {
      var form = b.closest('form.rec');
      var id = b.getAttribute('data-id') || (form && form.getAttribute('data-id'));
      var l = find(id);
      if (l || b.getAttribute('data-act') === 'cancel') doAct(b.getAttribute('data-act'), l || {}, b);
    }
  });
  document.addEventListener('submit', function (e) { var form = e.target.closest('form.rec'); if (form) { e.preventDefault(); submitForm(form); } });
  document.getElementById('dlg-x').addEventListener('click', function () { var d = document.getElementById('dlg'); if (d.close) d.close(); else d.removeAttribute('open'); });
  document.getElementById('reset').addEventListener('click', function () { leads = seed(); save(); filter = 'all'; render(); toast('ダミーデータに戻しました'); });

  leads = load();
  renderStatic();
  render();
})();
</script>
</body>
</html>
`;
