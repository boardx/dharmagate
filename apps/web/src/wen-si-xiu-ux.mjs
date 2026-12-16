/**
 * DharmaGate「闻 · 思 · 修」Three-Wisdom UX Spine & Runtime Status Visibility
 * Pure, zero-dependency, CSP-safe module shared across web and local desktop surfaces.
 * Uses the Xuanzang Edition 5-color palette (#f6f1e6, #1f302b, #2e4e42, #9e5232, #b2813f).
 */

export const WEN_SI_XIU_STYLE_PATH = '/_dharmagate/ux/wen-si-xiu.css';

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze(value[key]);
    }
  }
  return value;
}

/** Canonical frozen model of the「闻 · 思 · 修」three-wisdom spine. */
export const WEN_SI_XIU_PILLARS = deepFreeze({
  wen: {
    id: 'wen',
    order: 1,
    char: '闻',
    shortLabel: '闻慧',
    title: '闻 · 听闻典籍与传记',
    subtitle: '听闻典籍与传记',
    primaryHref: '/zh/library',
    desktopDefaultTab: null,
    routes: [
      '/zh/library',
      '/canon/zh',
      '/resources/search',
      '/explore',
      '/explore?kind=school',
      '/films',
      '/videos',
      '/zh/articles',
    ],
    desktopTabs: [],
    nextPillar: 'si',
    defaultNextStep: {
      pillar: 'si',
      label: '进入思慧 · 诵经持念与静坐观照',
      reason: '闻法读经之后，宜经由诵持与静坐消化法义',
      href: '/zh/practice',
      desktopTab: 'zen',
    },
  },
  si: {
    id: 'si',
    order: 2,
    char: '思',
    shortLabel: '思慧',
    title: '思 · 阅读观照与修持',
    subtitle: '阅读观照与修持',
    primaryHref: '/zh/practice',
    desktopDefaultTab: null,
    routes: [
      '/zh/practice',
      '/practice/timer',
      '/practice/chant',
      '/practice/sounds',
      '/practice/history',
      '/whitepaper',
    ],
    desktopTabs: [],
    nextPillar: 'xiu',
    defaultNextStep: {
      pillar: 'xiu',
      label: '进入修慧 · 道场共修与修学笔记',
      reason: '观照修持所悟，宜在道场共修与笔记中长养沉淀',
      href: '/monastery',
      desktopTab: 'notes',
    },
  },
  xiu: {
    id: 'xiu',
    order: 3,
    char: '修',
    shortLabel: '修慧',
    title: '修 · 道场共修与记忆',
    subtitle: '道场共修与记忆',
    primaryHref: '/monastery',
    desktopDefaultTab: 'zen',
    routes: [
      '/monastery',
      '/monastery/earth',
    ],
    desktopTabs: ['zen', 'builder', 'avatar', 'notes'],
    nextPillar: 'wen',
    defaultNextStep: {
      pillar: 'wen',
      label: '回返闻慧 · 检阅藏经印证所修',
      reason: '修证体验回归经教印证，闻思修循环增上',
      href: '/zh/library',
      desktopTab: null,
    },
  },
});

export const WEN_SI_XIU_ORDER = Object.freeze(['wen', 'si', 'xiu']);

const DESKTOP_TAB_META = deepFreeze({
  zen: {
    pillar: 'xiu',
    sectionLabel: '禅修台',
    canonicalRoute: 'zen',
    nextStep: {
      pillar: 'xiu',
      label: '记录体悟 · 前往修学笔记',
      reason: '禅修下座后趁觉照清明记录心得，形成个人修学记忆',
      href: '/monastery',
      desktopTab: 'notes',
    },
  },
  builder: {
    pillar: 'xiu',
    sectionLabel: '道场营造',
    canonicalRoute: 'builder',
    nextStep: {
      pillar: 'xiu',
      label: '入堂共修 · 切换禅修台',
      reason: '道场陈设就绪后即可入座静修或共修',
      href: '/monastery',
      desktopTab: 'zen',
    },
  },
  avatar: {
    pillar: 'xiu',
    sectionLabel: '数字行者',
    canonicalRoute: 'avatar',
    nextStep: {
      pillar: 'wen',
      label: '回返闻慧 · 检阅藏经资料库',
      reason: '结合行者愿行，在藏经与传记中续闻正法',
      href: '/zh/library',
      desktopTab: null,
    },
  },
  notes: {
    pillar: 'xiu',
    sectionLabel: '修学笔记',
    canonicalRoute: 'notes',
    nextStep: {
      pillar: 'wen',
      label: '回返闻慧 · 检索典籍印证笔记',
      reason: '以经典原文对照笔记疑问，开启新一轮闻思修',
      href: '/resources/search',
      desktopTab: null,
    },
  },
});

const HTML_ESCAPE_MAP = Object.freeze({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
});

/** Escape untrusted text for safe insertion into HTML text nodes and attributes. */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

function buildClassification({ pillar, sectionLabel, canonicalRoute, kind, matched, nextStep }) {
  const model = WEN_SI_XIU_PILLARS[pillar];
  const resolvedNext = nextStep || model.defaultNextStep;
  return deepFreeze({
    pillar: model.id,
    char: model.char,
    pillarTitle: model.title,
    sectionLabel,
    breadcrumb: sectionLabel ? `${model.char} · ${sectionLabel}` : model.title,
    canonicalRoute,
    kind,
    matched,
    nextStep: resolvedNext,
  });
}

function extractDesktopTab(input) {
  if (input && typeof input === 'object' && !(input instanceof URL)) {
    if (typeof input.tab === 'string' && input.tab.trim()) {
      return normalizeTabId(input.tab);
    }
    if (typeof input.desktopTab === 'string' && input.desktopTab.trim()) {
      return normalizeTabId(input.desktopTab);
    }
  }
  if (typeof input !== 'string') return '';
  const trimmed = input.trim();
  if (!trimmed) return '';
  const prefixed = trimmed.match(/^(?:tab:|desktop:|#tab=|\/desktop\/)([a-z0-9_-]+)$/i);
  if (prefixed) return normalizeTabId(prefixed[1]);
  if (!trimmed.includes('/') && !trimmed.includes(':') && !trimmed.includes('?')) {
    return normalizeTabId(trimmed);
  }
  return '';
}

function normalizeTabId(raw) {
  const key = String(raw || '').trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(DESKTOP_TAB_META, key) ? key : '';
}

function parseRouteInput(input) {
  const FALLBACK_ORIGIN = 'https://dharmagate.us';
  if (!input) return null;
  if (input instanceof URL) return input;
  if (typeof input === 'object') {
    const pathname = typeof input.pathname === 'string' ? input.pathname : '/';
    const search = typeof input.search === 'string' ? input.search : '';
    try {
      return new URL(pathname + search, FALLBACK_ORIGIN);
    } catch {
      return null;
    }
  }
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return null;
    try {
      return new URL(trimmed, FALLBACK_ORIGIN);
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Classify any web path/URL or desktop tab ID into the「闻 · 思 · 修」three-wisdom spine.
 * Always returns a valid pillar ('wen' | 'si' | 'xiu'), breadcrumb label, and next-step recommendation.
 */
export function classifyRouteToPillar(input = '') {
  const tabId = extractDesktopTab(input);
  if (tabId) {
    const meta = DESKTOP_TAB_META[tabId];
    return buildClassification({
      pillar: meta.pillar,
      sectionLabel: meta.sectionLabel,
      canonicalRoute: meta.canonicalRoute,
      kind: 'desktop-tab',
      matched: true,
      nextStep: meta.nextStep,
    });
  }

  const parsed = parseRouteInput(input);
  if (!parsed) {
    return buildClassification({
      pillar: 'wen',
      sectionLabel: '听闻入口',
      canonicalRoute: '/zh/library',
      kind: 'fallback',
      matched: false,
      nextStep: WEN_SI_XIU_PILLARS.wen.defaultNextStep,
    });
  }

  const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
  const lowerPath = pathname.toLowerCase();

  // --- XIU (修 · 道场共修与记忆) ---
  if (lowerPath === '/monastery/earth' || lowerPath.startsWith('/monastery/earth/')) {
    return buildClassification({
      pillar: 'xiu',
      sectionLabel: '地球道场',
      canonicalRoute: '/monastery/earth',
      kind: 'web-route',
      matched: true,
      nextStep: {
        pillar: 'wen',
        label: '回返闻慧 · 巡礼祖师大德与宗派',
        reason: '从地球道场回望法脉源流，听闻祖师传记',
        href: '/explore?kind=school',
        desktopTab: null,
      },
    });
  }
  if (lowerPath === '/monastery' || lowerPath.startsWith('/monastery/')) {
    return buildClassification({
      pillar: 'xiu',
      sectionLabel: '道场共修',
      canonicalRoute: '/monastery',
      kind: 'web-route',
      matched: true,
      nextStep: WEN_SI_XIU_PILLARS.xiu.defaultNextStep,
    });
  }

  // --- SI (思 · 阅读观照与修持) ---
  if (/^\/(?:(?:zh|en)\/)?practice\/timer(?:\/|$)/.test(lowerPath)) {
    return buildClassification({
      pillar: 'si',
      sectionLabel: '禅修计时',
      canonicalRoute: '/practice/timer',
      kind: 'web-route',
      matched: true,
      nextStep: {
        pillar: 'xiu',
        label: '进入修慧 · 记录禅修笔记或入道场共修',
        reason: '静坐圆满后沉淀觉受，归入道场与修学记忆',
        href: '/monastery',
        desktopTab: 'notes',
      },
    });
  }
  if (/^\/(?:(?:zh|en)\/)?practice\/chant(?:\/|$)/.test(lowerPath)) {
    return buildClassification({
      pillar: 'si',
      sectionLabel: '诵经持念',
      canonicalRoute: '/practice/chant',
      kind: 'web-route',
      matched: true,
      nextStep: {
        pillar: 'xiu',
        label: '进入修慧 · 功德回向与道场共修',
        reason: '诵经之后可在道场共修中安住身心、记存功课',
        href: '/monastery',
        desktopTab: 'notes',
      },
    });
  }
  if (/^\/(?:(?:zh|en)\/)?practice\/sounds(?:\/|$)/.test(lowerPath)) {
    return buildClassification({
      pillar: 'si',
      sectionLabel: '梵呗法音',
      canonicalRoute: '/practice/sounds',
      kind: 'web-route',
      matched: true,
      nextStep: {
        pillar: 'xiu',
        label: '进入修慧 · 前往道场共修',
        reason: '借清净法音摄心后，转入道场静修与记忆沉淀',
        href: '/monastery',
        desktopTab: 'zen',
      },
    });
  }
  if (/^\/(?:(?:zh|en)\/)?practice\/history(?:\/|$)/.test(lowerPath)) {
    return buildClassification({
      pillar: 'si',
      sectionLabel: '修持记录',
      canonicalRoute: '/practice/history',
      kind: 'web-route',
      matched: true,
      nextStep: {
        pillar: 'xiu',
        label: '进入修慧 · 整理修学笔记与道场愿行',
        reason: '回顾历次修持轨迹，进一步在道场中持续精进',
        href: '/monastery',
        desktopTab: 'notes',
      },
    });
  }
  if (/^\/(?:(?:zh|en)\/)?practice(?:\/|$)/.test(lowerPath)) {
    return buildClassification({
      pillar: 'si',
      sectionLabel: '修学应用',
      canonicalRoute: '/zh/practice',
      kind: 'web-route',
      matched: true,
      nextStep: WEN_SI_XIU_PILLARS.si.defaultNextStep,
    });
  }
  if (/^\/whitepaper(?:\.html|\/|$)/.test(lowerPath)) {
    return buildClassification({
      pillar: 'si',
      sectionLabel: '白皮书',
      canonicalRoute: '/whitepaper',
      kind: 'web-route',
      matched: true,
      nextStep: {
        pillar: 'xiu',
        label: '进入修慧 · 步入道场亲身体验',
        reason: '了解修学理念后，可进入道场共修或本地客户端实践',
        href: '/monastery',
        desktopTab: 'zen',
      },
    });
  }

  // --- WEN (闻 · 听闻典籍与传记) ---
  if (lowerPath === '/canon/zh' || lowerPath.startsWith('/canon/')) {
    return buildClassification({
      pillar: 'wen',
      sectionLabel: '大藏经',
      canonicalRoute: '/canon/zh',
      kind: 'web-route',
      matched: true,
      nextStep: {
        pillar: 'si',
        label: '进入思慧 · 诵经持念或静坐观照',
        reason: '阅藏听闻之后，转入诵经或静坐以消化经义',
        href: '/practice/chant',
        desktopTab: 'zen',
      },
    });
  }
  if (lowerPath === '/resources/search' || lowerPath.startsWith('/resources/')) {
    return buildClassification({
      pillar: 'wen',
      sectionLabel: '典籍检索',
      canonicalRoute: '/resources/search',
      kind: 'web-route',
      matched: true,
      nextStep: {
        pillar: 'si',
        label: '进入思慧 · 诵读观照所查法义',
        reason: '检索经文后进入修学应用，结合诵持与静坐思维',
        href: '/zh/practice',
        desktopTab: 'zen',
      },
    });
  }
  if (
    lowerPath === '/research.html' ||
    /^\/(?:(?:zh|en)\/)?library(?:\/|$)/.test(lowerPath) ||
    /^\/research(?:\/|$)/.test(lowerPath)
  ) {
    return buildClassification({
      pillar: 'wen',
      sectionLabel: '资料库',
      canonicalRoute: '/zh/library',
      kind: 'web-route',
      matched: true,
      nextStep: {
        pillar: 'si',
        label: '进入思慧 · 开启诵经与禅修观照',
        reason: '从典籍资料步入日常修持，将所闻化为所思',
        href: '/zh/practice',
        desktopTab: 'zen',
      },
    });
  }
  if (lowerPath === '/explore' || lowerPath.startsWith('/explore/')) {
    const isSchool =
      parsed.searchParams.get('kind') === 'school' ||
      /^\/explore\/(?:school|schools|tradition|traditions)(?:\/|$)/.test(lowerPath);
    return buildClassification({
      pillar: 'wen',
      sectionLabel: isSchool ? '宗派导览' : '祖师大德',
      canonicalRoute: isSchool ? '/explore?kind=school' : '/explore',
      kind: 'web-route',
      matched: true,
      nextStep: {
        pillar: 'si',
        label: '进入思慧 · 依宗派法门起修观照',
        reason: '览历代祖师与宗派脉络后，落脚于自身静坐与诵持',
        href: '/zh/practice',
        desktopTab: 'zen',
      },
    });
  }
  if (lowerPath === '/films' || lowerPath.startsWith('/films/')) {
    return buildClassification({
      pillar: 'wen',
      sectionLabel: '佛教影视',
      canonicalRoute: '/films',
      kind: 'web-route',
      matched: true,
      nextStep: {
        pillar: 'si',
        label: '进入思慧 · 静坐沉淀观影所感',
        reason: '借影像生起信心后，以片刻静坐或梵呗收摄身心',
        href: '/practice/timer',
        desktopTab: 'zen',
      },
    });
  }
  if (lowerPath === '/videos' || lowerPath.startsWith('/videos/')) {
    return buildClassification({
      pillar: 'wen',
      sectionLabel: '视频精选100',
      canonicalRoute: '/videos',
      kind: 'web-route',
      matched: true,
      nextStep: {
        pillar: 'si',
        label: '进入思慧 · 静坐观照所闻开示',
        reason: '听闻开示后宜静思反观，落实到每日定课',
        href: '/practice/timer',
        desktopTab: 'zen',
      },
    });
  }
  if (/^\/(?:(?:zh|en)\/)?articles(?:\/|$)/.test(lowerPath)) {
    return buildClassification({
      pillar: 'wen',
      sectionLabel: '文章',
      canonicalRoute: '/zh/articles',
      kind: 'web-route',
      matched: true,
      nextStep: {
        pillar: 'si',
        label: '进入思慧 · 阅读观照与修持实践',
        reason: '读罢法义文章，进入修持应用化理入行',
        href: '/zh/practice',
        desktopTab: 'zen',
      },
    });
  }

  // Fallback (e.g., '/', '/zh', '/en', or unknown route): enter at 'wen'
  return buildClassification({
    pillar: 'wen',
    sectionLabel: ['/', '/zh', '/en', '/bodi'].includes(lowerPath) ? '首页 · 闻慧起步' : '听闻入口',
    canonicalRoute: ['/', '/zh', '/en', '/bodi'].includes(lowerPath) ? '/' : '/zh/library',
    kind: 'fallback',
    matched: ['/', '/zh', '/en', '/bodi'].includes(lowerPath),
    nextStep: WEN_SI_XIU_PILLARS.wen.defaultNextStep,
  });
}

function normalizeSurface(surface) {
  const s = String(surface || 'web').trim().toLowerCase();
  if (['desktop', 'local', 'tauri', 'client', 'offline-client'].includes(s)) {
    return { id: 'desktop', label: '本地离线客户端' };
  }
  return { id: 'web', label: '在线浏览器' };
}

function normalizeStatus(status = {}, surfaceId = 'web') {
  const st = status && typeof status === 'object' ? status : {};
  const isOffline =
    st.offline === true ||
    st.online === false ||
    String(st.connectivity || '').toLowerCase() === 'offline' ||
    (surfaceId === 'desktop' && st.online !== true && String(st.connectivity || '').toLowerCase() !== 'online');

  const connectivityLabel = st.connectivityLabel
    ? String(st.connectivityLabel)
    : isOffline
      ? '离线可用'
      : '在线';

  const degraded = Boolean(st.degraded);

  let modelLabel;
  if (st.modelLabel) {
    modelLabel = String(st.modelLabel);
  } else if (degraded) {
    modelLabel = st.modelName ? `降级运行 · ${st.modelName}` : '降级运行';
  } else if (st.modelReady === false || st.modelStatus === 'missing') {
    modelLabel = st.modelName ? `模型未就绪 · ${st.modelName}` : '模型未就绪';
  } else if (st.modelStatus === 'loading') {
    modelLabel = st.modelName ? `模型加载中 · ${st.modelName}` : '模型加载中';
  } else if (st.modelReady === true || st.modelStatus === 'ready') {
    modelLabel = st.modelName ? `模型就绪 · ${st.modelName}` : '模型就绪';
  } else {
    modelLabel = surfaceId === 'desktop' ? '本地引擎待命' : '云端与静态典籍就绪';
  }

  const degradedReason = degraded
    ? String(st.degradedReason || st.reason || '离线词法模式 · 未外发云端')
    : '';
  const degradedHint = degraded && st.remediation ? String(st.remediation) : '';

  return {
    isOffline,
    connectivityLabel,
    degraded,
    modelReady: st.modelReady === true && !degraded,
    modelLabel,
    degradedReason,
    degradedHint,
  };
}

function safeHref(href) {
  const raw = String(href || '/').trim();
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
  if (raw.startsWith('#')) return raw;
  return '/';
}

/**
 * Render an accessible, XSS-escaped, CSP-safe HTML strip showing:
 * - The「闻 → 思 → 修」three-wisdom pathway with aria-current="step" on the active pillar
 * - Current breadcrumb & next-step guidance
 * - Explicit runtime status badges (surface, connectivity, model readiness)
 * - Explicit degradation banner when status.degraded === true
 */
export function renderWenSiXiuStrip({ activeRoute = '', surface = 'web', status = {} } = {}) {
  const classified = classifyRouteToPillar(activeRoute);
  const surfaceInfo = normalizeSurface(surface);
  const runtime = normalizeStatus(status, surfaceInfo.id);

  const stepsHtml = WEN_SI_XIU_ORDER.map((pillarId, idx) => {
    const pillar = WEN_SI_XIU_PILLARS[pillarId];
    const isActive = pillar.id === classified.pillar;
    const href = safeHref(pillar.primaryHref);
    const tabAttr =
      surfaceInfo.id === 'desktop' && pillar.desktopDefaultTab
        ? ` data-dg-wsx-tab="${escapeHtml(pillar.desktopDefaultTab)}"`
        : '';
    const arrow = idx < WEN_SI_XIU_ORDER.length - 1
      ? '<span class="dg-wsx-arrow" aria-hidden="true">→</span>'
      : '';
    return (
      `<li class="dg-wsx-step" data-dg-wsx-step="${escapeHtml(pillar.id)}">` +
        `<a class="dg-wsx-pillar" href="${escapeHtml(href)}"${tabAttr}${isActive ? ' aria-current="step"' : ''}>` +
          `<span class="dg-wsx-char" aria-hidden="true">${escapeHtml(pillar.char)}</span>` +
          `<span class="dg-wsx-meta">` +
            `<strong class="dg-wsx-title">${escapeHtml(pillar.char)} · ${escapeHtml(pillar.subtitle)}</strong>` +
          `</span>` +
        `</a>` +
        arrow +
      `</li>`
    );
  }).join('');

  const nextHref = safeHref(classified.nextStep.href);
  const nextTabAttr =
    surfaceInfo.id === 'desktop' && classified.nextStep.desktopTab
      ? ` data-dg-wsx-tab="${escapeHtml(classified.nextStep.desktopTab)}"`
      : '';

  const modelTone = runtime.degraded
    ? 'degraded'
    : runtime.modelReady
      ? 'ready'
      : 'neutral';

  const degradedBannerHtml = runtime.degraded
    ? `<div class="dg-wsx-degraded" data-dg-wsx-banner="degraded" role="alert">` +
        `<span class="dg-wsx-degraded-tag">降级提示</span>` +
        `<span class="dg-wsx-degraded-text">${escapeHtml(runtime.degradedReason)}</span>` +
        (runtime.degradedHint
          ? `<span class="dg-wsx-degraded-hint">${escapeHtml(runtime.degradedHint)}</span>`
          : '') +
      `</div>`
    : '';

  return (
    `<section class="dg-wsx" data-dg-wsx data-dg-wsx-pillar="${escapeHtml(classified.pillar)}" data-dg-wsx-surface="${escapeHtml(surfaceInfo.id)}" data-dg-wsx-degraded="${runtime.degraded ? 'true' : 'false'}" aria-label="闻思修修学路径与运行状态">` +
      `<div class="dg-wsx-inner">` +
        `<div class="dg-wsx-main">` +
          `<nav class="dg-wsx-pathway" aria-label="闻思修三慧路径">` +
            `<ol class="dg-wsx-steps">${stepsHtml}</ol>` +
          `</nav>` +
          `<div class="dg-wsx-guidance">` +
            `<span class="dg-wsx-breadcrumb" data-dg-wsx-breadcrumb>${escapeHtml(classified.breadcrumb)}</span>` +
            `<a class="dg-wsx-next" href="${escapeHtml(nextHref)}"${nextTabAttr} title="${escapeHtml(classified.nextStep.reason)}">` +
              `<span class="dg-wsx-next-prefix">下一步</span>` +
              `<span class="dg-wsx-next-label">${escapeHtml(classified.nextStep.label)}</span>` +
            `</a>` +
          `</div>` +
        `</div>` +
        `<div class="dg-wsx-status" role="status" aria-live="polite" aria-label="运行状态">` +
          `<span class="dg-wsx-badge dg-wsx-badge-surface" data-dg-wsx-badge="surface">${escapeHtml(surfaceInfo.label)}</span>` +
          `<span class="dg-wsx-badge dg-wsx-badge-connectivity" data-dg-wsx-badge="connectivity" data-dg-wsx-offline="${runtime.isOffline ? 'true' : 'false'}">${escapeHtml(runtime.connectivityLabel)}</span>` +
          `<span class="dg-wsx-badge dg-wsx-badge-model" data-dg-wsx-badge="model" data-dg-wsx-tone="${modelTone}">${escapeHtml(runtime.modelLabel)}</span>` +
        `</div>` +
      `</div>` +
      degradedBannerHtml +
    `</section>`
  );
}

/**
 * Scoped Xuanzang 5-color CSS for the「闻 · 思 · 修」strip.
 * Zero !important, WCAG AA contrast, prefers-reduced-motion, and mobile responsive.
 */
export const WEN_SI_XIU_CSS = `/* DharmaGate Wen-Si-Xiu UX Strip (scoped strictly to [data-dg-wsx]) */
section[data-dg-wsx]{
  --dg-wsx-paper:#f6f1e6;
  --dg-wsx-surface:#fffdf8;
  --dg-wsx-ink:#1f302b;
  --dg-wsx-muted:#4c5750;
  --dg-wsx-green:#2e4e42;
  --dg-wsx-cinnabar:#9e5232;
  --dg-wsx-gold:#b2813f;
  --dg-wsx-line:#dad3c4;
  --dg-wsx-wash:#eee7d8;
  box-sizing:border-box;
  display:block;
  width:100%;
  margin:0;
  padding:0;
  background:var(--dg-wsx-paper);
  color:var(--dg-wsx-ink);
  border-bottom:1px solid var(--dg-wsx-line);
  font:14px/1.5 system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;
  color-scheme:light;
}
section[data-dg-wsx] *,section[data-dg-wsx] *::before,section[data-dg-wsx] *::after{
  box-sizing:border-box;
}
section[data-dg-wsx] .dg-wsx-inner{
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  justify-content:space-between;
  gap:12px 20px;
  max-width:1600px;
  margin:0 auto;
  padding:10px clamp(16px,3vw,48px);
}
section[data-dg-wsx] .dg-wsx-main{
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  gap:10px 18px;
  min-width:0;
  flex:1 1 560px;
}
section[data-dg-wsx] .dg-wsx-pathway{
  min-width:0;
}
section[data-dg-wsx] .dg-wsx-steps{
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  gap:6px;
  margin:0;
  padding:0;
  list-style:none;
}
section[data-dg-wsx] .dg-wsx-step{
  display:inline-flex;
  align-items:center;
  gap:6px;
}
section[data-dg-wsx] .dg-wsx-pillar{
  display:inline-flex;
  align-items:center;
  gap:8px;
  min-height:36px;
  padding:5px 12px;
  border:1px solid var(--dg-wsx-line);
  border-radius:999px;
  background:var(--dg-wsx-surface);
  color:var(--dg-wsx-ink);
  text-decoration:none;
  white-space:nowrap;
}
section[data-dg-wsx] .dg-wsx-char{
  display:inline-flex;
  align-items:center;
  justify-content:center;
  width:22px;
  height:22px;
  border-radius:999px;
  border:1px solid var(--dg-wsx-gold);
  background:var(--dg-wsx-wash);
  color:var(--dg-wsx-ink);
  font-size:12px;
  font-weight:700;
  line-height:1;
}
section[data-dg-wsx] .dg-wsx-title{
  font-size:13px;
  font-weight:500;
}
section[data-dg-wsx] .dg-wsx-pillar[aria-current="step"]{
  background:var(--dg-wsx-green);
  border-color:var(--dg-wsx-green);
  color:var(--dg-wsx-paper);
}
section[data-dg-wsx] .dg-wsx-pillar[aria-current="step"] .dg-wsx-char{
  background:var(--dg-wsx-paper);
  border-color:var(--dg-wsx-gold);
  color:var(--dg-wsx-green);
}
section[data-dg-wsx] .dg-wsx-pillar[aria-current="step"] .dg-wsx-title{
  font-weight:700;
}
section[data-dg-wsx] .dg-wsx-arrow{
  color:var(--dg-wsx-muted);
  font-size:13px;
  user-select:none;
}
section[data-dg-wsx] .dg-wsx-guidance{
  display:inline-flex;
  flex-wrap:wrap;
  align-items:center;
  gap:8px 12px;
  min-width:0;
}
section[data-dg-wsx] .dg-wsx-breadcrumb{
  font-size:13px;
  font-weight:600;
  color:var(--dg-wsx-green);
  white-space:nowrap;
}
section[data-dg-wsx] .dg-wsx-next{
  display:inline-flex;
  align-items:center;
  gap:6px;
  min-height:32px;
  padding:4px 10px;
  border:1px solid var(--dg-wsx-gold);
  border-radius:6px;
  background:var(--dg-wsx-surface);
  color:var(--dg-wsx-ink);
  font-size:13px;
  text-decoration:none;
}
section[data-dg-wsx] .dg-wsx-next-prefix{
  font-size:11px;
  font-weight:700;
  color:var(--dg-wsx-cinnabar);
  letter-spacing:.04em;
}
section[data-dg-wsx] .dg-wsx-status{
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  gap:6px;
}
section[data-dg-wsx] .dg-wsx-badge{
  display:inline-flex;
  align-items:center;
  min-height:28px;
  padding:3px 10px;
  border:1px solid var(--dg-wsx-line);
  border-radius:999px;
  background:var(--dg-wsx-surface);
  color:var(--dg-wsx-ink);
  font-size:12px;
  font-weight:500;
  white-space:nowrap;
}
section[data-dg-wsx] .dg-wsx-badge-model[data-dg-wsx-tone="ready"]{
  border-color:var(--dg-wsx-green);
  color:var(--dg-wsx-green);
}
section[data-dg-wsx] .dg-wsx-badge-model[data-dg-wsx-tone="degraded"]{
  border-color:var(--dg-wsx-cinnabar);
  background:#f9ece6;
  color:var(--dg-wsx-cinnabar);
  font-weight:600;
}
section[data-dg-wsx] .dg-wsx-degraded{
  display:flex;
  flex-wrap:wrap;
  align-items:center;
  gap:8px 12px;
  max-width:1600px;
  margin:0 auto;
  padding:8px clamp(16px,3vw,48px);
  border-top:1px solid var(--dg-wsx-cinnabar);
  background:#f9ece6;
  color:var(--dg-wsx-ink);
  font-size:13px;
}
section[data-dg-wsx] .dg-wsx-degraded-tag{
  display:inline-flex;
  align-items:center;
  padding:2px 8px;
  border-radius:4px;
  background:var(--dg-wsx-cinnabar);
  color:#fffdf8;
  font-size:12px;
  font-weight:700;
  white-space:nowrap;
}
section[data-dg-wsx] .dg-wsx-degraded-text{
  font-weight:600;
  color:var(--dg-wsx-cinnabar);
}
section[data-dg-wsx] .dg-wsx-degraded-hint{
  color:var(--dg-wsx-ink);
}
section[data-dg-wsx] :is(a,button):focus-visible{
  outline:3px solid var(--dg-wsx-cinnabar);
  outline-offset:3px;
}
@media(hover:hover){
  section[data-dg-wsx] .dg-wsx-pillar:not([aria-current="step"]):hover{
    border-color:var(--dg-wsx-green);
    background:var(--dg-wsx-wash);
  }
  section[data-dg-wsx] .dg-wsx-next:hover{
    border-color:var(--dg-wsx-green);
    background:var(--dg-wsx-wash);
  }
}
@media(prefers-reduced-motion:no-preference){
  section[data-dg-wsx] :is(.dg-wsx-pillar,.dg-wsx-next){
    transition:background-color .14s ease,border-color .14s ease,color .14s ease;
  }
}
@media(prefers-reduced-motion:reduce){
  section[data-dg-wsx] :is(.dg-wsx-pillar,.dg-wsx-next){
    transition:none;
  }
}
@media(max-width:900px){
  section[data-dg-wsx] .dg-wsx-inner{
    flex-direction:column;
    align-items:stretch;
    gap:10px;
  }
  section[data-dg-wsx] .dg-wsx-main{
    flex:1 1 auto;
  }
  section[data-dg-wsx] .dg-wsx-status{
    justify-content:flex-start;
  }
}
@media(max-width:600px){
  section[data-dg-wsx] .dg-wsx-inner{
    padding:10px 14px;
  }
  section[data-dg-wsx] .dg-wsx-pillar{
    padding:5px 10px;
  }
  section[data-dg-wsx] .dg-wsx-title{
    font-size:12px;
  }
  section[data-dg-wsx] .dg-wsx-next{
    width:100%;
    justify-content:flex-start;
  }
  section[data-dg-wsx] .dg-wsx-degraded{
    padding:8px 14px;
  }
}
@media(forced-colors:active){
  section[data-dg-wsx] .dg-wsx-pillar[aria-current="step"]{
    outline:2px solid CanvasText;
    outline-offset:-2px;
  }
}
`;
