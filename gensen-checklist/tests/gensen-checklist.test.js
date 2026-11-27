'use strict';
// 依存ゼロのテスト。実行: node gensen-checklist/tests/gensen-checklist.test.js
// <script id="logic"> を vm で実行し、所得税法第226条・国税庁の令和8年分の手引の期限どおりに判定されるかを照合する。
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('node:assert');

const dir = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const BASE = 'https://gakusei-tools.com/gensen-checklist/';
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; } catch (e) { fail++; console.error('FAIL ' + name + ' -> ' + e.message); } }
const G = vm.runInNewContext(html.match(/<script id="logic">([\s\S]*?)<\/script>/)[1] + ';GCL', {});
const D = (s) => G.parseDate(s);
const j = (o, today) => G.judge(Object.assign({ status: 'end', quit: '', got: 'no', name: '' }, o), D(today || '2026-11-27'));

// ---- C01 日付の読み取り ----
t('C01 parseDate valid', () => { assert.deepStrictEqual(Object.assign({}, D('2026-09-30')), { y: 2026, m: 9, d: 30 }); assert.deepStrictEqual(Object.assign({}, D('2026-2-3')), { y: 2026, m: 2, d: 3 }); });
['', '2026-02-30', '2026-13-01', '2026/09/30', 'abc', null, undefined, '2026-00-10'].forEach((s) => t('C01 parseDate invalid ' + s, () => assert.strictEqual(G.parseDate(s), null)));
// ---- C02 曜日（2027-01-31 は日曜、2027-02-01 は月曜）----
t('C02 weekdays', () => { assert.strictEqual(G.wday(D('2027-01-31')), '日'); assert.strictEqual(G.wday(D('2027-02-01')), '月'); assert.strictEqual(G.fmt(G.K.END), '2027年2月1日（月）'); });
// ---- C03 退職月の翌月末（どの数え方でも「退職の日以後1か月以内」の期限はこの日までに来る）----
[['2026-01-31', '2026-02-28'], ['2026-01-01', '2026-02-28'], ['2026-03-31', '2026-04-30'], ['2026-09-30', '2026-10-31'], ['2026-11-15', '2026-12-31'], ['2026-12-30', '2027-01-31'], ['2026-07-31', '2026-08-31']]
  .forEach(([q, e]) => t('C03 nextMonthEnd ' + q, () => { const r = G.nextMonthEnd(D(q)); assert.strictEqual(G.num(r), G.num(D(e))); }));
t('C03 askDate is never before the same day next month (any counting)', () => {
  for (let m = 1; m <= 12; m++) for (let d = 1; d <= 31; d++) { const q = G.parseDate('2026-' + m + '-' + d); if (!q) continue;
    const ask = G.nextMonthEnd(q); const same = new Date(2026, m, Math.min(d, new Date(2026, m + 1, 0).getDate()));
    assert.ok(G.num(ask) >= same.getFullYear() * 10000 + (same.getMonth() + 1) * 100 + same.getDate(), 'q ' + m + '/' + d); }
});
// ---- C04 年末まで在籍：令和9年2月1日 ----
t('C04 end: deadline text and ask date', () => { const r = j({}); assert.ok(r.ok); assert.strictEqual(r.deadline, '令和9年2月1日（月）まで'); assert.strictEqual(G.num(r.ask), 20270201); assert.strictEqual(r.phase, 'before'); assert.ok(r.notYet); });
t('C04 end: from 2027-01-01 it is wait', () => { assert.strictEqual(j({}, '2026-12-31').phase, 'before'); assert.strictEqual(j({}, '2027-01-01').phase, 'wait'); });
t('C04 end: 2027-02-01 is still wait, 02-02 is late', () => { assert.strictEqual(j({}, '2027-02-01').phase, 'wait'); assert.strictEqual(j({}, '2027-02-02').phase, 'late'); });
// ---- C05 年の途中で退職 ----
t('C05 quit: text, ask = next month end', () => { const r = j({ status: 'quit', quit: '2026-09-30' }); assert.ok(r.ok); assert.strictEqual(r.deadline, '退職の日以後1か月以内'); assert.ok(r.deadlineNote.includes('2026年9月30日') && r.deadlineNote.includes('第226条')); assert.strictEqual(G.num(r.ask), 20261031); assert.strictEqual(r.phase, 'late'); });
t('C05 quit: boundary', () => { assert.strictEqual(j({ status: 'quit', quit: '2026-10-31' }, '2026-11-30').phase, 'wait'); assert.strictEqual(j({ status: 'quit', quit: '2026-10-31' }, '2026-12-01').phase, 'late'); });
t('C05 quit in future -> notYet, before', () => { const r = j({ status: 'quit', quit: '2026-12-20' }); assert.ok(r.notYet); assert.strictEqual(r.phase, 'before'); assert.strictEqual(G.num(r.ask), 20270131); });
['2025-12-31', '2027-01-05', '2026-12-31', '2026-02-30'].forEach((q) => t('C05 quit invalid ' + q, () => { const r = j({ status: 'quit', quit: q }); assert.strictEqual(r.ok, false); assert.ok(r.err.length > 0); }));
t('C05 empty quit date is a soft message', () => { const r = j({ status: 'quit', quit: '' }); assert.strictEqual(r.ok, false); assert.ok(r.soft); assert.strictEqual(r.err, '退職日を選んでください。'); assert.ok(!j({ status: 'quit', quit: '2026-02-30' }).soft); });
// ---- C06 受け取り状況 ----
t('C06 got yes/lost override', () => { assert.strictEqual(j({ got: 'yes' }, '2027-03-01').phase, 'have'); assert.strictEqual(j({ got: 'lost' }).phase, 'lost'); assert.strictEqual(j({ status: 'quit', quit: '2026-05-10', got: 'lost' }).phase, 'lost'); });
t('C06 invalid status/got', () => { assert.strictEqual(j({ status: 'x' }).ok, false); assert.strictEqual(j({ got: '' }).ok, false); });
// ---- C07 文面 ----
t('C07 letters', () => {
  const a = G.letter('missing', 'A店', '2026年4月〜9月'); assert.ok(a.startsWith('A店で（2026年4月〜9月）勤務していた（氏名）です。') && a.includes('交付をお願い') && a.includes('令和8年分'));
  const b = G.letter('lost', '', ''); assert.ok(b.startsWith('（勤務先・店舗名）で（勤務期間）勤務していた') && b.includes('再発行をお願い'));
  assert.ok(G.letter('lost', 'B店', '', true).startsWith('B店で（勤務期間）勤務している（氏名）です。'));
  const c = G.letter('ask', 'C店', '', true); assert.ok(c.includes('勤務している') && c.includes('いつごろ交付していただけるか') && !c.includes('届いていない'));
});
// ---- C08 まとめ ----
t('C08 summary', () => {
  const s = G.summary([{ status: 'end', got: 'yes' }, { status: 'quit', quit: '2026-05-31', got: 'no' }, { status: 'end', got: 'lost' }, { status: 'quit', quit: 'x', got: 'no' }], D('2026-11-27'));
  assert.strictEqual(s.total, 3); assert.strictEqual(s.have, 1); assert.strictEqual(s.missing, 2); assert.strictEqual(s.before, 0);
  const s2 = G.summary([{ status: 'end', got: 'no' }, { status: 'quit', quit: '2026-12-20', got: 'no' }, { status: 'quit', quit: '2026-08-31', got: 'no' }], D('2026-11-27'));
  assert.strictEqual(s2.before, 2); assert.strictEqual(s2.missing, 1); assert.strictEqual(s2.late, 1); assert.strictEqual(s.late, 1); assert.strictEqual(s.lost, 1); assert.strictEqual(s.errors, 1);
});
// ---- C09 ページ ----
t('C09 canonical/og:url, 5 rows (2 shown), no ad markup, sources nta/e-Gov', () => {
  assert.ok(html.includes('<link rel="canonical" href="' + BASE + '">') && html.includes('<meta property="og:url" content="' + BASE + '">'));
  for (let i = 1; i <= 5; i++) assert.ok(html.includes('id="row' + i + '"'), 'row ' + i);
  assert.strictEqual((html.match(/class="fld wrow" id="row\d" hidden>/g) || []).length, 4); assert.ok(!html.includes('id="row1" hidden'));
  assert.strictEqual((html.match(/data-rm="\d"/g) || []).length, 4); assert.ok(html.includes('休日の扱いで前後する場合があります'));
  const markup = html.replace(/<style>[\s\S]*?<\/style>/, '');
  ['links-config.js', 'prCards', 'px.a8.net', 'a8mat', 'rel="sponsored', 'ad-slot', 'innerHTML', 'localStorage', 'fetch('].forEach((w) => assert.ok(!markup.includes(w), 'has ' + w));
  const ext = [...html.matchAll(/<a\b[^>]*href="(https?:[^"]*)"/g)].map((m) => new URL(m[1]).hostname);
  ext.forEach((h) => assert.ok(['www.nta.go.jp', 'laws.e-gov.go.jp'].includes(h), 'host ' + h));
  assert.ok(html.includes('令和9年2月1日') && html.includes('退職の日以後1か月以内') && html.includes('最終確認日 2026-11-27'));
});
console.log('pass ' + pass + ' / fail ' + fail);
if (fail) process.exitCode = 1;
