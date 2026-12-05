/* 群眾募資回饋方案試算：畫面
   範本產生的骨架：跑馬燈、⚙ 常用設定（收合式）、首訪警語、手冊／創作者／加入主畫面／訪客數、
   備份還原、大字、列印浮水印都已接好。功能寫在「主功能」區塊（mainHTML／refresh）。 */
(function(){
'use strict';
var D = window.CRP, PFX = 'crp.';
function lsGet(k){ try{ return localStorage.getItem(PFX + k); }catch(e){ return null; } }
function lsSet(k, v){ try{ localStorage.setItem(PFX + k, v); }catch(e){} }
function lsDel(k){ try{ localStorage.removeItem(PFX + k); }catch(e){} }
function lsJson(k, d){ try{ var v = JSON.parse(lsGet(k)); return v == null ? d : v; }catch(e){ return d; } }
function $(id){ return document.getElementById(id); }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]; }); }
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }

var COUNTER = 'https://visitor-badge.laobi.icu/badge?page_id=m255525.crowdfundingrewardplanner';
var standalone = window.matchMedia && matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
var TABS = [['plan', '🎁 方案與成本'], ['result', '📈 試算結果'], ['copy', '✍️ 募資頁文案'], ['about', '說明']];
var V = {tab:lsGet('tab') || 'plan'};
if(!TABS.some(function(t){ return t[0] === V.tab; })) V.tab = 'plan';

/* ---------- 資料 ---------- */
function defaults(){ return {input:Object.assign({}, D.BASE), tiers:D.normTiers(D.TIERS), product:'', copy:null}; }
function fix(s){ s = s || {}; return {input:D.normalize(s.input), tiers:D.normTiers(s.tiers), product:String(s.product || '').slice(0, 2000), copy:s.copy && typeof s.copy === 'object' ? D.cleanAiCopy(s.copy, D.MAX_TIERS) : null}; }
function load(){ var s = lsJson('state', null); return s && s.input ? fix(s) : defaults(); }
var S = load();
function save(){ lsSet('state', JSON.stringify(S)); }

/* ---------- 畫面 ---------- */
function render(){
  var licTop = '';
  var h ='<div class="print-head"><h1>群眾募資回饋方案試算</h1><div class="small">列印日期 ' + today() + '・數字依輸入的假設試算，不代表實際獲利</div></div>' +
    '<div class="bar"><h1><span class="seal" aria-hidden="true"><svg viewBox="0 0 40 40" width="28" height="28"><rect x="15" y="4" width="10" height="26" rx="5" fill="#FFF7EC"/><circle cx="20" cy="31" r="7" fill="#FFF7EC"/><rect x="17.5" y="12" width="5" height="18" rx="2.5" fill="#E36414"/><circle cx="20" cy="31" r="4.6" fill="#E36414"/></svg></span>群眾募資回饋方案試算<small>募資前先算清楚：逐檔設定回饋方案的售價、成本、運費，扣掉平台抽成、金流、營業稅與固定成本，算出每份實拿多少、要多少人贊助才不虧、達標 50%～300% 各賺多少</small></h1>' +
    licTop + '<a class="ibtn noprint" href="manual.html">📖 操作手冊</a><button class="ibtn" data-act="print">🖨 列印結果</button><button class="ibtn" data-act="settings" aria-label="常用設定">⚙</button></div>' +
    '<p class="warn-line">本工具為試算與學習用途，平台抽成、金流費率、營業稅等都是你輸入的假設，請以你選用平台的最新收費與國稅局、會計師的意見為準；結果不代表實際獲利。<button data-act="warn">⚠ 使用警語</button></p>' +
    '<div class="sumbar" id="sumbar" aria-live="polite"></div>' +
    '<nav class="tabs" role="tablist">' + TABS.map(function(t){ return '<button role="tab" data-tab="' + t[0] + '" aria-selected="' + (V.tab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</nav>' +
    TABS.map(function(t){ return '<section class="panel" data-p="' + t[0] + '" id="panel-' + t[0] + '"' + (V.tab === t[0] ? '' : ' hidden') + '></section>'; }).join('') +
    '<footer class="foot">👤 創作者 Mark Tsai（蔡豐全）・<a href="manual.html">📖 操作手冊</a>・<a href="#" data-act="warn">⚠ 使用警語</a>' + (standalone ? '' : '・<a href="#" data-act="install">📲 加入主畫面</a>') +
    '<br><img src="' + COUNTER + '" alt="訪客次數" height="20" loading="lazy" style="vertical-align:middle;margin-top:.4rem"></footer>';
  $('app').innerHTML = h;
  $('panel-plan').innerHTML = planHTML();
  $('panel-about').innerHTML = aboutHTML();
  renderCopy();
  refresh();
}
function fld(k, label, unit, hint){
  return '<label class="fld">' + label + (unit ? '<span class="unit">' + unit + '</span>' : '') + '<input type="number" inputmode="decimal" data-f="' + k + '" value="' + esc(S.input[k]) + '">' + (hint ? '<small>' + hint + '</small>' : '') + '</label>';
}
function tfld(i, k, label, unit){
  return '<label class="fld">' + label + (unit ? '<span class="unit">' + unit + '</span>' : '') + '<input type="number" inputmode="decimal" data-t="' + i + '.' + k + '" value="' + esc(S.tiers[i][k]) + '"></label>';
}

// ── 分頁一：方案與成本 ──
function tiersHTML(){
  return S.tiers.map(function(t, i){
    return '<div class="tag-card" data-i="' + i + '"><span class="hole" aria-hidden="true"></span>' +
      '<div class="tag-head"><span class="tno">' + (i + 1) + '</span><input type="text" class="tname" data-t="' + i + '.name" value="' + esc(t.name) + '" aria-label="方案名稱" maxlength="40">' +
      '<span class="tbtns"><button class="mini" data-tmove="' + i + '" data-d="-1" aria-label="往前移"' + (i ? '' : ' disabled') + '>↑</button><button class="mini" data-tmove="' + i + '" data-d="1" aria-label="往後移"' + (i < S.tiers.length - 1 ? '' : ' disabled') + '>↓</button><button class="mini del" data-tdel="' + i + '" aria-label="刪除這個方案">🗑</button></span></div>' +
      '<div class="row tight">' + tfld(i, 'price', '售價', '元') + tfld(i, 'units', '商品件數', '件') + tfld(i, 'extra', '贈品成本', '元') + tfld(i, 'ship', '運費包材', '元') + tfld(i, 'share', '預估占比', '%') + tfld(i, 'limit', '限量份數', '份') + '</div>' +
      '<div class="tnet" id="tnet' + i + '"></div></div>';
  }).join('') + (S.tiers.length < D.MAX_TIERS ? '<button class="addtag" data-act="addTier">＋ 新增回饋方案（最多 ' + D.MAX_TIERS + ' 檔）</button>' : '');
}
function planHTML(){
  var h = '<div class="card presets"><b>先套一個範例：</b>' + D.PRESETS.map(function(p){ return '<button class="chip" data-preset="' + p.id + '">' + esc(p.name) + '</button>'; }).join('') +
    '<button class="chip ghost" data-act="reset">恢復預設值</button><p class="small">範例數字都是虛構示意。平台抽成請查你要用的平台最新收費（常見是成功後收服務費，金流手續費另計，有的平台連運費一起抽）。</p></div>';
  h += '<div class="card"><h3>🎯 目標與平台</h3><div class="row">' +
    fld('goal', '募資目標', '元') + fld('retail', '主商品市售價', '元', '用來算各方案等於幾折') +
    fld('platform', '平台服務費', '%', '依平台公告') + fld('payFee', '金流手續費', '%') +
    fld('tax', '營業稅', '%', '售價內含；是否課稅請問國稅局或會計師') + fld('risk', '退款與付款失敗', '%', '收不到的比例') +
    '<label class="fld">沒達標時<select data-f="allOrNothing"><option value="true"' + (S.input.allOrNothing ? ' selected' : '') + '>全額退款（拿不到錢）</option><option value="false"' + (S.input.allOrNothing ? '' : ' selected') + '>有多少拿多少</option></select><small>依平台規則</small></label>' +
    '</div></div>';
  h += '<div class="card"><h3>📦 商品成本</h3><div class="row">' + fld('unitCost', '主商品單位成本', '元／件', '含包裝，不含運費') + fld('spare', '不良品與備品', '%', '多做的比例') + fld('moq', '最低生產量（MOQ）', '件', '工廠一次最少要做幾件') + '</div></div>';
  h += '<div class="card"><h3>💸 固定成本</h3><p class="small">上架前就要花掉的錢，沒達標也拿不回來；開模通常達標後才付。</p><div class="row">' +
    fld('fixVideo', '影片拍攝', '元') + fld('fixDesign', '頁面設計與文案', '元') + fld('fixSample', '打樣', '元') + fld('fixAds', '上架前廣告', '元') + fld('fixOther', '其他', '元') +
    fld('fixMold', '開模（達標後才付）', '元') + fld('adsPct', '募資期間廣告', '% 募得金額', '隨募得金額增加') + '</div></div>';
  h += '<div class="card"><h3>🎁 回饋方案</h3><p class="small">一檔一張吊牌。「商品件數」是這檔含幾件主商品（純支持填 0）；「預估占比」是你猜贊助人會怎麼選，加起來不是 100% 也會自動換算；「限量份數」填 0＝不限量。</p><div class="tags" id="tags">' + tiersHTML() + '</div></div>';
  return h;
}
function redrawTiers(){ var y = window.scrollY; $('tags').innerHTML = tiersHTML(); refresh(); window.scrollTo(0, y); }

// ── 分頁二：試算結果 ──
var LV = {good:'✅', warn:'⚠️', bad:'⛔', info:'💡'};
function thermo(r){
  var top = Math.max(r.p.goal * 3, (r.breakEven || 0) * 1.08), pos = function(v){ return Math.min(100, v / top * 100).toFixed(2) + '%'; };
  var h = '<div class="thermo" role="img" aria-label="募資進度刻度：目標 ' + D.wan(r.p.goal) + (r.breakEven !== null ? '，不虧要 ' + D.wan(r.breakEven) : '，目前方案募再多都不賺') + '"><div class="tube">';
  if(r.breakEven !== null){ h += '<div class="loss" style="width:' + pos(r.breakEven) + '"></div><div class="gain" style="left:' + pos(r.breakEven) + '"></div><div class="be" style="left:' + pos(r.breakEven) + '"><b>不虧線 ' + D.wan(r.breakEven) + '</b></div>'; }
  else h += '<div class="loss" style="width:100%"></div>';
  r.scen.forEach(function(s){ h += '<div class="tick' + (s.pct === 100 ? ' goal' : '') + '" style="left:' + pos(s.R) + '"><span>' + s.pct + '%</span><em class="' + (s.profit >= 0 ? 'p' : 'n') + '">' + (s.funded ? D.wan(s.profit) : '未達標') + '</em></div>'; });
  return h + '</div></div><p class="small">紅色區段＝還在虧、綠色區段＝開始賺。刻度下方是在那個募資金額的利潤。</p>';
}
function scenTable(r){
  function row(label, f, hint){ return '<tr><th>' + label + (hint ? '<small>' + hint + '</small>' : '') + '</th>' + r.scen.map(function(s){ var v = f(s); return '<td class="num' + (typeof v === 'number' && v < 0 ? ' neg' : '') + '">' + (v === null ? '—' : typeof v === 'number' ? D.money(v) : v) + '</td>'; }).join('') + '</tr>'; }
  function F(f){ return function(s){ return s.funded ? f(s) : null; }; }
  return '<div class="tscroll"><table class="cmp"><thead><tr><th>達成率</th>' + r.scen.map(function(s){ return '<th class="' + (s.pct === 100 ? 'goal' : '') + '">' + s.pct + '%</th>'; }).join('') + '</tr></thead><tbody>' +
    row('募得金額', function(s){ return s.R; }) +
    row('贊助人數', function(s){ return s.funded ? Math.round(s.backers) + ' 人' : '未達標'; }) +
    row('實際收到', F(function(s){ return s.collected; }), '扣退款與付款失敗') +
    row('平台＋金流', F(function(s){ return -s.fees; })) +
    row('營業稅', F(function(s){ return -s.tax; })) +
    row('商品、贈品、運費', F(function(s){ return -s.cost; })) +
    row('MOQ 多做的庫存', F(function(s){ return -s.moqExtra; })) +
    row('募資期間廣告', F(function(s){ return -s.ads; })) +
    row('上架前固定成本', function(s){ return -s.sunk; }) +
    row('開模', F(function(s){ return -s.mold; })) +
    '<tr class="tot"><th>利潤</th>' + r.scen.map(function(s){ return '<td class="num' + (s.profit < 0 ? ' neg' : ' pos') + '">' + D.money(s.profit) + '</td>'; }).join('') + '</tr></tbody></table></div>';
}
function perTable(r){
  return '<div class="tscroll"><table class="cmp sm"><thead><tr><th>方案</th><th>售價</th><th>平台＋金流</th><th>營業稅</th><th>商品＋贈品＋運費</th><th>每份實拿</th><th>留下</th><th>約市售</th></tr></thead><tbody>' +
    r.tiers.map(function(t, i){ var x = r.per[i]; return '<tr><th>' + esc(t.name) + '</th><td class="num">' + D.money(t.price) + '</td><td class="num">' + D.money(x.fees) + '</td><td class="num">' + D.money(x.tax) + '</td><td class="num">' + D.money(x.cost) + '</td><td class="num' + (x.net < 0 ? ' neg' : '') + '"><b>' + D.money(x.net) + '</b></td><td class="num">' + D.pct(x.margin) + '</td><td class="num">' + discTxt(x.disc) + '</td></tr>'; }).join('') + '</tbody></table></div>';
}
function flowBar(r){
  var g = r.atGoal; if(!g.funded) return '';
  var parts = [['平台＋金流', g.fees, 'c1'], ['營業稅', g.tax, 'c2'], ['商品運費', g.cost + g.moqExtra, 'c3'], ['固定成本與開模', g.sunk + g.mold, 'c4'], ['廣告', g.ads, 'c5']];
  var used = 0; parts.forEach(function(p){ used += p[1]; });
  var base = Math.max(g.R, used + Math.max(0, g.profit)), left = g.collected - used;
  var segs = parts.map(function(p){ return '<i class="' + p[2] + '" style="width:' + (p[1] / base * 100).toFixed(2) + '%" title="' + p[0] + ' ' + D.money(p[1]) + '"></i>'; }).join('') +
    (left > 0 ? '<i class="c6" style="width:' + (left / base * 100).toFixed(2) + '%" title="利潤 ' + D.money(left) + '"></i>' : '');
  return '<h3>剛好達標時，' + D.wan(g.R) + ' 流去哪裡</h3><div class="flow">' + segs + '</div><div class="flowkey">' + parts.map(function(p){ return '<span><i class="' + p[2] + '"></i>' + p[0] + ' ' + D.wan(p[1]) + '</span>'; }).join('') +
    '<span><i class="c6"></i>' + (left >= 0 ? '利潤 ' + D.wan(left) : '不夠付 ' + D.wan(-left)) + '</span></div>';
}
function summary(r){
  var g = r.atGoal;
  return '<div><small>平均每份售價</small><b class="num">' + D.money(r.mix.avgPrice) + '</b></div><div><small>平均每份實拿</small><b class="num' + (r.mix.avgNet < 0 ? ' neg' : '') + '">' + D.money(r.mix.avgNet) + '</b></div>' +
    '<div><small>達標要幾位贊助人</small><b class="num">' + D.ceil(r.backersGoal) + ' 人</b></div>' +
    '<div><small>不虧要募到</small><b class="num">' + (r.breakEven === null ? '募再多都虧' : D.wan(r.breakEven)) + '</b></div>' +
    '<div class="' + (g.profit >= 0 ? 'ok' : 'bad') + '"><small>剛好達標時</small><b class="num">' + (g.profit >= 0 ? '賺 ' : '虧 ') + D.wan(Math.abs(g.profit)) + '</b></div>';
}
function discTxt(d){ return d === null ? '—' : d >= 0.995 ? '原價' : Math.round(d * 100) / 10 + ' 折'; }
function refresh(){
  var r = D.calc(S.input, S.tiers);
  if($('sumbar')) $('sumbar').innerHTML = summary(r);
  r.tiers.forEach(function(t, i){ var el = $('tnet' + i); if(!el) return; var x = r.per[i]; el.className = 'tnet ' + (x.net < 0 ? 'bad' : x.margin < 0.2 ? 'warn' : 'ok'); el.innerHTML = '每份實拿 <b class="num">' + D.money(x.net) + '</b>（留下 ' + D.pct(x.margin) + '）' + (x.disc !== null ? '・約市售價 ' + discTxt(x.disc) : ''); });
  var el = $('panel-result'); if(!el) return;
  var keep = $('aiOut') ? $('aiOut').textContent : '';
  el.innerHTML = '<div class="card"><h3>📈 集資溫度計</h3>' + thermo(r) + '</div>' +
    '<div class="card"><h3>給你的提醒</h3><ul class="advice">' + r.advice.map(function(a){ return '<li class="lv-' + a.lv + '">' + LV[a.lv] + ' ' + esc(a.t) + '</li>'; }).join('') + '</ul><p class="small">提醒由固定規則產生，門檻（例如每份留下不到 20%、低於市售 6.5 折）是本工具自訂的經驗值。</p></div>' +
    '<div class="card"><h3>募到不同金額時</h3>' + scenTable(r) + '</div>' +
    '<div class="card">' + flowBar(r) + '</div>' +
    '<div class="card"><h3>每個方案賣一份</h3>' + perTable(r) + '</div>' +
    '<div class="card noprint"><h3>🤖 請 AI 用白話解說</h3><p class="small">AI 只解說規則算出來的結果，不改數字。回覆由 AI 產生，可能有錯，請自行查證。沒有金鑰也可以複製提示詞，貼到任何 AI。</p>' +
      '<div class="btns"><button class="btn" data-act="aiExplain">✨ 請 AI 解說</button><button class="btn alt" data-act="aiCopy">📋 複製提示詞</button><button class="btn alt" data-act="copyMd">📄 複製試算（Markdown）</button><button class="btn alt" data-act="exportCsv">⬇ 下載 CSV</button><button class="btn alt" data-act="print">🖨 列印／存 PDF</button></div><div id="aiOut" class="small" style="white-space:pre-wrap;margin-top:.5rem"></div></div>' +
    relatedHTML() +
    '<p class="small src">平台服務費、金流手續費、營業稅、退款比例都是使用者輸入的假設，各平台收費不同且可能調整；回饋型募資款項是否屬於銷售貨物、要不要開立統一發票，請向國稅局或會計師確認。本試算不是財務或稅務意見。</p>';
  if(keep) $('aiOut').textContent = keep;
}

// ── 前後搭配的工具（同作者線上工具，新分頁開啟） ──
var REL_BASE = 'https://m255525.github.io/';
var RELATED = [
  ['募資前：把商品和目標想清楚', [
    ['new-product-dev-system', '新品開發系統化工作坊', '從評論和客戶回饋找痛點，確定這個商品值得做'],
    ['ecommerce-competitor-analyzer', 'AI 電商競品分析系統', '比價、看競品，決定「主商品市售價」填多少'],
    ['market-size-estimator', '市場規模估算', '估一年可能有多少人買，檢查募資目標設得合不合理'],
    ['brand-name-checker', '品牌命名與商標初篩', '幫商品取名，先篩商標和撞名']]],
  ['募資上線：把消息送出去', [
    ['social-post-grader', '社群貼文健診站', '募資宣傳貼文發出前先打分數'],
    ['edm-template-maker', '電子報 EDM 版型產生器', '做早鳥開跑、倒數加碼的電子報']]]
];
function relatedHTML(){
  return '<div class="card noprint related"><h3>🔗 前後搭配的工具</h3><p class="small">同一位作者的線上工具，點了另開新分頁；這裡的試算資料不會帶過去。</p>' +
    RELATED.map(function(g){ return '<h4>' + g[0] + '</h4><ul class="rel">' + g[1].map(function(t){ return '<li data-rel="' + t[0] + '"><a href="' + REL_BASE + t[0] + '/" target="_blank" rel="noopener">' + esc(t[1]) + ' ↗</a><span>' + esc(t[2]) + '</span></li>'; }).join('') + '</ul>'; }).join('') + '</div>';
}

// ── 分頁三：募資頁文案（AI） ──
function renderCopy(){
  var el = $('panel-copy'); if(!el) return;
  var c = S.copy;
  el.innerHTML = '<div class="card"><h3>✍️ 請 AI 幫忙寫募資頁</h3><p class="small">寫一段你的商品介紹，AI 會依你在「🎁 回饋方案」設定的方案，幫每一檔取名、寫說明，並寫標題、故事段落和常見問題。<b>AI 不會改價格和數字</b>；內容要自己檢查，不可誇大效果或保證出貨日期。</p>' +
    '<label class="fld">商品介紹<textarea id="product" rows="5" maxlength="2000" placeholder="例如：一台手掌大小、可以折疊的露營咖啡磨豆機，三段粗細，不用插電…">' + esc(S.product) + '</textarea></label>' +
    '<div class="btns"><button class="btn" data-act="aiCopyWrite">✨ 請 AI 寫文案</button><button class="btn alt" data-act="aiCopyPrompt">📋 複製提示詞</button><button class="btn alt" data-act="aiCopyPaste">貼回 AI 回覆</button></div><div id="aiCopyOut" class="small" style="white-space:pre-wrap;margin-top:.5rem"></div></div>';
  if(c && (c.title || c.tiers.length)){
    el.innerHTML += '<div class="card copyout"><h3>AI 文案（請自己檢查後再用）</h3>' + (c.title ? '<h4 class="ct">' + esc(c.title) + '</h4>' : '') + (c.story ? '<p>' + esc(c.story) + '</p>' : '') +
      (c.tiers.length ? '<h4>回饋方案</h4><ol class="ctiers">' + c.tiers.map(function(t){ var o = S.tiers[t.no - 1]; return '<li value="' + t.no + '"><b>' + esc(t.name) + '</b>' + (o ? '（' + D.money(o.price) + '）' : '') + '：' + esc(t.desc) + '</li>'; }).join('') + '</ol>' : '') +
      (c.faq.length ? '<h4>常見問題</h4><dl>' + c.faq.map(function(f){ return '<dt>' + esc(f.q) + '</dt><dd>' + esc(f.a) + '</dd>'; }).join('') + '</dl>' : '') +
      '<div class="btns"><button class="btn" data-act="applyNames">把方案名稱換成 AI 取的</button><button class="btn alt" data-act="copyCopy">📋 複製文案</button><button class="btn alt" data-act="clearCopy">清除</button></div><p class="small">內容由 AI 產生，可能有錯；請確認沒有誇大、沒有用到別人的商標或圖片。</p></div>';
  }
}
function copyPrompt(){
  var r = D.calc(S.input, S.tiers);
  return '你是群眾募資頁的文案助手。請用繁體中文（台灣用語），依下面的商品介紹與回饋方案，寫一份募資頁文案草稿。\n' +
    '規則：不要更改任何價格、件數、限量數字；不要誇大功效、不要保證出貨日期或獲利；不要提到或模仿真實品牌、名人或其他募資案；不確定的地方標示【請確認】。\n' +
    '只回傳 JSON：{"title":"募資標題（30 字內）","story":"故事段落（300 字內）","tiers":[{"no":方案編號,"name":"方案名稱（12 字內）","desc":"這檔適合誰、拿到什麼（60 字內）"}],"faq":[{"q":"問題","a":"回答"}]}（FAQ 4～6 題）\n\n' +
    '商品介紹：\n' + (S.product.trim() || '（請在這裡寫商品介紹）') + '\n\n回饋方案：\n' + D.tierFacts(r);
}
function applyCopy(txt){
  var j = TOOL_AI.parseJson(txt), c = D.cleanAiCopy(j, S.tiers.length);
  if(!c.title && !c.tiers.length) throw new Error('AI 回覆裡沒有標題或方案');
  S.copy = c; save(); renderCopy();
}
function copyAsText(){
  var c = S.copy; if(!c) return '';
  return (c.title ? c.title + '\n\n' : '') + (c.story ? c.story + '\n\n' : '') + c.tiers.map(function(t){ var o = S.tiers[t.no - 1]; return '【' + t.name + '】' + (o ? D.money(o.price) : '') + '\n' + t.desc; }).join('\n\n') +
    (c.faq.length ? '\n\n常見問題\n' + c.faq.map(function(f){ return 'Q：' + f.q + '\nA：' + f.a; }).join('\n') : '');
}

// 報告純文字與 AI 解說共用
function factsText(){
  var r = D.calc(S.input, S.tiers), p = r.p;
  var L = ['募資目標 ' + D.money(p.goal) + '；平台 ' + p.platform + '%、金流 ' + p.payFee + '%、營業稅 ' + p.tax + '%（內含）、退款與付款失敗 ' + p.risk + '%；' + (p.allOrNothing ? '沒達標全額退款' : '沒達標有多少拿多少'),
    '主商品單位成本 ' + D.money(p.unitCost) + '、備品 ' + p.spare + '%、最低生產量 ' + p.moq + ' 件；上架前固定成本 ' + D.money(r.sunk) + '、開模 ' + D.money(p.fixMold) + '、募資期間廣告 ' + p.adsPct + '%',
    '回饋方案：'];
  r.tiers.forEach(function(t, i){ var x = r.per[i]; L.push('- ' + t.name + '：售價 ' + D.money(t.price) + '、每份實拿 ' + D.money(x.net) + '（' + D.pct(x.margin) + '）、預估占比 ' + t.share + '%' + (t.limit ? '、限量 ' + t.limit : '')); });
  L.push('平均每份售價 ' + D.money(r.mix.avgPrice) + '、平均每份實拿 ' + D.money(r.mix.avgNet) + '；達標要 ' + D.ceil(r.backersGoal) + ' 位贊助人；不虧要募到 ' + (r.breakEven === null ? '（募再多都虧）' : D.money(r.breakEven)));
  L.push('情境：' + r.scen.map(function(s){ return s.pct + '% ' + (s.funded ? '利潤 ' + D.money(s.profit) : '未達標，損失 ' + D.money(-s.profit)); }).join('；'));
  L.push('規則提醒：'); r.advice.forEach(function(a){ L.push('- ' + a.t); });
  return L.join('\n');
}
function aiPrompt(){
  return '你是陪創業者規劃群眾募資的顧問。請用親切的繁體中文（台灣用語），在 300 字內解說下面這份募資試算：目標設得合不合理、哪個回饋方案要調整、最大的風險在哪。\n' +
    '規則：不要更改或重新計算任何數字；不要提到、推薦或評論任何真實的募資平台與品牌，也不要模仿真實人物的語氣；不確定的地方標示【請查證】；最後提醒稅務與平台費率要向國稅局、會計師與平台確認。\n\n' + factsText();
}
function mdReport(){ return '# 群眾募資回饋方案試算（' + today() + '）\n\n' + factsText() + '\n\n> 費率與稅率為使用者輸入的假設；本試算不是財務或稅務意見。\n'; }
function csv(){
  var r = D.calc(S.input, S.tiers), q = function(v){ v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  var L = [['方案', '售價', '主商品件數', '其他贈品成本', '運費包材', '預估占比%', '限量', '平台金流', '營業稅', '成本合計', '每份實拿', '留下%'].join(',')];
  r.tiers.forEach(function(t, i){ var x = r.per[i]; L.push([q(t.name), t.price, t.units, t.extra, t.ship, t.share, t.limit, x.fees.toFixed(0), x.tax.toFixed(0), x.cost.toFixed(0), x.net.toFixed(0), (x.margin * 100).toFixed(1)].join(',')); });
  L.push(''); L.push(['達成率', '募得金額', '贊助人數', '利潤'].join(','));
  r.scen.forEach(function(s){ L.push([s.pct + '%', s.R.toFixed(0), s.funded ? s.backers.toFixed(0) : '未達標', s.profit.toFixed(0)].join(',')); });
  return '﻿' + L.join('\r\n');
}
function copyText(text, msg){
  function fb(){ var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try{ document.execCommand('copy'); toast(msg); }catch(e){ toast('複製失敗，請手動選取'); } ta.remove(); }
  if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function(){ toast(msg); }, fb); else fb();
}
function aboutHTML(){
  return '<div class="card"><h3>這是什麼</h3><p>群眾募資最常見的誤會是「達標就賺錢」。平台服務費、金流手續費、營業稅、商品成本、運費包材、影片和廣告一路扣下來，剛好達標常常還在虧。這個工具讓你逐檔設定回饋方案，先看每一份實際留下多少，再看要募到多少才不虧、達標 50%～300% 各會怎樣。</p>' +
    '<h4>怎麼算</h4><ul><li>每份實拿＝售價 − 平台費 − 金流費 − 營業稅（售價內含）− 商品成本（含備品）− 其他贈品 − 運費包材。</li><li>募到 R 元時，贊助人數＝R ÷ 平均客單價（依各方案預估占比加權），再扣掉退款與付款失敗。</li><li>總件數不到最低生產量，多做的件數算成庫存成本。</li><li>「沒達標全額退款」時，未達標就拿不到錢，上架前已花的固定成本就是損失。</li><li>不虧線＝利潤剛好為 0 的募資金額。</li></ul>' +
    '<h4>資料與費率</h4><p class="small">本工具不內建任何平台的收費，所有費率、稅率都由你輸入；範例數字全部虛構示意。回饋型募資是否屬於銷售、要不要開立統一發票，各案情況不同，請向國稅局或會計師確認。</p>' +
    '<p class="small">本工具與任何群眾募資平台無關。詳細步驟請看 <a href="manual.html">📖 操作手冊</a>。</p></div>' + relatedHTML();
}

/* ---------- 彈窗、警語、設定 ---------- */
function openModal(h){ $('modalBox').innerHTML = h; $('modal').classList.add('show'); $('modalBox').scrollTop = 0; var f = $('modalBox').querySelector('button,a,input'); if(f) f.focus(); }
function closeModal(){ $('modal').classList.remove('show'); }
var toastT;
function toast(m){ var o = document.querySelector('.toast'); if(o) o.remove(); var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = m; document.body.appendChild(t); clearTimeout(toastT); toastT = setTimeout(function(){ t.remove(); }, 3000); }
// 使用警語：頁面上看得到（warn-line、頁尾、⚙），首次造訪自動跳出一次
var WARN_HTML = '<h2>⚠ 使用警語</h2><ul>' +
  '<li>本工具為試算與學習用途，平台抽成、金流費率、營業稅等都是你輸入的假設，請以你選用平台的最新收費與國稅局、會計師的意見為準；結果不代表實際獲利。</li>' +
  '<li>資料只存在這台裝置的瀏覽器，不會上傳；換裝置前請先在 ⚙ 下載備份檔。</li>' +
  '<li>本工具不內建任何平台的收費；平台服務費、金流手續費、營業稅都是你輸入的假設，請以平台最新公告為準。回饋型募資是否屬於銷售、要不要開立統一發票，請向國稅局或會計師確認。</li>' +
  '<li>提醒的門檻（例如每份留下不到 20%、低於市售 6.5 折）是本工具自訂的經驗值，不是規定。範例數字全部虛構示意。</li>' +
  '<li>本工具為非官方工具，與任何群眾募資平台無隸屬或合作關係。</li>' +
  '<li>AI 功能（選用）用你自己的金鑰，商品介紹與方案會直接傳給你選的 AI 服務；AI 寫的文案要自己檢查，不可誇大功效或保證出貨日期。</li></ul>';
function showWarn(){ openModal(WARN_HTML + '<div class="vstack"><button class="btn" data-act="close">我知道了</button></div>'); }
function sec(id, title, val, body){ return '<details class="set-sec" data-sec="' + id + '"><summary><span class="sst">' + title + '</span><span class="ssv">' + esc(val) + '</span></summary><div class="set-body">' + body + '</div></details>'; }
function openSettings(){
  var xl = lsGet('fsize') === 'xl';
  openModal('<div class="bar"><h2 style="flex:1 1 0">⚙ 常用設定</h2><button class="ibtn" data-act="foldall">全部展開／收合</button></div>' +
    sec('data', '資料', '只存在這台裝置', '<p class="small">換電腦或手機前先下載備份檔，再到新裝置還原。</p><div class="vstack"><button class="btn" data-act="backup">下載備份檔</button><button class="btn alt" data-act="restore">從備份檔還原</button><button class="btn red" data-act="wipe">清除全部資料</button></div><input type="file" id="restoreFile" accept=".json,application/json" hidden>') +
    sec('ai', '🤖 AI 設定', window.TOOL_AI ? TOOL_AI.status() : '', window.TOOL_AI ? TOOL_AI.settingsHTML() : '') +
    sec('view', '顯示', xl ? '大字' : '標準字', '<div class="vstack"><button class="btn' + (xl ? ' alt' : '') + '" data-fontsize="m">標準字</button><button class="btn' + (xl ? '' : ' alt') + '" data-fontsize="xl">大字</button></div>') +
    sec('about', '關於本工具', '', '<p>👤 創作者 Mark Tsai（蔡豐全）<br><a href="manual.html#creator">創作者資料與聯絡方式</a></p><div class="vstack"><a class="btn alt" href="manual.html">📖 操作手冊</a><button class="btn alt" data-act="warn">⚠ 使用警語</button>' +
      (standalone ? '' : '<button class="btn alt" data-act="install">📲 加入主畫面</button>') + '</div><p class="small" style="margin-top:.5rem">訪客數 <img src="' + COUNTER + '" alt="訪客次數" height="20" loading="lazy" style="vertical-align:middle"></p>') +
    '<div class="vstack"><button class="btn" data-act="close">關閉</button></div>');
  var open = lsJson('fold', []);
  document.querySelectorAll('.set-sec').forEach(function(d){ d.open = open.indexOf(d.dataset.sec) >= 0; d.addEventListener('toggle', saveFold); });
  $('restoreFile').addEventListener('change', restoreFile);
  if(window.TOOL_AI) TOOL_AI.bind(function(){ openSettings(); var d = document.querySelector('.set-sec[data-sec="ai"]'); if(d) d.open = true; });
}
function saveFold(){ var o = []; document.querySelectorAll('.set-sec').forEach(function(d){ if(d.open) o.push(d.dataset.sec); }); lsSet('fold', JSON.stringify(o)); }
function applyView(){ document.documentElement.dataset.fsize = lsGet('fsize') === 'xl' ? 'xl' : 'm'; }

/* ---------- 檔案 ---------- */
function download(name, text, type){ var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type:type})); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 500); }
function restoreFile(ev){
  var f = ev.target.files[0]; if(!f) return;
  var rd = new FileReader();
  rd.onload = function(){
    try{ var j = JSON.parse(rd.result); if(j.app !== 'crowdfunding-reward-planner' || !j.state || !j.state.input) throw 0; S = fix(j.state); save(); closeModal(); render(); toast('已還原備份'); }
    catch(e){ toast('這不是群眾募資回饋方案試算的備份檔'); }
  };
  rd.readAsText(f);
}

/* ---------- 事件 ---------- */
var ACT = {
  settings:openSettings, close:closeModal, warn:showWarn, print:function(){ window.print(); },
  foldall:function(){ var d = document.querySelectorAll('.set-sec'), any = Array.prototype.some.call(d, function(x){ return !x.open; }); d.forEach(function(x){ x.open = any; }); saveFold(); },
  reset:function(){ S = defaults(); save(); render(); toast('已恢復預設值'); },
  aiCopy:function(){ copyText(aiPrompt(), '已複製提示詞，可以貼到任何 AI'); },
  copyMd:function(){ copyText(mdReport(), '已複製試算（Markdown）'); },
  exportCsv:function(){ download('群眾募資試算-' + today() + '.csv', csv(), 'text/csv'); },
  addTier:function(){ if(S.tiers.length >= D.MAX_TIERS) return; S.tiers.push(D.normTiers([{name:'方案 ' + (S.tiers.length + 1), price:1500, units:1, ship:80, share:10}])[0]); save(); redrawTiers(); toast('已新增方案'); },
  aiCopyPrompt:function(){ copyText(copyPrompt(), '已複製提示詞，貼到任何 AI 後把回覆貼回來'); },
  aiCopyPaste:function(){ openModal('<h2>貼回 AI 回覆</h2><p class="small">把 AI 回的 JSON 整段貼進來。</p><label class="fld">AI 回覆<textarea id="aiPaste" rows="8"></textarea></label><div class="vstack"><button class="btn" data-act="aiPasteApply">套用</button><button class="btn alt" data-act="close">取消</button></div><p class="small" id="aiPasteMsg"></p>'); },
  aiPasteApply:function(){ try{ applyCopy($('aiPaste').value); closeModal(); toast('已放上 AI 文案'); }catch(e){ $('aiPasteMsg').textContent = '❌ ' + e.message; } },
  aiCopyWrite:function(){
    var out = $('aiCopyOut');
    if(!S.product.trim()){ out.textContent = '請先寫一段商品介紹。'; return; }
    if(!window.TOOL_AI || !TOOL_AI.ready()){ out.textContent = '還沒有設定 AI 金鑰：到 ⚙ 常用設定 →「🤖 AI 設定」填入，或按「📋 複製提示詞」貼到任何 AI，再按「貼回 AI 回覆」。'; return; }
    out.textContent = 'AI 寫文案中…';
    TOOL_AI.callLLM(copyPrompt(), null, true, function(m){ out.textContent = m; }).then(function(t){ try{ applyCopy(t); toast('已放上 AI 文案'); }catch(e){ $('aiCopyOut').textContent = '❌ ' + e.message; } }, function(e){ out.textContent = '❌ ' + e.message; });
  },
  applyNames:function(){ if(!S.copy) return; S.copy.tiers.forEach(function(t){ if(S.tiers[t.no - 1] && t.name) S.tiers[t.no - 1].name = t.name; }); save(); $('panel-plan').innerHTML = planHTML(); refresh(); renderCopy(); toast('已換成 AI 取的方案名稱'); },
  copyCopy:function(){ copyText(copyAsText(), '已複製文案'); },
  clearCopy:function(){ S.copy = null; save(); renderCopy(); },
  aiExplain:function(){
    var out = $('aiOut');
    if(!window.TOOL_AI || !TOOL_AI.ready()){ out.textContent = '還沒有設定 AI 金鑰：到 ⚙ 常用設定 →「🤖 AI 設定」填入，或按「📋 複製提示詞」貼到任何 AI。'; return; }
    out.textContent = 'AI 思考中…';
    TOOL_AI.callLLM(aiPrompt(), null, false, function(m){ out.textContent = m; }).then(function(t){ out.textContent = t; }, function(e){ out.textContent = '❌ ' + e.message; });
  },
  backup:function(){ download('群眾募資回饋方案試算備份-' + today() + '.json', JSON.stringify({app:'crowdfunding-reward-planner', v:1, saved:new Date().toISOString(), state:S}, null, 1), 'application/json'); },
  restore:function(){ $('restoreFile').click(); },
  wipe:function(){ openModal('<h2>清除全部資料？</h2><p>這台裝置上的資料都會刪掉，無法復原。建議先下載備份檔。</p><div class="vstack"><button class="btn red" data-act="wipeYes">確定清除</button><button class="btn alt" data-act="close">取消</button></div>'); },
  wipeYes:function(){ lsDel('state'); S = defaults(); closeModal(); render(); toast('已清除'); },
  install:function(){
    var m = ios ? '請按 Safari 下方的「分享」圖示，選「加入主畫面」。' : '請按瀏覽器網址列右側的安裝圖示，或右上角選單的「安裝應用程式／加到主畫面」。';
    if(window._dp){ window._dp.prompt(); window._dp.userChoice.then(function(){ window._dp = null; }); }
    else openModal('<h2>📲 加入主畫面</h2><p>' + m + '</p><div class="vstack"><button class="btn" data-act="close">知道了</button></div>');
  }
};
document.addEventListener('click', function(ev){
  var el = ev.target.closest('[data-act],[data-tab],[data-fontsize],[data-preset],[data-tmove],[data-tdel]');
  if(!el){ if(ev.target.id === 'modal') closeModal(); return; }
  var ds = el.dataset;
  if(ds.act){ if(el.tagName === 'A') ev.preventDefault(); if(ACT[ds.act]) ACT[ds.act](); return; }
  if(ds.tab){ V.tab = ds.tab; lsSet('tab', V.tab); document.querySelectorAll('.tabs button').forEach(function(b){ b.setAttribute('aria-selected', b.dataset.tab === V.tab); }); document.querySelectorAll('.panel').forEach(function(s){ s.hidden = s.dataset.p !== V.tab; }); return; }
  if(ds.fontsize){ lsSet('fsize', ds.fontsize); applyView(); openSettings(); return; }
  if(ds.preset){ var pr = D.PRESETS.filter(function(x){ return x.id === ds.preset; })[0]; if(pr){ S.input = D.normalize(pr.v); S.tiers = D.normTiers(pr.tiers); S.copy = null; save(); $('panel-plan').innerHTML = planHTML(); refresh(); renderCopy(); toast('已套用範例：' + pr.name); } return; }
  if(ds.tmove){ var i = +ds.tmove, j = i + (+ds.d); if(j < 0 || j >= S.tiers.length) return; var tmp = S.tiers[i]; S.tiers[i] = S.tiers[j]; S.tiers[j] = tmp; S.copy = null; save(); redrawTiers(); renderCopy(); return; }
  if(ds.tdel){ var k = +ds.tdel, gone = S.tiers.splice(k, 1)[0]; S.copy = null; save(); redrawTiers(); renderCopy(); toast('已刪除「' + gone.name + '」'); return; }
});
document.addEventListener('input', function(ev){
  var t = ev.target, ds = t.dataset;
  if(t.id === 'product'){ S.product = t.value.slice(0, 2000); save(); return; }
  if(ds.t){ var pt = ds.t.split('.'), ti = +pt[0], tk = pt[1]; if(!S.tiers[ti]) return; S.tiers[ti][tk] = tk === 'name' ? t.value.slice(0, 40) : (t.value === '' ? '' : Number(t.value)); save(); refresh(); return; }
  if(ds.f === 'allOrNothing'){ S.input.allOrNothing = t.value === 'true'; save(); refresh(); return; }
  if(ds.f){ S.input[ds.f] = t.type === 'number' ? (t.value === '' ? '' : Number(t.value)) : t.value; save(); refresh(); }
});
// 離開欄位時把空白或超出範圍的數字整理回合法值（只有真的被修正才動，避免吃掉使用者的下一次點擊）
document.addEventListener('change', function(ev){
  var t = ev.target;
  if(t.dataset.t && t.type === 'number'){ var q = t.dataset.t.split('.'), nt = D.normTiers([S.tiers[+q[0]]])[0]; if(S.tiers[+q[0]][q[1]] !== nt[q[1]]){ S.tiers[+q[0]][q[1]] = nt[q[1]]; t.value = nt[q[1]]; save(); refresh(); } return; }
  if(t.dataset.f && t.type === 'number'){ var k = t.dataset.f, n = D.normalize(S.input); if(S.input[k] !== n[k]){ S.input[k] = n[k]; t.value = n[k]; save(); refresh(); } }
});
document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && $('modal').classList.contains('show')) closeModal(); });

/* ---------- 跑馬燈（工作區共用公告，不可關） ---------- */
function initMarquee(){
  var URL_ = "https://script.google.com/macros/s/AKfycbwKX0DNNbY8y4nf90BFTHtxgfqJcHHcZasRrgycl4QAe52_hkjMWSkYk4xOsqU-JPCROw/exec";
  var REFRESH = 20 * 60 * 1000, bar = $('marqueeBar'), track = $('marqueeTrack'), lastKey = null;
  function appendText(c, text){ var re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, li = 0, m; while((m = re.exec(text))){ if(m.index > li) c.appendChild(document.createTextNode(text.slice(li, m.index))); var a = document.createElement('a'); a.href = m[2]; a.textContent = m[1]; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.style.color = 'inherit'; a.style.textDecoration = 'underline'; c.appendChild(a); li = re.lastIndex; } if(li < text.length) c.appendChild(document.createTextNode(text.slice(li))); }
  function renderM(items){
    if(!items || !items.length) return;
    var k = JSON.stringify(items); if(k === lastKey) return; lastKey = k; track.innerHTML = '';
    var fr = document.createDocumentFragment();
    function pass(){ items.forEach(function(it, i){ if(i > 0) fr.appendChild(document.createTextNode('　★　')); appendText(fr, String(it)); }); }
    pass(); fr.appendChild(document.createTextNode('　★　')); pass(); track.appendChild(fr);
    bar.classList.add('show'); document.body.classList.add('has-marquee');
    track.style.animationDuration = Math.max(track.scrollWidth / 2 / 60, 12) + 's';
  }
  function fetchM(){ fetch(URL_, {method:'POST', body:JSON.stringify({serial:''})}).then(function(r){ return r.json(); }).then(function(d){ if(d && Array.isArray(d.marquee) && d.marquee.length){ lsSet('marquee', JSON.stringify(d.marquee)); renderM(d.marquee); } }).catch(function(){}); }
  renderM(lsJson('marquee', [])); fetchM(); setInterval(fetchM, REFRESH);
}

/* ---------- 啟動 ---------- */
window.addEventListener('beforeinstallprompt', function(e){ e.preventDefault(); window._dp = e; });
if('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('service-worker.js').catch(function(){});
(function(){ if(!window.TOOL_WATERMARK) return; var w = document.createElement('div'); w.id = 'pdfWatermark'; w.setAttribute('aria-hidden', 'true'); w.innerHTML = '<img alt="" src="' + window.TOOL_WATERMARK + '">'; document.body.appendChild(w); })();
applyView(); render(); initMarquee();
if(!lsGet('warnSeen')){ lsSet('warnSeen', '1'); showWarn(); }
// 測試掛鉤
window._tool = {render:render, get S(){ return S; }, get V(){ return V; }};
})();
