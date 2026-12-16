import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WEN_SI_XIU_PILLARS,
  WEN_SI_XIU_ORDER,
  WEN_SI_XIU_CSS,
  WEN_SI_XIU_STYLE_PATH,
  escapeHtml,
  classifyRouteToPillar,
  renderWenSiXiuStrip,
} from '../src/wen-si-xiu-ux.mjs';

test('WEN_SI_XIU_PILLARS is deeply frozen and defines canonical three-wisdom spine', () => {
  assert.deepEqual(WEN_SI_XIU_ORDER, ['wen', 'si', 'xiu']);
  assert.equal(Object.isFrozen(WEN_SI_XIU_PILLARS), true);
  assert.equal(Object.isFrozen(WEN_SI_XIU_PILLARS.wen), true);
  assert.equal(Object.isFrozen(WEN_SI_XIU_PILLARS.wen.routes), true);
  assert.equal(Object.isFrozen(WEN_SI_XIU_PILLARS.xiu.desktopTabs), true);

  assert.throws(() => {
    WEN_SI_XIU_PILLARS.wen.routes.push('/hacked');
  }, TypeError);

  assert.deepEqual(WEN_SI_XIU_PILLARS.wen.routes, [
    '/zh/library',
    '/canon/zh',
    '/resources/search',
    '/explore',
    '/explore?kind=school',
    '/films',
    '/videos',
    '/zh/articles',
  ]);
  assert.deepEqual(WEN_SI_XIU_PILLARS.si.routes, [
    '/zh/practice',
    '/practice/timer',
    '/practice/chant',
    '/practice/sounds',
    '/practice/history',
    '/whitepaper',
  ]);
  assert.deepEqual(WEN_SI_XIU_PILLARS.xiu.routes, [
    '/monastery',
    '/monastery/earth',
  ]);
  assert.deepEqual(WEN_SI_XIU_PILLARS.xiu.desktopTabs, [
    'zen',
    'builder',
    'avatar',
    'notes',
  ]);
});

test('classifyRouteToPillar maps all wen web routes accurately', () => {
  const cases = [
    ['/zh/library', 'wen', '闻 · 资料库', '/zh/library'],
    ['/en/library/sub', 'wen', '闻 · 资料库', '/zh/library'],
    ['/canon/zh', 'wen', '闻 · 大藏经', '/canon/zh'],
    ['/canon/zh/T08n0235', 'wen', '闻 · 大藏经', '/canon/zh'],
    ['/resources/search?q=心经', 'wen', '闻 · 典籍检索', '/resources/search'],
    ['/explore', 'wen', '闻 · 祖师大德', '/explore'],
    ['/explore?kind=school', 'wen', '闻 · 宗派导览', '/explore?kind=school'],
    ['/explore/schools/chan', 'wen', '闻 · 宗派导览', '/explore?kind=school'],
    ['/films', 'wen', '闻 · 佛教影视', '/films'],
    ['/videos', 'wen', '闻 · 视频精选100', '/videos'],
    ['/zh/articles', 'wen', '闻 · 文章', '/zh/articles'],
    ['/zh/articles/xuanzang-translation', 'wen', '闻 · 文章', '/zh/articles'],
    ['https://dharmagate.us/explore?kind=school&page=2', 'wen', '闻 · 宗派导览', '/explore?kind=school'],
    ['http://127.0.0.1:8787/canon/zh/T0235', 'wen', '闻 · 大藏经', '/canon/zh'],
  ];

  for (const [input, expectedPillar, expectedBreadcrumb, expectedCanonical] of cases) {
    const result = classifyRouteToPillar(input);
    assert.equal(result.pillar, expectedPillar, `input=${input}`);
    assert.equal(result.breadcrumb, expectedBreadcrumb, `input=${input}`);
    assert.equal(result.canonicalRoute, expectedCanonical, `input=${input}`);
    assert.equal(result.matched, true, `input=${input}`);
  }
});

test('classifyRouteToPillar maps all si web routes accurately', () => {
  const cases = [
    ['/zh/practice', 'si', '思 · 修学应用', '/zh/practice'],
    ['/practice/timer', 'si', '思 · 禅修计时', '/practice/timer'],
    ['/practice/chant', 'si', '思 · 诵经持念', '/practice/chant'],
    ['/practice/sounds', 'si', '思 · 梵呗法音', '/practice/sounds'],
    ['/practice/history', 'si', '思 · 修持记录', '/practice/history'],
    ['/whitepaper', 'si', '思 · 白皮书', '/whitepaper'],
    ['/whitepaper.html', 'si', '思 · 白皮书', '/whitepaper'],
    [new URL('https://dharmagate.us/practice/chant?sutra=heart'), 'si', '思 · 诵经持念', '/practice/chant'],
    [{ pathname: '/practice/timer', search: '?minutes=15' }, 'si', '思 · 禅修计时', '/practice/timer'],
  ];

  for (const [input, expectedPillar, expectedBreadcrumb, expectedCanonical] of cases) {
    const result = classifyRouteToPillar(input);
    assert.equal(result.pillar, expectedPillar, `input=${String(input)}`);
    assert.equal(result.breadcrumb, expectedBreadcrumb, `input=${String(input)}`);
    assert.equal(result.canonicalRoute, expectedCanonical, `input=${String(input)}`);
    assert.equal(result.matched, true);
  }
});

test('classifyRouteToPillar maps xiu web routes and desktop tabs accurately', () => {
  const cases = [
    ['/monastery', 'xiu', '修 · 道场共修', '/monastery', 'web-route'],
    ['/monastery/earth', 'xiu', '修 · 地球道场', '/monastery/earth', 'web-route'],
    ['/monastery/earth?view=3d', 'xiu', '修 · 地球道场', '/monastery/earth', 'web-route'],
    ['zen', 'xiu', '修 · 禅修台', 'zen', 'desktop-tab'],
    ['ZEN', 'xiu', '修 · 禅修台', 'zen', 'desktop-tab'],
    ['builder', 'xiu', '修 · 道场营造', 'builder', 'desktop-tab'],
    ['tab:builder', 'xiu', '修 · 道场营造', 'builder', 'desktop-tab'],
    ['avatar', 'xiu', '修 · 数字行者', 'avatar', 'desktop-tab'],
    ['desktop:avatar', 'xiu', '修 · 数字行者', 'avatar', 'desktop-tab'],
    ['notes', 'xiu', '修 · 修学笔记', 'notes', 'desktop-tab'],
    [{ tab: 'notes' }, 'xiu', '修 · 修学笔记', 'notes', 'desktop-tab'],
  ];

  for (const [input, expectedPillar, expectedBreadcrumb, expectedCanonical, expectedKind] of cases) {
    const result = classifyRouteToPillar(input);
    assert.equal(result.pillar, expectedPillar, `input=${String(input)}`);
    assert.equal(result.breadcrumb, expectedBreadcrumb, `input=${String(input)}`);
    assert.equal(result.canonicalRoute, expectedCanonical, `input=${String(input)}`);
    assert.equal(result.kind, expectedKind, `input=${String(input)}`);
    assert.equal(result.matched, true);
  }
});

test('classifyRouteToPillar falls back cleanly for root and unknown inputs', () => {
  for (const input of ['/', '', null, undefined, '/nonexistent/path']) {
    const result = classifyRouteToPillar(input);
    assert.equal(result.pillar, 'wen');
    assert.ok(result.breadcrumb.startsWith('闻'));
    assert.equal(result.nextStep.pillar, 'si');
  }
});

test('next-step flow guidance follows wen -> si -> xiu -> wen progression', () => {
  const fromCanon = classifyRouteToPillar('/canon/zh');
  assert.equal(fromCanon.pillar, 'wen');
  assert.equal(fromCanon.nextStep.pillar, 'si');
  assert.equal(fromCanon.nextStep.href, '/practice/chant');

  const fromTimer = classifyRouteToPillar('/practice/timer');
  assert.equal(fromTimer.pillar, 'si');
  assert.equal(fromTimer.nextStep.pillar, 'xiu');
  assert.equal(fromTimer.nextStep.href, '/monastery');
  assert.equal(fromTimer.nextStep.desktopTab, 'notes');

  const fromMonastery = classifyRouteToPillar('/monastery');
  assert.equal(fromMonastery.pillar, 'xiu');
  assert.equal(fromMonastery.nextStep.pillar, 'wen');
  assert.equal(fromMonastery.nextStep.href, '/zh/library');

  const fromNotes = classifyRouteToPillar('notes');
  assert.equal(fromNotes.pillar, 'xiu');
  assert.equal(fromNotes.nextStep.pillar, 'wen');
  assert.equal(fromNotes.nextStep.href, '/resources/search');
});

test('renderWenSiXiuStrip renders 3-pillar pathway with exactly one aria-current="step"', () => {
  const html = renderWenSiXiuStrip({
    activeRoute: '/practice/chant',
    surface: 'web',
    status: { online: true, modelReady: true, modelName: 'Qwen3-TTS 0.6B' },
  });

  assert.match(html, /data-dg-wsx-pillar="si"/);
  assert.match(html, /data-dg-wsx-surface="web"/);
  assert.match(html, /data-dg-wsx-degraded="false"/);
  assert.match(html, /闻 · 听闻典籍与传记/);
  assert.match(html, /思 · 阅读观照与修持/);
  assert.match(html, /修 · 道场共修与记忆/);
  assert.match(html, /在线浏览器/);
  assert.match(html, /在线<\/span>/);
  assert.match(html, /模型就绪 · Qwen3-TTS 0\.6B/);

  const currentMatches = html.match(/aria-current="step"/g) || [];
  assert.equal(currentMatches.length, 1);
  assert.match(html, /data-dg-wsx-step="si"><a[^>]*aria-current="step"/);
  assert.doesNotMatch(html, /data-dg-wsx-banner="degraded"/);
});

test('renderWenSiXiuStrip renders explicit desktop offline & degradation banner', () => {
  const html = renderWenSiXiuStrip({
    activeRoute: 'zen',
    surface: 'desktop',
    status: {
      offline: true,
      degraded: true,
      degradedReason: '离线词法模式 · 未外发云端',
      remediation: '需安装 Qwen3-TTS 0.6B CustomVoice',
    },
  });

  assert.match(html, /data-dg-wsx-pillar="xiu"/);
  assert.match(html, /data-dg-wsx-surface="desktop"/);
  assert.match(html, /data-dg-wsx-degraded="true"/);
  assert.match(html, /本地离线客户端/);
  assert.match(html, /离线可用/);
  assert.match(html, /data-dg-wsx-tone="degraded"/);
  assert.match(html, /data-dg-wsx-banner="degraded" role="alert"/);
  assert.match(html, /离线词法模式 · 未外发云端/);
  assert.match(html, /需安装 Qwen3-TTS 0\.6B CustomVoice/);
  assert.match(html, /data-dg-wsx-tab="notes"/);

  // Default degradation reason when omitted
  const defaultDegraded = renderWenSiXiuStrip({
    activeRoute: '/zh/library',
    surface: 'desktop',
    status: { degraded: true },
  });
  assert.match(defaultDegraded, /离线词法模式 · 未外发云端/);
});

test('renderWenSiXiuStrip and escapeHtml prevent XSS and preserve strict CSP', () => {
  const payload = `"><script>alert('xss')</script><img src=x onerror="alert(1)">`;
  assert.equal(
    escapeHtml(payload),
    '&quot;&gt;&lt;script&gt;alert(&#39;xss&#39;)&lt;/script&gt;&lt;img src=x onerror=&quot;alert(1)&quot;&gt;',
  );

  const html = renderWenSiXiuStrip({
    activeRoute: payload,
    surface: payload,
    status: {
      degraded: true,
      degradedReason: payload,
      remediation: `<svg onload=alert(1)>`,
      modelLabel: `<b>bad</b>`,
      connectivityLabel: `'quoted' & <tag>`,
    },
  });

  assert.doesNotMatch(html, /<script/i);
  assert.doesNotMatch(html, /<img/i);
  assert.doesNotMatch(html, /<svg/i);
  assert.doesNotMatch(html, /<[^>]*\son[a-z]+\s*=/i);
  assert.doesNotMatch(html, /<[^>]*\sstyle\s*=/i);
  assert.match(html, /&lt;script&gt;alert\(&#39;xss&#39;\)&lt;\/script&gt;/);
  assert.match(html, /&lt;svg onload=alert\(1\)&gt;/);
  assert.match(html, /&lt;b&gt;bad&lt;\/b&gt;/);
});

test('WEN_SI_XIU_CSS adheres to Xuanzang 5-color palette, zero !important, reduced-motion, responsive, and strict scoping', () => {
  assert.equal(WEN_SI_XIU_STYLE_PATH, '/_dharmagate/ux/wen-si-xiu.css');

  // Xuanzang 5-color palette
  for (const hex of ['#f6f1e6', '#1f302b', '#2e4e42', '#9e5232', '#b2813f']) {
    assert.ok(WEN_SI_XIU_CSS.includes(hex), `Missing Xuanzang color ${hex}`);
  }

  // Zero !important
  assert.doesNotMatch(WEN_SI_XIU_CSS, /!important/i);

  // Reduced motion & responsive media queries
  assert.match(WEN_SI_XIU_CSS, /@media\(prefers-reduced-motion:reduce\)/);
  assert.match(WEN_SI_XIU_CSS, /@media\(max-width:600px\)/);

  // Every selector outside @media lines must be scoped to section[data-dg-wsx]
  const stripped = WEN_SI_XIU_CSS.replace(/\/\*[\s\S]*?\*\//g, '');
  const selectorBlocks = [...stripped.matchAll(/(?:^|[{}])\s*([^{}]+)\{/g)].map((m) => m[1].trim());
  assert.ok(selectorBlocks.length > 10);
  const splitTopLevelCommas = (line) => {
    const out = [];
    let depth = 0;
    let cur = '';
    for (const ch of line) {
      if (ch === '(') depth += 1;
      else if (ch === ')') depth -= 1;
      if (ch === ',' && depth === 0) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  };
  for (const selectorLine of selectorBlocks) {
    if (!selectorLine || selectorLine.startsWith('@')) continue;
    const selectors = splitTopLevelCommas(selectorLine);
    for (const sel of selectors) {
      assert.ok(
        sel.startsWith('section[data-dg-wsx]'),
        `Unscoped CSS selector found: "${sel}"`,
      );
    }
  }
});
