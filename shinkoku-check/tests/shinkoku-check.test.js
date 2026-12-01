'use strict';
// 依存ゼロのテスト。実行: node shinkoku-check/tests/shinkoku-check.test.js
// <script id="logic"> を vm で実行し、国税庁 No.1900（所得税法第121条）の20万円・150万円の要件と、令和8年分の控除額での税額の目安どおりに判定されるかを照合する。
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('node:assert');

const dir = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const BASE = 'https://gakusei-tools.com/shinkoku-check/';
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; } catch (e) { fail++; console.error('FAIL ' + name + ' -> ' + e.message); } }
const S = vm.runInNewContext(html.match(/<script id="logic">([\s\S]*?)<\/script>/)[1] + ';SKC', {});
const j = (o) => S.judge(Object.assign({ places: '2', pay: null, unadj: 0, other: null, withheld: null, social: null, student: false }, o));
// 独立に書いた期待値の計算（令和8年分）
const expTax = (pay, other, social, student) => {
  const G = pay < 741000 ? 0 : pay - 740000; const total = G + other; const sd = student && total <= 890000 ? 270000 : 0;
  const T = Math.floor(Math.max(0, total - 1040000 - sd - social) / 1000) * 1000; return Math.floor(T * 0.05 * 1.021 / 100 + 1e-9) * 100;
};

// ---- S01 入力の読み取り ----
t('S01 parseYen', () => { assert.strictEqual(S.parseYen('1,700,000'), 1700000); assert.strictEqual(S.parseYen('１７０００００円'), 1700000); assert.strictEqual(S.parseYen(''), null); assert.ok(Number.isNaN(S.parseYen('12a'))); assert.ok(Number.isNaN(S.parseYen('-5'))); });
// ---- S02 ツール一覧・例の値（2か所・給与計170万円・うち乙欄30万円・源泉9,189円）----
t('S02 example: 2 places, 1.7M, unadjusted 300k, withheld 9,189 -> refund (No.1900 hit but refund person excluded)', () => {
  const r = j({ pay: 1700000, unadj: 300000, withheld: 9189 });
  assert.ok(r.ok); assert.strictEqual(r.G, 960000); assert.strictEqual(r.T, 0); assert.strictEqual(r.tax, 0); assert.strictEqual(r.sum, 300000); assert.strictEqual(r.net, 1700000);
  assert.strictEqual(r.cond, true); assert.strictEqual(r.kind, 'refund'); assert.strictEqual(r.refund, 9189); assert.strictEqual(r.label, '還付申告ができる目安');
});
// ---- S03 2か所以上：20万円の要件と150万円の注 ----
t('S03 150万 note: 1.4M total, unadjusted 400k, other 0 -> exempt -> none', () => { const r = j({ pay: 1400000, unadj: 400000 }); assert.strictEqual(r.exempt150, true); assert.strictEqual(r.cond, false); assert.strictEqual(r.kind, 'none'); });
t('S03 150万 boundary: net 1,500,000 exempt, 1,500,001 not', () => {
  assert.strictEqual(j({ pay: 1500000, unadj: 300000 }).exempt150, true); assert.strictEqual(j({ pay: 1500000, unadj: 300000 }).cond, false);
  const r = j({ pay: 1500001, unadj: 300000 }); assert.strictEqual(r.exempt150, false); assert.strictEqual(r.cond, true); assert.strictEqual(r.kind, 'required'); assert.strictEqual(r.zeroTax, true);
});
t('S03 social and student deductions count for the 150万 note, basic deduction does not', () => {
  assert.strictEqual(j({ pay: 1600000, unadj: 300000, social: 100000 }).exempt150, true);
  const s = j({ pay: 1600000, unadj: 300000, student: true }); assert.strictEqual(s.SD, 270000); assert.strictEqual(s.net, 1330000); assert.strictEqual(s.exempt150, true); assert.strictEqual(s.kind, 'none');
  const n = j({ pay: 1600000, unadj: 300000 }); assert.strictEqual(n.net, 1600000); assert.strictEqual(n.cond, true);
});
t('S03 20万 boundary: unadjusted + other = 200,000 -> no obligation; 200,001 -> obligation (if not exempt)', () => {
  assert.strictEqual(j({ pay: 1800000, unadj: 200000 }).cond, false); assert.strictEqual(j({ pay: 1800000, unadj: 150000, other: 50000 }).cond, false);
  assert.strictEqual(j({ pay: 1800000, unadj: 200001 }).cond, true); assert.strictEqual(j({ pay: 1800000, unadj: 150000, other: 50001 }).cond, true);
});
t('S03 other income over 200,000 defeats the 150万 note', () => { const r = j({ pay: 1000000, unadj: 0, other: 200001 }); assert.strictEqual(r.exempt150, false); assert.strictEqual(r.cond, true); });
// ---- S04 1か所 ----
t('S04 one place: other 200,000 -> none, 250,000 -> required', () => {
  assert.strictEqual(j({ places: '1', pay: 1000000, other: 200000 }).kind, 'none');
  const r = j({ places: '1', pay: 1000000, other: 250000 }); assert.strictEqual(r.cond, true); assert.strictEqual(r.kind, 'required'); assert.strictEqual(r.unadj, 0);
});
t('S04 one place, not adjusted (quit mid-year), withheld > tax -> refund', () => { const r = j({ places: '1', pay: 800000, withheld: 12000 }); assert.strictEqual(r.tax, 0); assert.strictEqual(r.kind, 'refund'); assert.strictEqual(r.cond, false); });
// ---- S05 税額の目安 ----
t('S05 tax: 2.0M, unadjusted 500k, withheld 0 -> required, short 11,200', () => { const r = j({ pay: 2000000, unadj: 500000 }); assert.strictEqual(r.T, 220000); assert.strictEqual(r.tax, 11200); assert.strictEqual(r.kind, 'required'); assert.strictEqual(r.short, 11200); });
t('S05 tax: same with withheld 20,000 -> refund 8,800', () => { const r = j({ pay: 2000000, unadj: 500000, withheld: 20000 }); assert.strictEqual(r.kind, 'refund'); assert.strictEqual(r.refund, 8800); });
t('S05 tax at the 5% upper bound (T = 1,949,000) -> 99,400', () => { const r = j({ pay: 2190000, unadj: 0, other: 1539000 }); assert.ok(r.ok); assert.strictEqual(r.T, 1949000); assert.strictEqual(r.tax, 99400); });
t('S05 tax equals independent formula on a grid', () => {
  for (let pay = 0; pay < 2191000; pay += 37000) for (const other of [0, 150000, 400000]) for (const social of [0, 90000]) for (const st of [false, true]) {
    const r = j({ pay: pay, unadj: 0, other: other, social: social, student: st }); assert.ok(r.ok, pay + '/' + other); assert.strictEqual(r.tax, expTax(pay, other, social, st), pay + '/' + other + '/' + social + '/' + st);
  }
});
t('S05 salary income boundaries (741,000)', () => { assert.strictEqual(j({ pay: 740999, unadj: 0 }).G, 0); assert.strictEqual(j({ pay: 741000, unadj: 0 }).G, 1000); assert.strictEqual(j({ pay: 2190999, unadj: 0 }).G, 1450999); });
t('S05 student deduction only if total income <= 890,000', () => {
  assert.strictEqual(j({ pay: 1630000, unadj: 0, student: true }).SD, 270000);
  const r = j({ pay: 1640000, unadj: 0, student: true }); assert.strictEqual(r.SD, 0); assert.strictEqual(r.studentDenied, true);
  assert.strictEqual(j({ pay: 1000000, unadj: 0, other: 100000, student: true }).SD, 270000);
});
// ---- S06 対象外・入力エラー ----
t('S06 out of scope', () => {
  const a = j({ pay: 2191000, unadj: 0 }); assert.strictEqual(a.ok, false); assert.strictEqual(a.outOfScope, true);
  const b = j({ pay: 1000000, unadj: 0, other: 3000001 }); assert.strictEqual(b.outOfScope, true);
  const c = j({ pay: 2190000, unadj: 0, other: 1540000 }); assert.strictEqual(c.outOfScope, true);
});
t('S06 errors', () => {
  assert.strictEqual(j({ pay: null }).ok, false); assert.strictEqual(j({ places: '', pay: 1000000 }).ok, false);
  assert.strictEqual(j({ pay: 1000000, unadj: null }).ok, false); assert.strictEqual(j({ places: '1', pay: 1000000, unadj: null }).ok, true);
  assert.strictEqual(j({ pay: 1000000, unadj: 1000001 }).ok, false); assert.strictEqual(j({ pay: -1, unadj: 0 }).ok, false); assert.strictEqual(j({ pay: 1.5, unadj: 0 }).ok, false);
  assert.strictEqual(j({ pay: NaN, unadj: 0 }).ok, false); assert.strictEqual(j({ pay: 100000, unadj: 0, withheld: 100001 }).ok, false); assert.strictEqual(j({ pay: 100000000, unadj: 0 }).ok, false);
});
t('S06 reasons mention the No.1900 numbers', () => {
  const a = S.reasons(j({ pay: 1700000, unadj: 300000, withheld: 9189 })); assert.ok(a[0].includes('300,000円') && a[0].includes('20万円を超える')); assert.ok(a[1].includes('1,700,000円') && a[1].includes('注には当たらない'));
  const b = S.reasons(j({ places: '1', pay: 1000000, other: 0 })); assert.ok(b[0].startsWith('給与は1か所') && b[0].includes('20万円以下'));
});
// ---- S07 ページ ----
t('S07 canonical/og:url, no ad markup, sources nta/e-Gov, FAQ == JSON-LD, fixed wording', () => {
  assert.ok(html.includes('<link rel="canonical" href="' + BASE + '">') && html.includes('<meta property="og:url" content="' + BASE + '">'));
  const markup = html.replace(/<style>[\s\S]*?<\/style>/, '');
  ['links-config.js', 'prCards', 'px.a8.net', 'a8mat', 'rel="sponsored', 'ad-slot', 'innerHTML', 'localStorage', 'fetch(', '2月16日', '3月15日', '必ず'].forEach((w) => assert.ok(!markup.includes(w), 'has ' + w));
  const ext = [...html.matchAll(/<a\b[^>]*href="(https?:[^"]*)"/g)].map((m) => new URL(m[1]).hostname);
  assert.strictEqual(ext.length, 7); ext.forEach((h) => assert.ok(['www.nta.go.jp', 'laws.e-gov.go.jp'].includes(h), 'host ' + h));
  ['No.1900', '20万円', '150万円', '令和8年4月1日現在法令等', '最終確認日 2026-12-01', '還付申告ができる目安', '第121条'].forEach((w) => assert.ok(html.includes(w), 'missing ' + w));
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const faq = ld.find((x) => x['@type'] === 'FAQPage'); const sec = html.match(/<section id="faq" class="faq">([\s\S]*?)<\/section>/)[1];
  const qs = [...sec.matchAll(/<h3>([\s\S]*?)<\/h3><p>([\s\S]*?)<\/p>/g)].map((m) => [m[1], m[2].replace(/<[^>]+>/g, '')]);
  assert.strictEqual(qs.length, 3); assert.deepStrictEqual(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]), qs);
});
console.log('pass ' + pass + ' / fail ' + fail);
if (fail) process.exitCode = 1;
