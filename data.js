/* 群眾募資回饋方案試算：計算引擎（瀏覽器 window.CRP，node 可 require）
   純函式、不碰 DOM。改了這支檔案跑 node tools/test_engine.mjs
   規則（全部是使用者輸入的假設；平台費率、營業稅請以平台最新收費與國稅局、會計師意見為準）：
   - 每份實拿＝售價 − 平台費（售價 × 平台%）− 金流費（售價 × 金流%）− 營業稅（售價內含：售價 × 稅率 ÷（100＋稅率））
              − 商品成本（件數 × 單位成本 ×（1＋不良備品%））− 其他贈品成本 − 運費包材。
   - 募到 R 元：贊助人數＝R ÷ 平均客單價（依各方案占比加權）；收得到的錢＝R ×（1 − 退款與付款失敗%），各方案份數依占比分配。
   - 最低生產量（MOQ）：總件數不到 MOQ 也要做到 MOQ，多做的件數成本算進去（變庫存）。
   - 廣告：固定預算算在上架前；另有「占募得金額 %」的廣告隨募得金額變動。
   - 沒達標全額退款（全有全無）：未達 100% 時拿不到錢，上架前已花掉的固定成本（影片、設計、打樣、固定廣告、其他）就是損失；開模在達標後才付。
   - 不虧的募資金額：用二分法解 利潤(R)=0。 */
(function(root){
'use strict';

function num(v, d){ if(v === '' || v == null) return d; v = Number(v); return isFinite(v) ? v : d; }
function clamp(v, lo, hi, d){ v = num(v, d); return Math.min(hi, Math.max(lo, v)); }

// [key, 預設, 最小, 最大]
var FIELDS = [
  ['goal', 500000, 1000, 1e9], ['retail', 1490, 0, 1e7],
  ['platform', 8, 0, 50], ['payFee', 2.5, 0, 20], ['tax', 5, 0, 20], ['risk', 3, 0, 50],
  ['unitCost', 350, 0, 1e7], ['spare', 3, 0, 50], ['moq', 300, 0, 1e7],
  ['fixVideo', 60000, 0, 1e9], ['fixDesign', 30000, 0, 1e9], ['fixSample', 40000, 0, 1e9], ['fixAds', 50000, 0, 1e9], ['fixOther', 10000, 0, 1e9],
  ['fixMold', 80000, 0, 1e9], ['adsPct', 5, 0, 80]
];
var BASE = {allOrNothing:true};
FIELDS.forEach(function(f){ BASE[f[0]] = f[1]; });
var TIER_FIELDS = [['price', 1000, 0, 1e8], ['units', 1, 0, 1000], ['extra', 0, 0, 1e7], ['ship', 80, 0, 1e6], ['share', 10, 0, 100], ['limit', 0, 0, 1e7]];
var MAX_TIERS = 8;
var TIERS = [
  {name:'純支持（感謝卡＋名字放感謝頁）', price:300, units:0, extra:30, ship:20, share:5, limit:0},
  {name:'超早鳥單入', price:990, units:1, extra:0, ship:80, share:20, limit:100},
  {name:'早鳥單入', price:1190, units:1, extra:0, ship:80, share:30, limit:300},
  {name:'雙人組', price:2180, units:2, extra:0, ship:100, share:30, limit:0},
  {name:'團購四入', price:3980, units:4, extra:0, ship:150, share:15, limit:0}
];
var SCEN = [50, 100, 150, 200, 300];

function normalize(x){
  x = x || {};
  var p = {};
  FIELDS.forEach(function(f){ p[f[0]] = clamp(x[f[0]], f[2], f[3], f[1]); });
  p.allOrNothing = x.allOrNothing === false || x.allOrNothing === 'false' ? false : true;
  return p;
}
function normTiers(arr){
  if(!Array.isArray(arr)) arr = TIERS;
  return arr.slice(0, MAX_TIERS).map(function(t, i){
    t = t || {};
    var o = {name:String(t.name == null ? '方案 ' + (i + 1) : t.name).slice(0, 40)};
    TIER_FIELDS.forEach(function(f){ o[f[0]] = clamp(t[f[0]], f[2], f[3], f[1]); });
    o.units = Math.round(o.units); o.limit = Math.round(o.limit);
    return o;
  });
}

// 一份的拆解
function perTier(p, t){
  var fees = t.price * (p.platform + p.payFee) / 100;
  var tax = t.price * p.tax / (100 + p.tax);
  var goods = t.units * p.unitCost * (1 + p.spare / 100);
  var cost = goods + t.extra + t.ship;
  var net = t.price - fees - tax - cost;
  var disc = t.units > 0 && p.retail > 0 ? t.price / (t.units * p.retail) : null;
  return {fees:fees, tax:tax, goods:goods, cost:cost, net:net, margin:t.price > 0 ? net / t.price : 0, disc:disc};
}

function mix(p, tiers){
  var tot = 0; tiers.forEach(function(t){ tot += t.share; });
  var w = tiers.map(function(t){ return tot > 0 ? t.share / tot : 1 / Math.max(1, tiers.length); });
  var avgPrice = 0, avgNet = 0;
  tiers.forEach(function(t, i){ var a = perTier(p, t); avgPrice += w[i] * t.price; avgNet += w[i] * a.net; });
  return {w:w, shareSum:tot, avgPrice:avgPrice, avgNet:avgNet};
}

function sunkFixed(p){ return p.fixVideo + p.fixDesign + p.fixSample + p.fixAds + p.fixOther; }

// 募到 R 元時的結果（succeeded＝依全有全無判斷是否撥款）
function scenario(p, tiers, R, m){
  m = m || mix(p, tiers);
  var sunk = sunkFixed(p);
  if(p.allOrNothing && R < p.goal) return {R:R, funded:false, backers:0, collected:0, profit:-sunk, sunk:sunk, rows:[], soldOut:[]};
  var backers = m.avgPrice > 0 ? R / m.avgPrice : 0, keep = 1 - p.risk / 100;
  var rows = [], units = 0, net = 0, fees = 0, tax = 0, cost = 0, soldOut = [];
  tiers.forEach(function(t, i){
    var b = backers * m.w[i] * keep, a = perTier(p, t);
    rows.push({name:t.name, backers:b, net:b * a.net});
    units += b * t.units; net += b * a.net; fees += b * a.fees; tax += b * a.tax; cost += b * a.cost;
    if(t.limit > 0 && backers * m.w[i] > t.limit) soldOut.push({name:t.name, need:backers * m.w[i], limit:t.limit});
  });
  var collected = R * keep;
  var moqExtra = p.moq > units ? (p.moq - units) * p.unitCost : 0;
  var ads = collected * p.adsPct / 100;
  var profit = net - sunk - p.fixMold - ads - moqExtra;
  return {R:R, funded:true, backers:backers, collected:collected, payout:collected - fees, fees:fees, tax:tax, cost:cost, units:units,
    moqExtra:moqExtra, ads:ads, sunk:sunk, mold:p.fixMold, profit:profit, rows:rows, soldOut:soldOut};
}

// 利潤 = 0 的募資金額（不考慮全有全無；回傳 null＝每多一份都不賺）
function breakEven(p, tiers, m){
  m = m || mix(p, tiers);
  var q = Object.assign({}, p, {allOrNothing:false});
  function f(R){ return scenario(q, tiers, R, m).profit; }
  var hi = Math.max(p.goal, 1000);
  for(var k = 0; k < 40 && f(hi) < 0; k++) hi *= 2;
  if(f(hi) < 0) return null;
  var lo = 0;
  for(var j = 0; j < 80; j++){ var mid = (lo + hi) / 2; if(f(mid) >= 0) hi = mid; else lo = mid; }
  return hi;
}

function calc(x, tiersIn){
  var p = normalize(x), tiers = normTiers(tiersIn), m = mix(p, tiers);
  var per = tiers.map(function(t){ return perTier(p, t); });
  var be = tiers.length ? breakEven(p, tiers, m) : null;
  var scen = SCEN.map(function(pct){ var s = scenario(p, tiers, p.goal * pct / 100, m); s.pct = pct; return s; });
  var atGoal = scen[1];
  var r = {p:p, tiers:tiers, per:per, mix:m, breakEven:be, scen:scen, atGoal:atGoal,
    backersGoal:m.avgPrice > 0 ? p.goal / m.avgPrice : 0, backersBE:be !== null && m.avgPrice > 0 ? be / m.avgPrice : null, sunk:sunkFixed(p)};
  r.advice = advice(r);
  return r;
}

function wan(v){ if(!isFinite(v)) return '—'; var a = Math.abs(v) / 10000; return (v < 0 ? '−' : '') + (a >= 100 ? Math.round(a).toLocaleString('en-US') : a.toFixed(1).replace(/\.0$/, '')) + ' 萬'; }
function money(v){ return isFinite(v) ? (v < 0 ? '−' : '') + 'NT$ ' + Math.round(Math.abs(v)).toLocaleString('en-US') : '—'; }
function pct(v){ return isFinite(v) ? (v * 100).toFixed(1) + '%' : '—'; }
function ceil(v){ return Math.ceil(v - 1e-9); }

// 規則式建議 {lv:'bad'|'warn'|'good'|'info', t}
function advice(r){
  var a = [], p = r.p, g = r.atGoal;
  if(!r.tiers.length){ a.push({lv:'bad', t:'還沒有任何回饋方案。'}); return a; }
  r.tiers.forEach(function(t, i){
    var x = r.per[i];
    if(x.net < 0) a.push({lv:'bad', t:'「' + t.name + '」每賣一份虧 ' + money(-x.net) + '，賣越多虧越多，要調高售價或降低成本運費。'});
    else if(x.margin < 0.2 && t.price > 0) a.push({lv:'warn', t:'「' + t.name + '」每份只剩 ' + pct(x.margin) + '（' + money(x.net) + '），遇到漲價或補寄就沒了。'});
    if(x.disc !== null && x.disc < 0.65) a.push({lv:'warn', t:'「' + t.name + '」等於市售價 ' + Math.round(x.disc * 100) / 10 + ' 折，折扣很深；之後正式販售時，早期贊助人會覺得被比較。'});
  });
  if(Math.abs(r.mix.shareSum - 100) > 0.5) a.push({lv:'info', t:'各方案預估占比加起來是 ' + Math.round(r.mix.shareSum) + '%，已自動換算成 100% 計算。'});
  if(r.tiers.length > 6) a.push({lv:'info', t:'方案有 ' + r.tiers.length + ' 檔，選項太多容易讓人猶豫，一般 3～5 檔較好挑。'});
  if(!r.tiers.some(function(t){ return t.price > 0 && t.price <= 500; })) a.push({lv:'info', t:'沒有 500 元以下的入門方案；有一個低門檻的支持方案，可以讓想幫忙但還不需要商品的人也能加入。'});
  if(r.breakEven === null) a.push({lv:'bad', t:'以目前的方案組合，平均每份實拿扣掉隨營收變動的廣告後已經不賺錢，募再多都回不了本。'});
  else if(g.funded && g.profit < 0) a.push({lv:'bad', t:'剛好達標時還虧 ' + wan(-g.profit) + '。要募到約 ' + wan(r.breakEven) + '（' + ceil(r.backersBE) + ' 位贊助人）才不虧，建議目標至少設到這個數字。'});
  else if(g.funded) a.push({lv:'good', t:'達標時估計賺 ' + wan(g.profit) + '；不虧的募資金額約 ' + wan(r.breakEven) + '，是目標的 ' + Math.round(r.breakEven / p.goal * 100) + '%。'});
  if(g.funded && g.moqExtra > 0) a.push({lv:'warn', t:'達標時只需要 ' + Math.round(g.units) + ' 件，但最低生產量是 ' + p.moq + ' 件，多做的 ' + Math.round(p.moq - g.units) + ' 件約 ' + wan(g.moqExtra) + ' 會變成庫存。'});
  if(g.funded) g.soldOut.forEach(function(s){ a.push({lv:'info', t:'達標時「' + s.name + '」預估要 ' + ceil(s.need) + ' 份，超過限量 ' + s.limit + ' 份；實際上會流到其他方案，平均客單價會跟著變。'}); });
  if(p.allOrNothing) a.push({lv:'info', t:'採「沒達標全額退款」時，若沒達標，上架前已花的 ' + wan(r.sunk) + '（影片、設計、打樣、固定廣告、其他）就收不回來。'});
  return a;
}

// 給 AI 的方案清單（只放事實；AI 不准改價格）
function tierFacts(r){
  return r.tiers.map(function(t, i){ return (i + 1) + '. ' + t.name + '：' + money(t.price) + '，商品 ' + t.units + ' 件' + (t.limit ? '，限量 ' + t.limit + ' 份' : '') + (r.per[i].disc !== null ? '（約市售價 ' + Math.round(r.per[i].disc * 100) + '%）' : ''); }).join('\n');
}

// AI 文案回覆：只收 id 對得到的方案名稱與說明，截短
function cleanAiCopy(j, n){
  var out = {title:'', story:'', tiers:[], faq:[]};
  if(!j || typeof j !== 'object') return out;
  out.title = String(j.title || '').slice(0, 60);
  out.story = String(j.story || '').slice(0, 800);
  (Array.isArray(j.tiers) ? j.tiers : []).forEach(function(t){
    var i = Math.round(Number(t && t.no)) - 1;
    if(!(i >= 0 && i < n)) return;
    out.tiers.push({no:i + 1, name:String(t.name || '').slice(0, 30), desc:String(t.desc || '').slice(0, 160)});
  });
  out.faq = (Array.isArray(j.faq) ? j.faq : []).slice(0, 8).map(function(f){ return {q:String(f && f.q || '').slice(0, 80), a:String(f && f.a || '').slice(0, 240)}; }).filter(function(f){ return f.q; });
  return out;
}

// 虛構示意範例
var PRESETS = [
  {id:'gadget', name:'設計小家電（虛構示意）', v:{goal:800000, retail:2490, platform:8, payFee:2.5, tax:5, risk:3, unitCost:620, spare:3, moq:500, fixVideo:120000, fixDesign:40000, fixSample:90000, fixAds:80000, fixOther:20000, fixMold:250000, adsPct:8, allOrNothing:true},
    tiers:[{name:'純支持', price:300, units:0, extra:30, ship:20, share:3, limit:0}, {name:'超早鳥', price:1590, units:1, extra:0, ship:120, share:25, limit:150}, {name:'早鳥', price:1790, units:1, extra:0, ship:120, share:35, limit:400}, {name:'雙入組', price:3380, units:2, extra:0, ship:150, share:30, limit:0}, {name:'限量簽名禮盒', price:4990, units:2, extra:300, ship:180, share:7, limit:50}]},
  {id:'book', name:'插畫書（虛構示意）', v:{goal:300000, retail:680, platform:8, payFee:2.5, tax:5, risk:2, unitCost:180, spare:5, moq:1000, fixVideo:20000, fixDesign:50000, fixSample:15000, fixAds:20000, fixOther:5000, fixMold:0, adsPct:3, allOrNothing:true},
    tiers:[{name:'電子版', price:350, units:0, extra:0, ship:0, share:10, limit:0}, {name:'早鳥實體書', price:520, units:1, extra:20, ship:65, share:45, limit:300}, {name:'書＋明信片組', price:780, units:1, extra:60, ship:65, share:30, limit:0}, {name:'簽名限量版', price:1280, units:1, extra:150, ship:80, share:15, limit:100}]},
  {id:'food', name:'在地伴手禮（虛構示意）', v:{goal:200000, retail:480, platform:8, payFee:2.5, tax:5, risk:3, unitCost:150, spare:5, moq:600, fixVideo:30000, fixDesign:25000, fixSample:10000, fixAds:15000, fixOther:5000, fixMold:20000, adsPct:5, allOrNothing:false},
    tiers:[{name:'嚐鮮一盒', price:420, units:1, extra:0, ship:90, share:30, limit:0}, {name:'早鳥三盒', price:1150, units:3, extra:0, ship:120, share:40, limit:200}, {name:'送禮六盒', price:2200, units:6, extra:40, ship:150, share:30, limit:0}]}
];

var API = {FIELDS:FIELDS, TIER_FIELDS:TIER_FIELDS, MAX_TIERS:MAX_TIERS, BASE:BASE, TIERS:TIERS, SCEN:SCEN, PRESETS:PRESETS,
  normalize:normalize, normTiers:normTiers, perTier:perTier, mix:mix, scenario:scenario, breakEven:breakEven, calc:calc, tierFacts:tierFacts, cleanAiCopy:cleanAiCopy,
  money:money, wan:wan, pct:pct, ceil:ceil};
if(typeof module !== 'undefined' && module.exports) module.exports = API; else root.CRP = API;
})(this);
