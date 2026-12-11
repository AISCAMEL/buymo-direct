/* BUYMO LP の計測（GA4・Google 広告・Meta ピクセル）。
   測定IDは /api/lp-tracking（Vercel の環境変数）から読む。IDが無いものは読み込まない。
   イベント
   - 申込完了：LP が window に 'buymo:lead' を送る → GA4 generate_lead／Google 広告 申込コンバージョン／Meta Lead
   - かんたん査定の結果表示：'buymo:quote' → GA4 view_quote／Meta ViewContent
   - 電話タップ（tel:）：GA4 click_tel／Google 広告 電話コンバージョン／Meta Contact
   - LINEタップ（lin.ee）：GA4 click_line／Google 広告 LINEコンバージョン／Meta Contact */
(function () {
  if (window.__buymoTrack) return; window.__buymoTrack = true;
  var cfg = null, queue = [];
  function load(src) { var s = document.createElement('script'); s.async = true; s.src = src; document.head.appendChild(s); }
  function send(name, p) {
    if (!cfg) { queue.push([name, p]); return; }
    p = p || {};
    if (window.gtag) {
      window.gtag('event', name, p);
      var label = name === 'generate_lead' ? cfg.adsLead : name === 'click_tel' ? cfg.adsTel : name === 'click_line' ? cfg.adsLine : null;
      if (cfg.ads && label) window.gtag('event', 'conversion', { send_to: cfg.ads + '/' + label });
    }
    if (window.fbq) {
      var fb = { generate_lead: 'Lead', view_quote: 'ViewContent', click_tel: 'Contact', click_line: 'Contact' }[name];
      if (fb) window.fbq('track', fb, p.genre ? { content_category: p.genre } : {});
    }
  }
  window.buymoTrack = send;
  window.addEventListener('buymo:lead', function (e) { send('generate_lead', (e && e.detail) || {}); });
  window.addEventListener('buymo:quote', function (e) { send('view_quote', (e && e.detail) || {}); });
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var h = a.getAttribute('href') || '';
    if (h.indexOf('tel:') === 0) send('click_tel', { page: location.pathname });
    else if (h.indexOf('lin.ee') >= 0) send('click_line', { page: location.pathname });
  }, true);
  fetch('/api/lp-tracking').then(function (r) { return r.json(); }).then(function (c) {
    cfg = c || {};
    var gid = cfg.ga4 || cfg.ads;
    if (gid) {
      load('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(gid));
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      if (cfg.ga4) window.gtag('config', cfg.ga4);
      if (cfg.ads) window.gtag('config', cfg.ads);
    }
    if (cfg.pixel) {
      !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s); }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
      window.fbq('init', cfg.pixel); window.fbq('track', 'PageView');
    }
    var q = queue; queue = []; q.forEach(function (x) { send(x[0], x[1]); });
  }).catch(function () { cfg = {}; });
})();
