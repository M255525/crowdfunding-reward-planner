// node tools/test_engine.mjs
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const M = require('../data.js');
let n = 0, bad = 0;
const near = (a, b, e = 1e-6) => a === b || Math.abs(a - b) <= e * Math.max(1, Math.abs(b));
function eq(name, got, want){ n++; const ok = typeof want === 'number' ? near(got, want) : JSON.stringify(got) === JSON.stringify(want); if(!ok){ bad++; console.log('✗', name, '\n  得到', got, '\n  應為', want); } }
function ok(name, cond, extra){ n++; if(!cond){ bad++; console.log('✗', name, extra === undefined ? '' : extra); } }

// ── 一份的拆解：990 元、1 件、運費 80，平台 8%＋金流 2.5%、稅 5%（內含）、單位成本 350、備品 3% ──
const P = M.normalize({});
let a = M.perTier(P, {price:990, units:1, extra:0, ship:80});
eq('平台＋金流', a.fees, 990 * 0.105);
eq('營業稅內含', a.tax, 990 * 5 / 105);
eq('商品成本含備品', a.goods, 350 * 1.03);
eq('每份實拿', a.net, 990 - 103.95 - 990 * 5 / 105 - 360.5 - 80);
eq('市售價折數', a.disc, 990 / 1490);
a = M.perTier(P, {price:300, units:0, extra:30, ship:20});
eq('純支持沒有折數', a.disc, null);
eq('純支持實拿', a.net, 300 - 31.5 - 300 * 5 / 105 - 30 - 20);

// ── 方案組合 ──
const T = [{name:'A', price:1000, units:1, extra:0, ship:0, share:25, limit:0}, {name:'B', price:3000, units:2, extra:0, ship:0, share:75, limit:0}];
let p0 = M.normalize({platform:0, payFee:0, tax:0, risk:0, spare:0, unitCost:100, moq:0, fixVideo:0, fixDesign:0, fixSample:0, fixAds:0, fixOther:0, fixMold:0, adsPct:0, goal:100000, allOrNothing:false});
let m = M.mix(p0, M.normTiers(T));
eq('占比換算 25/75', m.w, [0.25, 0.75]);
eq('平均客單價', m.avgPrice, 2500);
eq('平均實拿', m.avgNet, 0.25 * 900 + 0.75 * 2800);
let s = M.scenario(p0, M.normTiers(T), 100000, m);
eq('贊助人數', s.backers, 40);
eq('利潤＝份數×實拿', s.profit, 10 * 900 + 30 * 2800);
eq('總件數', s.units, 10 + 60);

// MOQ：只要 70 件但 MOQ 200 → 多 130 件 × 100
s = M.scenario(Object.assign({}, p0, {moq:200}), M.normTiers(T), 100000);
eq('MOQ 多做的庫存成本', s.moqExtra, 130 * 100);
eq('利潤扣掉庫存', s.profit, 93000 - 13000);

// 退款 10%：份數與收到的錢都打九折
s = M.scenario(Object.assign({}, p0, {risk:10}), M.normTiers(T), 100000);
eq('收得到的錢', s.collected, 90000);
eq('退款後利潤', s.profit, 93000 * 0.9);

// 廣告 %、固定成本、開模
s = M.scenario(Object.assign({}, p0, {adsPct:10, fixVideo:5000, fixMold:3000}), M.normTiers(T), 100000);
eq('廣告 %＋固定＋開模', s.profit, 93000 - 10000 - 5000 - 3000);

// 全有全無：沒達標拿不到錢，損失上架前固定成本（不含開模）
let pA = Object.assign({}, p0, {allOrNothing:true, fixVideo:5000, fixDesign:1000, fixMold:3000});
s = M.scenario(pA, M.normTiers(T), 50000);
eq('沒達標沒撥款', s.funded, false);
eq('沒達標損失＝上架前成本', s.profit, -6000);
s = M.scenario(pA, M.normTiers(T), 100000);
eq('剛好達標有撥款', s.funded, true);

// 不虧金額：利潤(R)=0；無固定成本時 R=0；有 9300 固定成本 → 每 2500 元賺 2325 → R=10000
let be = M.breakEven(Object.assign({}, p0, {fixVideo:9300}), M.normTiers(T));
ok('不虧金額 ≈ 10000', Math.abs(be - 10000) < 1, be);
eq('每份都虧 → null', M.breakEven(Object.assign({}, p0, {unitCost:5000, fixVideo:1}), M.normTiers(T)), null);

// 預設值：達標還虧 → 有 bad 建議；150% 起賺
let r = M.calc({});
ok('預設達標時虧', r.atGoal.funded && r.atGoal.profit < 0, r.atGoal.profit);
ok('建議提高目標', r.advice.some(x => x.lv === 'bad' && x.t.includes('才不虧')));
ok('不虧金額介於 100%～150%', r.breakEven > r.p.goal && r.breakEven < r.p.goal * 1.5, r.breakEven);
ok('不虧時利潤≈0', Math.abs(M.scenario(Object.assign({}, r.p, {allOrNothing:false}), r.tiers, r.breakEven).profit) < 1);
eq('5 個情境', r.scen.map(x => x.pct), [50, 100, 150, 200, 300]);
eq('50% 全有全無沒撥款', r.scen[0].funded, false);
ok('利潤隨募得金額增加', r.scen[1].profit < r.scen[2].profit && r.scen[2].profit < r.scen[3].profit && r.scen[3].profit < r.scen[4].profit);

// 規則
r = M.calc({}, [{name:'虧本款', price:400, units:1, ship:80, share:100}]);
ok('賣一份虧會警告', r.advice.some(x => x.lv === 'bad' && x.t.includes('虧本款')));
r = M.calc({}, [{name:'深折', price:700, units:1, ship:50, share:100}]);
ok('深折警告', r.advice.some(x => x.t.includes('折扣很深')));
r = M.calc({goal:5000000}, M.TIERS);
ok('限量超過會提醒', r.advice.some(x => x.t.includes('超過限量')));
r = M.calc({moq:5000});
ok('MOQ 庫存提醒', r.advice.some(x => x.t.includes('最低生產量')));
r = M.calc({}, []);
eq('沒方案', r.advice[0].lv, 'bad');

// 正規化
let p = M.normalize({goal:'', platform:99, allOrNothing:'false', risk:-3});
eq('空白目標用預設', p.goal, 500000);
eq('平台上限 50', p.platform, 50);
eq('全有全無字串 false', p.allOrNothing, false);
eq('負值變 0', p.risk, 0);
let tt = M.normTiers(Array(12).fill({name:'x'.repeat(99), price:-1, units:2.6}));
eq('最多 8 檔', tt.length, 8);
eq('名稱截 40 字', tt[0].name.length, 40);
eq('件數取整數', tt[0].units, 3);
eq('負售價變 0', tt[0].price, 0);
eq('非陣列用預設方案', M.normTiers(null).length, M.TIERS.length);

// AI 文案清理
let c = M.cleanAiCopy({title:'t'.repeat(99), tiers:[{no:1, name:'早鳥', desc:'d'}, {no:9, name:'x'}, {no:'2', name:'y'}], faq:[{q:'Q', a:'A'}, {a:'沒問題'}]}, 3);
eq('AI 標題截 60', c.title.length, 60);
eq('AI 只收存在的方案', c.tiers.map(t => t.no), [1, 2]);
eq('AI FAQ 去掉沒問題的', c.faq.length, 1);
eq('AI 回傳亂寫', M.cleanAiCopy('x', 3).tiers, []);

// 範例
M.PRESETS.forEach(pr => { const y = M.calc(pr.v, pr.tiers); ok('範例 ' + pr.name, isFinite(y.atGoal.profit) && y.tiers.length === pr.tiers.length); });

// 亂數
for(let i = 0; i < 2000; i++){
  const x = {}; M.FIELDS.forEach(f => { x[f[0]] = Math.random() < 0.05 ? '' : Math.random() * Math.min(f[3], f[1] * 3 + 10); });
  x.allOrNothing = Math.random() < 0.5;
  const tiers = Array.from({length:Math.floor(Math.random() * 9)}, () => ({name:'t', price:Math.random() * 5000, units:Math.floor(Math.random() * 5), extra:Math.random() * 200, ship:Math.random() * 200, share:Math.random() * 60, limit:Math.random() < 0.5 ? 0 : Math.floor(Math.random() * 500)}));
  const y = M.calc(x, tiers);
  ok('亂數 #' + i + ' 數值有限', y.scen.every(s => isFinite(s.profit)) && isFinite(y.mix.avgPrice), x);
  ok('亂數 #' + i + ' 不虧金額', y.breakEven === null || y.breakEven >= 0);
  ok('亂數 #' + i + ' 建議', Array.isArray(y.advice) && y.advice.length > 0);
}

console.log((bad ? '✗ ' : '✓ ') + (n - bad) + '/' + n + ' 通過');
process.exit(bad ? 1 : 0);
