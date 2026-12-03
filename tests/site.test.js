'use strict';
// サイト全体テスト（全17ページ。DIRS は当初の6ツール、新ページは各セクションで追加）。依存ゼロ。
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('node:assert');

const root = path.join(__dirname, '..');
const BASE = 'https://gakusei-tools.com/';
const DIRS = ['', 'kakemochi/', 'shift-limit/', 'living-cost-simulator/', 'es-word-counter/', 'nisa-simulator/'];
const PAGES = DIRS.map((d) => d + 'index.html');
const rd = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let pass = 0, fail = 0;
function c(name, fn) { try { fn(); pass++; } catch (e) { fail++; console.error('FAIL ' + name + ' -> ' + e.message); } }
function css(h) { const m = h.match(/\/\*ds:start v1\*\/[\s\S]*?\/\*ds:end\*\//); assert.ok(m, 'ds block missing'); return m[0]; }

c('X01 shared css identical', () => {
  const base = css(rd(PAGES[0]));
  PAGES.forEach((p) => assert.strictEqual(css(rd(p)), base, p));
});
c('X02 related links', () => {
  PAGES.forEach((p, i) => {
    const h = rd(p);
    const aside = h.match(/<aside class="rel"[\s\S]*?<\/aside>/); assert.ok(aside, p + ' aside');
    const hrefs = [...aside[0].matchAll(/<a href="([^"]*)"/g)].map((x) => x[1]);
    assert.strictEqual(hrefs.length, 6, p + ' links');
    const dir = path.dirname(path.join(root, p));
    hrefs.forEach((x) => assert.ok(fs.existsSync(path.join(path.resolve(dir, x), 'index.html')), p + ' -> ' + x));
    assert.strictEqual((aside[0].match(/aria-current="page"/g) || []).length, 1, p + ' aria-current in rel');
  });
});
c('X03 sitemap == canonicals', () => {
  const locs = [...rd('sitemap.xml').matchAll(/<loc>([^<]*)<\/loc>/g)].map((x) => x[1]);
  const can = PAGES.map((p) => rd(p).match(/<link rel="canonical" href="([^"]*)"/)[1]);
  assert.strictEqual(locs.length, 36);
  assert.deepStrictEqual(can.slice().sort(), DIRS.map((d) => BASE + d).sort());
  const extra = ['about/', 'tools/', 'privacy/', 'guides/150-wall-guide/', 'guides/kakemochi-tax-guide/', 'guides/es-star-method/', 'guides/student-nisa-start/', 'guides/nenmatsu-chosei-miss/', 'guides/kokuho-150-cost/', 'guides/baito-nisa-monthly/', 'guides/gensen-choshu-hyo/', 'guides/kinro-gakusei-kojo/', 'guides/student-juminzei/', 'guides/oya-kojo-daigakusei/', 'guides/fuyo-kojo-shinkokusho/', 'guides/gakusei-nofu-tokurei/', 'guides/furusato-gakusei/', 'guides/kanpu-shinkoku-sumaho/', 'guides/gensen-todokanai/', 'guides/furusato-onestop/', 'guides/resort-baito-gakusei/', 'guides/nencho-kinro-gakusei/', 'guides/kakemochi-nencho/', 'guides/nencho-kekka-kakunin/', 'guides/yameta-baito-nencho/', 'guides/iryohi-kojo-gakusei/', 'scholarship/', 'furusato-calc/', 'gensen-checklist/', 'shinkoku-check/'];
  assert.deepStrictEqual(locs.slice().sort(), can.concat(extra.map((d) => BASE + d)).sort());
  extra.forEach((d) => assert.strictEqual(rd(d + 'index.html').match(/<link rel="canonical" href="([^"]*)"/)[1], BASE + d, d));
  assert.strictEqual(new Set(locs).size, 36);
});
c('X04 no stray root files in subfolders', () => {
  DIRS.slice(1).forEach((d) => ['sitemap.xml', 'robots.txt', '.nojekyll'].forEach((f) => assert.ok(!fs.existsSync(path.join(root, d, f)), d + f)));
  ['sitemap.xml', 'robots.txt', '.nojekyll', 'googlef0918a9bf30cf9a1.html'].forEach((f) => assert.ok(fs.existsSync(path.join(root, f)), f));
});
c('X05 no old URLs', () => {
  const old = ['living-cost-simulator', 'es-word-counter', 'nisa-simulator'].map((n) => 'https://gerino' + 'aka.github.io/' + n + '/');
  const hits = [];
  (function w(d) {
    fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (e.name !== 'tests' && e.name !== 'node_modules') w(p); return; }
      if (!/\.(html|js|css|md|xml|txt|json)$/.test(e.name)) return;
      const t = fs.readFileSync(p, 'utf8'); old.forEach((o) => { if (t.includes(o)) hits.push(path.relative(root, p) + ' ' + o); });
    });
  })(root);
  assert.deepStrictEqual(hits, []);
});
c('X06 theme-color', () => PAGES.forEach((p) => {
  const h = rd(p);
  assert.ok(h.includes('<meta name="theme-color" content="#f8fafc">\n<meta name="theme-color" content="#0b1220" media="(prefers-color-scheme: dark)">'), p);
  assert.strictEqual((h.match(/name="theme-color"/g) || []).length, 2, p);
}));
c('X07 links-config labels', () => ['', 'living-cost-simulator/', 'es-word-counter/', 'nisa-simulator/', 'scholarship/'].forEach((d) => {
  const ctx = {}; vm.runInNewContext(rd(d + 'links-config.js'), { window: ctx });
  const L = Object.values(ctx).find((v) => v && typeof v === 'object');
  assert.ok(L && Object.keys(L).length >= 3, d);
  Object.keys(L).forEach((k) => assert.strictEqual(L[k].label, 'PR', d + k));
}));

// ---- about/ と tools/（フェーズ1）----
const NEW_DIRS = ['about/', 'tools/', 'privacy/'];
const NEW_PAGES = NEW_DIRS.map((d) => d + 'index.html');
const ALL_PAGES = PAGES.concat(NEW_PAGES);
const TOOL_DIRS = DIRS.concat(['scholarship/', 'furusato-calc/', 'gensen-checklist/', 'shinkoku-check/']);   // gensen-checklist は 2026-11-27、shinkoku-check は 2026-12-01 追加
const SKC = 'shinkoku-check/';
const GCL = 'gensen-checklist/';   // furusato-calc は 2026-11-26 追加（scholarship と同じく6ページの DIRS には入れない）
const FCALC = 'furusato-calc/';   // ツールのフォルダ（奨学金は6ページの DIRS には入れず、フェーズ4で足す）
const GUIDE_DIRS = ['guides/150-wall-guide/', 'guides/kakemochi-tax-guide/', 'guides/es-star-method/', 'guides/student-nisa-start/', 'guides/nenmatsu-chosei-miss/', 'guides/kokuho-150-cost/', 'guides/baito-nisa-monthly/', 'guides/gensen-choshu-hyo/', 'guides/kinro-gakusei-kojo/', 'guides/student-juminzei/', 'guides/oya-kojo-daigakusei/', 'guides/fuyo-kojo-shinkokusho/', 'guides/gakusei-nofu-tokurei/', 'guides/furusato-gakusei/', 'guides/kanpu-shinkoku-sumaho/', 'guides/gensen-todokanai/', 'guides/furusato-onestop/', 'guides/resort-baito-gakusei/', 'guides/nencho-kinro-gakusei/', 'guides/kakemochi-nencho/', 'guides/nencho-kekka-kakunin/', 'guides/yameta-baito-nencho/', 'guides/iryohi-kojo-gakusei/'];
const SEASON = ['guides/gensen-choshu-hyo/', 'guides/kinro-gakusei-kojo/', 'guides/student-juminzei/', 'guides/oya-kojo-daigakusei/'];
const FUYO = 'guides/fuyo-kojo-shinkokusho/';   // 2026-11-23 追加（扶養控除等申告書の書き方・令和9年分）
const NOFU = 'guides/gakusei-nofu-tokurei/';   // 2026-11-24 追加（国民年金の学生納付特例）
const FURU = 'guides/furusato-gakusei/';   // 2026-11-24 追加（大学生のふるさと納税）
const SUMA = 'guides/kanpu-shinkoku-sumaho/';   // 2026-11-25 追加（学生の還付申告をスマホで）
const GENS = 'guides/gensen-todokanai/';   // 2026-11-26 追加（源泉徴収票が届かない・なくしたとき）
const ONES = 'guides/furusato-onestop/';   // 2026-11-27 追加（ふるさと納税ワンストップ特例の申請手順）
const RESO = 'guides/resort-baito-gakusei/';   // 2026-11-27 追加（リゾートバイトの確認点。広告リンク1本を含む唯一の記事）
const AD_GUIDE_LINKS = { [RESO]: ['https://px.a8.net/svt/ejp?a8mat=4BGS1D+38OZCI+4Z92+626XU'] };   // 記事に置いてよい広告リンク（承認済みの A8.net テキストリンクのみ）
const KNEN = 'guides/nencho-kinro-gakusei/';   // 2026-11-30 追加（年末調整で勤労学生控除を受けるには）
const KMEN = 'guides/kakemochi-nencho/';   // 2026-11-30 追加（掛け持ちバイトの年末調整）
const KKAK = 'guides/nencho-kekka-kakunin/';   // 2026-12-01 追加（年末調整の結果の確かめ方）
const YMEN = 'guides/yameta-baito-nencho/';   // 2026-12-02 追加（年の途中でバイトを辞めた学生の年末調整と確定申告）
const IRYO = 'guides/iryohi-kojo-gakusei/';   // 2026-12-03 追加（学生が医療費控除を受けるとき）
const GDATE = (d) => (d === IRYO ? '2026-12-03' : d === YMEN ? '2026-12-02' : d === KKAK ? '2026-12-01' : d === KNEN || d === KMEN ? '2026-11-30' : d === ONES || d === RESO ? '2026-11-27' : d === GENS ? '2026-11-26' : d === SUMA ? '2026-11-25' : d === NOFU || d === FURU ? '2026-11-24' : d === FUYO ? '2026-11-23' : SEASON.includes(d) ? '2026-11-22' : ['guides/nenmatsu-chosei-miss/', 'guides/kokuho-150-cost/', 'guides/baito-nisa-monthly/'].includes(d) ? '2026-11-19' : '2026-11-17');   // 公開日・更新日（11-19 の3本、11-22 の季節4本）
const stripComments = (h) => h.replace(/<!--[\s\S]*?-->/g, '');
const ldBlocks = (h) => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const resolves = (page, href) => fs.existsSync(path.join(path.resolve(path.dirname(path.join(root, page)), href), 'index.html'));
const attr = (h, re) => { const m = h.match(re); assert.ok(m, 'missing ' + re); return m[1]; };
const MAIL = attr(rd('index.html'), /<p class="foot-links">[^]*?([\w.]+@[\w.]+)/);
const TITLE = { 'about/': '運営者情報・計算方針・広告表記｜学生バイトお役立ちツール', 'tools/': '学生向け無料ツール一覧｜バイトの税金・新生活・就活・奨学金' };

c('X08 shared css identical on 9 pages', () => {
  const base = css(rd(PAGES[0]));
  assert.strictEqual(ALL_PAGES.length, 9);
  ALL_PAGES.forEach((p) => assert.strictEqual(css(rd(p)), base, p));
});
c('X09 new pages meta', () => NEW_DIRS.forEach((d) => {
  const h = rd(d + 'index.html');
  assert.strictEqual(attr(h, /<link rel="canonical" href="([^"]*)"/), BASE + d, d + ' canonical');
  assert.strictEqual(attr(h, /<meta property="og:url" content="([^"]*)"/), BASE + d, d + ' og:url');
  const title = attr(h, /<title>([^<]+)<\/title>/); assert.ok(title.length > 0);
  const desc = attr(h, /<meta name="description" content="([^"]*)"/); assert.ok(desc.length >= 80, d + ' desc len');
  assert.strictEqual(attr(h, /<meta property="og:title" content="([^"]*)"/), title);
  assert.strictEqual(attr(h, /<meta property="og:description" content="([^"]*)"/), desc);
  assert.strictEqual(attr(h, /<meta property="og:type" content="([^"]*)"/), 'website');
  assert.ok(attr(h, /<meta property="og:site_name" content="([^"]*)"/).length > 0);
  assert.strictEqual(attr(h, /<meta name="twitter:card" content="([^"]*)"/), 'summary_large_image');
  assert.ok(/<html lang="ja">/.test(h) && /<meta charset="utf-8">/.test(h) && /name="viewport"/.test(h));
}));
c('X10 new pages JSON-LD', () => NEW_DIRS.forEach((d) => {
  const h = rd(d + 'index.html'); const b = ldBlocks(h); assert.strictEqual(b.length, 2, d);
  b.forEach((x) => assert.strictEqual(x['@context'], 'https://schema.org'));
  const [main, crumb] = b;
  if (d === 'privacy/') {
    assert.strictEqual(main['@type'], 'WebPage'); assert.strictEqual(main.url, BASE + d);
  } else if (d === 'about/') {
    assert.strictEqual(main['@type'], 'AboutPage'); assert.strictEqual(main.mainEntity['@type'], 'Organization');
    assert.strictEqual(main.url, BASE + d); assert.strictEqual(main.mainEntity.email, MAIL);
  } else {
    assert.strictEqual(main['@type'], 'CollectionPage'); assert.strictEqual(main.mainEntity['@type'], 'ItemList');
    const l = main.mainEntity.itemListElement;
    assert.strictEqual(main.mainEntity.numberOfItems, l.length);
    l.forEach((x, i) => assert.strictEqual(x.position, i + 1));
    assert.strictEqual(main.url, BASE + d);
  }
  assert.strictEqual(crumb['@type'], 'BreadcrumbList');
  const it = crumb.itemListElement; assert.strictEqual(it[it.length - 1].item, BASE + d);
}));
c('X11 new pages links', () => NEW_PAGES.forEach((p) => {
  const h = stripComments(rd(p));
  const hrefs = [...h.matchAll(/<a\b[^>]*?\bhref="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(hrefs.length > 0);
  hrefs.forEach((x) => {
    assert.notStrictEqual(x, '#', p + ' href="#"');
    if (/^https?:/.test(x)) assert.ok(x === 'https://adssettings.google.com' || x === 'https://tools.google.com/dlpage/gaoptout' || x === 'https://policies.google.com/privacy' || x === 'https://policies.google.com/technologies/partner-sites' || x === 'https://policies.google.com/technologies/ads' || x === 'https://www.aboutads.info', p + ' external ' + x);
    else if (x.startsWith('mailto:') || x.startsWith('#')) return;
    else { assert.ok(!x.startsWith('/'), p + ' abs ' + x); assert.ok(resolves(p, x.split('#')[0]), p + ' -> ' + x); }
  });
}));
c('X12 footer links to about/tools', () => {
  const pre = (p) => (p === 'index.html' ? '' : '../');
  ALL_PAGES.forEach((p) => {
    const h = rd(p);
    const m = h.match(/<p class="foot-links">([\s\S]*?)<\/p>/); assert.ok(m, p + ' foot-links');
    const hrefs = [...m[1].matchAll(/href="([^"]*)"/g)].map((x) => x[1]);
    const wantAbout = p === 'about/index.html' ? './' : pre(p) + 'about/';
    const wantTools = p === 'tools/index.html' ? './' : pre(p) + 'tools/';
    assert.ok(hrefs.includes(wantAbout), p + ' about link ' + wantAbout);
    assert.ok(hrefs.includes(wantTools), p + ' tools link ' + wantTools);
    [wantAbout, wantTools].forEach((x) => assert.ok(resolves(p, x), p + ' resolves ' + x));
    if (PAGES.includes(p)) {
      assert.ok(m[0].startsWith('<p class="foot-links"><a href="#legal"'), p + ' starts with #legal');
      assert.ok(m[1].indexOf('href="#legal"') < m[1].indexOf('href="' + pre(p) + 'privacy/"') && m[1].indexOf('href="' + pre(p) + 'privacy/"') < m[1].indexOf('href="' + pre(p) + 'about/"'), p + ' privacy after #legal');
      assert.ok(m[1].indexOf('href="#legal"') < m[1].indexOf('gakusei.kabe.checker@gmail.com'), p + ' legal before mail');
      const fi = h.lastIndexOf('<footer'); const seg = h.slice(fi, h.indexOf(m[0], fi));
      assert.strictEqual((seg.match(/<details\b/g) || []).length, (seg.match(/<\/details>/g) || []).length, p + ' foot-links inside details');
    }
  });
});
c('X13 new pages structure', () => NEW_PAGES.forEach((p) => {
  const h = rd(p); const t = stripComments(h);
  assert.strictEqual((h.match(/<nav\b/g) || []).length, 1, p + ' nav');
  assert.strictEqual((h.match(/<h1\b/g) || []).length, 1, p + ' h1');
  const sc = [...h.matchAll(/<script\b([^>]*)>/g)]; assert.ok(sc.length > 0);
  sc.forEach((s) => assert.ok(/type="application\/ld\+json"/.test(s[1]) || /^\s*src="(\.\.\/)*(?:site-config|assets\/ui-motion)\.js"\s+defer\s*$/.test(s[1]), p + ' script ' + s[1]));
  ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'eval(', 'localStorage', 'sessionStorage', 'fetch(', 'XMLHttpRequest', 'sendBeacon', 'indexedDB']
    .forEach((w) => assert.ok(!h.includes(w), p + ' forbidden ' + w));
  assert.ok(!/outline:\s*(none|0)/.test(h), p + ' outline');
  const markup = h.replace(/<style>[\s\S]*?<\/style>/, '');   // 共通CSSには .ad-slot の定義があるため、マークアップだけを見る
  ['id="shareX"', 'id="prCards"', 'ad-slot'].forEach((w) => assert.ok(!markup.includes(w), p + ' ' + w));
  assert.ok(h.includes('<meta name="theme-color" content="#f8fafc">\n<meta name="theme-color" content="#0b1220" media="(prefers-color-scheme: dark)">'), p + ' theme-color');
  assert.ok(Buffer.byteLength(h, 'utf8') <= 102400, p + ' size');
  const ids = [...t.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.strictEqual(new Set(ids).size, ids.length, p + ' duplicate id');
  assert.ok(h.includes('<a class="skip" href="#main">') && h.includes('<main id="main">'), p + ' skip/main');
}));
c('X14 about content', () => {
  const h = rd('about/index.html');
  assert.strictEqual(attr(h, /<title>([^<]+)<\/title>/), TITLE['about/']);
  ['運営事務局', MAIL, 'PR表記', '「PR」と「広告を含みます」', 'rel=&quot;sponsored&quot;', 'nofollow', 'noopener', '年齢による出し分け', '初期値が「19〜22歳」', '広告の有無や、広告主との関係が', '報酬を受け取ることがあります', 'ステルスマーケティング', '年齢', '目安・要確認', '最終確認日', '影響することはありません', 'id="disclaimer"', 'id="privacy"', 'プライバシーポリシー']
    .forEach((w) => assert.ok(h.includes(w), 'about missing ' + w));
  ['No.1', '業界最大', '累計', '実績', '代表', '創業', '設立'].forEach((w) => assert.ok(!h.includes(w), 'about has ' + w));
});
c('X15 about table dates == page bands', () => {
  const h = rd('about/index.html');
  PAGES.forEach((p, i) => {
    const band = attr(rd(p), /(<div class="band"[\s\S]*?<\/div>)/);
    const date = attr(band, /(?:最終確認日|最終更新日) (\d{4}-\d{2}-\d{2})/);
    const href = i === 0 ? '../' : '../' + DIRS[i];
    const row = [...h.matchAll(/<tr>[\s\S]*?<\/tr>/g)].map((m) => m[0]).find((r) => r.includes('<a href="' + href + '">'));
    assert.ok(row, 'row ' + href);
    assert.strictEqual(attr(row, /(\d{4}-\d{2}-\d{2})/), date, p);
  });
});
c('X16 tools list', () => {
  const raw = rd('tools/index.html'); const h = stripComments(raw);
  (raw.match(/<!--[\s\S]*?-->/g) || []).forEach((cm) => assert.ok(!/<a\s/.test(cm), 'link inside comment'));
  const lists = [...h.matchAll(/<ul class="tl">([\s\S]*?)<\/ul>/g)].map((m) => m[1]);
  const hrefs = lists.flatMap((l) => [...l.matchAll(/<a href="([^"]*)"/g)].map((m) => m[1]));
  assert.strictEqual(new Set(hrefs).size, hrefs.length, 'dup');
  hrefs.forEach((x) => assert.ok(resolves('tools/index.html', x), x));
  TOOL_DIRS.forEach((d) => assert.ok(hrefs.includes('../' + d), 'missing tool ' + d));
  GUIDE_DIRS.forEach((d) => assert.ok(hrefs.includes('../' + d), 'missing guide ' + d));
  const main = ldBlocks(raw)[0].mainEntity.itemListElement;
  assert.strictEqual(main.length, hrefs.length);
  assert.deepStrictEqual(main.map((x) => '../' + x.url.replace(BASE, '')).sort(), hrefs.slice().sort());
});
c('X17 rel aside has no about/tools', () => PAGES.forEach((p) => {
  const aside = rd(p).match(/<aside class="rel"[\s\S]*?<\/aside>/); assert.ok(aside, p);
  [...aside[0].matchAll(/<a href="([^"]*)"/g)].forEach((m) => assert.ok(!/(^|\/)(about|tools)\/$/.test(m[1]), p + ' ' + m[1]));
}));

// ---- scholarship/（フェーズ3）。6ページの DIRS には入れない（X02・X03 が6件固定のため。7ページ化はフェーズ4）----
const SCH = 'scholarship/';
const SCH_HTML = SCH + 'index.html';
c('X20 scholarship shared css identical to root', () => assert.strictEqual(css(rd(SCH_HTML)), css(rd('index.html'))));
c('X21 scholarship canonical / og:url', () => {
  const h = rd(SCH_HTML);
  assert.strictEqual(attr(h, /<link rel="canonical" href="([^"]*)"/), BASE + SCH);
  assert.strictEqual(attr(h, /<meta property="og:url" content="([^"]*)"/), BASE + SCH);
});
c('X22 scholarship related links', () => {
  const h = rd(SCH_HTML);
  const aside = h.match(/<aside class="rel"[\s\S]*?<\/aside>/); assert.ok(aside, 'aside');
  const hrefs = [...aside[0].matchAll(/<a href="([^"]*)"/g)].map((x) => x[1]);
  assert.strictEqual(hrefs.length, 7, 'links');
  hrefs.forEach((x) => assert.ok(resolves(SCH_HTML, x), SCH + ' -> ' + x));
  assert.strictEqual((aside[0].match(/aria-current="page"/g) || []).length, 1, 'aria-current in rel');
  assert.ok(/<section class="sisters"[\s\S]*?aria-current="page"[\s\S]*?<\/section>/.test(aside[0]), 'aria-current in sisters');
  hrefs.forEach((x) => assert.ok(!/(^|\/)(about|tools)\/$/.test(x), 'about/tools in rel ' + x));
  assert.ok(h.indexOf('</main>') < h.indexOf('<aside class="rel"') && h.indexOf('<aside class="rel"') < h.indexOf('<footer'), 'rel position');
});
c('X23 scholarship footer', () => {
  const h = rd(SCH_HTML);
  const m = h.match(/<p class="foot-links">([\s\S]*?)<\/p>/); assert.ok(m, 'foot-links');
  const hrefs = [...m[1].matchAll(/href="([^"]*)"/g)].map((x) => x[1]);
  ['../about/', '../tools/'].forEach((x) => { assert.ok(hrefs.includes(x), x); assert.ok(resolves(SCH_HTML, x), 'resolves ' + x); });
  assert.ok(m[0].startsWith('<p class="foot-links"><a href="#legal"'), 'starts with #legal');
  assert.ok(m[1].indexOf('href="#legal"') < m[1].indexOf(MAIL), 'legal before mail');
  const fi = h.lastIndexOf('<footer'); const seg = h.slice(fi, h.indexOf(m[0], fi));
  assert.strictEqual((seg.match(/<details\b/g) || []).length, (seg.match(/<\/details>/g) || []).length, 'foot-links inside details');
});
c('X24 scholarship theme-color / nav', () => {
  const h = rd(SCH_HTML);
  assert.ok(h.includes('<meta name="theme-color" content="#f8fafc">\n<meta name="theme-color" content="#0b1220" media="(prefers-color-scheme: dark)">'));
  assert.strictEqual((h.match(/name="theme-color"/g) || []).length, 2);
  assert.strictEqual((h.match(/<nav\b/g) || []).length, 1);
});
c('X25 scholarship has no sitemap/robots/nojekyll', () => ['sitemap.xml', 'robots.txt', '.nojekyll'].forEach((f) => assert.ok(!fs.existsSync(path.join(root, SCH, f)), f)));
c('X26 tools links scholarship, ADD marker replaced', () => {
  const raw = rd('tools/index.html');
  assert.ok(raw.includes('href="../scholarship/"'));
  assert.ok(!/ADD:scholarship/.test(raw));
});
c('X27 living links scholarship', () => {
  const h = rd('living-cost-simulator/index.html');
  const m = h.match(/<p class="hint" id="scholarLink">([\s\S]*?)<\/p>/); assert.ok(m, 'scholarLink');
  const hrefs = [...m[1].matchAll(/href="([^"]*)"/g)].map((x) => x[1]);
  assert.ok(hrefs.includes('../scholarship/'));
  hrefs.forEach((x) => assert.ok(resolves('living-cost-simulator/index.html', x), x));
});

// ---- guides/（フェーズ2）----
const GUIDE_FILES = GUIDE_DIRS.map((d) => d + 'index.html');
const GOV = ['www.nta.go.jp', 'www.nenkin.go.jp', 'www.kyoukaikenpo.or.jp', 'www.mhlw.go.jp', 'www.fsa.go.jp', 'www.e-tax.nta.go.jp', 'www.pref.nara.jp', 'www.okayama-u.ac.jp', 'www.city.itabashi.tokyo.jp', 'www.city.setagaya.lg.jp'];
const GOV_SEASON = GOV.concat(['www.soumu.go.jp', 'www.mof.go.jp', 'www.city.edogawa.tokyo.jp', 'www.city.chiba.jp', 'www.city.nagoya.jp', 'www.city.koto.lg.jp', 'www.city.minato.tokyo.jp', 'www.tax.metro.tokyo.lg.jp', 'www.city.kagoshima.lg.jp', 'www.city.ota.tokyo.jp']);
const ESMEDIA = ['crexgroup.com', 'jsite.mhlw.go.jp', 'reashu.com', 'lifestyle.assist-all.co.jp', 'www.onecareer.jp'];
const GCFG = {
  'guides/150-wall-guide/': { tools: ['../../', '../../shift-limit/'], hosts: GOV, must: ['5日以内', '14日以内', '連続2回', '特定親族特別控除', '63万円', '136万円', '159万円', '197万円', '事業主の証明', '被扶養者'], not: ['何度でも扶養に残れる'] },
  'guides/kakemochi-tax-guide/': { tools: ['../../kakemochi/'], hosts: GOV, must: ['乙欄', '源泉徴収票', '5年間', '3週間程度', '1か月〜1か月半程度', 'マイナンバーカード', '新規発行', '令和7年（2025年）10月1日', '令和13年12月31日'], not: [] },
  'guides/es-star-method/': { tools: ['../../es-word-counter/'], hosts: GOV.concat(ESMEDIA), must: ['経験則', '保証', '推測', '整理例', '320字', '360字', '提出画面'], not: [] },
  'guides/student-nisa-start/': { tools: ['../../nisa-simulator/'], hosts: GOV, must: ['元本割れ', '保証されません', '勧誘', '697,240', '600,000', '1,800万円', '1月1日時点で18歳以上', '10月1日', '9月30日', '1人1口座'], not: ['おすすめ', 'SBI', '楽天', 'マネックス', '松井', 'auカブコム', '野村', '大和', 'ゆうちょ', '親の同意は不要', '親権者の同意は不要'] },
  'guides/nenmatsu-chosei-miss/': { tools: ['../../kakemochi/'], hosts: GOV, must: ['扶養控除等申告書', '年末調整', '還付申告', '5年間', '令和13年12月31日', '1か月以内', '源泉徴収票', '要確認', '乙欄'], not: ['必ず戻る'] },
  'guides/kokuho-150-cost/': { tools: ['../../', '../../shift-limit/'], hosts: GOV, must: ['いくらかは', '所得割', '均等割', '前年', '14日以内', '自治体の例', '150万円未満', '130万円未満', '通勤手当', '連続2回', '事業主の証明'], not: ['月額', '円くらい', '円程度', '何度でも扶養に残れる', '扶養のままの方が得'] },
  'guides/baito-nisa-monthly/': { tools: ['../../nisa-simulator/'], hosts: GOV, must: ['元本割れ', '保証されません', '勧誘', '税・手数料は含み', '仮定の例', '123,466', '187,990', '254,451', '246,932', '375,981', '508,901'], not: ['おすすめ', 'SBI', '楽天', 'マネックス', '松井', 'auカブコム', '野村', '大和', 'ゆうちょ', '元本保証'] },
  'guides/gensen-choshu-hyo/': { tools: ['../../kakemochi/', '../../'], hosts: GOV_SEASON, must: ['源泉徴収税額', '甲欄', '乙欄', '支払金額', '178万円', '74万円', '104万円', '1か月以内', '翌年1月31日', '1,300,000', '560,000', '1,310,000', '1,780,000', '1,781,000'], not: ['必ず戻る', '全員が対象', '確実に非課税', '130万円まで非課税です', '年調未済'] },
  'guides/kinro-gakusei-kojo/': { tools: ['../../', '../../kakemochi/'], hosts: GOV_SEASON, must: ['27万円', '26万円', '89万円', '163万円', '178万円', '143万円', '134万円', '扶養控除等（異動）申告書', '乙欄', '660,000', '23,000', '17,000', '43,000', '調整控除'], not: ['必ず戻る', '全員が対象', '確実に非課税', '130万円まで非課税です', '年調未済'] },
  'guides/student-juminzei/': { tools: ['../../', '../../shift-limit/'], hosts: GOV_SEASON, must: ['119万円', '110万円', '178万円', '143万円', '1級地', '均等割', '所得割', '5,000円', '令和8年度', '令和9年度', '410,000', '13,000', '560,000', '500,000'], not: ['必ず戻る', '全員が対象', '確実に非課税', '130万円まで非課税です', '年調未済'] },
  'guides/oya-kojo-daigakusei/': { tools: ['../../', '../../shift-limit/'], hosts: GOV_SEASON, must: ['特定親族特別控除', '特定扶養控除', '136万円', '159万円', '197万円', '63万円', '150万円未満', '12月31日', '19歳以上23歳未満', '63,000', '126,000', '21,000', '42,000', '1,231,000'], not: ['必ず戻る', '全員が対象', '確実に非課税', '130万円まで非課税です', '年調未済'] },
  'guides/fuyo-kojo-shinkokusho/': { tools: ['../../', '../../kakemochi/'], hosts: GOV_SEASON, must: ['扶養控除等（異動）申告書', '令和9年分', '勤労学生', '163万円', '89万円', '74万円', '760,000', '890,000', '900,000', '1か所', '簡易な申告書', '源泉控除対象親族', '専修学校', '最初の給与'], not: ['必ず戻る', '全員が対象', '確実に非課税', '130万円まで非課税です', '年調未済', '給料が多い方', '給与が多い方'] },
  'guides/gakusei-nofu-tokurei/': { tools: ['../../', '../../shift-limit/'], hosts: ['www.nenkin.go.jp', 'www.nta.go.jp'], must: ['学生納付特例', '128万円', '17,920円', '2年1か月', '10年以内', '3年度目', 'マイナポータル', '受給資格期間', '障害基礎年金', '社会保険料控除', '令和7年', '194万円', '1,283,600', '1,278,000'], not: ['必ず戻る', '全員が対象', '確実に', '親の所得で', '払わなくてよい'] },
  'guides/furusato-gakusei/': { tools: ['../../', '../../shift-limit/'], hosts: ['www.soumu.go.jp', 'www.nta.go.jp', 'laws.e-gov.go.jp', 'www.city.koto.lg.jp'], must: ['2,000円', '所得割', '所得割額の20%', '調整控除', '30,500', '6,100', '8,700円', '760,000', '330,000', '90%', '5団体以内', 'ワンストップ特例', '名義', '一時所得', '178万円', '119万円', '令和9年度'], not: ['必ず戻る', '実質無料', '全額戻る', 'お得', '翌年1月10日必着', '申請書は翌年1月10日', '9,300円'] },
  'guides/kanpu-shinkoku-sumaho/': { tools: ['../../kakemochi/', '../../'], hosts: ['www.nta.go.jp', 'www.e-tax.nta.go.jp'], must: ['還付申告', 'No.2030', '5年間', '令和9年1月1日', '令和13年12月31日', 'マイナンバーカード', '数字4桁', '英数字6〜16文字', '3回', '5回', 'マイナアプリ', '2026年8月25日', 'Chrome', 'Safari', '年末調整を受けた給与も含めて', 'マイナポータル連携', 'eLTAX', '令和7年（2025年）10月1日', '令和9年分の確定申告からは使えなくなる予定', '3週間程度', '1か月から1か月半程度', '更正の請求', '本人の氏名だけ', '源泉徴収税額', '保存データ利用'], not: ['必ず戻る', '全員が対象', '確実に', 'ID・パスワード方式を使えます', '今から取得できる', '日で振り込まれます', '令和8年分の作成コーナーは', 'コンビニで印刷', '178万円以下なら'] },
  'guides/gensen-todokanai/': { tools: ['../../kakemochi/', '../../'], hosts: ['www.nta.go.jp', 'laws.e-gov.go.jp'], must: ['所得税法第226条', '退職の日以後1か月以内', '翌年1月31日', '令和8年2月2日', '請負契約', 'No.1300', '電磁的方法', '承諾したものとみなす', '書面での交付を請求', 'いつ（交付を求めた日時）', 'どこで（交付を求めた場所）', '誰に（相手方の応対者）', 'どのような方法（面接、電話等）', 'どのようなやりとりをしたか', '再発行を求める手続ではありません', '源泉徴収票不交付の届出書', 'e-Taxソフト', '給与支払明細書', '所轄する税務署長', '行政指導', '法律上の拘束力はなく', '令和8年8月', '9時から15時', '添付または提示は不要', '内容は申告書に書く必要', '5年間', 'eLTAX'], not: ['必ず届く', '税務署で再発行できます。', '税務署が再発行', '罰金', '懲役', '拘禁刑', '2027年1月31日', '令和9年1月31日', '令和9年2月1日', '給与明細で申告できます', '源泉徴収票がなくても申告できます'] },
  'guides/furusato-onestop/': { tools: ['../../furusato-calc/', '../../kakemochi/'], hosts: ['www.soumu.go.jp', 'www.nta.go.jp', 'laws.e-gov.go.jp'], must: ['附則第7条', '5団体以内', '申請先の自治体の数', '払込取扱票', '個人番号', '第16条', '第五十五号の五様式', '確認欄', 'オンライン申請', '1月31日', '申告特例通知書', '6団体以上', '1月1日', '1月10日', '変更届出書', 'No.1155', '第二表', '住民税に関する事項', '更正の請求', '2,000円', '約2,700円', '約15,700円', '令和9年度', '寄附の勧誘ではありません'], not: ['1月10日必着', '1月10日までに申請', 'お得', '返礼品ランキング', 'ふるなび', 'さとふる', '楽天', '必ず'] },
  'guides/resort-baito-gakusei/': { tools: ['../../', '../../shift-limit/'], hosts: ['resortbaito-dive.com', 'laws.e-gov.go.jp'], must: ['株式会社ダイブ', '住み込み', '19歳〜49歳', '高校生は対象外', '18歳の方', '無料のところが多い', '月に1〜2万円程度', '求人ごとに違', '派遣', '紹介', '労働者派遣法第2条', '職業安定法第4条', '所得税法第226条', '退職の日以後1か月以内', '年収の壁', '報酬を受け取ることがあります', '広告（PR）'], not: ['必ず稼げ', '稼げる', '貯金40万', '生活費0円', 'No.1', 'No1', '高収入', '誰でも', '報酬額', '確定率', '成果条件'] },
  'guides/nencho-kinro-gakusei/': { tools: ['../../', '../../furusato-calc/'], hosts: ['www.nta.go.jp'], must: ['12月31日の現況', '89万円以下', '163万円', '74万円', '令和8年12月1日', '令和8年分', '令和9年分', '扶養控除等（異動）申告書', '勤労学生', '内容欄', '異動申告書', '補正', '年末調整を行う時までに', '改正前の内容になっている場合がある', 'Q2-1', 'Q1-3', 'Q7-1', '基礎控除申告書', '1,550,000円', '810,000円', '890,000円', '900,000円', '専修学校', '5年間', 'No.1155', 'ワンストップ特例', '第二表'], not: ['必ず戻る', '全員が対象', '確実に非課税', '130万円まで非課税です', '150万円と書いて', '裏面には150万円'] },
  'guides/kakemochi-nencho/': { tools: ['../../kakemochi/', '../../gensen-checklist/'], hosts: ['www.nta.go.jp'], must: ['1か所にしか出せません', '主たる給与', '従たる給与', '甲欄', '乙欄', '丙欄', '2か月以内', '原則として年末調整できず', '年末まで勤務', '136万円以下', '前の勤務先の源泉徴収票', '20万円を超える', '150万円以下', '還付される人', '令和8年4月1日現在', '5年間', 'No.1155', 'ワンストップ特例', 'Q1-3'], not: ['必ず戻る', '全員が対象', '給料が多い方', '給与が多い方', 'に出すべきです', '確定申告は不要です。'] },
  'guides/nencho-kekka-kakunin/': { tools: ['../../gensen-checklist/', '../../kakemochi/'], hosts: ['www.nta.go.jp'], must: ['年末調整をした受給者のみ', '給与所得控除後の金額', '所得控除の額の合計額', '基礎控除の額', '勤労学生', '○', '1,040,000円', '270,000円', '489万円以下', '27万円', '741,000円', '2,191,000円', '支払金額−740,000円', '1,780,000円', '950,000円', '令和8年度税制改正の前', 'Q1-3', 'Q7-1', 'Q3-3', '翌年1月末日', '翌年1月31日', '勤務先に連絡', '確定申告', '5年間', 'No.1900', 'No.2665', '基礎控除申告書', '社会保険料等の金額', '住民税'], not: ['必ず戻る', '全員が対象', '確実に', 'やり直してもらえます', '1月31日までならやり直せます', '確定申告は不要です。', '還付されます。'] },
  'guides/yameta-baito-nencho/': { tools: ['../../shinkoku-check/', '../../gensen-checklist/'], hosts: ['www.nta.go.jp'], must: ['原則として年末調整の対象になりません', '136万円以下', '他の勤務先から給与の支払を受ける見込み', '12月に支給されるべき給与等', '退職の時', '乙欄', '年末調整をした受給者のみ', '退職の日以後1か月以内', '489万円以下', '104万円', '95万円', '11月30日以前', '最後の給与を支払った日', 'Q1-3', 'Q7-1', '950,000円', 'No.2674', '前の勤務先の源泉徴収票', 'あん分', 'No.1910', '5年間', '令和9年1月1日', 'No.1900', '令和9年3月15日', 'No.1155', 'ワンストップ特例', '勤務先に確認'], not: ['必ず戻る', '全員が対象', '確定申告は不要です。', '還付されます。', '年末調整をしてもらえます。', '2月16日'] },
  'guides/iryohi-kojo-gakusei/': { tools: ['../../shinkoku-check/', '../../gensen-checklist/'], hosts: ['www.nta.go.jp'], must: ['No.1120', '最高200万円', '10万円', '総所得金額等が200万円未満', '5%', '保険金などで補てんされる金額', '74万1,000円以上219万1,000円未満', '収入金額−74万円', 'No.1410', '104万円', '489万円以下', 'No.1199', '178万円以下', '13,000円', '87,000円', '133,000円', 'No.1122', 'ビタミン剤', 'ガソリン代', '公共交通機関', '容ぼうを美化', 'No.1128', '未払い', '歯科ローン', '高額療養費', '引ききれない', 'あん分', '見込額', '生計を一にする', '所得税基本通達2-47', '学資金', '実際に支払った人', 'No.1129', '12,000円', '88,000円', '一定の取組', 'No.1131', '両方は受けられません', '変えることもできません', '医療費控除の明細書', '医療費通知', 'マイナポータル連携', '5年間', 'No.2030', '令和9年1月1日', '令和9年3月15日（月）', 'No.1900', 'No.1155', 'ワンストップ特例', '無効', '市区町村に相談', 'セルフメディケーション税制は計算していません'], not: ['必ず戻る', '全員が対象', '確実に', '2月16日', '住民税も安く', '入力マニュアルに従って'] }
};
const BANNED = ['落ちない', '必ず', '絶対', '確実', '間違いなく', '100%', '最強', '最安', '儲か', '損しない', '誰でも', '受かる', '合格できる', '通過できる', '業界最大'];
const SELLER = '学生バイトお役立ちツール 運営事務局';
const plain = (s) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const mainOf = (h) => attr(h, /(<main id="main">[\s\S]*?<\/main>)/);
const rsl = (page, href) => resolves(page, href.split('#')[0]);   // ハッシュを外して解決
const gh = (d) => rd(d + 'index.html');

c('G01 shared css (ds + g block) identical on guides, ds == tools', () => {
  const base = css(rd('about/index.html'));
  const g = (h) => attr(h, /(\/\*g:start v1\*\/[\s\S]*?\/\*g:end\*\/)/);
  GUIDE_DIRS.forEach((d) => { assert.strictEqual(css(gh(d)), base, d); assert.strictEqual(g(gh(d)), g(gh(GUIDE_DIRS[0])), d + ' g block'); });
});
c('G02 meta / canonical / OGP', () => GUIDE_DIRS.forEach((d) => {
  const h = gh(d);
  assert.strictEqual(attr(h, /<link rel="canonical" href="([^"]*)"/), BASE + d, d);
  assert.strictEqual(attr(h, /<meta property="og:url" content="([^"]*)"/), BASE + d, d);
  const title = attr(h, /<title>([^<]+)<\/title>/); assert.ok(title.length >= 20 && title.length <= 60, d + ' title len ' + title.length);
  const desc = attr(h, /<meta name="description" content="([^"]*)"/); assert.ok(desc.length >= 80 && desc.length <= 160, d + ' desc len ' + desc.length);
  assert.strictEqual(attr(h, /<meta property="og:title" content="([^"]*)"/), title);
  assert.strictEqual(attr(h, /<meta property="og:description" content="([^"]*)"/), desc);
  assert.strictEqual(attr(h, /<meta property="og:type" content="([^"]*)"/), 'article');
  assert.ok(attr(h, /<meta property="og:site_name" content="([^"]*)"/).length > 0);
  assert.strictEqual(attr(h, /<meta name="twitter:card" content="([^"]*)"/), 'summary_large_image');
  assert.ok(/<meta property="og:image" content="https:\/\/gakusei-tools\.com\/og\/[a-z]+\.png">/.test(h), d + ' og:image');
  assert.ok(/<html lang="ja">/.test(h) && /<meta charset="utf-8">/.test(h) && /name="viewport"/.test(h) && /name="robots" content="index,follow"/.test(h));
  assert.ok(h.includes('<meta name="theme-color" content="#f8fafc">\n<meta name="theme-color" content="#0b1220" media="(prefers-color-scheme: dark)">'), d + ' theme-color');
}));
c('G03 JSON-LD Article/Breadcrumb/FAQPage', () => GUIDE_DIRS.forEach((d) => {
  const h = gh(d); const b = ldBlocks(h); assert.strictEqual(b.length, 3, d);
  b.forEach((x) => assert.strictEqual(x['@context'], 'https://schema.org'));
  const [art, crumb, faq] = b;
  assert.strictEqual(art['@type'], 'Article');
  assert.strictEqual(art.headline, plain(attr(h, /<h1>([\s\S]*?)<\/h1>/)));
  assert.ok(art.headline.length <= 110, d + ' headline');
  assert.strictEqual(art.author.name, SELLER); assert.strictEqual(art.publisher.name, SELLER);
  assert.strictEqual(art.datePublished, GDATE(d)); assert.strictEqual(art.dateModified, GDATE(d));
  assert.strictEqual(art.mainEntityOfPage['@id'], BASE + d);
  assert.strictEqual(art.description, attr(h, /<meta name="description" content="([^"]*)"/));
  assert.strictEqual(crumb['@type'], 'BreadcrumbList');
  const it = crumb.itemListElement; assert.strictEqual(it[it.length - 1].item, BASE + d); assert.strictEqual(it[0].item, BASE);
  it.forEach((x, i) => assert.strictEqual(x.position, i + 1));
  assert.strictEqual(faq['@type'], 'FAQPage');
  const sec = attr(h, /(<section class="card" id="faq"[\s\S]*?<\/section>)/);
  const qs = [...sec.matchAll(/<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map((m) => [plain(m[1]), plain(m[2])]);
  assert.strictEqual(qs.length, 3, d + ' faq count');
  assert.strictEqual(faq.mainEntity.length, qs.length);
  qs.forEach((q, i) => { assert.strictEqual(faq.mainEntity[i].name, q[0], d + ' Q' + i); assert.strictEqual(faq.mainEntity[i].acceptedAnswer.text, q[1], d + ' A' + i); });
}));
c('G04 links resolve (relative, hash, external allowlist in #sources)', () => GUIDE_DIRS.forEach((d) => {
  const p = d + 'index.html'; const raw = rd(p); const h = stripComments(raw);
  const ids = new Set([...h.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const src = attr(h, /(<details class="acc" id="sources">[\s\S]*?<\/details>)/);
  const hrefs = [...h.matchAll(/<a\b[^>]*?\bhref="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(hrefs.length > 0);
  hrefs.forEach((x) => {
    assert.notStrictEqual(x, '#', d + ' href="#"');
    if ((AD_GUIDE_LINKS[d] || []).includes(x)) { assert.ok(attr(h, /(<section class="card" id="pr"[\s\S]*?<\/section>)/).includes('href="' + x + '"'), d + ' ad link outside #pr'); return; }
    if (/^https?:/.test(x)) {
      assert.ok(src.includes('href="' + x + '"'), d + ' external outside #sources ' + x);
      assert.ok(GCFG[d].hosts.includes(new URL(x).hostname.toLowerCase()), d + ' host ' + x);
      assert.ok(x.startsWith('https://'), d + ' https ' + x);
    } else if (x.startsWith('mailto:')) { assert.strictEqual(x, 'mailto:' + MAIL); }
    else if (x.startsWith('#')) { assert.ok(ids.has(x.slice(1)), d + ' anchor ' + x); }
    else { assert.ok(!x.startsWith('/') && !x.startsWith(BASE), d + ' abs ' + x); assert.ok(rsl(p, x), d + ' -> ' + x); }
  });
  [...h.matchAll(/<a\b[^>]*href="https?:[^>]*>/g)].forEach((m) => assert.ok(/target="_blank"/.test(m[0]) && (/rel="noopener noreferrer"/.test(m[0]) || (/px\.a8\.net/.test(m[0]) && /rel="sponsored nofollow noopener"/.test(m[0]))), d + ' ext attrs'));
  assert.ok((src.match(/<a\b/g) || []).length >= 5, d + ' sources count');
}));
c('G05 footer links + rel aside + nav', () => GUIDE_DIRS.forEach((d) => {
  const p = d + 'index.html'; const h = rd(p);
  const m = attr(h, /(<p class="foot-links">[\s\S]*?<\/p>)/);
  const hrefs = [...m.matchAll(/href="([^"]*)"/g)].map((x) => x[1]);
  ['../../tools/', '../../about/', '../../about/#disclaimer', '../../privacy/'].forEach((w) => assert.ok(hrefs.includes(w), d + ' foot ' + w));
  hrefs.filter((x) => !x.startsWith('mailto:')).forEach((x) => assert.ok(rsl(p, x), d + ' foot resolves ' + x));
  const fi = h.lastIndexOf('<footer'); assert.ok(fi > 0 && !/<details/.test(h.slice(fi)), d + ' footer has details');
  const aside = attr(h, /(<aside class="rel"[\s\S]*?<\/aside>)/);
  const ah = [...aside.matchAll(/<a href="([^"]*)"/g)].map((x) => x[1]);
  assert.deepStrictEqual(ah.slice().sort(), ['../../', '../../kakemochi/', '../../shift-limit/', '../../living-cost-simulator/', '../../es-word-counter/', '../../nisa-simulator/'].sort(), d + ' rel links');
  ah.forEach((x) => assert.ok(rsl(p, x), d + ' rel ' + x));
  assert.ok(!/aria-current/.test(aside), d + ' rel aria-current');
  assert.ok(aside.includes('id="toolsH"') && aside.includes('id="sisters"'), d + ' rel ids');
  assert.ok(h.indexOf('</main>') < h.indexOf('<aside class="rel"') && h.indexOf('<aside class="rel"') < h.indexOf('<footer'), d + ' rel position');
  assert.ok(!/<a[^>]*href="(\.\.\/)*(about|tools)\/"[^>]*>/.test(aside), d + ' rel has about/tools');
  const nav = attr(h, /(<nav\b[\s\S]*?<\/nav>)/);
  const nh = [...nav.matchAll(/href="([^"]*)"/g)].map((x) => x[1]);
  assert.deepStrictEqual(nh, ['../../', './', '#toolsH'], d + ' nav');
  assert.strictEqual((nav.match(/aria-current="page"/g) || []).length, 1, d + ' nav current');
}));
c('G06 structure', () => GUIDE_DIRS.forEach((d) => {
  const h = gh(d); const t = stripComments(h);
  assert.strictEqual((h.match(/<nav\b/g) || []).length, 1, d + ' nav');
  assert.strictEqual((h.match(/<h1\b/g) || []).length, 1, d + ' h1');
  [...h.matchAll(/<script\b([^>]*)>/g)].forEach((s) => assert.ok(/type="application\/ld\+json"/.test(s[1]) || s[1].trim() === 'src="../../site-config.js" defer', d + ' script'));
  ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'eval(', 'localStorage', 'sessionStorage', 'fetch(', 'XMLHttpRequest', 'sendBeacon', 'indexedDB'].forEach((w) => assert.ok(!h.includes(w), d + ' forbidden ' + w));
  assert.ok(!/outline:\s*(none|0)/.test(h), d + ' outline');
  const markup = h.replace(/<style>[\s\S]*?<\/style>/, '');
  ['id="shareX"', 'id="prCards"', 'id="actions"', 'ad-slot', 'class="pr-'].concat(AD_GUIDE_LINKS[d] ? [] : ['rel="sponsored']).forEach((w) => assert.ok(!markup.includes(w), d + ' ' + w));
  assert.ok(Buffer.byteLength(h, 'utf8') <= 102400, d + ' size');
  const ids = [...t.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]); assert.strictEqual(new Set(ids).size, ids.length, d + ' duplicate id');
  assert.ok(h.includes('<a class="skip" href="#main">') && h.includes('<main id="main">'), d + ' skip/main');
  ['pts', 'toc', 'faq', 'sources', 'disc', 'tc-end'].forEach((i) => assert.ok(h.includes('id="' + i + '"') || h.includes('class="' + i + '"'), d + ' missing ' + i));
  assert.ok(!/<details[^>]*\bopen\b/.test(h), d + ' details open');
  assert.ok(/<table/.test(h) && /<div class="tw">/.test(h), d + ' table in .tw');
  assert.ok((h.match(/<\/table>/g) || []).length === (h.match(/<div class="tw"><table/g) || []).length, d + ' every table wrapped by .tw');
  assert.ok(h.indexOf('class="chk"') > 0, d + ' checklist');
}));
c('G07 always-visible band / meta / disclaimer', () => GUIDE_DIRS.forEach((d) => {
  const h = gh(d);
  const band = attr(h, /(<div class="band"[\s\S]*?<\/div>)/);
  assert.ok(/目安|仮定の試算/.test(band) && new RegExp('(最終確認日|最終更新日) ' + GDATE(d)).test(band), d + ' band');
  assert.ok(h.includes('公開日 ' + GDATE(d)) && h.includes('学生バイトお役立ちツール 運営事務局'), d + ' meta');
  const src = attr(h, /(<details class="acc" id="sources">[\s\S]*?<\/details>)/); assert.ok(new RegExp('確認日 ' + GDATE(d) + '|公開前に原文').test(src) || /目安/.test(src), d + ' sources note');
  const disc = attr(h, /(<section class="card" id="disc"[\s\S]*?<\/section>)/); assert.ok(/目安|保証|助言|勧誘/.test(disc), d + ' disc');
  const before = h.slice(0, h.indexOf('<details class="acc toc"'));
  assert.ok(before.includes('class="band"') && before.includes('class="pts"'), d + ' band/pts before toc');
}));
c('G08 text length / banned words / must words', () => GUIDE_DIRS.forEach((d) => {
  const h = gh(d); const body = plain(mainOf(h));
  assert.ok(body.length >= 2500 && body.length <= 7000, d + ' main text length ' + body.length);
  const art = plain(attr(h, /(<article class="art">[\s\S]*?<\/article>)/)); assert.ok(art.length >= 2200, d + ' article length ' + art.length);
  BANNED.forEach((w) => assert.ok(!body.includes(w), d + ' banned ' + w));
  GCFG[d].must.forEach((w) => assert.ok(body.includes(w), d + ' missing ' + w));
  GCFG[d].not.forEach((w) => assert.ok(!body.includes(w) && !h.includes(w), d + ' has ' + w));
  assert.ok(!/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(h.replace(/<style>[\s\S]*?<\/style>/, '')), d + ' emoji');
}));
c('G09 tool cards (mid + end, correct links)', () => GUIDE_DIRS.forEach((d) => {
  const p = d + 'index.html'; const h = rd(p); const main = mainOf(h);
  const groups = [...main.matchAll(/<div class="tc"[\s\S]*?<\/div>/g)].map((m) => m[0]);
  assert.ok(groups.length >= 2, d + ' tc groups');
  assert.ok(main.indexOf('class="tc"') < main.indexOf('id="tc-end"'), d + ' mid before end');
  assert.ok(main.indexOf('id="tc-end"') > main.indexOf('</article>'), d + ' end after article');
  assert.ok(main.lastIndexOf('class="go"') > main.indexOf('id="tc-end"') - 1, d + ' go in end');
  GCFG[d].tools.forEach((t) => {
    assert.ok(rsl(p, t), d + ' tool ' + t);
    const n = groups.filter((g) => g.includes('href="' + t + '"')).length; assert.ok(n >= 2, d + ' tool ' + t + ' count ' + n);
  });
  groups.forEach((g) => [...g.matchAll(/class="go" href="([^"]*)"/g)].forEach((m) => assert.ok(!/^https?:|^\//.test(m[1]), d + ' go rel')));
  assert.ok(!/今すぐ|お得|無料でお試し|限定/.test(plain(main)), d + ' pushy');
}));
c('G10 nisa risk notice visible and prominent', () => {
  const h = gh('guides/student-nisa-start/'); const m = mainOf(h);
  const i = m.indexOf('class="risk"'); assert.ok(i > 0, 'risk');
  assert.ok(i < m.indexOf('id="toc"') && i < m.indexOf('id="s1"'), 'risk before toc/body');
  const r = plain(attr(m, /(<p class="risk"[\s\S]*?<\/p>)/));
  ['元本割れ', '保証されません', '勧誘', '推奨', '仮定'].forEach((w) => assert.ok(r.includes(w), 'risk ' + w));
  assert.ok(!/class="pr-|id="prCards"/.test(h));
});
c('G10b baito-nisa-monthly: 4 notices prominent, table == formula, no brand', () => {
  const h = gh('guides/baito-nisa-monthly/'); const m = mainOf(h);
  const i = m.indexOf('class="risk"'); assert.ok(i > 0 && i < m.indexOf('id="toc"'), 'risk before toc');
  const r = plain(attr(m, /(<p class="risk"[\s\S]*?<\/p>)/));
  ['元本割れの可能性', '利回りは保証されません', '勧誘', '推奨', '税・手数料は含みません', '仮定'].forEach((w) => assert.ok(r.includes(w), 'risk ' + w));
  assert.ok(/元本割れ/.test(plain(attr(h, /(<div class="band"[\s\S]*?<\/div>)/))), 'band');
  assert.ok(m.indexOf('<p class="note">') > m.indexOf('id="s2"') && m.indexOf('<p class="note">') < m.indexOf('<table'), 'note above table');
  const fv = (P, R, y) => { const n = y * 12; if (R === 0) return P * n; const i2 = Math.pow(1 + R / 100, 1 / 12) - 1; return Math.round(P * (Math.pow(1 + i2, n) - 1) / i2); };
  const tbl = plain(attr(m, /(<table[\s\S]*?<\/table>)/));
  [5000, 10000].forEach((P) => [2, 3, 4].forEach((y) => { [0, 3].forEach((R) => assert.ok(tbl.includes(fv(P, R, y).toLocaleString('en-US') + '円'), 'cell ' + P + '/' + y + '/' + R)); }));
  assert.ok(!/class="pr-|id="prCards"/.test(h));
});
c('G10c kokuho-150-cost: no concrete premium amounts', () => {
  const k = plain(mainOf(gh('guides/kokuho-150-cost/')));
  assert.ok(/いくらかは[^。]*自治体/.test(k) || /自治体で違/.test(k));
  const yenHits = [...k.matchAll(/(\d[\d,]*)(万)?円/g)].map((x) => x[0]);
  yenHits.forEach((x) => assert.ok(x === '150万円' || x === '130万円', 'unexpected yen amount ' + x));
  assert.ok(!/月[◯〇0-9]+円|[0-9]円くらい/.test(k));
});
c('G11 es: not assertive about outcome', () => {
  const h = gh('guides/es-star-method/'); const m = plain(mainOf(h));
  assert.ok(!/落ちない|通過する|必ず評価|合格を保証|内定を保証します/.test(m));
  assert.ok((m.match(/経験則/g) || []).length >= 3, 'keiken x3');
  assert.ok(/公式[のな]?基準ではなく/.test(m) || /公式な基準ではなく/.test(m), 'not official');
  assert.ok(/29卒/.test(m) ? /推測/.test(m) : true, '29 conj');
});
c('G12 kakemochi / 150: hedged facts', () => {
  const k = plain(mainOf(gh('guides/kakemochi-tax-guide/')));
  assert.ok(!/今から取得できる|ID・パスワード方式を使えます/.test(k));
  assert.ok(/新規発行[^。]*停止/.test(k), 'id/pw stopped');
  assert.ok(/還付はありません/.test(k), '0 yen no refund');
  assert.ok(!/〇日で振り込まれます|必ず還付/.test(k));
  const w = plain(mainOf(gh('guides/150-wall-guide/')));
  assert.ok(/目安/.test(w) && /加入先|保険者/.test(w), '150 hedge');
  assert.ok(!/今すぐ扶養が外れ|全員に共通の期限です|扶養のままの方が得/.test(w));
  assert.ok(/全員に共通の期限ではありません/.test(w) || /共通の期限/.test(w), '150 not universal');
});
c('G13 tools lists all guides, no stray root files in guides', () => {
  const t = stripComments(rd('tools/index.html'));
  GUIDE_DIRS.forEach((d) => { assert.ok(t.includes('href="../' + d + '"'), d + ' in tools'); assert.ok(fs.existsSync(path.join(root, d, 'index.html')), d + ' exists');
    ['sitemap.xml', 'robots.txt', '.nojekyll'].forEach((f) => assert.ok(!fs.existsSync(path.join(root, d, f)), d + f)); });
  assert.ok(/id="cat-guides"/.test(t) && !/<!-- ADD:guides/.test(rd('tools/index.html')), 'ADD:guides replaced');
  assert.ok(!/ADD:scholarship/.test(rd('tools/index.html')), 'ADD:scholarship replaced');
  assert.strictEqual(ldBlocks(rd('tools/index.html'))[0].mainEntity.numberOfItems, TOOL_DIRS.length + GUIDE_DIRS.length);
});
// G14: logic ブロック（<script id="logic">…</script>）の SHA-256 は着手前（2026-11-18 の総点検の前）から不変。about は title のみ固定。
const LOGIC0 = {
  'index.html': 'd0ef39fb19ffe3a23a8c61e95c8253982b7604c2009d38c02c10914bcd46b8aa',
  'kakemochi/index.html': '193ee57f717e9d371efb9ace4bbda661943f9509d2f3c6c31c2a38b548d9fbee',
  'shift-limit/index.html': '9bc764c896bf84b78546d7514f4764691a876e0b26cb88808627ebe115d7320c',
  'living-cost-simulator/index.html': '83725e14a8fb818e570a110281fd8cc737c0adcb5cc810c3eca0ccb1860f4cb7',
  'es-word-counter/index.html': 'a39f7041db6e642f49081c29ff96881137daecb1af92e786ad623e1f51f4405c',
  'nisa-simulator/index.html': 'faa451ee994c6889d214909d6bfd0bf10a462b7c1fac04781649dbe738981ebe',
  'scholarship/index.html': 'a0bcd651b310875ed56fc074dff2bbacb61bd40b8ca7b80e872f903980efe1fb'
};
c('G14 7 tool pages: logic block SHA-256 frozen; about title fixed', () => {
  assert.strictEqual(attr(rd('about/index.html'), /<title>([^<]+)<\/title>/), TITLE['about/']);
  Object.keys(LOGIC0).forEach((k) => {
    const m = rd(k).match(/<script id="logic">[\s\S]*?<\/script>/); assert.ok(m, k + ' logic');
    assert.strictEqual(require('crypto').createHash('sha256').update(m[0]).digest('hex'), LOGIC0[k], k + ' logic changed');
  });
});

// ---- 季節ガイド4本（2026-11-22 追加）。T1〜T11 ----
const SEASON_OG = { 'guides/gensen-choshu-hyo/': 'kakemochi', 'guides/kinro-gakusei-kojo/': 'kabe', 'guides/student-juminzei/': 'kabe', 'guides/oya-kojo-daigakusei/': 'kabe' };
const SECONDARY = ['moneyforward', 'yayoi', 'mmea.biz', 'limo.media', 'freee', 'zeimo', 'keiri-tools'];
const sid = (d) => d.replace(/^guides\//, '').replace(/\/$/, '');
const sentences = (h) => { const m = mainOf(h); const out = [];
  [...m.matchAll(/<(p|li)\b[^>]*>([\s\S]*?)<\/\1>/g)].forEach((x) => plain(x[2]).split('。').forEach((s) => out.push(s))); return out; };
c('T1 ds identical to about, canonical/og:url/sitemap, lastmod, sitemap 29, tools 4 links + ItemList 26', () => {
  const base = css(rd('about/index.html'));
  const sm = rd('sitemap.xml'); const locs = [...sm.matchAll(/<loc>([^<]*)<\/loc>/g)].map((x) => x[1]);
  assert.strictEqual(locs.length, 36); assert.strictEqual(new Set(locs).size, 36);
  const tools = stripComments(rd('tools/index.html'));
  SEASON.forEach((d) => {
    const h = gh(d);
    assert.strictEqual(css(h), base, d + ' ds');
    assert.strictEqual(attr(h, /<link rel="canonical" href="([^"]*)"/), BASE + d);
    assert.strictEqual(attr(h, /<meta property="og:url" content="([^"]*)"/), BASE + d);
    assert.ok(locs.includes(BASE + d), d + ' in sitemap');
    const blk = sm.match(new RegExp('<loc>' + (BASE + d).replace(/[.\/]/g, '\\$&') + '</loc>\\s*<lastmod>([^<]*)</lastmod>')); assert.ok(blk, d + ' lastmod'); assert.strictEqual(blk[1], '2026-11-22');
    assert.ok(tools.includes('href="../' + d + '"'), d + ' in tools');
  });
  assert.strictEqual(ldBlocks(rd('tools/index.html'))[0].mainEntity.numberOfItems, 33);
});
c('T2 og:image png exists and matches the plan', () => SEASON.forEach((d) => {
  const h = gh(d); const og = attr(h, /<meta property="og:image" content="([^"]*)"/);
  assert.strictEqual(og, BASE + 'og/' + SEASON_OG[d] + '.png', d); assert.ok(fs.existsSync(path.join(root, 'og', SEASON_OG[d] + '.png')), d + ' png');
  assert.strictEqual(attr(h, /<meta name="twitter:image" content="([^"]*)"/), og);
  assert.strictEqual(attr(h, /<meta property="og:image:width" content="([^"]*)"/), '1200'); assert.strictEqual(attr(h, /<meta property="og:image:height" content="([^"]*)"/), '630');
}));
c('T3 sources: >=5 external, allowlist, no secondary media, no external links outside #sources, hint date', () => SEASON.forEach((d) => {
  const h = stripComments(gh(d)); const src = attr(h, /(<details class="acc" id="sources">[\s\S]*?<\/details>)/);
  const ext = [...src.matchAll(/<a\b[^>]*href="(https?:[^"]*)"/g)].map((m) => m[1]);
  assert.ok(ext.length >= 5, d + ' ext ' + ext.length);
  ext.forEach((x) => { assert.ok(GCFG[d].hosts.includes(new URL(x).hostname), d + ' host ' + x); SECONDARY.forEach((s) => assert.ok(!x.includes(s), d + ' secondary ' + x)); });
  const rest = h.replace(src, ''); assert.ok(!/<a\s[^>]*href="https?:/.test(rest), d + ' external outside sources');
  assert.ok(/<p class="hint">最終確認日 2026-11-22/.test(src), d + ' hint');
  assert.ok(!/<details[^>]*\bopen\b/.test(src));
}));
c('T4 old values only next to an old/period marker (p/li sentences)', () => SEASON.forEach((d) => {
  const KEYS = ['65万円', '58万円', '48万円', '95万円', '130万円まで'];
  sentences(gh(d)).forEach((s) => KEYS.forEach((k) => { if (s.includes(k)) assert.ok(/旧|令和7年|令和6年|令和8年度/.test(s), d + ' [' + k + '] ' + s); }));
}));
c('T5 forbidden phrases absent', () => SEASON.forEach((d) => {
  const body = plain(mainOf(gh(d)));
  ['年調未済', '1月31日は日曜', '令和9年1月31日', '2月16日', '1月12日', '1月20日', '115.5万円', '112万円', '令和11年度'].forEach((w) => assert.ok(!body.includes(w), d + ' has ' + w));
  if (d === 'guides/oya-kojo-daigakusei/') assert.ok(!body.includes('33万円') && !body.includes('45万円'), d + ' resident-tax amounts');
  if (d === 'guides/kinro-gakusei-kojo/') { const s = sentences(gh(d)).filter((x) => x.includes('簡易な申告書')); assert.ok(s.length >= 1 && s.every((x) => x.includes('使えない')), d + ' simple form'); }
}));
c('T6 no ad / affiliate markup, band has PR notice', () => SEASON.forEach((d) => {
  const h = gh(d); const markup = h.replace(/<style>[\s\S]*?<\/style>/, '');
  ['links-config.js', 'px.a8.net', 'a8mat', '0.gif', 'rel="sponsored', 'class="pr-', 'prCards', 'ad-slot'].forEach((w) => assert.ok(!markup.includes(w), d + ' has ' + w));
  assert.ok(attr(h, /(<div class="band"[\s\S]*?<\/div>)/).includes('プロモーション（PR）'), d + ' band PR');
  if (d.includes('gensen') || d.includes('kinro')) assert.ok(/結果によってPR（広告）が表示されることがあります/.test(markup), d + ' go-d PR');
}));
c('T7 calculations: income = X - 740,000 and the worked numbers are in the text', () => {
  const inc = (x) => x - 740000; const fmt = (n) => n.toLocaleString('en-US');
  const body = (d) => plain(mainOf(gh(d)));
  let b = body('guides/gensen-choshu-hyo/');
  assert.strictEqual(inc(1300000), 560000); assert.strictEqual(1040000 + 270000, 1310000); assert.ok(inc(1300000) < 1310000);
  assert.strictEqual(inc(1780000), 1040000); assert.strictEqual(Math.max(0, inc(1780000) - 1040000), 0); assert.strictEqual(inc(1781000) - 1040000, 1000);
  [1300000, 560000, 1310000, 1780000, 1781000, 1040000, 1041000].forEach((n) => assert.ok(b.includes(fmt(n)), 'gensen ' + n));
  b = body('guides/kinro-gakusei-kojo/');
  const wari = (x, k) => Math.max(0, inc(x) - 430000 - (k ? 260000 : 0)) * 0.1;
  assert.strictEqual(inc(1400000), 660000); assert.strictEqual(wari(1400000, 0), 23000); assert.strictEqual(wari(1400000, 1), 0);
  assert.strictEqual(inc(1600000), 860000); assert.strictEqual(wari(1600000, 0), 43000); assert.strictEqual(wari(1600000, 1), 17000); assert.strictEqual(wari(1600000, 0) - wari(1600000, 1), 26000);
  assert.ok(inc(1640000) > 890000 && inc(1630000) === 890000);
  assert.strictEqual(74 + 43 + 26, 143); assert.strictEqual(65 + 43 + 26, 134);
  [660000, 23000, 43000, 17000, 860000, 900000, 26000].forEach((n) => assert.ok(b.includes(fmt(n)), 'kinro ' + n));
  b = body('guides/student-juminzei/');
  assert.strictEqual(inc(1150000), 410000); assert.ok(inc(1150000) <= 450000); assert.strictEqual(45 + 74, 119); assert.strictEqual(45 + 65, 110);
  assert.strictEqual(inc(1300000), 560000); assert.strictEqual((560000 - 430000) * 0.1, 13000); assert.strictEqual(13000 + 5000, 18000); assert.strictEqual(Math.max(0, 560000 - 430000 - 260000), 0);
  assert.strictEqual(1150000 - 650000, 500000); assert.ok(500000 > 450000);
  [410000, 560000, 13000, 18000, 500000, 1150000].forEach((n) => assert.ok(b.includes(fmt(n)), 'juminzei ' + n));
  b = body('guides/oya-kojo-daigakusei/');
  const EXP = [['62万円以下', '特定扶養63万円', '136万円以下'], ['62万円超85万円以下', '63万円', '136万円超159万円以下'], ['85万円超90万円以下', '61万円', '159万円超164万円以下'], ['90万円超95万円以下', '51万円', '164万円超169万円以下'], ['95万円超100万円以下', '41万円', '169万円超174万円以下'], ['100万円超105万円以下', '31万円', '174万円超179万円以下'], ['105万円超110万円以下', '21万円', '179万円超184万円以下'], ['110万円超115万円以下', '11万円', '184万円超189万円以下'], ['115万円超120万円以下', '6万円', '189万円超194万円以下'], ['120万円超123万円以下', '3万円', '194万円超197万円以下'], ['123万円超', '0円', '197万円超']];
  const sec = attr(gh('guides/oya-kojo-daigakusei/'), /(<section class="card" id="s2"[\s\S]*?<\/section>)/);
  const rows = [...sec.matchAll(/<tr><td>([^<]*)<\/td><td>([^<]*)<\/td><td>([^<]*)<\/td><\/tr>/g)].map((m) => [m[1], m[2], m[3]]);
  assert.strictEqual(rows.length, 11); assert.deepStrictEqual(rows, EXP);
  // 給与換算列は 合計所得上限 + 74万円
  const hi = [62, 85, 90, 95, 100, 105, 110, 115, 120, 123]; hi.forEach((v, i) => assert.ok(EXP[i][2].endsWith((v + 74) + '万円以下'), 'oya conv ' + v));
  const ctl = (i2) => (i2 <= 850000 ? 630000 : i2 <= 900000 ? 610000 : i2 <= 950000 ? 510000 : i2 <= 1000000 ? 410000 : i2 <= 1050000 ? 310000 : i2 <= 1100000 ? 210000 : i2 <= 1150000 ? 110000 : i2 <= 1200000 ? 60000 : i2 <= 1230000 ? 30000 : 0);
  assert.strictEqual(ctl(inc(1360000)), 630000); assert.strictEqual(ctl(inc(1500000)), 630000); assert.strictEqual(ctl(inc(1800000)), 210000); assert.strictEqual(ctl(inc(1970000)), 30000); assert.strictEqual(ctl(inc(1971000)), 0);
  assert.strictEqual(630000 * 0.1, 63000); assert.strictEqual(630000 * 0.2, 126000); assert.strictEqual(63000 - 21000, 42000);
  [63000, 126000, 21000, 42000, 1231000, 1230000, 620000, 760000, 1060000].forEach((n) => assert.ok(b.includes(fmt(n)), 'oya ' + n));
});
c('T8 text length', () => SEASON.forEach((d) => {
  const h = gh(d); const m = plain(mainOf(h)).length; assert.ok(m >= 3000 && m <= 5000, d + ' main ' + m);
  assert.ok(plain(attr(h, /(<article class="art">[\s\S]*?<\/article>)/)).length >= 2200, d + ' article');
}));
c('T9 banned words, hedging counts', () => SEASON.forEach((d) => {
  const body = plain(mainOf(gh(d)));
  ['必ず', '絶対', '確実'].forEach((x) => assert.ok(!body.includes(x), d + ' ' + x));
  assert.ok((body.match(/目安/g) || []).length >= 4, d + ' 目安');
  if (!d.includes('gensen')) assert.ok((body.match(/自治体/g) || []).length >= 2, d + ' 自治体');
  GCFG[d].not.forEach((w) => assert.ok(!body.includes(w), d + ' not ' + w));
}));
c('T10 cross links: 3-6 internal article links, >=1 to a new article, existing guides link to new', () => {
  SEASON.forEach((d) => {
    const m = mainOf(gh(d));
    const hs = [...new Set([...m.matchAll(/<a\b[^>]*?\bhref="(\.\.\/[a-z0-9-]+\/)"/g)].map((x) => x[1]))].filter((x) => x !== '../' + sid(FUYO) + '/' && x !== '../' + sid(NOFU) + '/' && x !== '../' + sid(FURU) + '/' && x !== '../' + sid(SUMA) + '/' && x !== '../' + sid(GENS) + '/' && x !== '../' + sid(KNEN) + '/' && x !== '../' + sid(KKAK) + '/');   // 2026-11-23 の FUYO、2026-11-24 の NOFU・FURU、2026-11-25 の SUMA、2026-11-26 の GENS、2026-11-30 の KNEN、2026-12-01 の KKAK への1文リンクは公開時の本数に数えない
    assert.ok(hs.length >= 3 && hs.length <= 6, d + ' internal links ' + hs.length);
    hs.forEach((x) => assert.ok(rsl(d + 'index.html', x), d + ' -> ' + x));
    assert.ok(hs.filter((x) => SEASON.some((s) => '../' + sid(s) + '/' === x) && x !== '../' + sid(d) + '/').length >= 1, d + ' links to a new article');
    [...m.matchAll(/<a\b[^>]*?\bhref="\.\.\/[a-z0-9-]+\/"[^>]*>([^<]*)<\/a>/g)].forEach((x) => assert.ok(!/\d/.test(x[1]), d + ' link text has digits ' + x[1]));
  });
  const MAP = { 'guides/nenmatsu-chosei-miss/': ['../kinro-gakusei-kojo/', '../gensen-choshu-hyo/'], 'guides/150-wall-guide/': ['../oya-kojo-daigakusei/'], 'guides/kakemochi-tax-guide/': ['../gensen-choshu-hyo/'], 'guides/kokuho-150-cost/': ['../student-juminzei/'] };
  Object.keys(MAP).forEach((d) => { const m = mainOf(gh(d)); MAP[d].forEach((x) => { assert.ok(m.includes('href="' + x + '"'), d + ' -> ' + x); assert.ok(rsl(d + 'index.html', x)); }); });
});
c('T11 FAQ is 3 Q&A and equals JSON-LD', () => SEASON.forEach((d) => {
  const h = gh(d); const faq = ldBlocks(h)[2]; const sec = attr(h, /(<section class="card" id="faq"[\s\S]*?<\/section>)/);
  const qs = [...sec.matchAll(/<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map((m) => [plain(m[1]), plain(m[2])]);
  assert.strictEqual(qs.length, 3); assert.strictEqual(faq.mainEntity.length, 3);
  qs.forEach((q, i) => { assert.strictEqual(faq.mainEntity[i].name, q[0]); assert.strictEqual(faq.mainEntity[i].acceptedAnswer.text, q[1]); assert.ok(!/&[a-z]+;|<wbr>/.test(faq.mainEntity[i].name + faq.mainEntity[i].acceptedAnswer.text)); });
}));

// ---- 扶養控除等申告書の書き方（2026-11-23 追加）。F1〜F11（季節4本の T1〜T11 相当）----
c('F1 ds identical to about, canonical/og:url/sitemap lastmod 2026-11-23, sitemap 29, tools link + ItemList 26 + count text', () => {
  const h = gh(FUYO); assert.strictEqual(css(h), css(rd('about/index.html')));
  assert.strictEqual(attr(h, /<link rel="canonical" href="([^"]*)"/), BASE + FUYO);
  assert.strictEqual(attr(h, /<meta property="og:url" content="([^"]*)"/), BASE + FUYO);
  const sm = rd('sitemap.xml'); const locs = [...sm.matchAll(/<loc>([^<]*)<\/loc>/g)].map((x) => x[1]);
  assert.strictEqual(locs.length, 36); assert.strictEqual(new Set(locs).size, 36); assert.strictEqual(locs[locs.length - 13], BASE + FUYO);
  const lm = (d) => { const b = sm.match(new RegExp('<loc>' + (BASE + d).replace(/[.\/]/g, '\\$&') + '</loc>\\s*<lastmod>([^<]*)</lastmod>')); assert.ok(b, d + ' lastmod'); return b[1]; };
  assert.strictEqual(lm(FUYO), '2026-11-23');
  SEASON.forEach((d) => assert.strictEqual(lm(d), '2026-11-22', d + ' lastmod unchanged'));
  const t = stripComments(rd('tools/index.html')); assert.ok(t.includes('href="../' + FUYO + '"'));
  const ld = ldBlocks(rd('tools/index.html'))[0].mainEntity; assert.strictEqual(ld.numberOfItems, 33); assert.strictEqual(ld.itemListElement.length, 33);
  assert.strictEqual(ld.itemListElement[18].url, BASE + FUYO); assert.strictEqual(ld.itemListElement[18].position, 19);
  assert.ok(t.includes('全' + GUIDE_DIRS.length + '本') && t.includes('解説記事' + GUIDE_DIRS.length + '本'), 'guide count text');
  const art = ldBlocks(h)[0]; assert.strictEqual(art.datePublished, '2026-11-23'); assert.strictEqual(art.dateModified, '2026-11-23');
  assert.ok(h.includes('<span class="nw">公開日 2026-11-23</span> ／ <span class="nw">最終確認日 2026-11-23</span>'), 'meta line');
});
c('F2 og:image kabe.png exists, alt', () => {
  const h = gh(FUYO); const og = attr(h, /<meta property="og:image" content="([^"]*)"/);
  assert.strictEqual(og, BASE + 'og/kabe.png'); assert.ok(fs.existsSync(path.join(root, 'og', 'kabe.png')));
  assert.strictEqual(attr(h, /<meta name="twitter:image" content="([^"]*)"/), og);
  assert.strictEqual(attr(h, /<meta property="og:image:alt" content="([^"]*)"/), '扶養控除等申告書の書き方の解説のイメージ画像');
});
c('F3 sources: >=5, NTA only, no external outside #sources, hint date', () => {
  const h = stripComments(gh(FUYO)); const src = attr(h, /(<details class="acc" id="sources">[\s\S]*?<\/details>)/);
  const ext = [...src.matchAll(/<a\b[^>]*href="(https?:[^"]*)"/g)].map((m) => m[1]);
  assert.ok(ext.length >= 5, 'ext ' + ext.length);
  ext.forEach((x) => { assert.strictEqual(new URL(x).hostname, 'www.nta.go.jp', x); SECONDARY.forEach((s2) => assert.ok(!x.includes(s2))); });
  ['1648_01.htm', '2027bun_01.pdf', '2027bun_01-1.pdf', 'nencho2026/pdf/309.pdf', '2027bun_02-2.pdf', '1175.htm', '1410.htm'].forEach((u) => assert.ok(ext.some((x) => x.endsWith(u)), 'source ' + u));
  assert.ok(!/<a\s[^>]*href="https?:/.test(h.replace(src, '')), 'external outside sources');
  assert.ok(src.includes('<p class="hint">最終確認日 2026-11-23。国税庁が公開している令和9年分の用紙と記載例をもとにしています。'), 'hint');
  assert.ok(!/<details[^>]*\bopen\b/.test(src));
});
c('F4 old values only next to an old/period marker', () => {
  const KEYS = ['65万円', '58万円', '48万円', '95万円', '130万円まで'];
  sentences(gh(FUYO)).forEach((s2) => KEYS.forEach((k) => { if (s2.includes(k)) assert.ok(/旧|令和7年|令和6年|令和8年度/.test(s2), '[' + k + '] ' + s2); }));
});
c('F5 forbidden / unconfirmed phrases absent, simple-form sentence says it cannot be used', () => {
  const body = plain(mainOf(gh(FUYO)));
  ['年調未済', '1月31日は日曜', '令和9年1月31日', '2月16日', '1月12日', '1月20日', '115.5万円', '112万円', '令和11年度',
    '「父」', '「母」', '「子」', '給料が多い方', '給与が多い方', '通勤手当', '交通費', '兼用', '1枚にまとめ', 'クラウド', '年調ソフト', '住民票の住所を書'].forEach((w) => assert.ok(!body.includes(w), 'has ' + w));
  const s2 = sentences(gh(FUYO)).filter((x) => x.includes('簡易な申告書'));
  assert.ok(s2.some((x) => x.includes('使えない')), 'simple form: 使えない');
  assert.ok(/勤務先の指示の下/.test(body), 'simple form: 勤務先の指示の下');
});
c('F6 no ad / affiliate markup, band text + PR, go-d PR', () => {
  const h = gh(FUYO); const markup = h.replace(/<style>[\s\S]*?<\/style>/, '');
  ['links-config.js', 'px.a8.net', 'a8mat', '0.gif', 'rel="sponsored', 'class="pr-', 'prCards', 'ad-slot'].forEach((w) => assert.ok(!markup.includes(w), 'has ' + w));
  const band = attr(h, /(<div class="band"[\s\S]*?<\/div>)/);
  assert.ok(band.includes('目安です。対象：令和9年分（2027年）の扶養控除等申告書／最終確認日 2026-11-23<br>※当サイトのツールにはプロモーション（PR）を含みます') && band.includes('href="../../about/#disclaimer"'), 'band');
  const kk = [...mainOf(h).matchAll(/<a class="go" href="\.\.\/\.\.\/kakemochi\/">[\s\S]*?<\/a>/g)].map((m) => m[0]);
  assert.strictEqual(kk.length, 2); kk.forEach((g) => assert.ok(g.includes('結果によってPR（広告）が表示されることがあります'), 'go-d PR'));
});
c('F7 calculations: income = X - 740,000 and the table equals it', () => {
  const inc = (x) => x - 740000; const fmt = (n) => n.toLocaleString('en-US');
  const sec = attr(gh(FUYO), /(<section class="card" id="s4"[\s\S]*?<\/section>)/);
  const rows = [...sec.matchAll(/<tr><td>([^<]*)<\/td><td>([^<]*)<\/td><td>([^<]*)<\/td><\/tr>/g)].map((m) => [m[1], m[2], m[3]]);
  const EXP = [[1200000, '当たる'], [1500000, '当たる'], [1630000, '当たる（上限）'], [1640000, '当たらない']];
  assert.strictEqual(rows.length, EXP.length);
  EXP.forEach(([x, k], i) => { assert.deepStrictEqual(rows[i], [fmt(x) + '円', fmt(inc(x)) + '円', k]); assert.strictEqual(inc(x) <= 890000, k !== '当たらない'); });
  assert.strictEqual(inc(1630000), 890000); assert.strictEqual(89 + 74, 163);
  assert.ok(sec.includes('「〇〇大学　令和7年4月入学　給与所得　' + fmt(inc(1500000)) + '円」'), 'example');   // 全角空白は plain() で潰れるので生の HTML で見る
});
c('F8 text length', () => {
  const h = gh(FUYO); const m = plain(mainOf(h)).length; assert.ok(m >= 3000 && m <= 5000, 'main ' + m);
  assert.ok(plain(attr(h, /(<article class="art">[\s\S]*?<\/article>)/)).length >= 2200, 'article');
});
c('F9 banned words, hedging count', () => {
  const body = plain(mainOf(gh(FUYO)));
  BANNED.forEach((x) => assert.ok(!body.includes(x), x));
  assert.ok((body.match(/目安/g) || []).length >= 4, '目安');
  GCFG[FUYO].not.forEach((w) => assert.ok(!body.includes(w), 'not ' + w));
});
c('F10 cross links: 3-6 internal article links incl. the planned 5, existing guides link to it', () => {
  const m = mainOf(gh(FUYO));
  const hs = [...new Set([...m.matchAll(/<a\b[^>]*?\bhref="(\.\.\/[a-z0-9-]+\/)"/g)].map((x) => x[1]))];
  assert.ok(hs.length >= 3 && hs.length <= 6, 'internal links ' + hs.length);
  ['kinro-gakusei-kojo', 'oya-kojo-daigakusei', 'kakemochi-tax-guide', 'nenmatsu-chosei-miss', 'gensen-choshu-hyo'].forEach((x) => assert.ok(hs.includes('../' + x + '/'), 'missing ' + x));
  hs.forEach((x) => assert.ok(rsl(FUYO + 'index.html', x), '-> ' + x));
  [...m.matchAll(/<a\b[^>]*?\bhref="\.\.\/[a-z0-9-]+\/"[^>]*>([^<]*)<\/a>/g)].forEach((x) => assert.ok(!/\d/.test(x[1]), 'link text has digits ' + x[1]));
  ['guides/kinro-gakusei-kojo/', 'guides/nenmatsu-chosei-miss/', 'guides/kakemochi-tax-guide/'].forEach((d) => {
    const mm = mainOf(gh(d)); assert.strictEqual((mm.match(/href="\.\.\/fuyo-kojo-shinkokusho\/"/g) || []).length, 1, d + ' -> fuyo');
    assert.ok(mm.includes('<a href="../fuyo-kojo-shinkokusho/">扶養控除等申告書の書き方</a>'), d + ' link text');
  });
});
c('F11 FAQ is 3 Q&A, equals JSON-LD and the plan', () => {
  const h = gh(FUYO); const faq = ldBlocks(h)[2]; const sec = attr(h, /(<section class="card" id="faq"[\s\S]*?<\/section>)/);
  const qs = [...sec.matchAll(/<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map((m) => [plain(m[1]), plain(m[2])]);
  assert.strictEqual(qs.length, 3); assert.strictEqual(faq.mainEntity.length, 3);
  qs.forEach((q, i) => { assert.strictEqual(faq.mainEntity[i].name, q[0]); assert.strictEqual(faq.mainEntity[i].acceptedAnswer.text, q[1]); assert.ok(!/&[a-z]+;|<wbr>/.test(q[0] + q[1])); });
  assert.deepStrictEqual(qs.map((q) => q[0]), ['親の扶養に入っています。親の名前やマイナンバーを書く必要はありますか？', '年の途中で、給与収入が163万円を超えそうになったらどうしますか？', '扶養控除等申告書を出し忘れたら、どうなりますか？']);
});

// ---- 学生納付特例（2026-11-24 追加）。N1〜N10（F1〜F11 相当）----
c('N1 ds identical to about, canonical/og:url, sitemap lastmod 2026-11-24 (last), tools link + ItemList 20 + count text, dates', () => {
  const h = gh(NOFU); assert.strictEqual(css(h), css(rd('about/index.html')));
  assert.strictEqual(attr(h, /<link rel="canonical" href="([^"]*)"/), BASE + NOFU);
  assert.strictEqual(attr(h, /<meta property="og:url" content="([^"]*)"/), BASE + NOFU);
  const sm = rd('sitemap.xml'); const locs = [...sm.matchAll(/<loc>([^<]*)<\/loc>/g)].map((x) => x[1]);
  assert.strictEqual(locs[locs.length - 12], BASE + NOFU);
  const b = sm.match(new RegExp('<loc>' + (BASE + NOFU).replace(/[.\/]/g, '\\$&') + '</loc>\\s*<lastmod>([^<]*)</lastmod>')); assert.ok(b); assert.strictEqual(b[1], '2026-11-24');
  const t = stripComments(rd('tools/index.html')); assert.ok(t.includes('href="../' + NOFU + '"'));
  const ld = ldBlocks(rd('tools/index.html'))[0].mainEntity; assert.strictEqual(ld.itemListElement[19].url, BASE + NOFU); assert.strictEqual(ld.itemListElement[19].position, 20);
  assert.ok(t.includes('全' + GUIDE_DIRS.length + '本') && t.includes('解説記事' + GUIDE_DIRS.length + '本'), 'guide count text');
  const art = ldBlocks(h)[0]; assert.strictEqual(art.datePublished, '2026-11-24'); assert.strictEqual(art.dateModified, '2026-11-24');
  assert.ok(h.includes('<span class="nw">公開日 2026-11-24</span> ／ <span class="nw">最終確認日 2026-11-24</span>'), 'meta line');
  assert.ok(h.includes('最終更新日: <span class="nw">2026-11-24</span>'), 'footer date');
});
c('N2 og:image kabe.png, alt, nav label', () => {
  const h = gh(NOFU); assert.strictEqual(attr(h, /<meta property="og:image" content="([^"]*)"/), BASE + 'og/kabe.png');
  assert.strictEqual(attr(h, /<meta property="og:image:alt" content="([^"]*)"/), '国民年金の学生納付特例の解説のイメージ画像');
  assert.ok(h.includes('<a href="./" aria-current="page">学生納付特例</a>'));
  assert.ok(h.includes('<body data-cat="tax">'));
});
c('N3 sources: nenkin/nta only, planned URLs, hint', () => {
  const h = stripComments(gh(NOFU)); const src = attr(h, /(<details class="acc" id="sources">[\s\S]*?<\/details>)/);
  const ext = [...src.matchAll(/<a\b[^>]*href="(https?:[^"]*)"/g)].map((m) => m[1]);
  assert.ok(ext.length >= 7, 'ext ' + ext.length);
  ext.forEach((x) => assert.ok(['www.nenkin.go.jp', 'www.nta.go.jp'].includes(new URL(x).hostname), x));
  ['menjo/20150514.html', 'menjo/20150402-01.html', 'menjoyuyo/gakusei.html', 'gakutokutaisyouko.html', 'hatachi-tetsuduki.html', 'hokenryo/hokenryo.html', 'hokenryo/zenno.html', 'menjo/20150331.html', '20250527-03.html', 'shotoku/1130.htm', 'shotoku/1410.htm'].forEach((u) => assert.ok(ext.some((x) => x.endsWith(u)), 'source ' + u));
  assert.ok(src.includes('<p class="hint">最終確認日 2026-11-24。日本年金機構・国税庁の案内をもとにしています。'), 'hint');
});
c('N4 band text + PR, go-d PR on both tool cards, no ad markup', () => {
  const h = gh(NOFU); const markup = h.replace(/<style>[\s\S]*?<\/style>/, '');
  ['links-config.js', 'px.a8.net', 'a8mat', 'rel="sponsored', 'class="pr-', 'prCards', 'ad-slot'].forEach((w) => assert.ok(!markup.includes(w), 'has ' + w));
  const band = attr(h, /(<div class="band"[\s\S]*?<\/div>)/);
  assert.ok(band.includes('目安です。対象：国民年金保険料 令和8年度（2026年4月〜2027年3月）／最終確認日 2026-11-24<br>※当サイトのツールにはプロモーション（PR）を含みます') && band.includes('href="../../about/#disclaimer"'), 'band');
  const go = [...mainOf(h).matchAll(/<a class="go" href="[^"]*">[\s\S]*?<\/a>/g)].map((m) => m[0]);
  assert.strictEqual(go.length, 4); go.forEach((g) => assert.ok(g.includes('結果によってPR（広告）が表示されることがあります'), 'go-d PR'));
});
c('N5 income table: R7 salary deduction (別表第五 4,000-yen steps) vs 1,280,000', () => {
  const inc = (x) => { if (x <= 1900000) return x - 650000; const b = Math.floor(x / 4000) * 4000; return b * 0.7 - 80000; };
  const fmt = (n) => n.toLocaleString('en-US');
  const sec = attr(gh(NOFU), /(<section class="card" id="s2"[\s\S]*?<\/section>)/);
  const rows = [...sec.matchAll(/<tr><td>([^<]*)<\/td><td>([^<]*)<\/td><td>([^<]*)<\/td><\/tr>/g)].map((m) => [m[1], m[2], m[3]]);
  const X = [1500000, 1900000, 1940000, 1950000]; assert.strictEqual(rows.length, X.length);
  X.forEach((x, i) => { const v = Math.round(inc(x)); assert.deepStrictEqual(rows[i], [fmt(x) + '円', fmt(v) + '円', v <= 1280000 ? '以下' : '超える']); });
  assert.strictEqual(Math.round(inc(1943999)), 1278000); assert.ok(Math.round(inc(1944000)) > 1280000);   // 境目は194万円前後
});
c('N6 text length, banned words, hedging', () => {
  const h = gh(NOFU); const body = plain(mainOf(h)); assert.ok(body.length >= 3000 && body.length <= 5000, 'main ' + body.length);
  assert.ok(plain(attr(h, /(<article class="art">[\s\S]*?<\/article>)/)).length >= 2200, 'article');
  BANNED.forEach((x) => assert.ok(!body.includes(x), x));
  assert.ok((body.match(/目安/g) || []).length >= 4, '目安');
});
c('N7 unconfirmed points are not written', () => {
  const body = plain(mainOf(gh(NOFU)));
  ['202万円', '令和9年度分は128万円', '令和8年中の所得で審査', 'はがきを返すだけ', '返送期限', '科目履修生は対象外', '通信制は対象外', '時効', '2年を過ぎると納付できない', '親が追納', '厚生労働省', 'デジタル庁'].forEach((w) => assert.ok(!body.includes(w), 'has ' + w));
  assert.ok(body.includes('令和9年度分（2027年4月〜）の基準') && body.includes('この記事では扱いません'), 'R9 not covered');
  const s5 = attr(gh(NOFU), /(<section class="card" id="s5"[\s\S]*?<\/section>)/); assert.ok(s5.includes('<tr><td>あとから納める（追納）</td><td>10年以内ならできる</td><td>—</td></tr>'), 'tsuino row');
});
c('N8 cross links: planned 4 internal articles, digits-free link text in the new article, existing guides link to it once', () => {
  const m = mainOf(gh(NOFU));
  const hs = [...new Set([...m.matchAll(/<a\b[^>]*?\bhref="(\.\.\/[a-z0-9-]+\/)"/g)].map((x) => x[1]))];
  assert.ok(hs.length >= 3 && hs.length <= 6, 'internal links ' + hs.length);
  ['oya-kojo-daigakusei', '150-wall-guide', 'kokuho-150-cost', 'gensen-choshu-hyo'].forEach((x) => assert.ok(hs.includes('../' + x + '/'), 'missing ' + x));
  hs.forEach((x) => assert.ok(rsl(NOFU + 'index.html', x), '-> ' + x));
  [...m.matchAll(/<a\b[^>]*?\bhref="\.\.\/[a-z0-9-]+\/"[^>]*>([^<]*)<\/a>/g)].forEach((x) => assert.ok(!/\d/.test(x[1]), 'link text has digits ' + x[1]));
  ['guides/oya-kojo-daigakusei/', 'guides/150-wall-guide/'].forEach((d) => {
    const mm = mainOf(gh(d)); assert.strictEqual((mm.match(/href="\.\.\/gakusei-nofu-tokurei\/"/g) || []).length, 1, d + ' -> nofu');
    assert.ok(mm.includes('<a href="../gakusei-nofu-tokurei/">大学生の国民年金（学生納付特例）</a>'), d + ' link text');
  });
});
c('N9 FAQ is 3 Q&A, equals JSON-LD and the plan', () => {
  const h = gh(NOFU); const faq = ldBlocks(h)[2]; const sec = attr(h, /(<section class="card" id="faq"[\s\S]*?<\/section>)/);
  const qs = [...sec.matchAll(/<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map((m) => [plain(m[1]), plain(m[2])]);
  assert.strictEqual(qs.length, 3); assert.strictEqual(faq.mainEntity.length, 3);
  qs.forEach((q, i) => { assert.strictEqual(faq.mainEntity[i].name, q[0]); assert.strictEqual(faq.mainEntity[i].acceptedAnswer.text, q[1]); assert.ok(!/&[a-z]+;|<wbr>/.test(q[0] + q[1])); });
  assert.deepStrictEqual(qs.map((q) => q[0]), ['親の収入が多いと、学生納付特例は使えませんか？', '申請を忘れていました。あとからでも間に合いますか？', '学生納付特例の期間は、あとで払わないといけませんか？']);
});
c('N10 fixed facts present as written by the source', () => {
  const body = plain(mainOf(gh(NOFU)));
  ['月17,920円', '月18,290円', '16,980円', '17,510円', '約2万円', 'おおむね2〜3か月後', '4月から翌年3月までの1年度分', '家族の所得の多寡は問われず', '3月末にはがき形式の申請書', '街角の年金相談センターではできません', '付加年金と国民年金基金は利用できません', '払った時点で判定'].forEach((w) => assert.ok(body.includes(w), 'missing ' + w));
});

// ---- 大学生のふるさと納税（2026-11-24 追加）。R1〜R9 ----
c('R1 ds identical to about, canonical/og:url, sitemap last + lastmod, tools link + ItemList 21, dates', () => {
  const h = gh(FURU); assert.strictEqual(css(h), css(rd('about/index.html')));
  assert.strictEqual(attr(h, /<link rel="canonical" href="([^"]*)"/), BASE + FURU);
  assert.strictEqual(attr(h, /<meta property="og:url" content="([^"]*)"/), BASE + FURU);
  const sm = rd('sitemap.xml'); const locs = [...sm.matchAll(/<loc>([^<]*)<\/loc>/g)].map((x) => x[1]);
  assert.strictEqual(locs[locs.length - 11], BASE + FURU);
  const b = sm.match(new RegExp('<loc>' + (BASE + FURU).replace(/[.\/]/g, '\\$&') + '</loc>\\s*<lastmod>([^<]*)</lastmod>')); assert.ok(b); assert.strictEqual(b[1], '2026-11-24');
  const ld = ldBlocks(rd('tools/index.html'))[0].mainEntity; assert.strictEqual(ld.itemListElement[20].url, BASE + FURU); assert.strictEqual(ld.itemListElement[20].position, 21);
  assert.ok(stripComments(rd('tools/index.html')).includes('href="../' + FURU + '"'));
  const art = ldBlocks(h)[0]; assert.strictEqual(art.datePublished, '2026-11-24'); assert.strictEqual(art.dateModified, '2026-11-24');
  assert.ok(h.includes('<span class="nw">公開日 2026-11-24</span> ／ <span class="nw">最終確認日 2026-11-24</span>') && h.includes('最終更新日: <span class="nw">2026-11-24</span>'));
});
c('R2 og:image, alt, nav, band + PR, go-d PR, no ad / affiliate markup', () => {
  const h = gh(FURU); const markup = h.replace(/<style>[\s\S]*?<\/style>/, '');
  assert.strictEqual(attr(h, /<meta property="og:image" content="([^"]*)"/), BASE + 'og/kabe.png');
  assert.strictEqual(attr(h, /<meta property="og:image:alt" content="([^"]*)"/), '大学生のふるさと納税の解説のイメージ画像');
  assert.ok(h.includes('<a href="./" aria-current="page">学生のふるさと納税</a>'));
  ['links-config.js', 'px.a8.net', 'a8mat', 'rel="sponsored', 'class="pr-', 'prCards', 'ad-slot', 'furunavi', 'satofull', 'furusato-tax.jp', 'rakuten', 'ふるなび', 'さとふる', '楽天'].forEach((w) => assert.ok(!markup.includes(w), 'has ' + w));
  const band = attr(h, /(<div class="band"[\s\S]*?<\/div>)/);
  assert.ok(band.includes('目安です。対象：2026年中の寄附（令和9年度の住民税）／最終確認日 2026-11-24<br>※当サイトのツールにはプロモーション（PR）を含みます'), 'band');
  const go = [...mainOf(h).matchAll(/<a class="go" href="[^"]*">[\s\S]*?<\/a>/g)].map((m) => m[0]);
  assert.strictEqual(go.length, 4); go.forEach((g) => assert.ok(g.includes('結果によってPR（広告）が表示されることがあります')));
});
c('R3 sources: soumu / nta / e-Gov / Koto only, planned URLs, hint', () => {
  const h = stripComments(gh(FURU)); const src = attr(h, /(<details class="acc" id="sources">[\s\S]*?<\/details>)/);
  const ext = [...src.matchAll(/<a\b[^>]*href="(https?:[^"]*)"/g)].map((m) => m[1]);
  assert.strictEqual(ext.length, 8);
  ['mechanism/about.html', 'mechanism/deduction.html', 'furusato/faq/', 'topics/20150401.html', 'shotoku/1155.htm', 'shotoku/1410.htm', 'law/325AC0000000226', 'kaise/9kaisei.html'].forEach((u) => assert.ok(ext.some((x) => x.endsWith(u)), 'source ' + u));
  assert.ok(src.includes('<p class="hint">最終確認日 2026-11-24。総務省・国税庁・地方税法・江東区の案内をもとにしています。'), 'hint');
});
c('R4 calculation example follows the Local Tax Act (調整控除後の所得割×20%, 90%)', () => {
  const sal = 1500000; const inc = sal - 740000; const taxable = inc - 430000; const before = taxable * 0.10;
  const adj = Math.min(50000, taxable) * 0.05; const shotokuwari = before - adj; const cap = shotokuwari * 0.2;
  assert.strictEqual(inc, 760000); assert.strictEqual(taxable, 330000); assert.strictEqual(adj, 2500); assert.strictEqual(shotokuwari, 30500); assert.strictEqual(cap, 6100);
  // 人的控除差調整額 = 5万円 + (所得税の基礎控除 − 48万円)。基礎控除が95万円でも104万円でも 330,000 を上回る → 90%
  [950000, 1040000].forEach((k) => assert.ok(taxable - (50000 + (k - 480000)) < 0));
  const ded = (d) => Math.round((d - 2000) * 0.1 + Math.min((d - 2000) * 0.9, cap));
  assert.ok((8700 - 2000) * 0.9 <= cap && (8800 - 2000) * 0.9 > cap, 'limit about 8,700');
  const sec = attr(gh(FURU), /(<section class="card" id="s3"[\s\S]*?<\/section>)/);
  const rows = [...sec.matchAll(/<tr><td>([^<]*)<\/td><td>([^<]*)<\/td><td>([^<]*)<\/td><\/tr>/g)].map((m) => [m[1], m[2], m[3]]);
  const fmt = (n) => n.toLocaleString('en-US') + '円';
  const X = [8700, 10000, 30000]; assert.strictEqual(rows.length, 3);
  X.forEach((x, i) => assert.deepStrictEqual(rows[i], [fmt(x), fmt(ded(x)), fmt(x - ded(x))]));
  ['330,000円×10%＝33,000円から、調整控除2,500円を引いて30,500円', '30,500円×20%＝6,100円', '約8,700円まで'].forEach((w) => assert.ok(plain(sec).includes(w), 'missing ' + w));
});
c('R5 text length, banned words, hedging, no pushy wording', () => {
  const h = gh(FURU); const body = plain(mainOf(h)); assert.ok(body.length >= 3000 && body.length <= 5000, 'main ' + body.length);
  assert.ok(plain(attr(h, /(<article class="art">[\s\S]*?<\/article>)/)).length >= 2200, 'article');
  BANNED.forEach((x) => assert.ok(!body.includes(x), x));
  assert.ok((body.match(/目安/g) || []).length >= 4, '目安');
  ['おすすめ', '今すぐ', '実質2,000円で返礼品'].forEach((w) => assert.ok(!body.includes(w), 'pushy ' + w));
});
c('R6 unconfirmed points are not written', () => {
  const body = plain(mainOf(gh(FURU)));
  assert.ok(!/1月10日(?!までに変更届出書)/.test(body), '1月10日 only for the change notification');
  ['年収○○万円以下なら意味がない', '全額自己負担になります', 'ポイントが一切', '193万円', '60%以上', '6.1万円', '民間のシミュレーター', '親のカードで払っても'].forEach((w) => assert.ok(!body.includes(w), 'has ' + w));
  assert.ok(body.includes('調達費用の基準で、返礼品の市場価値'), '3割 is about procurement cost');
});
c('R7 cross links: 4-5 internal articles, digit-free link text, existing guides link to it once', () => {
  const m = mainOf(gh(FURU));
  const hs = [...new Set([...m.matchAll(/<a\b[^>]*?\bhref="(\.\.\/[a-z0-9-]+\/)"/g)].map((x) => x[1]))];
  assert.ok(hs.length >= 3 && hs.length <= 6, 'internal links ' + hs.length);
  ['student-juminzei', 'kinro-gakusei-kojo', 'gensen-choshu-hyo', 'oya-kojo-daigakusei'].forEach((x) => assert.ok(hs.includes('../' + x + '/'), 'missing ' + x));
  hs.forEach((x) => assert.ok(rsl(FURU + 'index.html', x), '-> ' + x));
  [...m.matchAll(/<a\b[^>]*?\bhref="\.\.\/[a-z0-9-]+\/"[^>]*>([^<]*)<\/a>/g)].forEach((x) => assert.ok(!/\d/.test(x[1]), 'link text has digits ' + x[1]));
  ['guides/student-juminzei/', 'guides/kinro-gakusei-kojo/'].forEach((d) => {
    const mm = mainOf(gh(d)); assert.strictEqual((mm.match(/href="\.\.\/furusato-gakusei\/"/g) || []).length, 1, d + ' -> furusato');
    assert.ok(mm.includes('<a href="../furusato-gakusei/">大学生のふるさと納税</a>'), d + ' link text');
  });
});
c('R8 FAQ is 3 Q&A, equals JSON-LD and the plan', () => {
  const h = gh(FURU); const faq = ldBlocks(h)[2]; const sec = attr(h, /(<section class="card" id="faq"[\s\S]*?<\/section>)/);
  const qs = [...sec.matchAll(/<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map((m) => [plain(m[1]), plain(m[2])]);
  assert.strictEqual(qs.length, 3); assert.strictEqual(faq.mainEntity.length, 3);
  qs.forEach((q, i) => { assert.strictEqual(faq.mainEntity[i].name, q[0]); assert.strictEqual(faq.mainEntity[i].acceptedAnswer.text, q[1]); assert.ok(!/&[a-z]+;|<wbr>/.test(q[0] + q[1])); });
  assert.deepStrictEqual(qs.map((q) => q[0]), ['大学生でもふるさと納税はできますか？', '住民税を払っている大学生は、いくらまでなら自己負担2,000円で済みますか？', '返礼品をもらうと、税金がかかりますか？']);
});
c('R9 fixed facts present as written by the source', () => {
  const body = plain(mainOf(gh(FURU)));
  ['所得税や住民税を納めている方が寄附金控除を受けられます', '1年間（1月〜12月）の寄附の合計', '5団体以内', 'チェックしただけでは、申請は完了しません', '申請は無効になります', '3月15日', '住民税に関する申告書', 'ふるさと納税を行う名義も本人である必要があります', '年間50万円を超える部分', '均等割は、寄附をしても減りません', '所得割の納税義務者'].forEach((w) => assert.ok(body.includes(w), 'missing ' + w));
});

// ---- 学生の還付申告をスマホで（2026-11-25 追加）。K1〜K9 ----
c('K1 ds identical to about, canonical/og:url, sitemap last + lastmod, tools link + ItemList 22, dates', () => {
  const h = gh(SUMA); assert.strictEqual(css(h), css(rd('about/index.html')));
  assert.strictEqual(attr(h, /<link rel="canonical" href="([^"]*)"/), BASE + SUMA);
  assert.strictEqual(attr(h, /<meta property="og:url" content="([^"]*)"/), BASE + SUMA);
  const sm = rd('sitemap.xml'); const locs = [...sm.matchAll(/<loc>([^<]*)<\/loc>/g)].map((x) => x[1]);
  assert.strictEqual(locs[locs.length - 10], BASE + SUMA);
  const b = sm.match(new RegExp('<loc>' + (BASE + SUMA).replace(/[.\/]/g, '\\$&') + '</loc>\\s*<lastmod>([^<]*)</lastmod>')); assert.ok(b); assert.strictEqual(b[1], '2026-11-25');
  const ld = ldBlocks(rd('tools/index.html'))[0].mainEntity; assert.strictEqual(ld.numberOfItems, 33); assert.strictEqual(ld.itemListElement[21].url, BASE + SUMA); assert.strictEqual(ld.itemListElement[21].position, 22);
  const t = stripComments(rd('tools/index.html')); assert.ok(t.includes('href="../' + SUMA + '"'));
  assert.ok(t.includes('全' + GUIDE_DIRS.length + '本') && t.includes('解説記事' + GUIDE_DIRS.length + '本'), 'guide count text');
  const art = ldBlocks(h)[0]; assert.strictEqual(art.datePublished, '2026-11-25'); assert.strictEqual(art.dateModified, '2026-11-25');
  assert.ok(h.includes('<span class="nw">公開日 2026-11-25</span> ／ <span class="nw">最終確認日 2026-11-25</span>') && h.includes('最終更新日: <span class="nw">2026-11-25</span>'));
});
c('K2 og:image kakemochi.png, alt, nav, band + PR, go-d PR, no ad / affiliate markup', () => {
  const h = gh(SUMA); const markup = h.replace(/<style>[\s\S]*?<\/style>/, '');
  assert.strictEqual(attr(h, /<meta property="og:image" content="([^"]*)"/), BASE + 'og/kakemochi.png'); assert.ok(fs.existsSync(path.join(root, 'og/kakemochi.png')));
  assert.strictEqual(attr(h, /<meta property="og:image:alt" content="([^"]*)"/), '学生の還付申告をスマホでする手順の解説のイメージ画像');
  assert.ok(h.includes('<a href="./" aria-current="page">スマホで還付申告</a>'));
  ['links-config.js', 'px.a8.net', 'a8mat', 'rel="sponsored', 'class="pr-', 'prCards', 'ad-slot', 'freee', 'yayoi', 'moneyforward', 'マネーフォワード', '弥生'].forEach((w) => assert.ok(!markup.includes(w), 'has ' + w));
  const band = attr(h, /(<div class="band"[\s\S]*?<\/div>)/);
  assert.ok(band.includes('目安です。対象：令和8年分（2026年1〜12月の収入）の還付申告／最終確認日 2026-11-25<br>※当サイトのツールにはプロモーション（PR）を含みます'), 'band');
  const go = [...mainOf(h).matchAll(/<a class="go" href="[^"]*">[\s\S]*?<\/a>/g)].map((m) => m[0]);
  assert.strictEqual(go.length, 4); go.forEach((g) => assert.ok(g.includes('結果によってPR（広告）が表示されることがあります')));
});
c('K3 sources: nta / e-tax only, planned URLs, hint', () => {
  const h = stripComments(gh(SUMA)); const src = attr(h, /(<details class="acc" id="sources">[\s\S]*?<\/details>)/);
  const ext = [...src.matchAll(/<a\b[^>]*href="(https?:[^"]*)"/g)].map((m) => m[1]);
  assert.strictEqual(ext.length, 8);
  ['shotoku/2030.htm', 'shotoku/1900.htm', 'r8_smart_shinkoku/index.htm', 'smartphone-mynaportal-etax/', 'kisairei/sp/index.htm', 'kyuyogensenjoho-top/userpage.htm', 'shinkoku/qa/11.htm', 'faq/zizen/13.htm'].forEach((u) => assert.ok(ext.some((x) => x.endsWith(u)), 'source ' + u));
  assert.ok(src.includes('<p class="hint">最終確認日 2026-11-25。国税庁とe-Taxの案内をもとにしています。手順は令和7年分のスマホ申告ご利用ガイドによるもので、令和8年分の画面は変わる場合があります。'), 'hint');
});
c('K4 steps: 11 steps in order, table of refund periods', () => {
  const sec = attr(gh(SUMA), /(<section class="card" id="s3"[\s\S]*?<\/section>)/);
  const li = [...attr(sec, /(<ol>[\s\S]*?<\/ol>)/).matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => plain(m[1]));
  assert.strictEqual(li.length, 11);
  ['作成開始', 'ログイン', '確認', '給与所得', '源泉徴収票', '控除', '振込先', '申告書等を表示する', '送信', 'PDF', '.data'].forEach((w, i) => assert.ok(li[i].includes(w), 'step ' + (i + 1) + ' ' + w));
  assert.ok(plain(sec).includes('令和7年分のスマホ申告ご利用ガイド') && plain(sec).includes('令和8年分の画面は変わる場合があります'), 'version note');
  const s4 = attr(gh(SUMA), /(<section class="card" id="s4"[\s\S]*?<\/section>)/);
  const rows = [...s4.matchAll(/<tr><td>([^<]*)<\/td><td>([^<]*)<\/td><\/tr>/g)].map((m) => [m[1], m[2]]);
  assert.deepStrictEqual(rows, [['自宅などからe-Taxで提出した還付申告', '3週間程度で処理'], ['2月・3月の確定申告期間中の支払手続', 'おおむね1か月から1か月半程度']]);
});
c('K5 text length, banned words, hedging, no pushy wording', () => {
  const h = gh(SUMA); const body = plain(mainOf(h)); assert.ok(body.length >= 3000 && body.length <= 6000, 'main ' + body.length);
  assert.ok(plain(attr(h, /(<article class="art">[\s\S]*?<\/article>)/)).length >= 2200, 'article');
  BANNED.forEach((x) => assert.ok(!body.includes(x), x));
  assert.ok((body.match(/目安/g) || []).length >= 4, '目安');
  ['おすすめ', '今すぐ', '簡単に戻る', 'かんたんに戻る'].forEach((w) => assert.ok(!body.includes(w), 'pushy ' + w));
});
c('K6 unconfirmed points are not written', () => {
  const body = plain(mainOf(gh(SUMA)));
  ['令和9年1月', '令和9年2月', '令和9年3月'].forEach((w) => [...body.matchAll(new RegExp(w + '[0-9]*日', 'g'))].forEach((m) => assert.ok(['令和9年1月1日'].includes(m[0]), 'date ' + m[0])));
  ['3月15日', '3月16日', '確定申告の期間は', '住民税にも反映', '178万円以下', '書面で1か月', '2週間程度'].forEach((w) => assert.ok(!body.includes(w), 'has ' + w));
  assert.ok(body.includes('税務署に聞いても答えられない'), 'employer filing method');
  assert.ok(body.includes('使えなくなる予定'), 'ID/PW is planned');
});
c('K7 cross links: planned 5 internal articles, digit-free link text, existing guides link to it once', () => {
  const m = mainOf(gh(SUMA));
  const hs = [...new Set([...m.matchAll(/<a\b[^>]*?\bhref="(\.\.\/[a-z0-9-]+\/)"/g)].map((x) => x[1]))];
  assert.deepStrictEqual(hs.slice().sort(), ['../furusato-gakusei/', '../gensen-choshu-hyo/', '../kakemochi-tax-guide/', '../kinro-gakusei-kojo/', '../nenmatsu-chosei-miss/']);
  hs.forEach((x) => assert.ok(rsl(SUMA + 'index.html', x), '-> ' + x));
  [...m.matchAll(/<a\b[^>]*?\bhref="\.\.\/[a-z0-9-]+\/"[^>]*>([^<]*)<\/a>/g)].forEach((x) => assert.ok(!/\d/.test(x[1]), 'link text has digits ' + x[1]));
  ['guides/kakemochi-tax-guide/', 'guides/nenmatsu-chosei-miss/'].forEach((d) => {
    const mm = mainOf(gh(d)); assert.strictEqual((mm.match(/href="\.\.\/kanpu-shinkoku-sumaho\/"/g) || []).length, 1, d + ' -> sumaho');
    assert.ok(mm.includes('<a href="../kanpu-shinkoku-sumaho/">スマホで還付申告をするやり方</a>'), d + ' link text');
  });
});
c('K8 FAQ is 3 Q&A, equals JSON-LD and the plan', () => {
  const h = gh(SUMA); const faq = ldBlocks(h)[2]; const sec = attr(h, /(<section class="card" id="faq"[\s\S]*?<\/section>)/);
  const qs = [...sec.matchAll(/<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map((m) => [plain(m[1]), plain(m[2])]);
  assert.strictEqual(qs.length, 3); assert.strictEqual(faq.mainEntity.length, 3);
  qs.forEach((q, i) => { assert.strictEqual(faq.mainEntity[i].name, q[0]); assert.strictEqual(faq.mainEntity[i].acceptedAnswer.text, q[1]); assert.ok(!/&[a-z]+;|<wbr>/.test(q[0] + q[1])); });
  assert.deepStrictEqual(qs.map((q) => q[0]), ['スマホだけで還付申告はできますか？', '令和8年分の還付申告はいつからできますか？', 'マイナンバーカードがないと申告できませんか？']);
});
c('K9 fixed facts present as written by the source', () => {
  const body = plain(mainOf(gh(SUMA)));
  ['源泉徴収税額が0円なら、還付される所得税はありません', '確定申告の期間と関係なく、翌年1月1日から5年間', '3回続けて間違えるとロック', '5回続けて間違えるとロック', '24時間以内にコンビニ等のキオスク端末', '「マイナポータルアプリ」と「デジタル認証アプリ」', '令和8年1月からはiPhoneでも', 'AndroidはChrome、iPhoneはSafari', '給与支払報告書をオンライン（eLTAX）', '新規発行が停止', '一部のインターネット専用銀行', '公金受取口座', '「電子交付」', 'ワンストップ特例の分も含めて寄附金控除'].forEach((w) => assert.ok(body.includes(w), 'missing ' + w));
});

// ---- ツール ふるさと納税・住民税の所得割 かんたん計算（2026-11-26 追加）。Z1〜Z4。計算は furusato-calc/tests で検査 ----
c('Z1 furusato-calc: ds == root, canonical/og:url, sitemap last + lastmod, tools link + ItemList 23rd, count text', () => {
  const h = rd(FCALC + 'index.html'); assert.strictEqual(css(h), css(rd('index.html')));
  assert.strictEqual(attr(h, /<link rel="canonical" href="([^"]*)"/), BASE + FCALC);
  assert.strictEqual(attr(h, /<meta property="og:url" content="([^"]*)"/), BASE + FCALC);
  const sm = rd('sitemap.xml'); const locs = [...sm.matchAll(/<loc>([^<]*)<\/loc>/g)].map((x) => x[1]);
  assert.strictEqual(locs[locs.length - 9], BASE + FCALC);
  const b = sm.match(new RegExp('<loc>' + (BASE + FCALC).replace(/[.\/]/g, '\\$&') + '</loc>\\s*<lastmod>([^<]*)</lastmod>')); assert.ok(b); assert.strictEqual(b[1], '2026-11-26');
  const ld = ldBlocks(rd('tools/index.html'))[0].mainEntity; assert.strictEqual(ld.numberOfItems, 33); assert.strictEqual(ld.itemListElement[22].url, BASE + FCALC); assert.strictEqual(ld.itemListElement[22].position, 23);
  const t = stripComments(rd('tools/index.html')); assert.ok(t.includes('href="../' + FCALC + '"')); assert.ok(t.includes('計算ツール' + TOOL_DIRS.length + '本'), 'tool count text');
  const tax = attr(t, /(<section class="card" id="cat-tax"[\s\S]*?<\/section>)/); assert.ok(tax.includes('href="../' + FCALC + '"'), 'in tax list');
});
c('Z2 furusato-calc: no PR cards / affiliate / ad markup, footer, nav, no stray root files', () => {
  const h = rd(FCALC + 'index.html'); const markup = h.replace(/<style>[\s\S]*?<\/style>/, '');
  ['links-config.js', 'prCards', 'px.a8.net', 'a8mat', 'rel="sponsored', 'ad-slot', 'shareX'].forEach((w) => assert.ok(!markup.includes(w), 'has ' + w));
  assert.ok(!fs.existsSync(path.join(root, FCALC, 'links-config.js')));
  ['sitemap.xml', 'robots.txt', '.nojekyll'].forEach((f) => assert.ok(!fs.existsSync(path.join(root, FCALC, f)), f));
  const m = h.match(/<p class="foot-links">([\s\S]*?)<\/p>/); assert.ok(m && m[0].startsWith('<p class="foot-links"><a href="#legal"'));
  ['../privacy/', '../about/', '../tools/'].forEach((x) => assert.ok(m[1].includes('href="' + x + '"'), x));
  assert.ok(h.includes('<meta name="theme-color" content="#f8fafc">\n<meta name="theme-color" content="#0b1220" media="(prefers-color-scheme: dark)">'));
});
c('Z3 furusato-calc: rel aside 7 links resolve, no about/tools; .pv only known examples', () => {
  const aside = rd(FCALC + 'index.html').match(/<aside class="rel"[\s\S]*?<\/aside>/)[0];
  const hrefs = [...aside.matchAll(/<a href="([^"]*)"/g)].map((m) => m[1]); assert.strictEqual(hrefs.length, 7);
  hrefs.forEach((x) => { assert.ok(resolves(FCALC + 'index.html', x), x); assert.ok(!/(^|\/)(about|tools)\/$/.test(x), x); });
});
c('Z4 furusato-gakusei links to the tool once (plain link, not a tool card)', () => {
  const mm = mainOf(gh(FURU)); assert.strictEqual((mm.match(/href="\.\.\/\.\.\/furusato-calc\/"/g) || []).length, 1);
  assert.ok(mm.includes('<a href="../../furusato-calc/">ふるさと納税・住民税の所得割のかんたん計算</a>'));
});

// ---- 源泉徴収票が届かない・なくしたとき（2026-11-26 追加）。J1〜J8 ----
c('J1 ds identical to about, canonical/og:url, sitemap 3rd from last + lastmod, tools link + ItemList 24th, dates', () => {
  const h = gh(GENS); assert.strictEqual(css(h), css(rd('about/index.html')));
  assert.strictEqual(attr(h, /<link rel="canonical" href="([^"]*)"/), BASE + GENS);
  assert.strictEqual(attr(h, /<meta property="og:url" content="([^"]*)"/), BASE + GENS);
  const sm = rd('sitemap.xml'); const locs = [...sm.matchAll(/<loc>([^<]*)<\/loc>/g)].map((x) => x[1]);
  assert.strictEqual(locs[locs.length - 8], BASE + GENS);
  const b = sm.match(new RegExp('<loc>' + (BASE + GENS).replace(/[.\/]/g, '\\$&') + '</loc>\\s*<lastmod>([^<]*)</lastmod>')); assert.ok(b); assert.strictEqual(b[1], '2026-11-26');
  const ld = ldBlocks(rd('tools/index.html'))[0].mainEntity; assert.strictEqual(ld.numberOfItems, 33); assert.strictEqual(ld.itemListElement[23].url, BASE + GENS); assert.strictEqual(ld.itemListElement[23].position, 24);
  const t = stripComments(rd('tools/index.html')); assert.ok(t.includes('href="../' + GENS + '"'));
  assert.ok(t.includes('全' + GUIDE_DIRS.length + '本') && t.includes('解説記事' + GUIDE_DIRS.length + '本'), 'guide count text');
  const art = ldBlocks(h)[0]; assert.strictEqual(art.datePublished, '2026-11-26'); assert.strictEqual(art.dateModified, '2026-11-26');
  assert.ok(h.includes('<span class="nw">公開日 2026-11-26</span> ／ <span class="nw">最終確認日 2026-11-26</span>') && h.includes('最終更新日: <span class="nw">2026-11-26</span>'));
});
c('J2 og:image kakemochi.png, alt, nav, band + PR, go-d PR, no ad / affiliate markup', () => {
  const h = gh(GENS); const markup = h.replace(/<style>[\s\S]*?<\/style>/, '');
  assert.strictEqual(attr(h, /<meta property="og:image" content="([^"]*)"/), BASE + 'og/kakemochi.png');
  assert.strictEqual(attr(h, /<meta property="og:image:alt" content="([^"]*)"/), '源泉徴収票が届かないときの対処法の解説のイメージ画像');
  assert.ok(h.includes('<a href="./" aria-current="page">源泉徴収票が届かない</a>'));
  ['links-config.js', 'px.a8.net', 'a8mat', 'rel="sponsored', 'class="pr-', 'prCards', 'ad-slot'].forEach((w) => assert.ok(!markup.includes(w), 'has ' + w));
  const band = attr(h, /(<div class="band"[\s\S]*?<\/div>)/);
  assert.ok(band.includes('目安です。対象：令和8年分（2026年1〜12月の給与）の源泉徴収票／最終確認日 2026-11-26<br>※当サイトのツールにはプロモーション（PR）を含みます'), 'band');
  const go = [...mainOf(h).matchAll(/<a class="go" href="[^"]*">[\s\S]*?<\/a>/g)].map((m) => m[0]);
  assert.strictEqual(go.length, 4); go.forEach((g) => assert.ok(g.includes('結果によってPR（広告）が表示されることがあります')));
});
c('J3 sources: nta / e-Gov only, planned URLs, hint', () => {
  const h = stripComments(gh(GENS)); const src = attr(h, /(<details class="acc" id="sources">[\s\S]*?<\/details>)/);
  const ext = [...src.matchAll(/<a\b[^>]*href="(https?:[^"]*)"/g)].map((m) => m[1]);
  assert.strictEqual(ext.length, 11);
  ['hotei/23100017.htm', 'hotei/pdf/0023005-034.pdf', 'law/340AC0000000033', 'denshikofu-qa/answer.htm', 'tebikihtml/2-3.htm', '2025/04/4_01.htm', 'pdf/0019003-121_01.pdf', 'kisairei/sp/index.htm', 'shotoku/2030.htm', 'shotoku/1300.htm', 'kyuyogensenjoho-top/userpage.htm'].forEach((u) => assert.ok(ext.some((x) => x.endsWith(u)), 'source ' + u));
  assert.ok(src.includes('<p class="hint">最終確認日 2026-11-26。国税庁の案内と所得税法をもとにしています。'), 'hint');
});
c('J4 tables: deadlines, 5 memo items in order, F5-4 rows; flowchart 4 steps', () => {
  const h = gh(GENS);
  const rows = (id) => [...attr(h, new RegExp('(<section class="card" id="' + id + '"[\\s\\S]*?<\\/section>)')).matchAll(/<tr><td>([^<]*)<\/td><td>([^<]*)<\/td><\/tr>/g)].map((m) => [m[1], m[2]]);
  assert.deepStrictEqual(rows('s1'), [['年の途中で辞めたバイト先', '退職後1か月'], ['年末まで働いているバイト先', '翌年1月31日']]);
  assert.deepStrictEqual(rows('s2').map((r) => r[0]), ['いつ（交付を求めた日時）', 'どこで（交付を求めた場所）', '誰に（相手方の応対者）', 'どのような方法（面接、電話等）', 'どのようなやりとりをしたか']);
  assert.deepStrictEqual(rows('s4').map((r) => r[0]), ['出せる人', '出せる時期', '出し方', '添付するもの', '提出先', '根拠']);
  const s4 = attr(h, /(<section class="card" id="s4"[\s\S]*?<\/section>)/);
  const li = [...attr(s4, /(<ol>[\s\S]*?<\/ol>)/).matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => plain(m[1]));
  assert.strictEqual(li.length, 4); ['雇用契約', '期限', '再発行', '交付を求めた'].forEach((w, i) => assert.ok(li[i].includes(w), 'step ' + (i + 1)));
});
c('J5 text length, banned words, hedging, no pushy wording', () => {
  const h = gh(GENS); const body = plain(mainOf(h)); assert.ok(body.length >= 3000 && body.length <= 7000, 'main ' + body.length);
  assert.ok(plain(attr(h, /(<article class="art">[\s\S]*?<\/article>)/)).length >= 2200, 'article');
  BANNED.forEach((x) => assert.ok(!body.includes(x), x));
  assert.ok((body.match(/目安/g) || []).length >= 2, '目安');
  ['おすすめ', '今すぐ'].forEach((w) => assert.ok(!body.includes(w), 'pushy ' + w));
});
c('J6 unconfirmed points are not written (no R8 deadline date, no penalties, no re-issue by tax office)', () => {
  const body = plain(mainOf(gh(GENS)));
  [...body.matchAll(/令和9年[0-9]+月[0-9]+日/g)].forEach((m) => assert.strictEqual(m[0], '令和9年1月1日', 'date ' + m[0]));
  [...body.matchAll(/2027年[0-9]+月[0-9]+日/g)].forEach((m) => assert.fail('date ' + m[0]));
  assert.ok(body.includes('令和8年分の具体的な日付は、国税庁の令和8年分の手引で確認できます'));
});
c('J7 cross links: planned 4 internal articles, digit-free link text, existing guides link to it once', () => {
  const m = mainOf(gh(GENS));
  const hs = [...new Set([...m.matchAll(/<a\b[^>]*?\bhref="(\.\.\/[a-z0-9-]+\/)"/g)].map((x) => x[1]))];
  assert.deepStrictEqual(hs.slice().sort(), ['../gensen-choshu-hyo/', '../kakemochi-tax-guide/', '../kanpu-shinkoku-sumaho/', '../nenmatsu-chosei-miss/']);
  hs.forEach((x) => assert.ok(rsl(GENS + 'index.html', x), '-> ' + x));
  [...m.matchAll(/<a\b[^>]*?\bhref="\.\.\/[a-z0-9-]+\/"[^>]*>([^<]*)<\/a>/g)].forEach((x) => assert.ok(!/\d/.test(x[1]), 'link text has digits ' + x[1]));
  ['guides/gensen-choshu-hyo/', 'guides/kakemochi-tax-guide/'].forEach((d) => {
    const mm = mainOf(gh(d)); assert.strictEqual((mm.match(/href="\.\.\/gensen-todokanai\/"/g) || []).length, 1, d + ' -> gensen-todokanai');
    assert.ok(mm.includes('<a href="../gensen-todokanai/">源泉徴収票が届かないときの対処法</a>'), d + ' link text');
  });
});
c('J8 FAQ is 3 Q&A, equals JSON-LD and the plan', () => {
  const h = gh(GENS); const faq = ldBlocks(h)[2]; const sec = attr(h, /(<section class="card" id="faq"[\s\S]*?<\/section>)/);
  const qs = [...sec.matchAll(/<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map((m) => [plain(m[1]), plain(m[2])]);
  assert.strictEqual(qs.length, 3); assert.strictEqual(faq.mainEntity.length, 3);
  qs.forEach((q, i) => { assert.strictEqual(faq.mainEntity[i].name, q[0]); assert.strictEqual(faq.mainEntity[i].acceptedAnswer.text, q[1]); assert.ok(!/&[a-z]+;|<wbr>/.test(q[0] + q[1])); });
  assert.deepStrictEqual(qs.map((q) => q[0]), ['源泉徴収票はいつまでにもらえますか？', 'なくした源泉徴収票は、税務署で再発行できますか？', '源泉徴収票がないと確定申告できませんか？']);
});

// ---- ふるさと納税ワンストップ特例の申請手順（2026-11-27 追加）。O1〜O6 ----
c('O1 ds, canonical/og:url, sitemap 2nd from last + lastmod, tools link + ItemList 25th, count text, dates', () => {
  const h = gh(ONES); assert.strictEqual(css(h), css(rd('about/index.html')));
  assert.strictEqual(attr(h, /<link rel="canonical" href="([^"]*)"/), BASE + ONES);
  assert.strictEqual(attr(h, /<meta property="og:url" content="([^"]*)"/), BASE + ONES);
  const sm = rd('sitemap.xml'); const locs = [...sm.matchAll(/<loc>([^<]*)<\/loc>/g)].map((x) => x[1]);
  assert.strictEqual(locs.length, 36); assert.strictEqual(locs[locs.length - 7], BASE + ONES);
  const b = sm.match(new RegExp('<loc>' + (BASE + ONES).replace(/[.\/]/g, '\\$&') + '</loc>\\s*<lastmod>([^<]*)</lastmod>')); assert.ok(b); assert.strictEqual(b[1], '2026-11-27');
  const ld = ldBlocks(rd('tools/index.html'))[0].mainEntity; assert.strictEqual(ld.numberOfItems, 33); assert.strictEqual(ld.itemListElement[24].url, BASE + ONES); assert.strictEqual(ld.itemListElement[24].position, 25);
  const t = stripComments(rd('tools/index.html')); assert.ok(t.includes('href="../' + ONES + '"'));
  assert.ok(t.includes('全' + GUIDE_DIRS.length + '本') && t.includes('解説記事' + GUIDE_DIRS.length + '本'), 'guide count text');
  const art = ldBlocks(h)[0]; assert.strictEqual(art.datePublished, '2026-11-27'); assert.strictEqual(art.dateModified, '2026-11-27');
  assert.ok(h.includes('<span class="nw">公開日 2026-11-27</span> ／ <span class="nw">最終確認日 2026-11-27</span>') && h.includes('最終更新日: <span class="nw">2026-11-27</span>'));
});
c('O2 og:image, nav, band + PR line, no ad / affiliate / brand markup', () => {
  const h = gh(ONES); const markup = h.replace(/<style>[\s\S]*?<\/style>/, '');
  assert.strictEqual(attr(h, /<meta property="og:image" content="([^"]*)"/), BASE + 'og/kabe.png');
  assert.ok(h.includes('<a href="./" aria-current="page">ワンストップ特例の申請</a>'));
  ['links-config.js', 'px.a8.net', 'a8mat', 'rel="sponsored', 'class="pr-', 'prCards', 'ad-slot', 'furunavi', 'satofull', 'furusato-tax.jp', 'rakuten'].forEach((w) => assert.ok(!markup.includes(w), 'has ' + w));
  const band = attr(h, /(<div class="band"[\s\S]*?<\/div>)/);
  assert.ok(band.includes('目安です。対象：2026年中（令和8年）にした寄附と、令和9年度の住民税／最終確認日 2026-11-27<br>※当サイトのツールにはプロモーション（PR）を含みます'), 'band');
});
c('O3 sources: soumu / nta / e-Gov only, planned 9 URLs', () => {
  const src = attr(stripComments(gh(ONES)), /(<details class="acc" id="sources">[\s\S]*?<\/details>)/);
  const ext = [...src.matchAll(/<a\b[^>]*href="(https?:[^"]*)"/g)].map((m) => m[1]);
  assert.strictEqual(ext.length, 9);
  ['mechanism/procedure.html', 'mechanism/deduction.html', 'topics/20150401.html', 'faq/index.html', 'file/20160818.pdf', 'shotoku/1155.htm', 'law/325AC0000000226', 'law/329M50000002023', 'law/425AC0000000027'].forEach((u) => assert.ok(ext.some((x) => x.endsWith(u)), 'source ' + u));
});
c('O4 tables: conditions 4 rows, form items, example table == furusato-calc logic', () => {
  const h = gh(ONES);
  const rows = (id) => [...attr(h, new RegExp('(<section class="card" id="' + id + '"[\\s\\S]*?<\\/section>)')).matchAll(/<tr><td>([^<]*)<\/td><td>([^<]*)<\/td><\/tr>/g)].map((m) => [m[1], m[2]]);
  assert.deepStrictEqual(rows('s1').map((r) => r[0]), ['確定申告をしない', '住民税の申告もしない', '5団体以内', '寄附をする際に申請']);
  assert.deepStrictEqual(rows('s2').map((r) => r[0]), ['本人の情報', '寄附の情報', '確認欄1', '確認欄2']);
  assert.deepStrictEqual(rows('s5'), [['ワンストップ特例', '2,000円'], ['確定申告', '約2,700円']]);
  const vm = require('vm'); const src = rd(FCALC + 'index.html').match(/<script id="logic">([\s\S]*?)<\/script>/);
  if (src) { const ctx = {}; vm.runInNewContext(src[1] + ';this.F=(typeof FURU!=="undefined")?FURU:null;', ctx);
    if (ctx.F) { const r = ctx.F.calc({ salary: '1780000', shaho: '', donation: '15700', kinro: false });
      assert.strictEqual(r.max.shown, 15700); assert.strictEqual(Math.round(r.atMax.onestop.burden), 2000); assert.strictEqual(Math.round(r.atMax.kakutei.burden / 100) * 100, 2700); } }
});
c('O5 hedging: no uniform application deadline, deadline left to the donee', () => {
  const body = plain(mainOf(gh(ONES)));
  assert.ok(body.includes('受付の締切は寄附先が案内している'), 'deadline hedge');
  [...body.matchAll(/1月10日/g)].forEach(() => {});
  sentences(gh(ONES)).filter((s) => s.includes('1月10日')).forEach((s) => assert.ok(/変更|届/.test(s), '1/10 only for change notice: ' + s));
  ['おすすめ', '今すぐ'].forEach((w) => assert.ok(!body.includes(w), 'pushy ' + w));
});
c('O6 cross links: furusato-calc and furusato-gakusei link to it once; internal article links resolve', () => {
  const m = mainOf(gh(ONES));
  const hs = [...new Set([...m.matchAll(/<a\b[^>]*?\bhref="(\.\.\/[a-z0-9-]+\/)"/g)].map((x) => x[1]))];
  assert.deepStrictEqual(hs.slice().sort(), ['../furusato-gakusei/', '../iryohi-kojo-gakusei/', '../kakemochi-tax-guide/', '../kanpu-shinkoku-sumaho/']);
  hs.forEach((x) => assert.ok(rsl(ONES + 'index.html', x), '-> ' + x));
  const f = mainOf(gh(FURU)); assert.strictEqual((f.match(/href="\.\.\/furusato-onestop\/"/g) || []).length, 1);
  assert.ok(f.includes('<a href="../furusato-onestop/">ワンストップ特例の申請手順</a>'));
  const c2 = rd(FCALC + 'index.html'); assert.strictEqual((c2.match(/href="\.\.\/guides\/furusato-onestop\/"/g) || []).length, 1);
  assert.ok(resolves(FCALC + 'index.html', '../guides/furusato-onestop/'));
});

// ---- リゾートバイトの確認点（2026-11-27 追加・広告リンクあり）。V1〜V6 ----
c('V1 ds, canonical/og:url, sitemap 3rd from last + lastmod, tools link + ItemList 26th with PR mark, dates', () => {
  const h = gh(RESO); assert.strictEqual(css(h), css(rd('about/index.html')));
  assert.strictEqual(attr(h, /<link rel="canonical" href="([^"]*)"/), BASE + RESO);
  const sm = rd('sitemap.xml'); const locs = [...sm.matchAll(/<loc>([^<]*)<\/loc>/g)].map((x) => x[1]);
  assert.strictEqual(locs[locs.length - 6], BASE + RESO);
  const ld = ldBlocks(rd('tools/index.html'))[0].mainEntity; assert.strictEqual(ld.itemListElement[25].url, BASE + RESO); assert.strictEqual(ld.itemListElement[25].position, 26);
  assert.ok(ld.itemListElement[25].name.includes('【PR】'), 'PR mark in hub');
  const t = stripComments(rd('tools/index.html')); assert.ok(t.includes('href="../' + RESO + '"') && t.includes('【PR】</strong>'));
  const art = ldBlocks(h)[0]; assert.strictEqual(art.datePublished, '2026-11-27');
});
c('V2 exactly one ad link: approved A8 URL, recommended text, sponsored attrs, inside #pr details, no impression pixel', () => {
  const h = gh(RESO); const markup = h.replace(/<style>[\s\S]*?<\/style>/, '');
  const ads = [...markup.matchAll(/<a\b[^>]*href="(https:\/\/px\.a8\.net[^"]*)"[^>]*>([^<]*)<\/a>/g)];
  assert.strictEqual(ads.length, 1); assert.strictEqual(ads[0][1], AD_GUIDE_LINKS[RESO][0]);
  assert.strictEqual(ads[0][2], '短期間でお金を稼ぐなら、リゾートバイト！お仕事検索・紹介なら');
  assert.ok(/rel="sponsored nofollow noopener"/.test(ads[0][0]) && /target="_blank"/.test(ads[0][0]));
  assert.strictEqual((markup.match(/a8mat=/g) || []).length, 1); assert.ok(!markup.includes('0.gif'), 'no pixel');
  const pr = attr(h, /(<section class="card" id="pr"[\s\S]*?<\/section>)/); const det = attr(pr, /(<details class="acc" id="prLink">[\s\S]*?<\/details>)/);
  assert.ok(det.includes(ads[0][1]), 'link inside details'); assert.ok(!/<details[^>]*\bopen\b/.test(pr));
  assert.ok(pr.indexOf('対象：19歳〜49歳の方。高校生は対象外です。') < pr.indexOf('<details'), 'age notice before link');
  assert.ok(det.includes('PR（広告を含みます）'), 'PR label next to link');
});
c('V3 PR disclosure before main: band, eyebrow, lead', () => {
  const h = gh(RESO); const before = h.slice(0, h.indexOf('<main'));
  assert.ok(before.includes('※この記事は広告（PR）を含みます') && before.includes('※当サイトのツールにはプロモーション（PR）を含みます'));
  assert.ok(before.includes('広告（PR）を含みます</span>'), 'eyebrow');
  assert.ok(plain(attr(h, /(<p class="lead">[\s\S]*?<\/p>)/)).includes('19歳〜49歳の方で、高校生は対象外です'));
});
c('V4 sources: advertiser official + e-Gov only, 6 URLs', () => {
  const src = attr(stripComments(gh(RESO)), /(<details class="acc" id="sources">[\s\S]*?<\/details>)/);
  const ext = [...src.matchAll(/<a\b[^>]*href="(https?:[^"]*)"/g)].map((m) => m[1]);
  assert.deepStrictEqual(ext, ['https://resortbaito-dive.com/', 'https://resortbaito-dive.com/for-beginner', 'https://resortbaito-dive.com/faq', 'https://laws.e-gov.go.jp/law/360AC0000000088', 'https://laws.e-gov.go.jp/law/322AC0000000141', 'https://laws.e-gov.go.jp/law/340AC0000000033']);
});
c('V5 no unverified appeal / internal program terms; costs attributed to the advertiser', () => {
  const body = plain(mainOf(gh(RESO)));
  ['時給1', '時給2', '万円稼', '最短3日', '9割以上', '個室寮が半分', '絶対', 'おすすめ', '今すぐ'].forEach((w) => assert.ok(!body.includes(w), 'has ' + w));
  sentences(gh(RESO)).filter((s) => /無料のところが多い|1〜2万円程度/.test(s)).forEach((s) => assert.ok(/株式会社ダイブ|広告主/.test(s) || /^無料のところが多い/.test(s), 'unattributed: ' + s));
});
c('V6 FAQ 3 equals JSON-LD; first answer states age range', () => {
  const h = gh(RESO); const faq = ldBlocks(h)[2];
  assert.strictEqual(faq.mainEntity.length, 3); assert.ok(faq.mainEntity[0].acceptedAnswer.text.includes('19歳〜49歳') && faq.mainEntity[0].acceptedAnswer.text.includes('高校生は対象外'));
});

// ---- ツール 源泉徴収票の集め忘れチェックリスト（2026-11-27 追加）。W1〜W3。判定は gensen-checklist/tests で検査 ----
c('W1 gensen-checklist: ds == root, canonical/og:url, sitemap after scholarship + lastmod, tools tax list + ItemList 27th, count text', () => {
  const h = rd(GCL + 'index.html'); assert.strictEqual(css(h), css(rd('index.html')));
  assert.strictEqual(attr(h, /<link rel="canonical" href="([^"]*)"/), BASE + GCL);
  assert.strictEqual(attr(h, /<meta property="og:url" content="([^"]*)"/), BASE + GCL);
  const sm = rd('sitemap.xml'); const locs = [...sm.matchAll(/<loc>([^<]*)<\/loc>/g)].map((x) => x[1]);
  assert.strictEqual(locs[locs.indexOf(BASE + 'scholarship/') + 1], BASE + GCL);
  const b = sm.match(new RegExp('<loc>' + (BASE + GCL).replace(/[.\/]/g, '\\$&') + '</loc>\\s*<lastmod>([^<]*)</lastmod>')); assert.ok(b); assert.strictEqual(b[1], '2026-11-27');
  const ld = ldBlocks(rd('tools/index.html'))[0].mainEntity; assert.strictEqual(ld.itemListElement[26].url, BASE + GCL); assert.strictEqual(ld.itemListElement[26].position, 27);
  const t = stripComments(rd('tools/index.html')); assert.ok(t.includes('計算ツール' + TOOL_DIRS.length + '本'), 'tool count text');
  const tax = attr(t, /(<section class="card" id="cat-tax"[\s\S]*?<\/section>)/); assert.ok(tax.includes('href="../' + GCL + '"'), 'in tax list');
});
c('W2 gensen-checklist: no PR / affiliate / ad markup, footer, nav, rel aside resolves, no stray root files', () => {
  const h = rd(GCL + 'index.html'); const markup = h.replace(/<style>[\s\S]*?<\/style>/, '');
  ['links-config.js', 'prCards', 'px.a8.net', 'a8mat', 'rel="sponsored', 'ad-slot', 'shareX', 'ふるさと', 'furusato'].forEach((w) => assert.ok(!markup.includes(w), 'has ' + w));
  ['sitemap.xml', 'robots.txt', '.nojekyll', 'links-config.js'].forEach((f) => assert.ok(!fs.existsSync(path.join(root, GCL, f)), f));
  const m = h.match(/<p class="foot-links">([\s\S]*?)<\/p>/); ['../privacy/', '../about/', '../tools/'].forEach((x) => assert.ok(m[1].includes('href="' + x + '"'), x));
  assert.ok(h.includes('<a href="./" aria-current="page">源泉徴収票チェック</a>'));
  const aside = h.match(/<aside class="rel"[\s\S]*?<\/aside>/)[0]; [...aside.matchAll(/<a href="([^"]*)"/g)].forEach((x) => assert.ok(resolves(GCL + 'index.html', x[1]), x[1]));
  [...h.matchAll(/<a\b[^>]*href="(\.\.\/[^"#]*)"/g)].forEach((x) => assert.ok(resolves(GCL + 'index.html', x[1]), x[1]));
});
c('W3 gensen-checklist: dated deadline only R9-02-01, gensen-todokanai links to it once, band', () => {
  const h = rd(GCL + 'index.html');
  [...plain(h.replace(/<script[\s\S]*?<\/script>/g, '')).matchAll(/令和9年[0-9]+月[0-9]+日/g)].forEach((x) => assert.strictEqual(x[0], '令和9年2月1日'));
  assert.ok(h.includes('目安です。対象：令和8年分（2026年1〜12月の給与）の源泉徴収票／最終確認日 2026-11-27<br>※当サイトのツールにはプロモーション（PR）を含みます'));
  const g = mainOf(gh(GENS)); assert.strictEqual((g.match(/href="\.\.\/\.\.\/gensen-checklist\/"/g) || []).length, 1);
});

// ---- 年末調整で勤労学生控除を受けるには・掛け持ちバイトの年末調整（2026-11-30 追加）。P1〜P4・Q1〜Q4 ----
const ymdRe = (u) => new RegExp('<loc>' + u.replace(/[.\/]/g, '\\$&') + '</loc>\\s*<lastmod>([^<]*)</lastmod>');
[[KNEN, 5, 27, 'P'], [KMEN, 4, 28, 'Q']].forEach(([D, fromLast, idx, L]) => {
  c(L + '1 ds, canonical/og:url, sitemap position + lastmod, tools link + ItemList ' + (idx + 1) + 'th, count text, dates', () => {
    const h = gh(D); assert.strictEqual(css(h), css(rd('about/index.html')));
    assert.strictEqual(attr(h, /<link rel="canonical" href="([^"]*)"/), BASE + D);
    assert.strictEqual(attr(h, /<meta property="og:url" content="([^"]*)"/), BASE + D);
    const sm = rd('sitemap.xml'); const locs = [...sm.matchAll(/<loc>([^<]*)<\/loc>/g)].map((x) => x[1]);
    assert.strictEqual(locs.length, 36); assert.strictEqual(locs[locs.length - fromLast], BASE + D);
    const b = sm.match(ymdRe(BASE + D)); assert.ok(b); assert.strictEqual(b[1], '2026-11-30');
    const ld = ldBlocks(rd('tools/index.html'))[0].mainEntity; assert.strictEqual(ld.numberOfItems, 33); assert.strictEqual(ld.itemListElement[idx].url, BASE + D); assert.strictEqual(ld.itemListElement[idx].position, idx + 1);
    const t = stripComments(rd('tools/index.html')); assert.ok(t.includes('href="../' + D + '"'));
    assert.ok(t.includes('全' + GUIDE_DIRS.length + '本') && t.includes('解説記事' + GUIDE_DIRS.length + '本'), 'guide count text');
    const art = ldBlocks(h)[0]; assert.strictEqual(art.datePublished, '2026-11-30'); assert.strictEqual(art.dateModified, '2026-11-30');
    assert.ok(h.includes('<span class="nw">公開日 2026-11-30</span> ／ <span class="nw">最終確認日 2026-11-30</span>') && h.includes('最終更新日: <span class="nw">2026-11-30</span>'));
  });
  c(L + '2 band, nav current, no ad / affiliate markup, FAQ == JSON-LD', () => {
    const h = gh(D); const markup = h.replace(/<style>[\s\S]*?<\/style>/, '');
    ['links-config.js', 'px.a8.net', 'a8mat', 'rel="sponsored', 'class="pr-', 'prCards', 'ad-slot'].forEach((w) => assert.ok(!markup.includes(w), 'has ' + w));
    const band = attr(h, /(<div class="band"[\s\S]*?<\/div>)/);
    assert.ok(band.includes('目安です。対象：令和8年分（2026年12月に行う年末調整）／最終確認日 2026-11-30<br>※当サイトのツールにはプロモーション（PR）を含みます'), 'band');
    assert.strictEqual((attr(h, /(<nav\b[\s\S]*?<\/nav>)/).match(/aria-current="page"/g) || []).length, 1);
    const faq = ldBlocks(h).find((x) => x['@type'] === 'FAQPage'); const sec = attr(h, /(<section class="card" id="faq"[\s\S]*?<\/section>)/);
    const qs = [...sec.matchAll(/<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map((m) => [plain(m[1].replace(/<wbr>/g, '')), plain(m[2])]);
    assert.strictEqual(faq.mainEntity.length, 3); assert.deepStrictEqual(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]), qs);
  });
});
c('P3 sources: nta only, planned 7 URLs; table == salary - 740,000 and 890,000 limit', () => {
  const h = gh(KNEN); const src = attr(stripComments(h), /(<details class="acc" id="sources">[\s\S]*?<\/details>)/);
  const ext = [...src.matchAll(/<a\b[^>]*href="(https?:[^"]*)"/g)].map((m) => m[1]);
  assert.strictEqual(ext.length, 7);
  ['shotoku/1175.htm', '2026kiso/index.htm', '2026kiso/pdf/0026005-024.pdf', 'gensen/pdf/2026bun_01.pdf', 'annai/1648_01.htm', 'shotoku/2030.htm', 'shotoku/1155.htm'].forEach((u) => assert.ok(ext.some((x) => x.endsWith(u)), 'source ' + u));
  const s4 = attr(h, /(<section class="card" id="s4"[\s\S]*?<\/section>)/);
  const rows = [...s4.matchAll(/<tr><td>([0-9,]+)円<\/td><td>([0-9,]+)円<\/td><td>([^<]*)<\/td><\/tr>/g)];
  assert.strictEqual(rows.length, 4);
  rows.forEach((m) => { const sal = +m[1].replace(/,/g, ''); const inc = +m[2].replace(/,/g, ''); assert.strictEqual(inc, sal - 740000); assert.strictEqual(m[3].startsWith('当たる'), inc <= 890000, m[0]); });
  const s1 = attr(h, /(<section class="card" id="s1"[\s\S]*?<\/section>)/); assert.ok(s1.includes('163万円−74万円＝89万円'));
});
c('P4 cross links: planned internal articles; kinro / fuyo link to it once; no claim about numbers printed on the R8 form', () => {
  const m = mainOf(gh(KNEN));
  const hs = [...new Set([...m.matchAll(/<a\b[^>]*?\bhref="(\.\.\/[a-z0-9-]+\/)"/g)].map((x) => x[1]))];
  assert.deepStrictEqual(hs.slice().sort(), ['../furusato-onestop/', '../kakemochi-nencho/', '../kinro-gakusei-kojo/', '../nencho-kekka-kakunin/', '../nenmatsu-chosei-miss/']);
  hs.forEach((x) => assert.ok(rsl(KNEN + 'index.html', x), '-> ' + x));
  ['kinro-gakusei-kojo', 'fuyo-kojo-shinkokusho'].forEach((g) => assert.strictEqual((mainOf(gh('guides/' + g + '/')).match(/href="\.\.\/nencho-kinro-gakusei\/"/g) || []).length, 1, g));
  const body = plain(m); assert.ok(!/裏面[^。]*(85万|150万)/.test(body), 'form back-side numbers');
});
c('Q3 sources: nta only, planned 11 URLs; table rows', () => {
  const h = gh(KMEN); const src = attr(stripComments(h), /(<details class="acc" id="sources">[\s\S]*?<\/details>)/);
  const ext = [...src.matchAll(/<a\b[^>]*href="(https?:[^"]*)"/g)].map((m) => m[1]);
  assert.strictEqual(ext.length, 11);
  ['annai/1648_01.htm', 'gensen/2665.htm', 'gensen/2520.htm', 'gensen/2511.htm', 'gensen/2514.htm', 'gensen/2674.htm', 'shotoku/1910.htm', 'shotoku/1900.htm', 'shotoku/2030.htm', 'shotoku/1155.htm', '2026kiso/pdf/0026005-024.pdf'].forEach((u) => assert.ok(ext.some((x) => x.endsWith(u)), 'source ' + u));
  const s1 = attr(h, /(<section class="card" id="s1"[\s\S]*?<\/section>)/); assert.deepStrictEqual([...s1.matchAll(/<tr><td>([^<]*)<\/td>/g)].map((x) => x[1]), ['主たる給与', '従たる給与']);
  const s2 = attr(h, /(<section class="card" id="s2"[\s\S]*?<\/section>)/); assert.strictEqual((s2.match(/<tr><td>/g) || []).length, 4);
});
c('Q4 cross links: planned internal articles; kakemochi-tax-guide / resort / gensen-checklist link to it once', () => {
  const m = mainOf(gh(KMEN));
  const hs = [...new Set([...m.matchAll(/<a\b[^>]*?\bhref="(\.\.\/[a-z0-9-]+\/)"/g)].map((x) => x[1]))];
  assert.deepStrictEqual(hs.slice().sort(), ['../furusato-onestop/', '../fuyo-kojo-shinkokusho/', '../gensen-todokanai/', '../nencho-kinro-gakusei/', '../resort-baito-gakusei/', '../yameta-baito-nencho/']);
  hs.forEach((x) => assert.ok(rsl(KMEN + 'index.html', x), '-> ' + x));
  assert.ok(/<a href="\.\.\/resort-baito-gakusei\/">[^<]*<\/a>[^。<]*（この記事は広告を含みます）/.test(m), 'PR note on resort link');
  ['kakemochi-tax-guide', 'resort-baito-gakusei'].forEach((g) => assert.strictEqual((mainOf(gh('guides/' + g + '/')).match(/href="\.\.\/kakemochi-nencho\/"/g) || []).length, 1, g));
  assert.strictEqual((rd(GCL + 'index.html').match(/href="\.\.\/guides\/kakemochi-nencho\/"/g) || []).length, 1, 'gensen-checklist');
});

// ---- 年末調整の結果の確かめ方（2026-12-01 追加）。Y1〜Y4 ----
c('Y1 ds, canonical/og:url, sitemap 2nd from last + lastmod, tools link + ItemList 30th, count text, dates', () => {
  const h = gh(KKAK); assert.strictEqual(css(h), css(rd('about/index.html')));
  assert.strictEqual(attr(h, /<link rel="canonical" href="([^"]*)"/), BASE + KKAK);
  assert.strictEqual(attr(h, /<meta property="og:url" content="([^"]*)"/), BASE + KKAK);
  const sm = rd('sitemap.xml'); const locs = [...sm.matchAll(/<loc>([^<]*)<\/loc>/g)].map((x) => x[1]);
  assert.strictEqual(locs.length, 36); assert.strictEqual(locs[locs.length - 3], BASE + KKAK);
  const b = sm.match(ymdRe(BASE + KKAK)); assert.ok(b); assert.strictEqual(b[1], '2026-12-01');
  const ld = ldBlocks(rd('tools/index.html'))[0].mainEntity; assert.strictEqual(ld.numberOfItems, 33); assert.strictEqual(ld.itemListElement[29].url, BASE + KKAK); assert.strictEqual(ld.itemListElement[29].position, 30);
  const t = stripComments(rd('tools/index.html')); assert.ok(t.includes('href="../' + KKAK + '"'));
  assert.ok(t.includes('全' + GUIDE_DIRS.length + '本') && t.includes('解説記事' + GUIDE_DIRS.length + '本'), 'guide count text');
  const art = ldBlocks(h)[0]; assert.strictEqual(art.datePublished, '2026-12-01'); assert.strictEqual(art.dateModified, '2026-12-01');
  assert.ok(h.includes('<span class="nw">公開日 2026-12-01</span> ／ <span class="nw">最終確認日 2026-12-01</span>') && h.includes('最終更新日: <span class="nw">2026-12-01</span>'));
});
c('Y2 band, nav current, no ad / affiliate markup, go-d PR on the kakemochi card', () => {
  const h = gh(KKAK); const markup = h.replace(/<style>[\s\S]*?<\/style>/, '');
  ['links-config.js', 'px.a8.net', 'a8mat', 'rel="sponsored', 'class="pr-', 'prCards', 'ad-slot'].forEach((w) => assert.ok(!markup.includes(w), 'has ' + w));
  const band = attr(h, /(<div class="band"[\s\S]*?<\/div>)/);
  assert.ok(band.includes('目安です。対象：令和8年分（2026年12月に行う年末調整）／最終確認日 2026-12-01<br>※当サイトのツールにはプロモーション（PR）を含みます'), 'band');
  assert.strictEqual((attr(h, /(<nav\b[\s\S]*?<\/nav>)/).match(/aria-current="page"/g) || []).length, 1);
  const cards = [...markup.matchAll(/<a class="go" href="\.\.\/\.\.\/kakemochi\/">[\s\S]*?<\/a>/g)];
  assert.strictEqual(cards.length, 2); cards.forEach((m) => assert.ok(m[0].includes('結果によってPR（広告）が表示されることがあります'), 'go-d PR'));
});
c('Y3 sources: nta only, planned 11 URLs; example table follows R8 rules (X-740,000; 1,040,000 + 270,000 only if <= 890,000)', () => {
  const h = gh(KKAK); const src = attr(stripComments(h), /(<details class="acc" id="sources">[\s\S]*?<\/details>)/);
  const ext = [...src.matchAll(/<a\b[^>]*href="(https?:[^"]*)"/g)].map((m) => m[1]);
  assert.strictEqual(ext.length, 11);
  ['hotei/tebiki2026/index.htm', 'gensen/nencho2026/01.htm', 'gensen/2026kaisei.pdf', '2026kiso/pdf/0026005-024.pdf', 'hotei/7411.htm', 'gensen/2665.htm', 'shotoku/1175.htm', 'shotoku/1199.htm', 'shotoku/2030.htm', 'shotoku/1900.htm', 'shotoku/1155.htm'].forEach((u) => assert.ok(ext.some((x) => x.endsWith(u)), 'source ' + u));
  const s3 = attr(h, /(<section class="card" id="s3"[\s\S]*?<\/section>)/);
  const rows = [...s3.matchAll(/<tr><td>([0-9,]+)円<\/td><td>([0-9,]+)円<\/td><td>([^<]*)<\/td><td>([0-9,]+)円<\/td><\/tr>/g)];
  assert.strictEqual(rows.length, 4);
  const n = (x) => +x.replace(/,/g, '');
  rows.forEach((m) => { const inc = n(m[2]); assert.strictEqual(inc, n(m[1]) - 740000, m[0]); const st = inc <= 890000; assert.strictEqual(m[3] === '○', st, m[0]); assert.strictEqual(n(m[4]), 1040000 + (st ? 270000 : 0), m[0]); });
  assert.ok(s3.includes('163万円−74万円＝89万円'));
});
c('Y4 cross links: planned internal articles, links to nencho-kinro-gakusei and gensen-checklist; existing pages link to it once; hedged re-adjustment', () => {
  const m = mainOf(gh(KKAK));
  const hs = [...new Set([...m.matchAll(/<a\b[^>]*?\bhref="(\.\.\/[a-z0-9-]+\/)"/g)].map((x) => x[1]))];
  assert.deepStrictEqual(hs.slice().sort(), ['../gensen-choshu-hyo/', '../kakemochi-nencho/', '../kanpu-shinkoku-sumaho/', '../kinro-gakusei-kojo/', '../nencho-kinro-gakusei/', '../nenmatsu-chosei-miss/']);
  hs.forEach((x) => assert.ok(rsl(KKAK + 'index.html', x), '-> ' + x));
  [...m.matchAll(/<a\b[^>]*?\bhref="\.\.\/[a-z0-9-]+\/"[^>]*>([^<]*)<\/a>/g)].forEach((x) => assert.ok(!/\d/.test(x[1]), 'link text has digits ' + x[1]));
  assert.ok(m.includes('href="../../gensen-checklist/"'), 'tool link');
  ['nencho-kinro-gakusei', 'gensen-choshu-hyo'].forEach((g) => assert.strictEqual((mainOf(gh('guides/' + g + '/')).match(/href="\.\.\/nencho-kekka-kakunin\/"/g) || []).length, 1, g));
  assert.strictEqual((rd(GCL + 'index.html').match(/href="\.\.\/guides\/nencho-kekka-kakunin\/"/g) || []).length, 1, 'gensen-checklist');
  const ss = sentences(gh(KKAK));
  ss.filter((x) => x.includes('950,000円') && !x.includes('勤務先に確認')).forEach((x) => assert.ok(/改正前|令和8年度税制改正の前/.test(x), 'old value ' + x));
  ss.filter((x) => x.includes('翌年1月末日')).forEach((x) => assert.ok(/異動/.test(x), 'redo deadline only for 異動: ' + x));
  assert.ok(ss.some((x) => x.includes('応じるかどうか') && x.includes('勤務先に確認')), 'redo left to employer');
});

// ---- ツール 確定申告が要るかチェック（2026-12-01 追加）。S1〜S3。判定は shinkoku-check/tests で検査 ----
c('S1 shinkoku-check: ds == root, canonical/og:url, sitemap after gensen-checklist + lastmod (2026-12-03 filing deadline), tools tax list + ItemList 31st, count text', () => {
  const h = rd(SKC + 'index.html'); assert.strictEqual(css(h), css(rd('index.html')));
  assert.strictEqual(attr(h, /<link rel="canonical" href="([^"]*)"/), BASE + SKC);
  assert.strictEqual(attr(h, /<meta property="og:url" content="([^"]*)"/), BASE + SKC);
  const sm = rd('sitemap.xml'); const locs = [...sm.matchAll(/<loc>([^<]*)<\/loc>/g)].map((x) => x[1]);
  assert.strictEqual(locs[locs.indexOf(BASE + GCL) + 1], BASE + SKC);
  const b = sm.match(new RegExp('<loc>' + (BASE + SKC).replace(/[.\/]/g, '\\$&') + '</loc>\\s*<lastmod>([^<]*)</lastmod>')); assert.ok(b); assert.strictEqual(b[1], '2026-12-03');
  const ld = ldBlocks(rd('tools/index.html'))[0].mainEntity; assert.strictEqual(ld.itemListElement[30].url, BASE + SKC); assert.strictEqual(ld.itemListElement[30].position, 31);
  const t = stripComments(rd('tools/index.html')); assert.ok(t.includes('計算ツール' + TOOL_DIRS.length + '本'), 'tool count text');
  const tax = attr(t, /(<section class="card" id="cat-tax"[\s\S]*?<\/section>)/); assert.ok(tax.includes('href="../' + SKC + '"'), 'in tax list');
});
c('S2 shinkoku-check: no PR / affiliate / ad markup, footer, nav, rel aside resolves, no stray root files, band', () => {
  const h = rd(SKC + 'index.html'); const markup = h.replace(/<style>[\s\S]*?<\/style>/, '');
  ['links-config.js', 'prCards', 'px.a8.net', 'a8mat', 'rel="sponsored', 'ad-slot', 'shareX'].forEach((w) => assert.ok(!markup.includes(w), 'has ' + w));
  ['sitemap.xml', 'robots.txt', '.nojekyll', 'links-config.js'].forEach((f) => assert.ok(!fs.existsSync(path.join(root, SKC, f)), f));
  const m = h.match(/<p class="foot-links">([\s\S]*?)<\/p>/); ['../privacy/', '../about/', '../tools/'].forEach((x) => assert.ok(m[1].includes('href="' + x + '"'), x));
  assert.ok(h.includes('<a href="./" aria-current="page">確定申告チェック</a>'));
  const aside = h.match(/<aside class="rel"[\s\S]*?<\/aside>/)[0]; [...aside.matchAll(/<a href="([^"]*)"/g)].forEach((x) => assert.ok(resolves(SKC + 'index.html', x[1]), x[1]));
  [...h.matchAll(/<a\b[^>]*href="(\.\.\/[^"#]*)"/g)].forEach((x) => assert.ok(resolves(SKC + 'index.html', x[1]), x[1]));
  assert.ok(h.includes('目安です。対象：令和8年分（2026年1〜12月の給与）の確定申告／最終確認日 2026-12-03<br>※当サイトのツールにはプロモーション（PR）を含みます'));
});
c('S3 shinkoku-check: kakemochi-nencho / nencho-kekka-kakunin / gensen-checklist link to it once; only the confirmed deadline, no filing-period start date', () => {
  ['guides/kakemochi-nencho/', KKAK].forEach((g) => assert.strictEqual((mainOf(gh(g)).match(/href="\.\.\/\.\.\/shinkoku-check\/"/g) || []).length, 1, g));
  assert.strictEqual((rd(GCL + 'index.html').match(/href="\.\.\/shinkoku-check\/"/g) || []).length, 1, 'gensen-checklist');
  const h = rd(SKC + 'index.html'); ['2月16日', '受付開始'].forEach((w) => assert.ok(!h.includes(w), 'has ' + w));
  [...h.matchAll(/令和9年3月[^。<']*/g)].forEach((m) => assert.ok(m[0].startsWith('令和9年3月15日（月）'), 'deadline form ' + m[0]));
});

// ---- 年の途中でバイトを辞めた学生の年末調整と確定申告（2026-12-02 追加）。Z1〜Z4 ----
c('Z1 ds, canonical/og:url, sitemap 2nd from last + lastmod, tools link + ItemList 32nd, count text, dates', () => {
  const h = gh(YMEN); assert.strictEqual(css(h), css(rd('about/index.html')));
  assert.strictEqual(attr(h, /<link rel="canonical" href="([^"]*)"/), BASE + YMEN);
  assert.strictEqual(attr(h, /<meta property="og:url" content="([^"]*)"/), BASE + YMEN);
  const sm = rd('sitemap.xml'); const locs = [...sm.matchAll(/<loc>([^<]*)<\/loc>/g)].map((x) => x[1]);
  assert.strictEqual(locs.length, 36); assert.strictEqual(locs[locs.length - 2], BASE + YMEN);
  const b = sm.match(ymdRe(BASE + YMEN)); assert.ok(b); assert.strictEqual(b[1], '2026-12-02');
  const ld = ldBlocks(rd('tools/index.html'))[0].mainEntity; assert.strictEqual(ld.numberOfItems, 33); assert.strictEqual(ld.itemListElement[31].url, BASE + YMEN); assert.strictEqual(ld.itemListElement[31].position, 32);
  const t = stripComments(rd('tools/index.html')); assert.ok(t.includes('href="../' + YMEN + '"'));
  assert.ok(t.includes('全' + GUIDE_DIRS.length + '本') && t.includes('解説記事' + GUIDE_DIRS.length + '本'), 'guide count text');
  const art = ldBlocks(h)[0]; assert.strictEqual(art.datePublished, '2026-12-02'); assert.strictEqual(art.dateModified, '2026-12-02');
  assert.ok(h.includes('<span class="nw">公開日 2026-12-02</span> ／ <span class="nw">最終確認日 2026-12-02</span>') && h.includes('最終更新日: <span class="nw">2026-12-02</span>'));
});
c('Z2 band, nav current, no ad / affiliate markup, FAQ == JSON-LD', () => {
  const h = gh(YMEN); const markup = h.replace(/<style>[\s\S]*?<\/style>/, '');
  ['links-config.js', 'px.a8.net', 'a8mat', 'rel="sponsored', 'class="pr-', 'prCards', 'ad-slot'].forEach((w) => assert.ok(!markup.includes(w), 'has ' + w));
  const band = attr(h, /(<div class="band"[\s\S]*?<\/div>)/);
  assert.ok(band.includes('目安です。対象：令和8年（2026年）の途中でバイトを辞めた人の年末調整と確定申告／最終確認日 2026-12-02<br>※当サイトのツールにはプロモーション（PR）を含みます'), 'band');
  assert.strictEqual((attr(h, /(<nav\b[\s\S]*?<\/nav>)/).match(/aria-current="page"/g) || []).length, 1);
  const faq = ldBlocks(h).find((x) => x['@type'] === 'FAQPage'); const sec = attr(h, /(<section class="card" id="faq"[\s\S]*?<\/section>)/);
  const qs = [...sec.matchAll(/<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map((m) => [plain(m[1].replace(/<wbr>/g, '')), plain(m[2])]);
  assert.strictEqual(faq.mainEntity.length, 3); assert.deepStrictEqual(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]), qs);
});
c('Z3 sources: nta only, planned 12 URLs; table has 5 rows citing No.2665 / No.2674', () => {
  const h = gh(YMEN); const src = attr(stripComments(h), /(<details class="acc" id="sources">[\s\S]*?<\/details>)/);
  const ext = [...src.matchAll(/<a\b[^>]*href="(https?:[^"]*)"/g)].map((m) => m[1]);
  assert.strictEqual(ext.length, 12);
  ['gensen/2665.htm', 'gensen/2674.htm', 'shotoku/1910.htm', '2026kiso/pdf/0026005-024.pdf', 'gensen/2026kaisei.pdf', 'gensen/nencho2026/01.htm', 'hotei/tebiki2026/index.htm', 'hotei/7411.htm', 'shotoku/1900.htm', 'shotoku/2030.htm', 'shotoku/1155.htm', 'shinkoku/tokushu/index.htm'].forEach((u) => assert.ok(ext.some((x) => x.endsWith(u)), 'source ' + u));
  const s1 = attr(h, /(<section class="card" id="s1"[\s\S]*?<\/section>)/);
  assert.strictEqual((s1.match(/<tr><td>/g) || []).length, 5);
  assert.ok(s1.includes('No.2674') && s1.includes('No.2665') && s1.includes('136万円以下'));
});
c('Z4 cross links: planned internal articles; kakemochi-nencho / shinkoku-check link to it once; hedged statements', () => {
  const m = mainOf(gh(YMEN));
  const hs = [...new Set([...m.matchAll(/<a\b[^>]*?\bhref="(\.\.\/[a-z0-9-]+\/)"/g)].map((x) => x[1]))];
  assert.deepStrictEqual(hs.slice().sort(), ['../furusato-onestop/', '../gensen-todokanai/', '../kakemochi-nencho/', '../kanpu-shinkoku-sumaho/', '../nencho-kekka-kakunin/', '../nenmatsu-chosei-miss/']);
  hs.forEach((x) => assert.ok(rsl(YMEN + 'index.html', x), '-> ' + x));
  [...m.matchAll(/<a\b[^>]*?\bhref="\.\.\/[a-z0-9-]+\/"[^>]*>([^<]*)<\/a>/g)].forEach((x) => assert.ok(!/\d/.test(x[1]), 'link text has digits ' + x[1]));
  assert.ok(m.includes('href="../../shinkoku-check/"') && m.includes('href="../../gensen-checklist/"'), 'tool links');
  assert.strictEqual((mainOf(gh(KMEN)).match(/href="\.\.\/yameta-baito-nencho\/"/g) || []).length, 1, 'kakemochi-nencho');
  const s2 = attr(gh(KMEN), /(<section class="card" id="s2"[\s\S]*?<\/section>)/); assert.ok(s2.includes('href="../yameta-baito-nencho/"'), 'kakemochi-nencho table section');
  assert.strictEqual((rd(SKC + 'index.html').match(/href="\.\.\/guides\/yameta-baito-nencho\/"/g) || []).length, 1, 'shinkoku-check');
  const ss = sentences(gh(YMEN));
  ss.filter((x) => x.includes('136万円以下')).forEach((x) => assert.ok(/見込み|No\.2665|総額|条件|当たる/.test(x), '136 hedge: ' + x));
  ss.filter((x) => x.includes('11月30日以前') && /入って|適用/.test(x)).forEach((x) => assert.ok(/最後の給与|Q1-3|Q7-1/.test(x), '11/30 basis: ' + x));
  assert.ok(ss.some((x) => x.includes('辞めた日ではなく') && x.includes('最後の給与を支払った日')), 'basis is last payment date');
  assert.ok(ss.some((x) => x.includes('源泉徴収税額') && x.includes('0円') && x.includes('ありません')), 'zero withholding note');
  ['2月16日', '入力マニュアルに従って'].forEach((w) => assert.ok(!m.includes(w), 'unconfirmed ' + w));
});

// ---- 学生が医療費控除を受けるとき（2026-12-03 追加）。M1〜M4 ----
c('M1 ds, canonical/og:url, sitemap last + lastmod, tools link + ItemList 33rd, count text, dates', () => {
  const h = gh(IRYO); assert.strictEqual(css(h), css(rd('about/index.html')));
  assert.strictEqual(attr(h, /<link rel="canonical" href="([^"]*)"/), BASE + IRYO);
  assert.strictEqual(attr(h, /<meta property="og:url" content="([^"]*)"/), BASE + IRYO);
  const sm = rd('sitemap.xml'); const locs = [...sm.matchAll(/<loc>([^<]*)<\/loc>/g)].map((x) => x[1]);
  assert.strictEqual(locs.length, 36); assert.strictEqual(locs[locs.length - 1], BASE + IRYO);
  const b = sm.match(ymdRe(BASE + IRYO)); assert.ok(b); assert.strictEqual(b[1], '2026-12-03');
  const ld = ldBlocks(rd('tools/index.html'))[0].mainEntity; assert.strictEqual(ld.numberOfItems, 33); assert.strictEqual(ld.itemListElement[32].url, BASE + IRYO); assert.strictEqual(ld.itemListElement[32].position, 33);
  const t = stripComments(rd('tools/index.html')); assert.ok(t.includes('href="../' + IRYO + '"'));
  assert.ok(t.includes('全' + GUIDE_DIRS.length + '本') && t.includes('解説記事' + GUIDE_DIRS.length + '本'), 'guide count text');
  const art = ldBlocks(h)[0]; assert.strictEqual(art.datePublished, '2026-12-03'); assert.strictEqual(art.dateModified, '2026-12-03');
  assert.ok(h.includes('<span class="nw">公開日 2026-12-03</span> ／ <span class="nw">最終確認日 2026-12-03</span>') && h.includes('最終更新日: <span class="nw">2026-12-03</span>'));
});
c('M2 band, nav current, no ad / affiliate markup, FAQ == JSON-LD', () => {
  const h = gh(IRYO); const markup = h.replace(/<style>[\s\S]*?<\/style>/, '');
  ['links-config.js', 'px.a8.net', 'a8mat', 'rel="sponsored', 'class="pr-', 'prCards', 'ad-slot'].forEach((w) => assert.ok(!markup.includes(w), 'has ' + w));
  const band = attr(h, /(<div class="band"[\s\S]*?<\/div>)/);
  assert.ok(band.includes('目安です。対象：令和8年（2026年1〜12月）に医療費を支払った学生の所得税の医療費控除／最終確認日 2026-12-03<br>※当サイトのツールにはプロモーション（PR）を含みます'), 'band');
  assert.strictEqual((attr(h, /(<nav\b[\s\S]*?<\/nav>)/).match(/aria-current="page"/g) || []).length, 1);
  const faq = ldBlocks(h).find((x) => x['@type'] === 'FAQPage'); const sec = attr(h, /(<section class="card" id="faq"[\s\S]*?<\/section>)/);
  const qs = [...sec.matchAll(/<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map((m) => [plain(m[1].replace(/<wbr>/g, '')), plain(m[2])]);
  assert.strictEqual(faq.mainEntity.length, 3); assert.deepStrictEqual(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]), qs);
});
c('M3 sources: nta only, planned 19 URLs; s1 table == R8 formula (No.1410 / No.1120 / No.1199); worked example', () => {
  const h = gh(IRYO); const src = attr(stripComments(h), /(<details class="acc" id="sources">[\s\S]*?<\/details>)/);
  const ext = [...src.matchAll(/<a\b[^>]*href="(https?:[^"]*)"/g)].map((m) => m[1]);
  assert.strictEqual(ext.length, 19); ext.forEach((x) => assert.strictEqual(new URL(x).hostname, 'www.nta.go.jp'));
  ['shotoku/1120.htm', 'shotoku/1120_qa.htm', 'shotoku/1122.htm', 'shotoku/1128.htm', 'shotoku/1129.htm', 'shotoku/1131.htm', 'shitsugi/shotoku/05/58.htm', 'shitsugi/shotoku/05/24.htm', 'shitsugi/shotoku/05/26.htm', 'shitsugi/shotoku/05/28.htm', 'shitsugi/shotoku/05/61.htm', 'yogo/senmon.htm', 'shotoku/1410.htm', 'shotoku/1199.htm', 'shotoku/2030.htm', 'shotoku/1900.htm', 'shotoku/1155.htm', 'keisubetsu/iryou-koujo.htm', 'shinkoku/tokushu/index.htm'].forEach((u) => assert.ok(ext.some((x) => x.endsWith(u)), 'source ' + u));
  const s1 = attr(h, /(<section class="card" id="s1"[\s\S]*?<\/section>)/);
  const rows = [...attr(s1, /(<tbody>[\s\S]*?<\/tbody>)/).matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) => [...m[1].matchAll(/<td>([^<]*)<\/td>/g)].map((x) => Number(x[1].replace(/[,円]/g, ''))));
  assert.strictEqual(rows.length, 4);
  rows.forEach(([pay, G, floor5, T]) => {
    const g = pay < 741000 ? 0 : pay - 740000; assert.ok(pay < 2191000);
    assert.strictEqual(G, g, 'G ' + pay); assert.ok(G < 2000000); assert.strictEqual(floor5, Math.floor(g * 5 / 100), '5% ' + pay); assert.strictEqual(T, Math.max(0, g - 1040000), 'T ' + pay);
  });
  assert.ok(rows.some((r) => r[0] === 1780000 && r[3] === 0), '178 row');
  const p = plain(s1); assert.ok(p.includes('150,000円−63,000円＝87,000円') && p.includes('220,000円から133,000円'), 'worked example');
  assert.strictEqual(150000 - Math.floor((2000000 - 740000) * 5 / 100), 87000); assert.strictEqual(2000000 - 740000 - 1040000 - 87000, 133000);
  const s2 = attr(h, /(<section class="card" id="s2"[\s\S]*?<\/section>)/); assert.strictEqual((s2.match(/<tr><td>/g) || []).length, 5);
});
c('M4 cross links: planned internal articles; shinkoku-check / furusato-onestop link to it once; hedged statements', () => {
  const m = mainOf(gh(IRYO));
  const hs = [...new Set([...m.matchAll(/<a\b[^>]*?\bhref="(\.\.\/[a-z0-9-]+\/)"/g)].map((x) => x[1]))];
  assert.deepStrictEqual(hs.slice().sort(), ['../furusato-onestop/', '../gensen-todokanai/', '../kanpu-shinkoku-sumaho/']);
  hs.forEach((x) => assert.ok(rsl(IRYO + 'index.html', x), '-> ' + x));
  [...m.matchAll(/<a\b[^>]*?\bhref="\.\.\/[a-z0-9-]+\/"[^>]*>([^<]*)<\/a>/g)].forEach((x) => assert.ok(!/\d/.test(x[1]), 'link text has digits ' + x[1]));
  assert.ok((m.match(/href="\.\.\/\.\.\/shinkoku-check\/"/g) || []).length >= 4, 'tool links');
  assert.strictEqual((rd(SKC + 'index.html').match(/href="\.\.\/guides\/iryohi-kojo-gakusei\/"/g) || []).length, 1, 'shinkoku-check');
  assert.strictEqual((mainOf(gh(ONES)).match(/href="\.\.\/iryohi-kojo-gakusei\/"/g) || []).length, 1, 'furusato-onestop');
  const ss = sentences(gh(IRYO));
  ss.filter((x) => x.includes('178万円以下')).forEach((x) => assert.ok(/0円/.test(x), '178 needs 0 yen: ' + x));
  ss.filter((x) => x.includes('5%') && x.includes('10万円')).forEach((x) => assert.ok(/200万円未満|総所得金額等/.test(x), '5% condition: ' + x));
  assert.ok(ss.some((x) => x.includes('源泉徴収税額') && x.includes('0円') && /ありません/.test(x)), 'zero withholding note');
  assert.ok(ss.some((x) => x.includes('通常の医療費控除との選択') && x.includes('両方は受けられません')), 'self-medication is either/or');
  ss.filter((x) => x.includes('3月15日')).forEach((x) => assert.ok(x.includes('確定申告をしなければならない人') && x.includes('令和9年3月15日（月）'), '3/15 scope: ' + x));
  ss.filter((x) => x.includes('更正の請求') && x.includes('寄附金控除')).forEach((x) => assert.ok(x.includes('変わらない場合') || x.includes('見込額'), 'correction caveat: ' + x));
  ['2月16日', '入力マニュアルに従って', '住民税も安く', '住民税が下が'].forEach((w) => assert.ok(!m.includes(w), 'unconfirmed ' + w));
});

console.log('pass ' + pass + ' / fail ' + fail);
if (fail) process.exit(1);
