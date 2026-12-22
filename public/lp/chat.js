/* BUYMO LP（買取・廃車）の共通部品。
   - buymoReceipt：申込の完了画面に、受付番号・確認メールの案内・申込状況のページを出す
   - buymoChat.mount：チャット。よくある質問には内容に合わせて答え、答えられないときはお名前と連絡先を聞いて受付につなぐ（POST /api/lp-chat）
   回答は、LP に載せている内容（FAQ・流れ・費用）だけで書く。載せていない条件・金額は答えず、担当者につなぐ。 */
(function () {
  var TEL = '050-1721-5674';

  /* ---------- 完了画面 ---------- */
  function el(tag, text, style) { var n = document.createElement(tag); if (text) n.textContent = text; if (style) n.style.cssText = style; return n; }
  function mailNote(mail) {
    if (mail === 'sent') return 'ご入力のメールアドレスに、受付内容の確認メールをお送りしました。数分たっても届かないときは、迷惑メールフォルダをご確認ください。';
    if (mail === 'delayed') return '受付は完了しています。確認メールの到着が遅れることがあります。しばらくたっても届かないときは、迷惑メールフォルダをご確認のうえ、お電話またはLINEでお問い合わせください。';
    return 'メールアドレスのご入力がないため、確認メールはお送りしていません。受付番号をお控えください。';
  }
  window.buymoReceipt = function (box, d) {
    if (!box) return;
    var old = box.querySelector('[data-part=receipt]'); if (old) old.remove();
    var w = el('div', '', 'margin-top:14px'); w.setAttribute('data-part', 'receipt');
    if (d && d.caseId) {
      var no = el('p', '', 'margin:0;padding:12px;border-radius:12px;background:#eef8f6;color:#0A2C34;text-align:center');
      no.appendChild(el('span', '受付番号', 'display:block;font-size:12px;font-weight:700'));
      no.appendChild(el('b', d.caseId, 'font-size:24px;letter-spacing:.04em'));
      w.appendChild(no);
    }
    w.appendChild(el('p', !(d && d.caseId) && !(d && d.mail !== 'none') ? '受付は完了しています。担当者からのご連絡をお待ちください。' : mailNote(d.mail), 'margin:10px 0 0;font-size:14px;line-height:1.7;text-align:left'));
    if (d && d.caseId) {
      var a = el('a', '申込状況を見る（ログイン不要）', 'display:block;margin-top:12px;font-weight:700;text-decoration:underline');
      a.href = 'https://buymo.me/status?no=' + encodeURIComponent(d.caseId); a.target = '_blank'; a.rel = 'noopener';
      w.appendChild(a);
      w.appendChild(el('p', '受付番号と、お申し込み時の電話番号で確認できます。', 'margin:4px 0 0;font-size:12px'));
    }
    box.appendChild(w);
  };

  /* ---------- よくある質問 ----------
     k：この言葉が入っていたら候補にする（長く一致したものを優先）。a：回答。q：ボタンの文言。act：回答のあとに出すボタン */
  var COMMON = {
    human: { k: ['担当者', '担当の方', 'オペレーター', '人と話', '有人', '折り返し', '折返し', '連絡ください', '連絡ほしい', '連絡して', '連絡が欲しい', '電話して', '電話ください', '電話ほしい', 'かけ直'] },
    hours: { k: ['営業時間', '受付時間', '何時', '定休日', '休み', '土日', '日曜', '夜でも'], a: 'お電話（' + TEL + '）は24時間受け付けています。LINE・このページからのお申し込みも、いつでも受け付けています。' },
    contact: { k: ['電話番号', '連絡先', 'line', 'ライン', '問い合わせ先', '問合せ先'], a: 'お電話は ' + TEL + '（24時間受付）です。公式LINEは、画面下の「LINE」ボタンから友だち追加できます。写真もLINEで送れます。' },
    status: { k: ['申込状況', '申し込み状況', '進捗', '進み具合', '届かない', '来ない', '連絡がない', '連絡がまだ', '申し込んだ', '申込んだ', '受付番号'], a: '進み具合は、申込状況のページ（buymo.me/status）で確認できます。受付番号と電話番号、またはメールアドレスと電話番号の下4桁を入れてください。ログインは不要です。確認メールが届かないときは、迷惑メールフォルダもご確認ください。' },
    company: { k: ['会社', '運営', '古物商', '怪しい', '信頼', '安全', '大丈夫な会社'], a: '運営は合同会社アイズ（福島県いわき市）です。会社概要・古物商許可などは、ページの一番下の「会社概要」「特定商取引法に基づく表記」でご確認いただけます。' }
  };
  var KAITORI = {
    docs: { q: '必要な書類は？', k: ['書類', '車検証', '印鑑証明', '実印', '認印', '委任状', '納税証明', '自賠責', 'リサイクル券', '必要なもの', '用意するもの', '準備'], a: 'ご契約時には、車検証・自賠責保険証明書・リサイクル券などが必要です。普通車の場合は印鑑証明書と実印もご用意ください（軽自動車は不要です）。揃っていない書類があっても進め方をご案内できますので、そのままご相談ください。', act: 'docs' },
    price: { q: '査定額はどう決まる？', k: ['査定額', '買取額', '買取価格', '金額', 'いくら', '相場', '値段', '価格', '高く', '確定額', '概算', '目安'], a: 'かんたん査定で、年式・走行距離・色・状態から買取額の目安が分かります。この金額は目安で、車の写真・装備・状態を担当者が確認したうえで「確定額」をご案内します。確定額にご納得いただけない場合は、そのままお断りいただけます。', act: 'satei' },
    visit: { q: '出張査定はできる？', k: ['出張', '引き取り', '引取り', '引取', '持ち込', '持込', '来てもら', '自宅', '訪問', '家まで', '取りに来'], a: '出張査定・お引き取りに対応しています。対応地域や日程はお申し込み時にご相談ください。' },
    area: { k: ['地域', 'エリア', '対応地域', '県外', '全国', '遠方', '遠い', '離島', '北海道', '沖縄'], a: '出張査定・お引き取りに対応しています。地域や日程はお申し込み時にご相談ください。お車の場所を担当者にお伝えいただければ、対応できるかを確認してご連絡します。', act: 'human' },
    cost: { q: '費用はかかる？', k: ['費用', '手数料', '無料', '有料', '料金', 'お金がかか', 'お金かか'], a: '査定・ご相談・出張査定・お引き取りは無料で、買取の手数料もかかりません。確定額にご納得いただけなければ、費用なしでお断りいただけます。' },
    loan: { q: 'ローンが残っていても？', k: ['ローン', '残債', '所有権', '信販', 'クレジット', '完済', 'リース'], a: 'ローンが残っているお車もご相談いただけます。残っている金額の精算や、所有権の解除の手続きもサポートします。' },
    name: { k: ['名義', '相続', '亡くな', '家族の車', '親の車', '父の', '母の', '代理', '法人', '会社の車', '委任'], a: 'ご家族名義・法人名義・相続したお車もご相談いただけます。名義変更などの手続きは当社で代行します。名義によって必要な書類が変わるので、状況に合わせて担当者がご案内します。', act: 'docs' },
    shaken: { k: ['車検切れ', '車検が切れ', '車検が無', '車検がな', '車検なし', '車検'], a: '車検が切れているお車も査定できます。車検を通してからでなくて大丈夫です。お引き取りの方法は担当者がご案内します。' },
    broken: { k: ['事故', '故障', '不動', '動かない', '動きません', 'エンジンがかから', '修復歴', '傷', 'へこみ', '凹', '壊れ', '水没', '廃車'], a: '事故車・動かない車・傷やへこみのある車もご相談ください。状態によっては廃車買取（haisha.buymo.me）としてご案内します。傷やへこみは、直さずそのままで大丈夫です。', act: 'satei' },
    old: { k: ['古い', '年式', '10年', '15年', '20年', '走行距離', '過走行', '万キロ', '万km', '10万'], a: '古いお車や走行距離が多いお車も査定できます。かんたん査定で、まず目安をご確認ください。', act: 'satei' },
    pay: { q: '入金はいつ？', k: ['入金', '振込', '振り込み', '支払い', '支払', 'お金はいつ', '代金', '現金'], a: '書類とお車の確認後、ご指定の口座にお振り込みします。具体的な日程は、ご契約のときに担当者がご案内します。' },
    cancel: { k: ['キャンセル', '断', '売らなくても', 'やめ', '取り消', '取消'], a: '査定のあとに売らなくても大丈夫です。確定額にご納得いただけない場合は、そのままお断りいただけます。費用はかかりません。ご契約後の変更は、担当者にご相談ください。' },
    flow: { q: '売却までの流れは？', k: ['流れ', '手順', 'どうすれば', 'どうやって', '申し込み方', '申込方法', '申し込みたい', '申込したい', '売りたい', '始め方'], a: '①このページのかんたん査定で目安を確認 → ②お申し込み（お名前と電話番号だけ）→ ③担当者がお車を確認して確定額をご案内 → ④ご契約・お引き取り → ⑤お振り込み、の順です。名義変更などの手続きは当社で代行します。', act: 'satei' },
    time: { k: ['何日', '日数', 'どのくらいかか', 'どれくらいかか', 'いつまで', 'すぐ', '急ぎ', '最短'], a: 'お申し込みのあと、通常1〜2営業日で担当者からご連絡します。お急ぎの場合はお電話（' + TEL + '・24時間受付）でご相談ください。' },
    photo: { k: ['写真', '画像', '撮り方'], a: 'お車の写真は公式LINEから送れます。前後左右・内装・メーター・傷のある所があると、確定額を早くご案内できます。' }
  };
  var HAISHA = {
    cost: { q: '費用はかかる？', k: ['費用', '手数料', '無料', '有料', '料金', 'お金がかか', 'お金かか', '0円', 'レッカー', '積載車'], a: '引取り・廃車（抹消）の手続きは無料です。リサイクル料金が未預託の場合は買取額から差し引きますが、マイナスになる場合も無料でお引取りします（相続など特別な手続きが必要な場合は、手続き代行費を別途いただきます）。' },
    broken: { q: '動かない車でも大丈夫？', k: ['動かない', '動きません', '不動', '動かして', '何年も', '放置', '事故', '故障', 'エンジンがかから', '車検切れ', '車検が切れ', '車検がな', 'バッテリー', 'タイヤ', 'パンク', '壊れ'], a: '大丈夫です。動かない車・事故車・車検切れの車も、積載車でお引取りします（かんたん査定の金額に、自走できない分の減額が入ります）。', act: 'satei' },
    water: { k: ['水没', '冠水', '火災', '燃え', 'エンジンがない', 'エンジンなし', 'ミッションがない', '部品がない', '欠品', 'マフラー', '触媒'], a: '水没・火災のお車、エンジンやミッションのないお車は、お車を確認して個別にお見積りします。バッテリー・マフラーなどの欠品は、減額またはお引取りできない場合があります。', act: 'human' },
    price: { q: 'いくらで買い取る？', k: ['査定額', '買取額', '買取価格', '金額', 'いくら', '相場', '値段', '価格', '高く', '目安'], a: 'かんたん査定で、都道府県・排気量・車の状態から買取額の目安が分かります。表示する金額は概算で、お車を確認したうえで確定します。', act: 'satei' },
    refund: { q: '還付金はある？', k: ['還付', '戻って', '戻り', '自動車税', '重量税', '自賠責', '税金'], a: '自動車税・重量税・自賠責の残り分を、買取額とは別にお戻しします（軽自動車の自動車税は戻りません）。かんたん査定で目安が分かり、確定額は手続きのあとにご案内します。', act: 'satei' },
    time: { k: ['何日', '日数', 'いつ来', 'いつ取り', 'どのくらいかか', 'どれくらいかか', 'すぐ', '急ぎ', '最短', '希望日'], a: 'ご依頼から約4営業日で引取りを手配します。希望日があれば、お申し込み時にお知らせください。' },
    pickup: { k: ['引取り', '引き取り', '引取', '取りに来', '立ち会い', '立会', '持ち込', '持込', '出張', '自宅', '駐車場'], a: '動かない車も積載車で無料でお引取りします。ご依頼から約4営業日で手配します。駐車場が狭いなどの事情は、お申し込みの備考欄にお書きください。' },
    area: { k: ['地域', 'エリア', '県外', '全国', '遠方', '遠い', '離島', '北海道', '沖縄'], a: '都道府県ごとの金額を、かんたん査定で確認できます。一部の地域は、対応できない・減額となる場合があります。お住まいの地域が心配なときは、担当者が確認してご連絡します。', act: 'human' },
    docs: { q: '必要な書類は？', k: ['書類', '車検証', '印鑑証明', '実印', '認印', '委任状', '必要なもの', '用意するもの', '準備', 'ナンバー', '紛失', 'なくし', '無くし'], a: '必要な書類は、お申し込みのあとに名義などの状況に合わせてご案内します。揃っていないものがあってもご相談ください。' },
    loan: { k: ['ローン', '残債', '所有権', '信販', '完済', '名義', '相続', '亡くな', '家族の車', '親の車', '法人'], a: 'ローン中の車や、亡くなったご家族の車もご相談いただけます。所有権の解除や相続の書類が必要になるため、別途の手続きをご案内します（相続の場合は手続き代行費を別途いただきます）。' },
    pay: { k: ['入金', '振込', '振り込み', '支払い', '支払', 'お金はいつ', '代金', '現金'], a: 'お引取りと手続きのあとに、買取額をお支払いし、還付金もお戻しします。具体的な日程は担当者がご案内します。' },
    cancel: { k: ['キャンセル', '断', 'やめ', '取り消', '取消'], a: 'お申し込み後のキャンセルは、お電話（' + TEL + '・24時間受付）またはLINEでご相談ください。担当者が状況を確認してご案内します。', act: 'human' },
    flow: { k: ['流れ', '手順', 'どうすれば', 'どうやって', '申し込みたい', '申込したい', '申込方法', '廃車にしたい', '廃車したい', '始め方'], a: '①その場で金額を確認・お申し込み → ②無料でお引取り（約4営業日で手配）→ ③廃車の手続きは当社で → ④ご入金・還付金のお戻し、の4ステップです。', act: 'satei' },
    kaitori: { k: ['まだ走', '乗れる', '買取と廃車', '廃車と買取', '売却'], a: 'まだ走るお車なら、買取のほうが高くなることがあります。買取のページ（kaitori.buymo.me）で目安をご確認ください。' }
  };
  var TOPICS = { kaitori: KAITORI, haisha: HAISHA };

  function norm(s) { return String(s || '').normalize('NFKC').toLowerCase().replace(/[\s、。！？!?]/g, ''); }
  /** 自由文に合う質問を1つ選ぶ。合うものが無ければ null */
  function match(kind, text) {
    var t = norm(text), best = null, score = 0;
    [TOPICS[kind] || KAITORI, COMMON].forEach(function (set) {
      Object.keys(set).forEach(function (key) {
        var s = set[key].k.reduce(function (n, w) { return t.indexOf(norm(w)) >= 0 ? Math.max(n, norm(w).length) + 0.1 : n; }, 0);
        if (key === 'price' || key === 'pickup') s *= 0.5; // 「還付金はいくら？」「引取りまで何日？」のように、ほかの話題と一緒に使われる言葉なので控えめにする
        if (set[key] === COMMON.human && s) s += 10; // 「担当者から電話してほしい」は連絡先の受付を優先
        if (s > score) { score = s; best = { key: key, item: set[key] }; }
      });
    });
    return best;
  }
  /** 連絡先：電話番号かメールアドレス。どちらでもなければ null */
  function parseContact(text) {
    var t = String(text || '').normalize('NFKC').trim();
    var m = t.match(/[^\s@、,]+@[^\s@、,]+\.[A-Za-z]{2,}/);
    if (m) return { email: m[0] };
    var d = (t.match(/[0-9+()\-ー－‐ ]{9,}/) || [''])[0].replace(/[^0-9]/g, '').replace(/^81(?=\d{9,10}$)/, '0');
    return /^0\d{9,10}$/.test(d) ? { phone: d } : null;
  }

  function mount(cfg) {
    var fab = document.getElementById('chatFab'), panel = document.getElementById('chatPanel'), body = document.getElementById('chatBody');
    var input = document.getElementById('chatInput'), form = document.getElementById('chatForm'), quick = document.querySelector('.chat-quick');
    var topics = TOPICS[cfg.kind] || KAITORI;
    var isOpen = false, lead = null, asked = [], sending = false, choices = null;

    function open(v) {
      isOpen = v; panel.classList.toggle('open', v); panel.setAttribute('aria-hidden', String(!v)); fab.setAttribute('aria-expanded', String(v));
      if (v) input.focus();
    }
    function add(text, who) { var d = el('div', text); d.className = 'msg ' + who; body.appendChild(d); body.scrollTop = body.scrollHeight; }
    function say(text, list) { setTimeout(function () { add(text, 'staff'); if (list) buttons(list); }, 300); }
    function buttons(list) {
      if (choices) choices.remove();
      choices = el('div'); choices.className = 'chat-choices';
      list.forEach(function (c) {
        var b = el('button', c[0]); b.type = 'button';
        b.addEventListener('click', function () { if (sending) return; if (choices) { choices.remove(); choices = null; } c[1](); });
        choices.appendChild(b);
      });
      body.appendChild(choices); body.scrollTop = body.scrollHeight;
    }
    function acts(item) {
      var list = [];
      if (item && item.act === 'docs' && cfg.onDocs) list.push(['自分に必要な書類を調べる', cfg.onDocs]);
      if (item && item.act === 'satei') list.push(['かんたん査定へ', function () { open(false); var s = document.getElementById('satei'); if (s) s.scrollIntoView({ block: 'start' }); }]);
      list.push(['担当者に相談する', function () { add('担当者に相談する', 'me'); startLead(); }]);
      return list;
    }
    function answer(item) { say(item.a, acts(item)); }

    /* 連絡先の受付：お名前 → 電話またはメール → 確認 → 送信 */
    function placeholder(t) { input.placeholder = t; input.focus(); }
    function startLead() {
      lead = { step: asked.length ? 'name' : 'question', name: '', phone: '', email: '' };
      if (lead.step === 'question') { placeholder('ご相談の内容'); say('担当者からご連絡します。まず、ご相談の内容を教えてください。', [['やめる', stopLead]]); }
      else { placeholder('お名前'); say('担当者から直接ご連絡します。お名前を教えてください。', [['やめる', stopLead]]); }
    }
    function stopLead() { lead = null; placeholder('メッセージを入力'); say('承知しました。ほかに気になることがあれば、お気軽にどうぞ。'); }
    function confirmLead() {
      lead.step = 'confirm';
      say('次の内容で担当者にお伝えします。よろしいですか？\n\nお名前：' + lead.name + '\nご連絡先：' + (lead.phone || lead.email) + '\nご相談：' + asked.join('／').slice(0, 300) + '\n\nいただいた情報は、ご相談への回答とご案内のためだけに使います。',
        [['この内容で送る', sendLead], ['連絡先を入れ直す', function () { lead.step = 'contact'; lead.phone = lead.email = ''; placeholder('電話番号またはメールアドレス'); say('電話番号またはメールアドレスを入力してください。', [['やめる', stopLead]]); }], ['やめる', stopLead]]);
    }
    function sendLead() {
      if (sending || !lead) return;
      sending = true; add('この内容で送る', 'me');
      fetch('/api/lp-chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: cfg.kind, page: cfg.page || '', name: lead.name, phone: lead.phone || undefined, email: lead.email || undefined, message: asked.join('\n') })
      }).then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || ''); return d; }); })
        .then(function (d) {
          sending = false;
          var mail = lead.email ? '\n' + mailNote(d.mail) : '';
          lead = null; asked = []; placeholder('メッセージを入力');
          say('受け付けました。担当者からご連絡します（通常1〜2営業日）。' + (d.caseId ? '\n受付番号：' + d.caseId : '') + mail + '\nお急ぎの場合はお電話（' + TEL + '・24時間受付）でもどうぞ。');
          try { window.dispatchEvent(new CustomEvent('buymo:lead', { detail: { genre: cfg.kind + '-chat' } })); } catch (e) { /* 計測できなくても続ける */ }
        })
        .catch(function (x) {
          sending = false;
          say((x && x.message && !/fetch|json|network/i.test(x.message) ? x.message : '送信できませんでした。') + '\nもう一度お試しいただくか、お電話（' + TEL + '・24時間受付）でお願いします。', [['もう一度送る', sendLead], ['やめる', stopLead]]);
        });
    }
    function leadInput(v) {
      if (lead.step === 'question') { asked.push(v); lead.step = 'name'; placeholder('お名前'); say('ありがとうございます。お名前を教えてください。', [['やめる', stopLead]]); return; }
      if (lead.step === 'name') {
        if (v.length > 60) { say('お名前だけを入力してください。', [['やめる', stopLead]]); return; }
        lead.name = v; lead.step = 'contact'; placeholder('電話番号またはメールアドレス');
        say(v + ' 様、ありがとうございます。ご連絡先の電話番号、またはメールアドレスを教えてください。', [['やめる', stopLead]]); return;
      }
      if (lead.step === 'contact') {
        var c = parseContact(v);
        if (!c) { say('電話番号（例：09012345678）またはメールアドレスをご確認ください。', [['やめる', stopLead]]); return; }
        lead.phone = c.phone || ''; lead.email = c.email || ''; confirmLead(); return;
      }
      asked.push(v); confirmLead(); // 確認中の書き足しは、ご相談の内容に加える
    }

    function ask(v) {
      if (lead) { leadInput(v); return; }
      asked.push(v); if (asked.length > 10) asked.shift();
      var m = match(cfg.kind, v);
      if (!m) { say('そのご質問は、担当者が確認してお答えします。よろしければ、お名前とご連絡先（電話またはメール）を教えてください。', [['連絡先を伝える', function () { add('連絡先を伝える', 'me'); startLead(); }], ['電話で聞く', function () { location.href = 'tel:+815017215674'; }]]); return; }
      if (m.item === COMMON.human) { startLead(); return; }
      answer(m.item);
    }

    if (quick) {
      quick.textContent = '';
      Object.keys(topics).forEach(function (key) {
        var item = topics[key]; if (!item.q) return;
        var b = el('button', item.q); b.type = 'button'; b.setAttribute('data-q', key);
        b.addEventListener('click', function () { if (sending || (cfg.busy && cfg.busy())) return; if (lead) { lead = null; placeholder('メッセージを入力'); } add(item.q, 'me'); asked.push(item.q); answer(item); });
        quick.appendChild(b);
      });
    }
    fab.addEventListener('click', function () { open(!isOpen); });
    document.getElementById('chatClose').addEventListener('click', function () { open(false); });
    document.querySelectorAll('[data-open-chat]').forEach(function (b) { b.addEventListener('click', function () { open(true); }); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = input.value.trim().slice(0, 1000);
      if (!v || sending) return;
      add(v, 'me'); input.value = '';
      if (cfg.busy && cfg.busy()) { say('お手数ですが、書類の確認中は表示される選択肢から選んでください。'); return; }
      if (choices) { choices.remove(); choices = null; }
      ask(v);
    });
    return { open: open, add: add, body: body };
  }

  window.buymoChat = { mount: mount, match: match, parseContact: parseContact };
})();
