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

// 虛構示意範例（依台灣常見募資提案類型；數字皆虛構，只示範方案結構）
function T(name, price, units, extra, ship, share, limit){ return {name:name, price:price, units:units, extra:extra, ship:ship, share:share, limit:limit}; }
var PRESETS = [
  {id:'gadget', name:'3C 科技小物', v:{goal:800000, retail:2490, platform:8, payFee:2.5, tax:5, risk:3, unitCost:620, spare:3, moq:500, fixVideo:120000, fixDesign:40000, fixSample:90000, fixAds:80000, fixOther:20000, fixMold:250000, adsPct:8, allOrNothing:true},
    tiers:[T('純支持', 300, 0, 30, 20, 3, 0), T('超早鳥', 1590, 1, 0, 120, 25, 150), T('早鳥', 1790, 1, 0, 120, 35, 400), T('雙入組', 3380, 2, 0, 150, 30, 0), T('限量簽名禮盒', 4990, 2, 300, 180, 7, 50)]},
  {id:'appliance', name:'居家家電', v:{goal:7500000, retail:12900, platform:8, payFee:2.5, tax:5, risk:3, unitCost:4800, spare:2, moq:400, fixVideo:200000, fixDesign:60000, fixSample:150000, fixAds:200000, fixOther:30000, fixMold:600000, adsPct:10, allOrNothing:true},
    tiers:[T('超早鳥單機', 8990, 1, 0, 300, 25, 100), T('早鳥單機', 9490, 1, 0, 300, 35, 300), T('單機＋一年份濾網', 10990, 1, 900, 300, 25, 0), T('雙機組', 17980, 2, 0, 450, 15, 0)]},
  {id:'sleep', name:'寢具睡眠', v:{goal:2200000, retail:3680, platform:8, payFee:2.5, tax:5, risk:4, unitCost:1100, spare:3, moq:500, fixVideo:100000, fixDesign:40000, fixSample:60000, fixAds:120000, fixOther:20000, fixMold:150000, adsPct:10, allOrNothing:true},
    tiers:[T('超早鳥枕頭', 2390, 1, 0, 150, 25, 200), T('早鳥枕頭', 2590, 1, 0, 150, 30, 500), T('雙人枕組', 4980, 2, 0, 200, 35, 0), T('雙枕＋枕套組', 5980, 2, 400, 200, 10, 0)]},
  {id:'apparel', name:'鞋服包款', v:{goal:1600000, retail:2990, platform:8, payFee:2.5, tax:5, risk:4, unitCost:850, spare:5, moq:500, fixVideo:80000, fixDesign:50000, fixSample:60000, fixAds:100000, fixOther:20000, fixMold:80000, adsPct:8, allOrNothing:true},
    tiers:[T('超早鳥一雙', 1980, 1, 0, 100, 25, 200), T('早鳥一雙', 2180, 1, 0, 100, 35, 500), T('兩雙組（可混色）', 4160, 2, 0, 120, 30, 0), T('三雙家庭組', 5990, 3, 0, 150, 10, 0)]},
  {id:'book', name:'出版品・插畫書', v:{goal:300000, retail:680, platform:8, payFee:2.5, tax:5, risk:2, unitCost:180, spare:5, moq:1000, fixVideo:20000, fixDesign:50000, fixSample:15000, fixAds:20000, fixOther:5000, fixMold:0, adsPct:3, allOrNothing:true},
    tiers:[T('電子版', 350, 0, 0, 0, 10, 0), T('早鳥實體書', 520, 1, 20, 65, 45, 300), T('書＋明信片組', 780, 1, 60, 65, 30, 0), T('簽名限量版', 1280, 1, 150, 80, 15, 100)]},
  {id:'calendar', name:'日曆', v:{goal:800000, retail:690, platform:8, payFee:2.5, tax:5, risk:2, unitCost:160, spare:5, moq:2000, fixVideo:30000, fixDesign:60000, fixSample:15000, fixAds:30000, fixOther:5000, fixMold:0, adsPct:5, allOrNothing:true},
    tiers:[T('早鳥一本', 520, 1, 0, 65, 40, 1000), T('一般一本', 590, 1, 0, 65, 25, 0), T('兩本送禮組', 1100, 2, 0, 80, 25, 0), T('日曆＋周邊組', 990, 1, 120, 80, 10, 300)]},
  {id:'boardgame', name:'桌遊', v:{goal:1600000, retail:1980, platform:8, payFee:2.5, tax:5, risk:3, unitCost:520, spare:5, moq:1000, fixVideo:60000, fixDesign:150000, fixSample:50000, fixAds:60000, fixOther:20000, fixMold:60000, adsPct:6, allOrNothing:true},
    tiers:[T('純支持（名字放說明書）', 300, 0, 20, 20, 5, 0), T('早鳥基本版', 1380, 1, 0, 120, 40, 500), T('基本版', 1580, 1, 0, 120, 20, 0), T('豪華版（含擴充＋金屬配件）', 2680, 1, 450, 150, 35, 0)]},
  {id:'outdoor', name:'戶外露營', v:{goal:2300000, retail:5980, platform:8, payFee:2.5, tax:5, risk:3, unitCost:1700, spare:3, moq:400, fixVideo:120000, fixDesign:50000, fixSample:80000, fixAds:100000, fixOther:20000, fixMold:200000, adsPct:8, allOrNothing:true},
    tiers:[T('超早鳥', 3980, 1, 0, 250, 25, 150), T('早鳥', 4380, 1, 0, 250, 35, 400), T('單品＋收納袋', 4880, 1, 250, 250, 25, 0), T('雙入露營組', 8480, 2, 250, 350, 15, 0)]},
  {id:'kitchen', name:'廚具環保', v:{goal:1200000, retail:1190, platform:8, payFee:2.5, tax:5, risk:3, unitCost:320, spare:4, moq:1000, fixVideo:60000, fixDesign:30000, fixSample:40000, fixAds:60000, fixOther:10000, fixMold:120000, adsPct:6, allOrNothing:true},
    tiers:[T('早鳥一入', 790, 1, 0, 80, 30, 500), T('一般一入', 890, 1, 0, 80, 15, 0), T('雙入組', 1580, 2, 0, 100, 35, 0), T('四入家庭組', 2980, 4, 0, 130, 20, 0)]},
  {id:'arts', name:'影音藝文表演', v:{goal:600000, retail:1200, platform:8, payFee:2.5, tax:5, risk:2, unitCost:60, spare:0, moq:0, fixVideo:50000, fixDesign:30000, fixSample:0, fixAds:40000, fixOther:20000, fixMold:0, adsPct:5, allOrNothing:true},
    tiers:[T('純支持（片尾感謝名單）', 300, 0, 10, 0, 20, 0), T('早鳥票', 900, 1, 0, 0, 35, 300), T('票＋專輯', 1600, 1, 250, 65, 30, 0), T('VIP 見面會', 3600, 1, 900, 0, 15, 50)]},
  {id:'cause', name:'社會議題・公益', v:{goal:300000, retail:0, platform:8, payFee:2.5, tax:5, risk:2, unitCost:0, spare:0, moq:0, fixVideo:20000, fixDesign:10000, fixSample:0, fixAds:10000, fixOther:5000, fixMold:0, adsPct:3, allOrNothing:false},
    tiers:[T('小額支持', 100, 0, 0, 0, 30, 0), T('感謝卡', 500, 0, 30, 20, 35, 0), T('感謝卡＋帆布袋', 1000, 0, 150, 65, 25, 0), T('企業／團體支持', 3000, 0, 250, 80, 10, 0)]},
  {id:'food', name:'在地伴手禮', v:{goal:200000, retail:480, platform:8, payFee:2.5, tax:5, risk:3, unitCost:150, spare:5, moq:600, fixVideo:30000, fixDesign:25000, fixSample:10000, fixAds:15000, fixOther:5000, fixMold:20000, adsPct:5, allOrNothing:false},
    tiers:[T('嚐鮮一盒', 420, 1, 0, 90, 30, 0), T('早鳥三盒', 1150, 3, 0, 120, 40, 200), T('送禮六盒', 2200, 6, 40, 150, 30, 0)]}
];

var API = {FIELDS:FIELDS, TIER_FIELDS:TIER_FIELDS, MAX_TIERS:MAX_TIERS, BASE:BASE, TIERS:TIERS, SCEN:SCEN, PRESETS:PRESETS,
  normalize:normalize, normTiers:normTiers, perTier:perTier, mix:mix, scenario:scenario, breakEven:breakEven, calc:calc, tierFacts:tierFacts, cleanAiCopy:cleanAiCopy,
  money:money, wan:wan, pct:pct, ceil:ceil};
if(typeof module !== 'undefined' && module.exports) module.exports = API; else root.CRP = API;
})(this);
