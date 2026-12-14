// ../../../../../../../private/tmp/dg-practice-stage/practice/arrangement-tabs.js
function createArrangementTabs({ tabs, getPanel, onSelect = () => {
} }) {
  const items = Array.from(tabs);
  if (!items.length) return null;
  const ids = /* @__PURE__ */ new Set(), panels = items.map((tab) => {
    const id = tab.dataset.arrangementTab, panel = getPanel(tab.getAttribute("aria-controls"));
    if (!id || ids.has(id) || !tab.id || !panel || panel.getAttribute("aria-labelledby") !== tab.id) throw Error("INVALID_ARRANGEMENT_TAB");
    ids.add(id);
    return panel;
  });
  let current = null;
  function select(id, { focus = false } = {}) {
    const index = items.findIndex((tab) => tab.dataset.arrangementTab === id);
    if (index < 0) return false;
    const previous = current;
    items.forEach((tab, i) => {
      const active2 = i === index;
      tab.setAttribute("aria-selected", String(active2));
      tab.setAttribute("tabindex", active2 ? "0" : "-1");
      panels[i].hidden = !active2;
    });
    current = id;
    if (focus) items[index].focus({ preventScroll: true });
    if (previous !== id) onSelect(id, previous);
    return true;
  }
  items.forEach((tab, index) => {
    tab.onclick = () => select(tab.dataset.arrangementTab);
    tab.onkeydown = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      let next;
      if (event.key === "ArrowRight") next = (index + 1) % items.length;
      else if (event.key === "ArrowLeft") next = (index + items.length - 1) % items.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = items.length - 1;
      else return;
      event.preventDefault();
      select(items[next].dataset.arrangementTab, { focus: true });
    };
  });
  select(items[0].dataset.arrangementTab);
  return { select, get current() {
    return current;
  } };
}

// ../../../../../../../private/tmp/dg-practice-stage/practice/dashboard.js
var DAY = 864e5;
var shift = (key, n) => new Date(Date.parse(key + "T12:00:00Z") + n * DAY).toISOString().slice(0, 10);
var escape = (x) => String(x).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
var duration = (n) => n < 60 ? n + "\u79D2" : Math.floor(n / 60) + "\u5206" + (n % 60 ? n % 60 + "\u79D2" : "");
function practiceDashboard(rows, { now = Date.now(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone } = {}) {
  if (!Array.isArray(rows) || !Number.isFinite(now)) throw Error("INVALID_DASHBOARD_INPUT");
  const format = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }), key = (stamp) => {
    const p = Object.fromEntries(format.formatToParts(stamp).filter((x) => x.type !== "literal").map((x) => [x.type, x.value]));
    return p.year + "-" + p.month + "-" + p.day;
  }, today = key(now), days = /* @__PURE__ */ new Map(), seen = /* @__PURE__ */ new Set();
  let totalSeconds = 0, recordCount = 0, excluded = 0;
  for (const r of rows) {
    if (!r || typeof r.id !== "string" || seen.has(r.id) || !Number.isFinite(r.startedAt) || r.startedAt < 0 || !Number.isFinite(new Date(r.startedAt).getTime()) || r.startedAt > now || !Number.isSafeInteger(r.elapsedSeconds) || r.elapsedSeconds < 0 || !Number.isSafeInteger(totalSeconds + r.elapsedSeconds)) {
      excluded++;
      continue;
    }
    seen.add(r.id);
    const date = key(r.startedAt);
    days.set(date, (days.get(date) || 0) + r.elapsedSeconds);
    totalSeconds += r.elapsedSeconds;
    recordCount++;
  }
  const qualifying = [...days].filter(([, seconds2]) => seconds2 >= 60).map(([date]) => date).sort(), set = new Set(qualifying);
  let longest = 0, chain = 0, previous = null;
  for (const date of qualifying) {
    chain = previous && shift(previous, 1) === date ? chain + 1 : 1;
    longest = Math.max(longest, chain);
    previous = date;
  }
  let cursor = set.has(today) ? today : shift(today, -1), streak = 0;
  while (set.has(cursor)) {
    streak++;
    cursor = shift(cursor, -1);
  }
  const recent = Array.from({ length: 30 }, (_, i) => {
    const date = shift(today, i - 29), seconds2 = days.get(date) || 0;
    return { date, seconds: seconds2, practiced: seconds2 >= 60, goal: seconds2 >= 300 };
  }), week = recent.slice(-7), previousWeek = recent.slice(-14, -7), todaySeconds = days.get(today) || 0, weekSeconds = week.reduce((n, x) => n + x.seconds, 0), previousWeekSeconds = previousWeek.reduce((n, x) => n + x.seconds, 0), practiceDays = qualifying.length;
  const milestone = [1, 7, 30, 50, 100, 365].find((n) => n > practiceDays) || Math.ceil((practiceDays + 1) / 100) * 100;
  return { today, timeZone, todaySeconds, goalSeconds: 300, recordCount, totalSeconds, practiceDays, streak, longest, qualifiedToday: set.has(today), recent, week, weekSeconds, previousWeekSeconds, weekPracticeDays: week.filter((x) => x.practiced).length, milestone, milestoneRemaining: milestone - practiceDays, excluded };
}
function dashboardHtml(m) {
  const label = (date) => Number(date.slice(5, 7)) + "/" + Number(date.slice(8)), percent = Math.min(100, m.todaySeconds / m.goalSeconds * 100), remaining = Math.max(0, m.goalSeconds - m.todaySeconds), padding = ((/* @__PURE__ */ new Date(m.recent[0].date + "T12:00:00Z")).getUTCDay() + 6) % 7, peak = Math.max(300, ...m.week.map((x) => x.seconds)), dayNames = ["\u4E00", "\u4E8C", "\u4E09", "\u56DB", "\u4E94", "\u516D", "\u65E5"];
  const encouragement = m.todaySeconds >= 300 ? "\u4ECA\u5929\u76845\u5206\u949F\uFF0C\u5DF2\u7ECF\u5B89\u7A33\u843D\u5730\u3002" : m.todaySeconds > 0 ? "\u4ECA\u5929\u5DF2\u7ECF\u5F00\u59CB\uFF0C\u518D\u5750" + duration(remaining) + "\uFF0C\u5B8C\u62105\u5206\u949F\u3002" : m.streak > 0 ? "\u6628\u5929\u7684\u575A\u6301\uFF0C\u4ECA\u5929\u63A5\u7740\u6765\u3002" : "\u4ECE\u4ECA\u5929\u91CD\u65B0\u5F00\u59CB\uFF0C\u628A\u6BCF\u5929\u7684\u4E00\u5C0F\u6BB5\u65F6\u95F4\u7559\u7ED9\u5B9E\u4FEE\u3002";
  const blocks = m.recent.map((d) => {
    const title = d.date + " \xB7 " + duration(d.seconds) + (d.goal ? " \xB7 \u8FBE\u52305\u5206\u949F" : d.practiced ? " \xB7 \u5DF2\u7EC3\u4E60" : d.seconds ? " \xB7 \u4E0D\u8DB31\u5206\u949F" : " \xB7 \u65E0\u8BB0\u5F55");
    return '<span class="practice-day" role="img" data-level="' + (d.goal ? "goal" : d.practiced ? "practice" : d.seconds ? "short" : "empty") + '"' + (d.date === m.today ? ' data-today="true"' : "") + ' title="' + escape(title) + '" aria-label="' + escape(title) + '"><span>' + Number(d.date.slice(8)) + "</span>" + (d.goal ? '<b aria-hidden="true">\u2713</b>' : "") + "</span>";
  }).join("");
  const bars = m.week.map((d) => '<div class="practice-bar-column"><span class="practice-bar-value">' + (d.seconds ? duration(d.seconds) : "\u2014") + '</span><svg class="practice-bar" viewBox="0 0 36 120" role="img" aria-label="' + escape(d.date + "\uFF0C\u5B9E\u9645\u9759\u5750" + duration(d.seconds)) + '"><rect x="8" y="0" width="20" height="120" rx="8" class="practice-bar-track"/><rect x="8" y="' + (120 - d.seconds / peak * 120).toFixed(3) + '" width="20" height="' + (d.seconds / peak * 120).toFixed(3) + '" rx="6" class="practice-bar-fill"/></svg><span>' + label(d.date) + "</span></div>").join("");
  return '<div class="dashboard-today"><div><p class="eyebrow">\u6BCF\u5929\u56DE\u6765 \xB7 \u4ECE5\u5206\u949F\u5F00\u59CB</p><h3 id="dashboard-heading">' + escape(encouragement) + '</h3><p class="dashboard-motivation">\u6BCF\u5929\u4E3A\u5B9E\u4FEE\u7559\u4E00\u4E2A\u4F4D\u7F6E\u3002\u5FD9\u788C\u65F6\uFF0C\u5148\u5B8C\u62101\u5206\u949F\uFF1B\u4E2D\u65AD\u4E4B\u540E\uFF0C\u4ECA\u5929\u5C31\u91CD\u65B0\u5750\u4E0B\u3002</p><p class="dashboard-day-status">' + (m.qualifiedToday ? "\u4ECA\u65E5\u5DF2\u7EC3\u4E60" : "\u4ECA\u65E5\u5F85\u7EC3\u4E60") + " \xB7 \u5B9E\u9645\u9759\u5750 <strong>" + duration(m.todaySeconds) + '</strong></p></div><div class="dashboard-ring"><svg viewBox="0 0 120 120" role="img" aria-label="\u4ECA\u65E55\u5206\u949F\u76EE\u6807\uFF0C\u5DF2\u5B8C\u6210' + Math.floor(percent) + '%"><circle class="dashboard-ring-track" cx="60" cy="60" r="52"/><circle class="dashboard-ring-value" cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="' + percent.toFixed(2) + ' 100"/></svg><span><strong>' + Math.floor(percent) + '<small>%</small></strong><small>\u4ECA\u65E55\u5206\u949F</small></span></div></div><div class="dashboard-metrics"><div><strong>' + m.streak + "<small>\u5929</small></strong><span>\u8FDE\u7EED\u7EC3\u4E60</span><small>" + (m.qualifiedToday ? "\u4ECA\u5929\u5DF2\u63A5\u7EED" : m.streak ? "\u5F85\u4ECA\u5929\u63A5\u7EED" : "\u4ECA\u5929\u5F00\u59CB\u7B2C1\u5929") + "</small></div><div><strong>" + m.weekPracticeDays + "<small>/7\u5929</small></strong><span>\u8FD17\u5929\u5B9E\u4FEE</span><small>\u6BCF\u5929\u7D2F\u8BA1\u81F3\u5C111\u5206\u949F</small></div><div><strong>" + m.practiceDays + "<small>\u5929</small></strong><span>\u7D2F\u8BA1\u7EC3\u4E60\u65E5</span><small>\u6700\u957F\u8FDE\u7EED" + m.longest + "\u5929</small></div><div><strong>" + duration(m.totalSeconds) + "</strong><span>\u7D2F\u8BA1\u5B9E\u9645\u9759\u5750</span><small>" + m.recordCount + '\u6761\u8BB0\u5F55 \xB7 \u6240\u6709\u7ED3\u675F\u65B9\u5F0F</small></div></div><div class="dashboard-charts"><figure class="dashboard-chart"><figcaption><h3>\u8FD130\u5929 \xB7 \u6BCF\u5929\u7559\u4E0B\u4E00\u70B9\u7EFF\u8272</h3><p>\u6DF1\u8272\u4E3A\u6BCF\u65E55\u5206\u949F\uFF0C\u6D45\u8272\u4E3A\u81F3\u5C111\u5206\u949F\u3002</p></figcaption><div class="practice-calendar" role="group" aria-label="\u8FD130\u5929\u5B9E\u4FEE\u65E5\u5386">' + dayNames.map((x) => '<span class="calendar-weekday" aria-hidden="true">' + x + "</span>").join("") + Array.from({ length: padding }, () => '<span aria-hidden="true"></span>').join("") + blocks + '</div><p class="calendar-legend"><i data-level="empty"></i>\u65E0\u8BB0\u5F55 <i data-level="short"></i>\u4E0D\u8DB31\u5206\u949F <i data-level="practice"></i>\u5DF2\u7EC3\u4E60 <i data-level="goal"></i>5\u5206\u949F\u8FBE\u6210</p></figure><figure class="dashboard-chart"><figcaption><h3>\u8FD17\u5929 \xB7 \u770B\u89C1\u771F\u5B9E\u6295\u5165</h3><p>\u8FD17\u5929' + duration(m.weekSeconds) + " \xB7 \u524D7\u5929" + duration(m.previousWeekSeconds) + '\uFF0C\u6CBF\u7740\u81EA\u5DF1\u7684\u8282\u594F\u7EE7\u7EED\u3002</p></figcaption><div class="practice-bars">' + bars + '</div></figure></div><div class="dashboard-milestone"><span aria-hidden="true">\u2726</span><div><strong>\u4E0B\u4E00\u7AD9\uFF1A\u7D2F\u8BA1' + m.milestone + "\u4E2A\u7EC3\u4E60\u65E5</strong><p>\u8FD8\u5DEE" + m.milestoneRemaining + '\u5929\u3002\u6BCF\u4E00\u6B21\u56DE\u6765\uFF0C\u90FD\u5728\u5EF6\u7EED\u8FD9\u6761\u8DEF\u3002</p></div></div><details class="dashboard-data"><summary>\u7EDF\u8BA1\u53E3\u5F84\u4E0E\u6BCF\u65E5\u660E\u7EC6</summary><p>\u6240\u6709\u56FE\u8868\u4F7F\u7528\u5168\u90E8\u672C\u673A\u5386\u53F2\uFF0C\u4E0D\u53D7\u4E0B\u65B9\u7B5B\u9009\u6216\u5206\u9875\u5F71\u54CD\u3002\u6BCF\u65E5\u7D2F\u8BA1\u5B9E\u9645\u9759\u5750\u81F3\u5C1160\u79D2\u8BA1\u4E3A\u7EC3\u4E60\u65E5\uFF0C300\u79D2\u8FBE\u62105\u5206\u949F\u76EE\u6807\u3002\u51C6\u5907\u3001\u6682\u505C\u548C\u79BB\u9875\u65F6\u95F4\u4E0D\u8BA1\u5165\uFF1B\u8DE8\u65E5\u7EC3\u4E60\u5F52\u5F00\u59CB\u65E5\u671F\uFF0C\u4E0D\u63A8\u7B97\u5206\u644A\u3002\u4ECA\u5929\u5C1A\u672A\u7EC3\u4E60\u65F6\u4FDD\u7559\u622A\u81F3\u6628\u5929\u7684\u8FDE\u7EED\u5929\u6570\uFF0C\u4E0D\u8865\u7B7E\u3002</p><p>\u672C\u673A\u65F6\u533A\uFF1A' + escape(m.timeZone) + "\u3002\u5386\u53F2\u5220\u9664\u3001\u6062\u590D\u3001\u8BB0\u5F55\u4E0A\u9650\u6216\u65F6\u533A\u6539\u53D8\u4F1A\u5F71\u54CD\u7EDF\u8BA1\uFF1B\u6CA1\u6709\u8BB0\u5F55\u4E0D\u4EE3\u8868\u4F60\u6CA1\u6709\u7EBF\u4E0B\u7EC3\u4E60\u3002" + (m.excluded ? "\u6709" + m.excluded + "\u6761\u91CD\u590D\u3001\u672A\u6765\u6216\u65E0\u6548\u8BB0\u5F55\u672A\u8BA1\u5165\u3002" : "") + '</p><table><caption>\u8FD130\u5929\u5B9E\u9645\u9759\u5750</caption><thead><tr><th scope="col">\u65E5\u671F</th><th scope="col">\u5B9E\u9645\u65F6\u957F</th><th scope="col">\u6BCF\u65E5\u76EE\u6807</th></tr></thead><tbody>' + [...m.recent].reverse().map((d) => '<tr><th scope="row">' + d.date + "</th><td>" + duration(d.seconds) + "</td><td>" + (d.goal ? "\u5DF2\u8FBE\u6210" : d.practiced ? "\u5DF2\u7EC3\u4E60" : "\u672A\u8FBE\u6210") + "</td></tr>").join("") + "</tbody></table></details>";
}

// ../../../../../../../private/tmp/dg-practice-stage/practice/background-catalogue.mjs
var BACKGROUND_TRACKS = Object.freeze([
  {
    "id": "bodhi-161769",
    "name": "\u9759\u8C27\u8282\u594F \xB7 Beta",
    "author": "BodhiSounds",
    "available": true,
    "recorded": true,
    "durationSeconds": 58.279156,
    "shortLoop": true,
    "recording": {
      "mediaUrl": "/practice/audio/background/5940c4c61121c5f5.mp3",
      "storageKey": "practice-background/v1/5940c4c61121c5f539dafb90523e2e6c0f447767353965817fd69d780797fee5.mp3",
      "sha256": "5940c4c61121c5f539dafb90523e2e6c0f447767353965817fd69d780797fee5",
      "bytes": 1864933,
      "licenseVerified": true,
      "license": "Pixabay Content License",
      "source": "https://pixabay.com/music/meditationspiritual-beta-binaural-beats-healing-music-increase-brain-power-deep-music-161769/",
      "licenseURL": "https://pixabay.com/service/terms/"
    },
    "description": "\u4F5C\u8005\u5DF2\u53D1\u5E03\u7684\u7535\u5B50\u914D\u4E50\uFF1B\u77ED\u66F2\u5FAA\u73AF\uFF0C\u63A5\u70B9\u53EF\u80FD\u53EF\u95FB\u3002"
  },
  {
    "id": "bodhi-161796",
    "name": "\u9759\u5FC3\u7B1B\u97F5",
    "author": "BodhiSounds",
    "available": true,
    "recorded": true,
    "durationSeconds": 58.383656,
    "shortLoop": true,
    "recording": {
      "mediaUrl": "/practice/audio/background/5de3526ecd261bdd.mp3",
      "storageKey": "practice-background/v1/5de3526ecd261bdd979e5f7d1237b61e07d89fa389def7f678b4035ff09a2284.mp3",
      "sha256": "5de3526ecd261bdd979e5f7d1237b61e07d89fa389def7f678b4035ff09a2284",
      "bytes": 1868277,
      "licenseVerified": true,
      "license": "Pixabay Content License",
      "source": "https://pixabay.com/music/meditationspiritual-buddha-healing-flute-music-calming-relaxing-music-for-body-souls-161796/",
      "licenseURL": "https://pixabay.com/service/terms/"
    },
    "description": "\u4F5C\u8005\u5DF2\u53D1\u5E03\u7684\u7535\u5B50\u914D\u4E50\uFF1B\u77ED\u66F2\u5FAA\u73AF\uFF0C\u63A5\u70B9\u53EF\u80FD\u53EF\u95FB\u3002"
  },
  {
    "id": "bodhi-161763",
    "name": "\u4E13\u6CE8\u6C1B\u56F4 \xB7 Gamma",
    "author": "BodhiSounds",
    "available": true,
    "recorded": true,
    "durationSeconds": 58.540406,
    "shortLoop": true,
    "recording": {
      "mediaUrl": "/practice/audio/background/5848edfcba122dc0.mp3",
      "storageKey": "practice-background/v1/5848edfcba122dc0b04147586050d21dc92b18ba885c0869894af5fed4df2314.mp3",
      "sha256": "5848edfcba122dc0b04147586050d21dc92b18ba885c0869894af5fed4df2314",
      "bytes": 1873293,
      "licenseVerified": true,
      "license": "Pixabay Content License",
      "source": "https://pixabay.com/music/meditationspiritual-gamma-binaural-beats-enhance-brain-power-relaxing-music-for-study-161763/",
      "licenseURL": "https://pixabay.com/service/terms/"
    },
    "description": "\u4F5C\u8005\u5DF2\u53D1\u5E03\u7684\u7535\u5B50\u914D\u4E50\uFF1B\u77ED\u66F2\u5FAA\u73AF\uFF0C\u63A5\u70B9\u53EF\u80FD\u53EF\u95FB\u3002"
  },
  {
    "id": "bodhi-161795",
    "name": "\u5B89\u9759\u7247\u523B",
    "author": "BodhiSounds",
    "available": true,
    "recorded": true,
    "durationSeconds": 58.932219,
    "shortLoop": true,
    "recording": {
      "mediaUrl": "/practice/audio/background/e4f92d467522a312.mp3",
      "storageKey": "practice-background/v1/e4f92d467522a31246ab269d2b619e47a02ccd3aab2bbc7cba943de004b6b124.mp3",
      "sha256": "e4f92d467522a31246ab269d2b619e47a02ccd3aab2bbc7cba943de004b6b124",
      "bytes": 1885831,
      "licenseVerified": true,
      "license": "Pixabay Content License",
      "source": "https://pixabay.com/music/meditationspiritual-reiki-healing-music-meditation-calming-soothing-relaxing-music-161795/",
      "licenseURL": "https://pixabay.com/service/terms/"
    },
    "description": "\u4F5C\u8005\u5DF2\u53D1\u5E03\u7684\u7535\u5B50\u914D\u4E50\uFF1B\u77ED\u66F2\u5FAA\u73AF\uFF0C\u63A5\u70B9\u53EF\u80FD\u53EF\u95FB\u3002"
  },
  {
    "id": "bodhi-161798",
    "name": "\u67D4\u548C\u6C1B\u56F4",
    "author": "BodhiSounds",
    "available": true,
    "recorded": true,
    "durationSeconds": 58.958344,
    "shortLoop": true,
    "recording": {
      "mediaUrl": "/practice/audio/background/756e3fad5dbf8a1e.mp3",
      "storageKey": "practice-background/v1/756e3fad5dbf8a1e10ce2be1e704c52d3ce5b3f0ea6d0dd964dc3959731e3985.mp3",
      "sha256": "756e3fad5dbf8a1e10ce2be1e704c52d3ce5b3f0ea6d0dd964dc3959731e3985",
      "bytes": 1886667,
      "licenseVerified": true,
      "license": "Pixabay Content License",
      "source": "https://pixabay.com/music/meditationspiritual-reiki-music-emotional-amp-physicalpositive-vibes-healing-music-161798/",
      "licenseURL": "https://pixabay.com/service/terms/"
    },
    "description": "\u4F5C\u8005\u5DF2\u53D1\u5E03\u7684\u7535\u5B50\u914D\u4E50\uFF1B\u77ED\u66F2\u5FAA\u73AF\uFF0C\u63A5\u70B9\u53EF\u80FD\u53EF\u95FB\u3002"
  },
  {
    "id": "bodhi-367682",
    "name": "\u9882\u94B5\u4E0E\u6301\u7EED\u97F3",
    "author": "BodhiSounds",
    "available": true,
    "recorded": true,
    "durationSeconds": 600.048,
    "shortLoop": false,
    "recording": {
      "mediaUrl": "/practice/audio/background/9c06760e3246f2f9.mp3",
      "storageKey": "practice-background/v1/9c06760e3246f2f9b01e78e88b8c3deeab82ad3aa8e24bea8d8bd687fc37d0af.mp3",
      "sha256": "9c06760e3246f2f9b01e78e88b8c3deeab82ad3aa8e24bea8d8bd687fc37d0af",
      "bytes": 19201536,
      "licenseVerified": true,
      "license": "Pixabay Content License",
      "source": "https://pixabay.com/music/ambient-sacral-chakra-svadhisthana-meditation-sounds-367682/",
      "licenseURL": "https://pixabay.com/service/terms/"
    },
    "description": "\u4F5C\u8005\u5DF2\u53D1\u5E03\u7684\u7535\u5B50\u914D\u4E50\uFF1B\u7EA610\u5206\u949F\uFF0C\u53EF\u9009\u62E9\u6574\u66F2\u5FAA\u73AF\u3002"
  },
  {
    "id": "bodhi-161797",
    "name": "\u94B5\u97F3\u6C1B\u56F4",
    "author": "BodhiSounds",
    "available": true,
    "recorded": true,
    "durationSeconds": 57.730594,
    "shortLoop": true,
    "recording": {
      "mediaUrl": "/practice/audio/background/1bdee8fd8da27c38.mp3",
      "storageKey": "practice-background/v1/1bdee8fd8da27c381e56b241008014e332ffd209bea56e358c558e68b0c1f4c0.mp3",
      "sha256": "1bdee8fd8da27c381e56b241008014e332ffd209bea56e358c558e68b0c1f4c0",
      "bytes": 1847379,
      "licenseVerified": true,
      "license": "Pixabay Content License",
      "source": "https://pixabay.com/music/meditationspiritual-tibetan-singing-bowls-body-damage-repair-heal-body-mind-soul-161797/",
      "licenseURL": "https://pixabay.com/service/terms/"
    },
    "description": "\u4F5C\u8005\u5DF2\u53D1\u5E03\u7684\u7535\u5B50\u914D\u4E50\uFF1B\u77ED\u66F2\u5FAA\u73AF\uFF0C\u63A5\u70B9\u53EF\u80FD\u53EF\u95FB\u3002"
  }
].map(Object.freeze));
var BACKGROUND_IDS = Object.freeze(BACKGROUND_TRACKS.map((x) => x.id));
var BACKGROUND_BY_ID = Object.freeze(Object.fromEntries(BACKGROUND_TRACKS.map((x) => [x.id, x])));

// ../../../../../../../private/tmp/dg-practice-stage/practice/background-audio.js
function createBackgroundAudio({ catalogue = BACKGROUND_BY_ID, createMediaElement = () => {
  if (typeof globalThis.Audio !== "function") throw Error("\u6B64\u6D4F\u89C8\u5668\u4E0D\u652F\u6301\u5A92\u4F53\u64AD\u653E");
  return new globalThis.Audio();
}, visibilityTarget = globalThis.document, pageTarget = globalThis.window, schedule = setTimeout, cancel = clearTimeout, now = () => globalThis.performance?.now?.() ?? Date.now(), playTimeoutMs = 15e3 } = {}) {
  let current = null, generation = 0, closed = false, hidden = !!visibilityTarget?.hidden, volume = 0.09, muted = false, state = "idle", reason = null, error = null, selectedId = null, fadeGain = 1, fadeTask = null, timerEnded = false, outputEnabled = false;
  if (!Number.isFinite(playTimeoutMs) || playTimeoutMs < 100 || playTimeoutMs > 6e4) throw RangeError("playTimeoutMs must be between 100 and 60000");
  const subscribers = /* @__PURE__ */ new Set(), pendingRequests = /* @__PURE__ */ new Map();
  const CANCELLED = /* @__PURE__ */ Symbol("cancelled");
  let bufferTask = null;
  const pauseElement = (element) => {
    try {
      element.pause();
    } catch {
    }
  };
  const time = (value) => Number.isFinite(value) && value >= 0 ? value : null;
  function status() {
    return { state, reason, error, selectedId, activeId: current?.id || null, playing: outputEnabled && (state === "playing" || state === "fading") && !hidden && !closed && !current?.element.paused, volume, muted, outputEnabled, mediaPlaying: !!current && !current.element.paused && current.element.readyState >= 2, loop: current?.loop || false, hidden, closed, currentTime: time(current?.element.currentTime), duration: time(current?.element.duration) };
  }
  function emit() {
    const snapshot = status();
    for (const listener of subscribers) {
      try {
        listener(snapshot);
      } catch {
      }
    }
  }
  function cancelRequests() {
    for (const request2 of pendingRequests.values()) {
      cancel(request2.timer);
      request2.resolve(CANCELLED);
    }
    pendingRequests.clear();
  }
  function cancelBuffer() {
    if (bufferTask !== null) {
      cancel(bufferTask);
      bufferTask = null;
    }
  }
  function watchBuffer(entry) {
    if (bufferTask !== null) return;
    const token = entry.requestToken;
    bufferTask = schedule(() => {
      bufferTask = null;
      if (owned(entry, token) && ["loading", "priming"].includes(state)) {
        generation++;
        cancelRequests();
        pauseElement(entry.element);
        reason = "loading-timeout";
        fail2("\u5F55\u97F3\u52A0\u8F7D\u8D85\u65F6\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u91CD\u65B0\u70B9\u51FB\u64AD\u653E");
      }
    }, playTimeoutMs);
  }
  function cancelFade() {
    if (fadeTask !== null) {
      cancel(fadeTask);
      fadeTask = null;
    }
    fadeGain = 1;
  }
  function gain() {
    if (current) {
      current.element.volume = volume * fadeGain;
      current.element.muted = muted || !outputEnabled;
    }
  }
  function allowed(id) {
    if (typeof id !== "string") throw Error("\u8BF7\u9009\u62E9\u5DF2\u6838\u6388\u6743\u66F2\u76EE");
    const item = catalogue?.[id], url = item?.recording?.mediaUrl;
    if (!item || item.available !== true || item.recorded !== true || item.recording?.licenseVerified !== true || typeof url !== "string" || !/^\/practice\/audio\/background\/[a-f0-9]{16,64}\.mp3$/.test(url) || url.includes("..")) throw Error("\u6B64\u66F2\u76EE\u6CA1\u6709\u53EF\u7528\u7684\u5DF2\u6838\u6388\u6743\u5F55\u97F3");
    return item;
  }
  function release(entry) {
    if (!entry) return;
    entry.element.muted = true;
    entry.activationToken = null;
    entry.detach();
    pauseElement(entry.element);
    try {
      entry.element.removeAttribute("src");
      entry.element.load();
    } catch {
    }
  }
  function stop(stopReason = "user") {
    outputEnabled = false;
    generation++;
    cancelRequests();
    cancelBuffer();
    cancelFade();
    const previous = current;
    current = null;
    release(previous);
    state = closed ? "closed" : "stopped";
    reason = stopReason;
    error = null;
    emit();
  }
  function fail2(message, kind = "error") {
    outputEnabled = false;
    if (current) {
      current.activationToken = null;
      current.element.muted = true;
    }
    state = kind;
    error = message;
    emit();
    return false;
  }
  function owned(entry, token) {
    return !closed && !hidden && current === entry && entry.requestToken === token && generation === token;
  }
  function preserveNewOwner(entry, token) {
    if (current?.element === entry.element && current.requestToken !== token) return;
    entry.element.muted = true;
    pauseElement(entry.element);
  }
  function request(entry) {
    cancelRequests();
    cancelBuffer();
    const token = ++generation;
    entry.requestToken = token;
    state = outputEnabled ? "loading" : "priming";
    reason = null;
    error = null;
    gain();
    let pending;
    try {
      pending = entry.element.play();
    } catch {
      generation++;
      pauseElement(entry.element);
      return Promise.resolve(fail2("\u64AD\u653E\u672A\u80FD\u5F00\u59CB\uFF0C\u8BF7\u91CD\u65B0\u70B9\u51FB\u64AD\u653E"));
    }
    const base = Promise.resolve(pending);
    base.then(() => {
      if (!owned(entry, token) || timerEnded) preserveNewOwner(entry, token);
    }, () => {
    });
    if (!owned(entry, token) || timerEnded) return base.then(() => false, () => false);
    const deadline = new Promise((resolve, reject) => {
      const timer2 = schedule(() => {
        pendingRequests.delete(token);
        reject(Object.assign(Error("timeout"), { name: "PlaybackTimeoutError" }));
      }, playTimeoutMs);
      pendingRequests.set(token, { timer: timer2, resolve });
    });
    emit();
    return Promise.race([base, deadline]).then((value) => {
      if (value === CANCELLED) return false;
      if (!owned(entry, token) || timerEnded) {
        preserveNewOwner(entry, token);
        return false;
      }
      if (!entry.element.paused && entry.element.readyState >= 2) {
        state = outputEnabled ? "playing" : "primed";
        cancelBuffer();
      }
      emit();
      return true;
    }, (exception) => {
      if (!owned(entry, token)) return false;
      generation++;
      cancelBuffer();
      pauseElement(entry.element);
      return fail2(exception?.name === "NotAllowedError" ? "\u6D4F\u89C8\u5668\u672A\u5141\u8BB8\u58F0\u97F3\uFF0C\u8BF7\u518D\u6B21\u70B9\u51FB\u64AD\u653E" : exception?.name === "PlaybackTimeoutError" ? "\u5F55\u97F3\u52A0\u8F7D\u8D85\u65F6\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u91CD\u65B0\u70B9\u51FB\u64AD\u653E" : "\u5F55\u97F3\u6682\u65F6\u65E0\u6CD5\u64AD\u653E\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u6216\u91CD\u65B0\u9009\u62E9", exception?.name === "NotAllowedError" ? "blocked" : "error");
    }).finally(() => {
      const request2 = pendingRequests.get(token);
      if (request2) {
        cancel(request2.timer);
        pendingRequests.delete(token);
      }
    });
  }
  function bind(entry) {
    const listeners = [];
    const on = (name, handler) => {
      entry.element.addEventListener(name, handler);
      listeners.push([name, handler]);
    };
    const active2 = () => owned(entry, entry.requestToken);
    on("playing", () => {
      if (!active2()) {
        preserveNewOwner(entry, entry.requestToken);
        return;
      }
      if (state !== "fading") state = outputEnabled ? "playing" : "primed";
      cancelBuffer();
      error = null;
      emit();
    });
    for (const name of ["waiting", "stalled", "loadstart"]) on(name, () => {
      if (active2()) {
        if (state !== "fading") {
          state = outputEnabled ? "loading" : "priming";
          watchBuffer(entry);
        }
        emit();
      }
    });
    on("loadedmetadata", () => {
      if (active2()) emit();
    });
    on("pause", () => {
      if (active2()) {
        if (timerEnded) {
          stop("timer-ended");
          return;
        }
        generation++;
        cancelRequests();
        cancelBuffer();
        cancelFade();
        entry.activationToken = null;
        state = "paused";
        reason = "media-paused";
        emit();
      }
    });
    on("ended", () => {
      if (active2()) {
        generation++;
        cancelRequests();
        cancelBuffer();
        cancelFade();
        timerEnded = true;
        outputEnabled = false;
        entry.activationToken = null;
        entry.element.muted = true;
        state = "ended";
        reason = "track-ended";
        emit();
      }
    });
    on("error", () => {
      if (!active2()) return;
      generation++;
      cancelRequests();
      cancelBuffer();
      pauseElement(entry.element);
      cancelFade();
      const code = entry.element.error?.code;
      fail2(code === 3 ? "\u6D4F\u89C8\u5668\u65E0\u6CD5\u89E3\u7801\u6B64\u5F55\u97F3\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9" : code === 4 ? "\u6B64\u5F55\u97F3\u683C\u5F0F\u6682\u4E0D\u652F\u6301\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9" : "\u5F55\u97F3\u52A0\u8F7D\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u91CD\u8BD5");
    });
    entry.detach = () => {
      for (const [name, handler] of listeners) entry.element.removeEventListener(name, handler);
    };
  }
  function begin(id, { loop = false } = {}, priming = false) {
    if (closed) return Promise.resolve(false);
    if (hidden) return Promise.resolve(fail2("\u9875\u9762\u5728\u540E\u53F0\uFF0C\u8BF7\u8FD4\u56DE\u540E\u624B\u52A8\u64AD\u653E", "blocked"));
    let item;
    try {
      item = allowed(id);
      if (typeof loop !== "boolean") throw Error("\u8BF7\u660E\u786E\u9009\u62E9\u662F\u5426\u6574\u66F2\u5FAA\u73AF");
    } catch (exception) {
      stop("invalid-track");
      return Promise.resolve(fail2(exception.message));
    }
    generation++;
    cancelRequests();
    cancelBuffer();
    cancelFade();
    release(current);
    current = null;
    timerEnded = false;
    selectedId = id;
    outputEnabled = !priming;
    let element;
    try {
      element = createMediaElement();
      if (!element || typeof element.play !== "function" || typeof element.pause !== "function" || typeof element.addEventListener !== "function" || typeof element.removeEventListener !== "function") throw Error();
      element.preload = "none";
      element.autoplay = false;
      element.crossOrigin = "anonymous";
      element.loop = loop;
      element.src = item.recording.mediaUrl;
    } catch {
      return Promise.resolve(fail2("\u6B64\u6D4F\u89C8\u5668\u65E0\u6CD5\u521B\u5EFA\u5F55\u97F3\u64AD\u653E\u5668"));
    }
    const activationToken = priming ? /* @__PURE__ */ Symbol("background-prime") : null;
    const entry = { id, loop, element, requestToken: 0, activationToken, hadActivation: !priming, mode: priming ? "prime" : "manual", detach() {
    } };
    current = entry;
    gain();
    bind(entry);
    const promise = request(entry);
    if (priming) Object.defineProperty(promise, "activationToken", { value: activationToken, writable: false, configurable: false, enumerable: false });
    return promise;
  }
  function play(id, options) {
    return begin(id, options, false);
  }
  function prime(id, options) {
    return begin(id, options, true);
  }
  function activate(token) {
    if (!current || token == null || current.activationToken !== token || !owned(current, current.requestToken) || timerEnded || !["priming", "primed"].includes(state)) return false;
    current.activationToken = null;
    current.hadActivation = true;
    outputEnabled = true;
    gain();
    state = !current.element.paused && current.element.readyState >= 2 ? "playing" : "loading";
    emit();
    return true;
  }
  function pause() {
    if (closed || !current) return false;
    if (timerEnded || state === "fading") {
      stop("timer-ended");
      return false;
    }
    generation++;
    cancelRequests();
    cancelBuffer();
    cancelFade();
    current.activationToken = null;
    pauseElement(current.element);
    state = "paused";
    reason = "user";
    error = null;
    emit();
    return true;
  }
  function resume() {
    if (closed || hidden || !current || timerEnded || state === "ended") return Promise.resolve(false);
    cancelFade();
    outputEnabled = current.mode === "manual" || current.hadActivation;
    return request(current);
  }
  function handleVisibilityChange(value) {
    hidden = !!value;
    if (hidden) {
      stop("background");
    } else emit();
  }
  function finishTimer({ fadeMs = 800 } = {}) {
    if (!Number.isFinite(fadeMs) || fadeMs < 0 || fadeMs > 1e4) throw RangeError("fadeMs must be between 0 and 10000");
    if (closed) return;
    timerEnded = true;
    cancelRequests();
    cancelBuffer();
    if (!current || current.element.paused || hidden || fadeMs === 0 || state !== "playing") {
      stop("timer-ended");
      return;
    }
    cancelFade();
    const entry = current, token = ++generation;
    entry.requestToken = token;
    const started = now();
    state = "fading";
    reason = "timer-ended";
    emit();
    const tick2 = () => {
      fadeTask = null;
      if (closed || hidden || current !== entry || generation !== token) return;
      const elapsed = now() - started;
      if (!Number.isFinite(elapsed) || elapsed < 0 || elapsed >= fadeMs) {
        stop("timer-ended");
        return;
      }
      fadeGain = Math.min(fadeGain, Math.max(0, 1 - elapsed / fadeMs));
      gain();
      emit();
      fadeTask = schedule(tick2, Math.min(50, fadeMs - elapsed));
    };
    fadeTask = schedule(tick2, Math.min(50, fadeMs));
  }
  const visibility = () => handleVisibilityChange(!!visibilityTarget.hidden), pagehide = () => handleVisibilityChange(true), pageshow = () => handleVisibilityChange(!!visibilityTarget?.hidden);
  visibilityTarget?.addEventListener?.("visibilitychange", visibility);
  pageTarget?.addEventListener?.("pagehide", pagehide);
  pageTarget?.addEventListener?.("pageshow", pageshow);
  return {
    play,
    prime,
    activate,
    pause,
    resume,
    stop,
    finishTimer,
    handleVisibilityChange,
    status,
    setVolume(value) {
      if (!Number.isFinite(value)) throw RangeError("volume must be finite");
      volume = Math.max(0, Math.min(1, value));
      gain();
      emit();
    },
    setMuted(value) {
      muted = !!value;
      gain();
      emit();
    },
    subscribe(listener) {
      if (typeof listener !== "function") throw TypeError("listener required");
      subscribers.add(listener);
      return () => subscribers.delete(listener);
    },
    close() {
      if (closed) return;
      closed = true;
      stop("closed");
      visibilityTarget?.removeEventListener?.("visibilitychange", visibility);
      pageTarget?.removeEventListener?.("pagehide", pagehide);
      pageTarget?.removeEventListener?.("pageshow", pageshow);
      subscribers.clear();
    }
  };
}

// ../../../../../../../private/tmp/dg-practice-stage/practice/instrument-catalogue.mjs
var INSTRUMENT_SOUNDS = Object.freeze([{ "id": "recorded-temple-bell", "name": "\u5927\u949F\xB7\u9752\u94DC\u5BFA\u949F\u5B9E\u5F55", "group": "\u949F\u94B5", "description": "\u65E5\u672C\u9752\u94DC\u5BFA\u949F\u73B0\u573A\u5F55\u97F3\uFF0C\u4FDD\u7559\u7EA645\u79D2\u81EA\u7136\u8870\u51CF\uFF1B\u4E0D\u662F\u4E2D\u56FD\u5BFA\u9662\u5F15\u78EC\u3002", "continuous": false, "available": true, "recorded": true, "original": false, "recording": { "id": "recorded-temple-bell", "mediaUrl": "/practice/audio/597daa4f6296526e-instrument.mp3", "storageKey": "practice-instruments/v1/597daa4f6296526e056c87833af78917915977a82a0a64a48b72aaf31bef17bd.mp3", "source": "https://freesound.org/people/tec_studio/sounds/668646/", "downloadURL": "https://cdn.freesound.org/previews/668/668646_1431924-hq.mp3", "author": "tec_studio", "license": "CC0-1.0", "licenseURL": "https://creativecommons.org/publicdomain/zero/1.0/", "licenseVerified": true, "bytes": 895642, "sha256": "597daa4f6296526e056c87833af78917915977a82a0a64a48b72aaf31bef17bd", "mime": "audio/mpeg", "durationSeconds": 45.035102, "excerptStartSeconds": 0, "excerptEndSeconds": 45.035102, "changes": "Unmodified author-linked public HQ MP3 preview; no cut, synthesis, pitch change, gain or limiting applied. Not original WAV.", "auditionVerified": false } }, { "id": "recorded-small-gong", "name": "\u5C0F\u624B\u9523\xB7\u4E2D\u5FC3\u6572\u51FB\u5B9E\u5F55", "group": "\u6253\u51FB\u4E50", "description": "\u5C0F\u9523\u4E2D\u5FC3\u5355\u51FB\uFF0C\u4FDD\u7559\u7EA61.6\u79D2\u5B8C\u6574\u516C\u5F00\u8BD5\u542C\u3002", "continuous": false, "available": true, "recorded": true, "original": false, "recording": { "id": "recorded-small-gong", "mediaUrl": "/practice/audio/93380bba5a54536c-instrument.mp3", "storageKey": "practice-instruments/v1/93380bba5a54536c4552b976c965c1b3011df8005fccee867921637b2c081b46.mp3", "source": "https://freesound.org/people/Q.K./sounds/56240/", "downloadURL": "https://cdn.freesound.org/previews/56/56240_91374-hq.mp3", "author": "Q.K.", "license": "CC0-1.0", "licenseURL": "https://creativecommons.org/publicdomain/zero/1.0/", "licenseVerified": true, "bytes": 37885, "sha256": "93380bba5a54536c4552b976c965c1b3011df8005fccee867921637b2c081b46", "mime": "audio/mpeg", "durationSeconds": 1.645714, "excerptStartSeconds": 0, "excerptEndSeconds": 1.645714, "changes": "Unmodified author-linked public HQ MP3 preview; no cut, synthesis, pitch change, gain or limiting applied. Not original WAV.", "auditionVerified": false } }, { "id": "recorded-flashtrauma-bowl", "name": "\u5531\u94B5\xB7\u957F\u4F59\u97F5\u5B9E\u5F55", "group": "\u949F\u94B5", "description": "\u4F5C\u8005\u771F\u5B9E\u5531\u94B5\u5355\u6B21\u6572\u51FB\uFF0C\u622A\u53D612.6\u79D2\u4FDD\u7559\u8D77\u97F3\u53CA\u81EA\u7136\u4F59\u97F5\uFF1B\u65E0\u5408\u6210\u6216\u53D8\u8C03\u3002", "continuous": false, "available": true, "recorded": true, "original": false, "recording": { "id": "recorded-flashtrauma-bowl", "mediaUrl": "/practice/audio/81678a3c51945602-instrument.mp3", "storageKey": "practice-instruments/v1/81678a3c51945602b1ce82c64811ad18b3061c5acc96b4853dcb9785f6303d55.mp3", "source": "https://freesound.org/people/FlashTrauma/sounds/398285/", "downloadURL": "https://cdn.freesound.org/previews/398/398285_2351866-hq.mp3", "author": "FlashTrauma", "license": "CC0-1.0", "licenseURL": "https://creativecommons.org/publicdomain/zero/1.0/", "licenseVerified": true, "bytes": 274943, "sha256": "81678a3c51945602b1ce82c64811ad18b3061c5acc96b4853dcb9785f6303d55", "mime": "audio/mpeg", "durationSeconds": 12.6, "excerptStartSeconds": 12.8, "excerptEndSeconds": 25.4, "changes": "Author-linked HQ MP3 excerpt12.8\u201325.4s;20ms fade-in and250ms fade-out in noise floor; limiter0.95 with auto-level disabled, no boost; MP3 re-encode; no synthesis or pitch change.", "auditionVerified": false, "sourceSHA256": "b0378566e0bd887ea6651a60ba739134078cb20c923f655e9a0ef5c468207ac0" } }].map((s) => Object.freeze({ ...s, recording: Object.freeze(s.recording) })));

// ../../../../../../../private/tmp/dg-practice-stage/practice/sound-catalogue.mjs
var LEGACY_SOUNDS = Object.freeze([
  {
    "id": "silent",
    "name": "\u5B89\u9759",
    "group": "\u5B89\u9759",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": false,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "basu-bowl",
    "name": "\u4F4E\u94B5",
    "group": "\u949F\u94B5",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": false,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "bell",
    "name": "\u6E05\u949F",
    "group": "\u949F\u94B5",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": false,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "wind-gong",
    "name": "\u98CE\u9523",
    "group": "\u949F\u94B5",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": false,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "crystal-bowl",
    "name": "E \u8C03\u6C34\u6676\u94B5",
    "group": "\u949F\u94B5",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": false,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "tuning-fork",
    "name": "\u97F3\u53C9",
    "group": "\u949F\u94B5",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": false,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "church-bell",
    "name": "\u6559\u5802\u949F",
    "group": "\u949F\u94B5",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": false,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "frame-drum",
    "name": "\u6846\u9F13",
    "group": "\u6253\u51FB\u4E50",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": false,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "rav-drum",
    "name": "RAV \u7C7B\u94A2\u820C\u9F13",
    "group": "\u6253\u51FB\u4E50",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": false,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "handpan",
    "name": "\u624B\u789F",
    "group": "\u6253\u51FB\u4E50",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": false,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "rainstick",
    "name": "\u96E8\u68CD",
    "group": "\u6253\u51FB\u4E50",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": false,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "rain",
    "name": "\u96E8\u610F",
    "group": "\u81EA\u7136",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": true,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "ocean",
    "name": "\u6D77\u6D6A",
    "group": "\u81EA\u7136",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": true,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "wild-wind",
    "name": "\u65F7\u91CE\u98CE",
    "group": "\u81EA\u7136",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": true,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "brown",
    "name": "\u68D5\u566A\u58F0",
    "group": "\u566A\u58F0",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": true,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "pink",
    "name": "\u7C89\u7EA2\u566A\u58F0",
    "group": "\u566A\u58F0",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": true,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "a-major",
    "name": "A \u5927\u8C03",
    "group": "\u548C\u58F0\u4E0E\u6301\u7EED\u97F3",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": true,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "d-major",
    "name": "D \u5927\u8C03",
    "group": "\u548C\u58F0\u4E0E\u6301\u7EED\u97F3",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": true,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "om-drone",
    "name": "Om \u610F\u8C61\u6301\u7EED\u97F3",
    "group": "\u548C\u58F0\u4E0E\u6301\u7EED\u97F3",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": true,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "humming",
    "name": "\u54FC\u9E23\u610F\u8C61",
    "group": "\u548C\u58F0\u4E0E\u6301\u7EED\u97F3",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": true,
    "original": true,
    "available": false,
    "recorded": false
  },
  {
    "id": "solfeggio",
    "name": "Solfeggio \u7C7B\u6301\u7EED\u97F3",
    "group": "\u548C\u58F0\u4E0E\u6301\u7EED\u97F3",
    "description": "\u5386\u53F2\u5408\u6210\u97F3\uFF0C\u5DF2\u505C\u7528\uFF1B\u4EC5\u4FDD\u7559\u65E7\u7EC3\u4E60\u8BB0\u5F55\u540D\u79F0\u3002",
    "continuous": true,
    "original": true,
    "available": false,
    "recorded": false
  }
].map(Object.freeze));
var LEGACY_SOUND_IDS = Object.freeze(LEGACY_SOUNDS.map((s) => s.id));
var LEGACY_CUE_IDS = Object.freeze(["silent", "soft-bell", "deep-bell", "wood", "basu-bowl", "wind-gong", "crystal-bowl", "tuning-fork", "church-bell", "frame-drum", "rav-drum", "handpan", "rainstick"]);
var SOUNDS = Object.freeze([
  {
    "id": "silent",
    "name": "\u5B89\u9759",
    "group": "\u5B89\u9759",
    "description": "\u4E0D\u64AD\u653E\u58F0\u97F3\uFF0C\u7559\u610F\u5DF2\u6709\u7684\u73AF\u5883\u3002",
    "continuous": false,
    "available": true,
    "recorded": false
  },
  {
    "id": "recorded-bowl-struck",
    "name": "\u9882\u94B5\xB7\u6572\u51FB\u5B9E\u5F55",
    "group": "\u949F\u94B5",
    "description": "\u5355\u6B21\u6572\u51FB\uFF0C\u4FDD\u7559\u81EA\u7136\u4F59\u97F5\u3002\u4F5C\u8005\u4E8E 2008 \u5E74\u53D1\u5E03\u7684\u81EA\u6709\u5F55\u97F3\u3002",
    "continuous": false,
    "available": true,
    "recorded": true,
    "original": false,
    "recording": {
      "id": "recorded-bowl-struck",
      "file": "apps/web/public/practice-audio/55f8b4c1884a-bowl-struck.mp3",
      "mediaUrl": "/practice/audio/55f8b4c1884a-bowl-struck.mp3",
      "source": "https://commons.wikimedia.org/wiki/File:SingingBowl1.ogg",
      "downloadURL": "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/25/SingingBowl1.ogg/SingingBowl1.ogg.mp3",
      "author": "BambooBeast",
      "license": "PD-self",
      "licenseVerified": true,
      "sourceDeclaration": "own work, struck",
      "bytes": 212690,
      "sha256": "55f8b4c1884a740b6db2c536d85b2e7ced87701d5b3797be41483181abf9d875",
      "mime": "audio/mpeg",
      "startedUTC": "2026-11-07T21:05:14.980796+00:00",
      "endedUTC": "2026-11-07T21:05:16.764868+00:00",
      "changes": "Commons official MP3 transcode; no local edit",
      "auditionVerified": false,
      "durationSeconds": 12.801,
      "excerptStartSeconds": 0,
      "excerptEndSeconds": 12.801
    }
  },
  {
    "id": "recorded-bowl-rubbed",
    "name": "\u9882\u94B5\xB7\u6469\u64E6\u5B9E\u5F55",
    "group": "\u949F\u94B5",
    "description": "\u7EA6 9 \u79D2\u6469\u64E6\u5F55\u97F3\u7247\u6BB5\u5FAA\u73AF\uFF0C\u5FAA\u73AF\u63A5\u70B9\u53EF\u80FD\u53EF\u95FB\u3002",
    "continuous": true,
    "available": true,
    "recorded": true,
    "original": false,
    "recording": {
      "id": "recorded-bowl-rubbed",
      "file": "apps/web/public/practice-audio/3447f2a1ef8a-bowl-rubbed.mp3",
      "mediaUrl": "/practice/audio/3447f2a1ef8a-bowl-rubbed.mp3",
      "source": "https://commons.wikimedia.org/wiki/File:SingingBowl2.ogg",
      "downloadURL": "https://upload.wikimedia.org/wikipedia/commons/transcoded/6/64/SingingBowl2.ogg/SingingBowl2.ogg.mp3",
      "author": "BambooBeast",
      "license": "PD-self",
      "licenseVerified": true,
      "sourceDeclaration": "own work, rubbed",
      "bytes": 153349,
      "sha256": "3447f2a1ef8acc29aef602598d60abfcc71d81308914af6f102fcee4281ed22b",
      "mime": "audio/mpeg",
      "startedUTC": "2026-11-07T21:05:16.764969+00:00",
      "endedUTC": "2026-11-07T21:05:18.306437+00:00",
      "changes": "Commons official MP3 transcode; no local edit",
      "auditionVerified": false,
      "durationSeconds": 9.325,
      "excerptStartSeconds": 0,
      "excerptEndSeconds": 9.325
    }
  },
  {
    "id": "recorded-mokugyo",
    "name": "\u6728\u9C7C\xB7\u5B9E\u5F55",
    "group": "\u6253\u51FB\u4E50",
    "description": "\u4F7F\u7528\u539F\u914D\u69CC\u6572\u51FB\u7684\u771F\u5B9E\u6728\u9C7C\uFF1B\u6765\u81EA\u4F5C\u8005\u516C\u5F00\u7684 MP3 \u8BD5\u542C\u7248\u672C\u3002",
    "continuous": false,
    "available": true,
    "recorded": true,
    "original": false,
    "recording": {
      "id": "recorded-mokugyo",
      "file": "apps/web/public/practice-audio/1d9ff7584363-mokugyo.mp3",
      "mediaUrl": "/practice/audio/1d9ff7584363-mokugyo.mp3",
      "source": "https://freesound.org/people/jonopodmore/sounds/607215/",
      "downloadURL": "https://cdn.freesound.org/previews/607/607215_541139-hq.mp3",
      "author": "jonopodmore",
      "license": "CC0-1.0",
      "licenseURL": "https://creativecommons.org/publicdomain/zero/1.0/",
      "licenseVerified": true,
      "sourceDeclaration": "Real wooden fish; original mallet; AKG414/Fredenstein/RME recording; public HQ preview from author page",
      "bytes": 35798,
      "sha256": "1d9ff75843635b1d5cc1b3e446e6e350eaa65faa33a2423dbd42bd5e75124cc9",
      "changes": "Public MP3 preview, not original WAV; no local edit",
      "auditionVerified": false,
      "downloadedUTC": "2026-11-07T21:06:51.437424+00:00",
      "durationSeconds": 1.826,
      "excerptStartSeconds": 0,
      "excerptEndSeconds": 1.826
    }
  },
  ...INSTRUMENT_SOUNDS
].map(Object.freeze));
var ACTIVE_SOUND_IDS = Object.freeze(SOUNDS.map((s) => s.id));
var SOUND_IDS = Object.freeze([.../* @__PURE__ */ new Set([...LEGACY_SOUND_IDS, ...ACTIVE_SOUND_IDS])]);
var PLAYABLE_SOUND_IDS = Object.freeze(ACTIVE_SOUND_IDS.filter((id) => id !== "silent"));
var SOUND_BY_ID = Object.freeze(Object.fromEntries([...LEGACY_SOUNDS, ...SOUNDS].map((s) => [s.id, s])));
var CUE_CHOICES = Object.freeze(SOUNDS.filter((s) => !s.continuous).map((s) => Object.freeze({ ...s, name: s.id === "silent" ? "\u65E0\u58F0" : s.name })));
var CUE_IDS = Object.freeze(CUE_CHOICES.map((s) => s.id));

// ../../../../../../../private/tmp/dg-practice-stage/practice/timer-model.js
function minutesValue(value) {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (!Number.isInteger(n) || n < 1 || n > 180) throw new RangeError("\u8BF7\u8BBE\u7F6E1\u81F3180\u5206\u949F\u7684\u6574\u6570\u65F6\u957F");
  return n;
}
function createMeditationTimer({ wallNow = Date.now, monotonicNow = () => globalThis.performance.now() } = {}) {
  let state = "idle", duration2 = 12e5, preparation = 1e4, remaining = duration2 + preparation, deadline = null, interval = 0, baseline = null, clockUncertain = false, clockReason = null;
  const finite = Number.isFinite;
  function uncertain(reason) {
    state = "paused";
    deadline = null;
    baseline = null;
    clockUncertain = true;
    clockReason = reason;
  }
  function clocks() {
    try {
      return { wall: wallNow(), mono: monotonicNow() };
    } catch {
      return { wall: NaN, mono: NaN };
    }
  }
  function anchor(explicit) {
    if (explicit !== void 0) {
      if (!finite(explicit)) throw Error("INVALID_CLOCK");
      deadline = explicit + remaining;
      baseline = null;
      return true;
    }
    const c = clocks();
    if (!finite(c.wall) || !finite(c.mono)) {
      uncertain("invalid-clock");
      return false;
    }
    baseline = c;
    deadline = c.wall + remaining;
    return true;
  }
  function snapshot(now) {
    if (now !== void 0 && !finite(now)) throw Error("INVALID_CLOCK");
    if (state === "running") {
      if (now !== void 0) remaining = Math.max(0, Math.min(duration2 + preparation, deadline - now));
      else {
        const c = clocks();
        if (!finite(c.wall) || !finite(c.mono)) {
          uncertain("invalid-clock");
        } else if (!baseline) {
          uncertain("clock-mode-changed");
        } else {
          const wall = c.wall - baseline.wall, mono = c.mono - baseline.mono;
          if (mono < 0 || wall < 0 || Math.abs(wall - mono) > 5e3) uncertain("clock-discontinuity");
          else {
            remaining = Math.max(0, remaining - mono);
            baseline = c;
            deadline = c.wall + remaining;
          }
        }
      }
      if (state === "running" && remaining === 0) {
        state = "finished";
        deadline = null;
        baseline = null;
      }
    }
    const meditationRemaining = Math.min(duration2, remaining), preparing = remaining > duration2;
    return { state, phase: state === "idle" ? "ready" : preparing ? "preparation" : state === "finished" ? "finished" : "meditation", remainingMs: remaining, phaseRemainingMs: state === "idle" ? duration2 : preparing ? remaining - duration2 : meditationRemaining, durationMs: duration2, preparationMs: preparation, preparationRemainingMs: Math.max(0, remaining - duration2), meditationElapsedMs: duration2 - meditationRemaining, lastConfirmedElapsedMs: duration2 - meditationRemaining, clockUncertain, clockReason, intervalsCompleted: interval ? Math.floor((duration2 - meditationRemaining) / interval) : 0, progress: (duration2 + preparation - remaining) / (duration2 + preparation) };
  }
  return { snapshot, restore({ elapsedSeconds, preparationRemainingMs = 0 }) {
    if (!Number.isInteger(elapsedSeconds) || elapsedSeconds < 0 || elapsedSeconds >= duration2 / 1e3 || !finite(preparationRemainingMs) || preparationRemainingMs < 0 || preparationRemainingMs > preparation || elapsedSeconds > 0 && preparationRemainingMs > 0) throw Error("INVALID_CHECKPOINT");
    if (state === "running" || state === "paused") throw Error("TIMER_ALREADY_ACTIVE");
    remaining = duration2 - elapsedSeconds * 1e3 + preparationRemainingMs;
    state = "paused";
    deadline = null;
    baseline = null;
    clockUncertain = false;
    clockReason = null;
    return snapshot();
  }, configure({ minutes = 20, preparationSeconds = 10, intervalMinutes = 0 } = {}) {
    if (state === "running" || state === "paused") throw Error("\u7ED3\u675F\u672C\u6B21\u8BA1\u65F6\u540E\u518D\u4FEE\u6539\u8BBE\u7F6E");
    const nextDuration = minutesValue(minutes) * 6e4;
    if (![0, 10, 30].includes(Number(preparationSeconds))) throw Error("INVALID_PREPARATION");
    const v = Number(intervalMinutes);
    if (!Number.isInteger(v) || v < 0 || v > 180) throw Error("INVALID_INTERVAL");
    duration2 = nextDuration;
    preparation = Number(preparationSeconds) * 1e3;
    interval = v * 6e4;
    remaining = duration2 + preparation;
    state = "idle";
    deadline = null;
    baseline = null;
    clockUncertain = false;
    clockReason = null;
    return snapshot();
  }, start(now) {
    if (!["idle", "finished"].includes(state)) throw Error("TIMER_ALREADY_ACTIVE");
    remaining = duration2 + preparation;
    state = "running";
    clockUncertain = false;
    clockReason = null;
    anchor(now);
    return snapshot(now);
  }, pause(now) {
    const s = snapshot(now);
    if (s.state !== "running") return s;
    state = "paused";
    deadline = null;
    baseline = null;
    return snapshot(now);
  }, resume(now) {
    if (state !== "paused") throw Error("TIMER_NOT_PAUSED");
    state = "running";
    clockUncertain = false;
    clockReason = null;
    anchor(now);
    return snapshot(now);
  }, finish(now) {
    if (now !== void 0 && !finite(now)) throw Error("INVALID_CLOCK");
    remaining = duration2 + preparation;
    deadline = null;
    baseline = null;
    state = "idle";
    clockUncertain = false;
    clockReason = null;
    return snapshot(now);
  } };
}

// ../../../../../../../private/tmp/dg-practice-stage/practice/audio-engine.js
var MASTER_HEADROOM = 0.6;
var RECORDING_GAIN = 0.75;
var OUTPUT_COMPRESSOR = Object.freeze({ threshold: -12, knee: 0, ratio: 20, attack: 3e-3, release: 0.15 });
function createPracticeAudio({ createContext = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)(), getAudioSession = () => globalThis.navigator?.audioSession, fetchRecording = (url, options) => globalThis.fetch(url, options), soundCatalogue = SOUND_BY_ID, cueIds = CUE_IDS, schedule = setTimeout, cancel = clearTimeout, scheduleUnlock = setTimeout, cancelUnlock = clearTimeout, unlockTimeoutMs = 8e3, scheduleLoad = setTimeout, cancelLoad = clearTimeout, loadTimeoutMs = 15e3, maxRecordingBytes = 4e6 } = {}) {
  let context = null, master = null, limiter = null, roots = /* @__PURE__ */ new Set(), current = [], all = /* @__PURE__ */ new Set(), tasks = /* @__PURE__ */ new Set(), generation = 0, volume = 0.09, muted = false, closed = false, cues = /* @__PURE__ */ new Set(), background3 = /* @__PURE__ */ new Set(), backgroundKind = null, activeCueId = null, cueKind = null, nextCueId = 0, unlockState = "idle", sessionMode = "unavailable", unlockPromise = null, rejectUnlock = null, stateListener = null, cueBurstVoices = 0, cueBurstPending = false, audioSession = null, sessionListener = null, loadingState = "idle", lastError = null;
  const cache = /* @__PURE__ */ new Map(), pendingLoads = /* @__PURE__ */ new Map();
  const track = (node) => {
    all.add(node);
    return node;
  };
  function cleanup(nodes) {
    current = current.filter((n) => !nodes.includes(n));
    for (const n of nodes) {
      try {
        n.stop?.();
      } catch {
      }
      try {
        n.disconnect();
      } catch {
      }
      all.delete(n);
      cues.delete(n);
      background3.delete(n);
    }
    if (cues.size === 0) {
      activeCueId = null;
      cueKind = null;
    }
    if (background3.size === 0) backgroundKind = null;
  }
  function ramp(gain, value, seconds2 = 0.08) {
    if (!context) return;
    const at = context.currentTime;
    gain.gain.cancelScheduledValues(at);
    gain.gain.setValueAtTime(gain.gain.value, at);
    gain.gain.linearRampToValueAtTime(value, at + seconds2);
  }
  function after(fn, ms) {
    let id = schedule(() => {
      tasks.delete(id);
      fn();
    }, ms);
    tasks.add(id);
  }
  function sessionState() {
    try {
      return audioSession?.state || "unavailable";
    } catch {
      return "unavailable";
    }
  }
  function abortLoads() {
    for (const task of pendingLoads.values()) task.abort();
    pendingLoads.clear();
    loadingState = "idle";
  }
  function interruptGraph() {
    if (closed) return;
    generation++;
    const voices = [...all].filter((node) => !roots.has(node));
    cleanup(voices);
    abortLoads();
    if (unlockState === "ready") unlockState = "blocked";
  }
  function ready() {
    if (closed) return Promise.reject(Error("\u97F3\u9891\u4F1A\u8BDD\u5DF2\u5173\u95ED"));
    try {
      const session2 = getAudioSession();
      if (session2 !== audioSession) {
        if (audioSession && sessionListener) audioSession.removeEventListener?.("statechange", sessionListener);
        audioSession = session2;
        sessionListener = null;
        if (session2 && typeof session2.addEventListener === "function" && typeof session2.removeEventListener === "function") {
          sessionListener = () => {
            if (sessionState() === "interrupted") interruptGraph();
          };
          session2.addEventListener("statechange", sessionListener);
        }
      }
      if (session2) {
        session2.type = "playback";
        sessionMode = session2.type === "playback" ? "playback" : "unsupported";
      } else sessionMode = "unavailable";
    } catch {
      sessionMode = "unsupported";
    }
    if (!context) {
      try {
        context = createContext();
        master = track(context.createGain());
        roots.add(master);
        master.gain.value = muted ? 0 : volume * MASTER_HEADROOM;
        if (typeof context.createDynamicsCompressor === "function") {
          try {
            limiter = track(context.createDynamicsCompressor());
            for (const [key, value] of Object.entries(OUTPUT_COMPRESSOR)) limiter[key].value = value;
            roots.add(limiter);
            master.connect(limiter);
            limiter.connect(context.destination);
          } catch {
            if (limiter) {
              roots.delete(limiter);
              cleanup([limiter]);
              limiter = null;
            }
            master.disconnect();
            master.connect(context.destination);
          }
        } else master.connect(context.destination);
        stateListener = () => {
          if (!closed && context.state !== "running") {
            const hasVoices = [...all].some((node) => !roots.has(node));
            if (hasVoices || pendingLoads.size || context.state === "interrupted") interruptGraph();
            else if (unlockState === "ready") unlockState = "blocked";
          }
        };
        if (context.addEventListener) context.addEventListener("statechange", stateListener);
        else context.onstatechange = stateListener;
      } catch {
        unlockState = "blocked";
        return Promise.reject(Error("\u6B64\u6D4F\u89C8\u5668\u65E0\u6CD5\u521B\u5EFA\u97F3\u9891\uFF0C\u8BF7\u6362\u7528 Safari \u5E76\u518D\u6B21\u70B9\u542F\u7528\u58F0\u97F3"));
      }
    }
    if (unlockPromise) return unlockPromise;
    unlockState = "unlocking";
    let resumed;
    try {
      resumed = context.resume();
    } catch {
      unlockState = "blocked";
      return Promise.reject(Error("\u6D4F\u89C8\u5668\u62D2\u7EDD\u97F3\u9891\uFF0C\u8BF7\u518D\u6B21\u70B9\u51FB\u542F\u7528\u58F0\u97F3"));
    }
    let timeout;
    const waiting = new Promise((resolve, reject) => {
      rejectUnlock = reject;
      timeout = scheduleUnlock(() => reject(Error("\u58F0\u97F3\u542F\u7528\u8D85\u65F6\uFF0C\u8BF7\u518D\u6B21\u70B9\u51FB\u542F\u7528\u58F0\u97F3")), unlockTimeoutMs);
      Promise.resolve(resumed).then(resolve, reject);
    });
    unlockPromise = waiting.then(() => {
      if (closed) throw Error("\u97F3\u9891\u4F1A\u8BDD\u5DF2\u5173\u95ED");
      if (context?.state !== "running" || sessionState() === "interrupted") throw Error("\u58F0\u97F3\u4ECD\u88AB\u6682\u505C\uFF0C\u8BF7\u518D\u6B21\u70B9\u51FB\u542F\u7528\u58F0\u97F3");
      unlockState = "ready";
      return context;
    }).catch((error) => {
      unlockState = closed ? "closed" : "blocked";
      throw error;
    }).finally(() => {
      cancelUnlock(timeout);
      unlockPromise = null;
      rejectUnlock = null;
    });
    return unlockPromise;
  }
  function recording(id) {
    const item = soundCatalogue[id], url = item?.recording?.mediaUrl;
    if (id === "silent" || !item || item.available !== true || item.recorded !== true || item.recording?.licenseVerified !== true || typeof url !== "string" || !/^\/practice\/audio\/[A-Za-z0-9][A-Za-z0-9._-]*\.mp3$/.test(url) || url.includes("..")) throw Error("\u6B64\u58F0\u97F3\u6CA1\u6709\u53EF\u7528\u7684\u5DF2\u6838\u6388\u6743\u5F55\u97F3\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9");
    return item;
  }
  function decode(bytes, decoderContext) {
    return new Promise((resolve, reject) => {
      try {
        const result = decoderContext.decodeAudioData(bytes.slice(0), resolve, reject);
        if (result?.then) result.then(resolve, reject);
      } catch {
        reject(Error("DECODE_FAILED"));
      }
    });
  }
  function load(id) {
    let item;
    try {
      item = recording(id);
    } catch (error) {
      return Promise.reject(error);
    }
    if (cache.has(id)) return Promise.resolve(cache.get(id));
    if (pendingLoads.has(id)) return pendingLoads.get(id).promise;
    const requestGeneration = generation, decoderContext = context, controller = new AbortController();
    let timer2, rejectOperation;
    const task = { abort() {
      controller.abort();
      rejectOperation?.(Error("\u5F55\u97F3\u52A0\u8F7D\u5DF2\u53D6\u6D88\uFF0C\u8BF7\u91CD\u65B0\u70B9\u51FB\u8BD5\u542C"));
    }, promise: null };
    loadingState = "loading";
    const operation = (async () => {
      let response;
      try {
        response = await fetchRecording(item.recording.mediaUrl, { method: "GET", credentials: "omit", mode: "same-origin", redirect: "error", cache: "force-cache", signal: controller.signal });
      } catch {
        throw Error("\u5F55\u97F3\u4E0B\u8F7D\u672A\u5B8C\u6210\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u91CD\u8BD5");
      }
      if (!response?.ok || response.redirected) throw Error("\u5F55\u97F3\u4E0B\u8F7D\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5");
      const mime = response.headers?.get?.("content-type") || "";
      if (!/^audio\/(mpeg|mp3)(?:;|$)/i.test(mime)) throw Error("\u5F55\u97F3\u54CD\u5E94\u683C\u5F0F\u4E0D\u6B63\u786E\uFF0C\u672A\u64AD\u653E");
      const declared = Number(response.headers?.get?.("content-length") || 0);
      if (!Number.isFinite(declared) || declared < 0 || declared > maxRecordingBytes) throw Error("\u5F55\u97F3\u6587\u4EF6\u8D85\u8FC7\u672C\u6B21\u52A0\u8F7D\u4E0A\u9650");
      const bytes = await response.arrayBuffer();
      if (!bytes.byteLength || bytes.byteLength > maxRecordingBytes) throw Error("\u5F55\u97F3\u6587\u4EF6\u4E3A\u7A7A\u6216\u8D85\u8FC7\u672C\u6B21\u52A0\u8F7D\u4E0A\u9650");
      if (closed || controller.signal.aborted || context !== decoderContext) throw Error("\u5F55\u97F3\u52A0\u8F7D\u5DF2\u53D6\u6D88\uFF0C\u8BF7\u91CD\u65B0\u70B9\u51FB\u8BD5\u542C");
      let buffer;
      try {
        buffer = await decode(bytes, decoderContext);
      } catch {
        throw Error("\u6D4F\u89C8\u5668\u65E0\u6CD5\u89E3\u7801\u6B64\u5F55\u97F3\uFF0C\u8BF7\u91CD\u8BD5\u6216\u6362\u7528 Safari");
      }
      if (closed || controller.signal.aborted || context !== decoderContext) throw Error("\u5F55\u97F3\u52A0\u8F7D\u5DF2\u53D6\u6D88\uFF0C\u8BF7\u91CD\u65B0\u70B9\u51FB\u8BD5\u542C");
      if (!buffer || !Number.isFinite(buffer.duration) || buffer.duration <= 0 || buffer.duration > 180 || !Number.isInteger(buffer.numberOfChannels) || buffer.numberOfChannels < 1 || buffer.numberOfChannels > 2 || !Number.isFinite(buffer.length) || buffer.length * buffer.numberOfChannels > 16e6) throw Error("\u5F55\u97F3\u89E3\u7801\u7ED3\u679C\u4E0D\u7B26\u5408\u64AD\u653E\u9650\u5236");
      if (cache.size >= 16 && !cache.has(id)) {
        const victim = [...cache.keys()].find((key) => !cueIds.includes(key));
        if (victim) cache.delete(victim);
        else throw Error("\u63D0\u793A\u5F55\u97F3\u7F13\u5B58\u5DF2\u6EE1\uFF0C\u8BF7\u5237\u65B0\u9875\u9762\u540E\u9009\u62E9");
      }
      cache.set(id, buffer);
      return buffer;
    })();
    const timed = new Promise((resolve, reject) => {
      rejectOperation = reject;
      timer2 = scheduleLoad(() => {
        controller.abort();
        reject(Error("\u5F55\u97F3\u52A0\u8F7D\u8D85\u65F6\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u540E\u91CD\u8BD5"));
      }, loadTimeoutMs);
      operation.then(resolve, reject);
    });
    task.promise = timed.catch((error) => {
      if (!closed && requestGeneration === generation) {
        loadingState = "error";
        lastError = error.message;
      }
      throw error;
    }).finally(() => {
      cancelLoad(timer2);
      if (pendingLoads.get(id) === task) pendingLoads.delete(id);
      if (!closed && pendingLoads.size === 0 && loadingState === "loading") loadingState = "ready";
    });
    pendingLoads.set(id, task);
    return task.promise;
  }
  function stop() {
    generation++;
    abortLoads();
    const nodes = current;
    current = [];
    cues.clear();
    background3.clear();
    activeCueId = null;
    cueKind = null;
    backgroundKind = null;
    for (const n of nodes) if (n._practiceFade) ramp(n, 0);
    if (nodes.length) after(() => cleanup(nodes), 120);
  }
  function stopCues() {
    const nodes = [...cues];
    cues.clear();
    activeCueId = null;
    cueKind = null;
    current = current.filter((node) => !nodes.includes(node));
    for (const node of nodes) if (node._practiceFade) ramp(node, 0);
    if (nodes.length) after(() => cleanup(nodes), 120);
  }
  function retireFallbackTails() {
    if (!limiter) cleanup([...all].filter((node) => !roots.has(node) && !current.includes(node)));
  }
  function startRecording(id, buffer, { overlay = false } = {}) {
    const item = recording(id);
    retireFallbackTails();
    if (!overlay && all.size > 25) cleanup([...all].filter((node) => !roots.has(node)));
    const source = track(context.createBufferSource()), fade = track(context.createGain());
    source.buffer = buffer;
    source.loop = item.continuous === true;
    fade.gain.value = 0;
    fade._practiceFade = true;
    source.connect(fade);
    fade.connect(master);
    ramp(fade, RECORDING_GAIN, 0.03);
    source.start();
    if (overlay) current.push(source, fade);
    else current = [source, fade];
    if (source.loop) {
      background3 = /* @__PURE__ */ new Set([source, fade]);
      backgroundKind = id;
    } else {
      cues = /* @__PURE__ */ new Set([source, fade]);
      activeCueId = ++nextCueId;
      cueKind = id;
      source.onended = () => cleanup([source, fade]);
      source.stop(context.currentTime + buffer.duration);
      after(() => cleanup([source, fade]), (buffer.duration + 0.05) * 1e3);
    }
    return true;
  }
  function cue2(id) {
    if (id === "silent") return false;
    try {
      if (!cueIds.includes(id) || recording(id).continuous) throw Error("\u6B64\u63D0\u793A\u6CA1\u6709\u53EF\u7528\u7684\u5DF2\u6838\u6388\u6743\u5F55\u97F3");
    } catch (error) {
      lastError = error.message;
      return false;
    }
    if (!context || closed || context.state !== "running" || sessionState() === "interrupted" || cues.size > 0) return false;
    const buffer = cache.get(id);
    if (!buffer) {
      lastError = "\u63D0\u793A\u5F55\u97F3\u5C1A\u672A\u52A0\u8F7D\uFF0C\u8BF7\u70B9\u51FB\u542F\u7528\u58F0\u97F3\u540E\u91CD\u8BD5";
      return false;
    }
    if (cueBurstVoices >= 15) return false;
    cueBurstVoices++;
    if (!cueBurstPending) {
      cueBurstPending = true;
      after(() => {
        cueBurstPending = false;
        cueBurstVoices = 0;
      }, 120);
    }
    retireFallbackTails();
    if (all.size > 25) return false;
    return startRecording(id, buffer, { overlay: true });
  }
  return {
    async prepare(selectedIds) {
      let ids;
      if (selectedIds === void 0) ids = cueIds.filter((id) => {
        try {
          return id !== "silent" && recording(id).continuous === false;
        } catch {
          return false;
        }
      });
      else {
        if (!Array.isArray(selectedIds) || selectedIds.length > 16) throw Error("\u63D0\u793A\u97F3\u9009\u62E9\u65E0\u6548\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9");
        ids = [...new Set(selectedIds.filter((id) => id !== "silent"))];
        for (const id of ids) if (!cueIds.includes(id) || recording(id).continuous !== false) throw Error("\u6B64\u63D0\u793A\u6CA1\u6709\u53EF\u7528\u7684\u5DF2\u6838\u6388\u6743\u5F55\u97F3");
      }
      if (!ids.length) throw Error("\u6682\u65E0\u53EF\u7528\u7684\u5DF2\u6838\u6388\u6743\u63D0\u793A\u5F55\u97F3");
      lastError = null;
      const request = generation;
      await ready();
      if (closed || request !== generation) throw Error("\u58F0\u97F3\u542F\u7528\u5DF2\u53D6\u6D88\uFF0C\u8BF7\u91CD\u65B0\u70B9\u51FB");
      await Promise.all(ids.map(load));
      if (closed) throw Error("\u97F3\u9891\u4F1A\u8BDD\u5DF2\u5173\u95ED");
      if (request !== generation) throw Error("\u58F0\u97F3\u542F\u7528\u5DF2\u53D6\u6D88\uFF0C\u8BF7\u91CD\u65B0\u70B9\u51FB");
      return true;
    },
    async play(id) {
      let item;
      try {
        item = recording(id);
      } catch (error) {
        lastError = error.message;
        throw error;
      }
      stop();
      const request = ++generation;
      lastError = null;
      await ready();
      if (closed || request !== generation) return false;
      const buffer = await load(id);
      if (closed || request !== generation || context?.state !== "running" || sessionState() === "interrupted") return false;
      return startRecording(id, buffer);
    },
    cue: cue2,
    bell() {
      return false;
    },
    stop,
    stopCues,
    setVolume(value) {
      if (!Number.isFinite(value) || value < 0 || value > 1) throw Error("INVALID_VOLUME");
      volume = value;
      if (master) ramp(master, muted ? 0 : volume * MASTER_HEADROOM);
    },
    setMuted(value) {
      muted = !!value;
      if (master) ramp(master, muted ? 0 : volume * MASTER_HEADROOM);
    },
    status() {
      const running = context?.state === "running" && !closed && sessionState() !== "interrupted";
      return { ready: running, playing: running && current.length > 0, backgroundPlaying: running && background3.size > 0, cuePlaying: running && cues.size > 0, backgroundKind, activeCueId, cueKind, muted, volume, closed, contextState: closed ? "closed" : context?.state || "uninitialized", sessionMode, sessionState: sessionState(), outputProtection: limiter ? "compressor" : "single-graph-fallback", unlockState: closed ? "closed" : unlockState, loadingState, loadingCount: pendingLoads.size, lastError, cachedCueIds: cueIds.filter((id) => cache.has(id)) };
    },
    async close() {
      if (closed) return;
      closed = true;
      unlockState = "closed";
      abortLoads();
      loadingState = "closed";
      cache.clear();
      if (audioSession && sessionListener) audioSession.removeEventListener?.("statechange", sessionListener);
      audioSession = null;
      sessionListener = null;
      rejectUnlock?.(Error("\u97F3\u9891\u4F1A\u8BDD\u5DF2\u5173\u95ED"));
      generation++;
      for (const task of tasks) cancel(task);
      tasks.clear();
      cleanup([...all]);
      current = [];
      master = null;
      limiter = null;
      roots.clear();
      if (context) {
        if (context.removeEventListener) context.removeEventListener("statechange", stateListener);
        else context.onstatechange = null;
        await context.close();
        context = null;
      }
    }
  };
}

// ../../../../../../../private/tmp/dg-practice-stage/practice/persistence.mjs
var PRACTICE_STORAGE_KEY = "dharmagate.practice.v1";
var background = (v) => v === "none" || BACKGROUND_IDS.includes(v);
var VERSION = 7;
var MAX_HISTORY = 500;
var MAX_STORED_CHARACTERS = 3e5;
var DEFAULTS = { backgroundId: "none", backgroundVolume: 9, backgroundLoop: false, minutes: 20, preparationSeconds: 10, intervalMinutes: 0, theme: "paper", sound: "silent", volume: 9, muted: false, bellEnabled: false, startCue: "silent", intervalCue: "silent", endCue: "recorded-bowl-struck", historyBrowse: { period: "all", outcome: "all", duration: "all", sound: "all", sort: "newest", page: 1 }, sections: { timerSettings: true, progressLegend: false, historyFilters: false, evidence: false, modernThree: false, modernFive: false, cueEvents: false } };
var sessionKeys = ["id", "startedAt", "endedAt", "plannedSeconds", "elapsedSeconds", "outcome", "practiceId", "sound", "backgroundId"];
var activeKeys = ["id", "startedAt", "plannedSeconds", "elapsedSeconds", "preparationSeconds", "intervalMinutes", "practiceId", "sound", "state", "updatedAt", "cuePlan", "legacyCuePlan", "preparationRemainingMs", "legacyPreparation", "backgroundId"];
var clone = (value) => structuredClone(value);
var fail = (code) => {
  throw new TypeError(code);
};
var object = (value) => value !== null && typeof value === "object" && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
var keys = (value, allowed, required = allowed) => object(value) && Object.keys(value).every((key) => allowed.includes(key)) && required.every((key) => Object.hasOwn(value, key));
var integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
var timestamp = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 864e13;
var identifier = (value) => typeof value === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(value);
var seconds = (value) => integer(value, 0, 10800);
var practice = (value) => ["open-listening", "quiet-sitting"].includes(value);
var legacySounds = ["silent", "brown", "rain", "bell"];
var sound = (value, version = VERSION) => (version >= 6 ? SOUND_IDS : version === 5 ? LEGACY_SOUND_IDS : legacySounds).includes(value);
var selectedSound = (value, version = VERSION) => version >= 6 ? ACTIVE_SOUND_IDS.includes(value) : sound(value, version);
var retireAudio = (p) => ({ ...p, sound: "silent", bellEnabled: false, startCue: "silent", intervalCue: "silent", endCue: "silent" });
var retiredAudioWarning = "\u65E7\u7248\u672C\u7684\u5408\u6210\u58F0\u97F3\u5DF2\u505C\u7528\uFF1B\u5386\u53F2\u8BB0\u5F55\u4FDD\u7559\u3002\u5F53\u524D\u58F0\u97F3\u4E0E\u4E09\u4E2A\u63D0\u793A\u5DF2\u6539\u4E3A\u65E0\u58F0\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u771F\u5B9E\u5F55\u97F3\uFF1B\u672A\u81EA\u52A8\u6539\u5199\u539F\u6570\u636E\u3002";
var legacyCues = ["silent", "soft-bell", "deep-bell", "wood"];
var cue = (value, version = VERSION) => (version >= 6 ? CUE_IDS : version === 5 ? LEGACY_CUE_IDS : legacyCues).includes(value);
function preferences(value, partial = false, version = VERSION) {
  const allowed = Object.keys(DEFAULTS).filter((k) => !(version < 7 && ["backgroundId", "backgroundVolume", "backgroundLoop"].includes(k)) && !(version < 4 && ["historyBrowse", "sections"].includes(k)) && !(version === 1 && ["startCue", "intervalCue", "endCue"].includes(k)));
  if (!keys(value, allowed, partial ? [] : allowed)) fail("INVALID_PREFERENCES");
  const validators = { backgroundId: background, backgroundVolume: (v) => integer(v, 0, 100), backgroundLoop: (v) => typeof v === "boolean", minutes: (v) => integer(v, 1, 180), preparationSeconds: (v) => [0, 10, 30].includes(v), intervalMinutes: (v) => integer(v, 0, 180), theme: (v) => ["paper", "white", "night"].includes(v), sound: (v) => version === 1 ? ["brown", "rain", "bell"].includes(v) : selectedSound(v, version), volume: (v) => integer(v, 0, 100), muted: (v) => typeof v === "boolean", bellEnabled: (v) => typeof v === "boolean", startCue: (v) => cue(v, version), intervalCue: (v) => cue(v, version), endCue: (v) => cue(v, version), historyBrowse: (v) => keys(v, ["period", "outcome", "duration", "sound", "sort", "page"]) && ["all", "today", "7d", "30d"].includes(v.period) && ["all", "completed", "ended", "interrupted"].includes(v.outcome) && ["all", "short", "medium", "long"].includes(v.duration) && (v.sound === "all" || sound(v.sound, version)) && ["newest", "oldest", "longest"].includes(v.sort) && integer(v.page, 1, 25), sections: (v) => keys(v, Object.keys(DEFAULTS.sections)) && Object.values(v).every((x) => typeof x === "boolean") };
  for (const key of Object.keys(value)) if (!validators[key](value[key])) fail("INVALID_PREFERENCES");
  return clone(value);
}
function session(value, version = VERSION) {
  if (![1, 2, 3, 4, 5, 6, 7].includes(version)) fail("INVALID_VERSION");
  if (!keys(value, version < 7 ? sessionKeys.filter((k) => k !== "backgroundId") : sessionKeys, sessionKeys.filter((k) => k !== "backgroundId")) || Object.hasOwn(value, "backgroundId") && !background(value.backgroundId) || !identifier(value.id) || !timestamp(value.startedAt) || !timestamp(value.endedAt) || value.endedAt < value.startedAt || !integer(value.plannedSeconds, 1, 10800) || !seconds(value.elapsedSeconds) || value.elapsedSeconds > value.plannedSeconds || value.outcome === "completed" && value.elapsedSeconds !== value.plannedSeconds || !["completed", "ended", "interrupted"].includes(value.outcome) || !practice(value.practiceId) || !sound(value.sound, version)) fail("INVALID_SESSION");
  return clone(value);
}
function active(value, legacy = false, version = VERSION) {
  if (![1, 2, 3, 4, 5, 6, 7].includes(version)) fail("INVALID_VERSION");
  if (value === null) return null;
  if (legacy && object(value)) {
    if (!Object.hasOwn(value, "cuePlan") && !Object.hasOwn(value, "legacyCuePlan")) value = { ...value, cuePlan: { startCue: "silent", intervalCue: "silent", endCue: "silent" }, legacyCuePlan: true };
    if (!Object.hasOwn(value, "preparationRemainingMs") && !Object.hasOwn(value, "legacyPreparation")) value = { ...value, preparationRemainingMs: 0, legacyPreparation: true };
  }
  if (!keys(value, version < 7 ? activeKeys.filter((k) => k !== "backgroundId") : activeKeys, activeKeys.filter((k) => !["legacyCuePlan", "legacyPreparation", "backgroundId"].includes(k))) || Object.hasOwn(value, "backgroundId") && !background(value.backgroundId) || !keys(value.cuePlan, ["startCue", "intervalCue", "endCue"]) || !Object.values(value.cuePlan).every((v) => cue(v, version)) || Object.hasOwn(value, "legacyCuePlan") && typeof value.legacyCuePlan !== "boolean" || value.legacyCuePlan === true && Object.values(value.cuePlan).some((v) => v !== "silent") || !integer(value.preparationRemainingMs, 0, value.preparationSeconds * 1e3) || value.preparationRemainingMs > 0 && value.elapsedSeconds !== 0 || Object.hasOwn(value, "legacyPreparation") && typeof value.legacyPreparation !== "boolean" || value.legacyPreparation === true && value.preparationRemainingMs !== 0 || !identifier(value.id) || !timestamp(value.startedAt) || !timestamp(value.updatedAt) || value.updatedAt < value.startedAt || !integer(value.plannedSeconds, 60, 10800) || value.plannedSeconds % 60 !== 0 || !seconds(value.elapsedSeconds) || value.elapsedSeconds >= value.plannedSeconds || ![0, 10, 30].includes(value.preparationSeconds) || !integer(value.intervalMinutes, 0, 180) || !practice(value.practiceId) || !selectedSound(value.sound, version) || !["running", "paused"].includes(value.state)) fail("INVALID_ACTIVE_SESSION");
  return clone(value);
}
function normalizeHistory(rows, version = VERSION) {
  if (!Array.isArray(rows)) fail("INVALID_HISTORY");
  const validated = rows.map((row) => session(row, version)).sort((a, b) => b.endedAt - a.endedAt || a.id.localeCompare(b.id, "en"));
  const byId = /* @__PURE__ */ new Map();
  for (const row of validated) if (!byId.has(row.id)) byId.set(row.id, row);
  const unique = [...byId.values()];
  return { history: unique.slice(0, MAX_HISTORY), truncated: unique.length > MAX_HISTORY, duplicates: unique.length !== rows.length };
}
function createPracticeStore({ storage: storage2, now = Date.now } = {}) {
  if (typeof now !== "function") fail("INVALID_CLOCK");
  const freshData = () => ({ preferences: clone(DEFAULTS), history: [], remember: true, recordHistory: true, activeSession: null, truncated: false });
  let data = freshData();
  let handle = null, available = false, warning = null, protectedData = false, protectedRaw = null, conflict = false, lastRaw, observed = false;
  try {
    if (storage2 && typeof storage2.getItem === "function" && typeof storage2.setItem === "function") {
      handle = storage2;
      available = true;
    }
  } catch {
  }
  if (!handle) warning = "\u672C\u673A\u50A8\u5B58\u4E0D\u53EF\u7528\uFF1B\u4FEE\u6539\u4EC5\u4FDD\u7559\u5728\u5F53\u524D\u9875\u9762\uFF0C\u5237\u65B0\u540E\u4F1A\u4E22\u5931\u3002";
  else {
    let raw;
    try {
      raw = handle.getItem(PRACTICE_STORAGE_KEY);
      if (raw === void 0) raw = null;
      lastRaw = raw;
      observed = true;
    } catch {
      available = false;
      warning = "\u65E0\u6CD5\u8BFB\u53D6\u672C\u673A\u50A8\u5B58\uFF1B\u672C\u6B21\u4F7F\u7528\u5185\u5B58\u6570\u636E\uFF0C\u5C1A\u672A\u4FDD\u5B58\u3002";
    }
    if (raw !== null && raw !== void 0 && available) {
      try {
        if (typeof raw !== "string" || raw.length > MAX_STORED_CHARACTERS) fail("INVALID_STORED_DATA");
        const parsed = JSON.parse(raw), allowed = ["version", "preferences", "history", "remember", "recordHistory", "activeSession", "truncated"];
        if (!keys(parsed, allowed, ["version", "history", "remember", "recordHistory", "truncated"]) || ![1, 2, 3, 4, 5, 6, VERSION].includes(parsed.version) || typeof parsed.remember !== "boolean" || typeof parsed.recordHistory !== "boolean" || typeof parsed.truncated !== "boolean") fail("INVALID_STORED_DATA");
        if (parsed.remember && !Object.hasOwn(parsed, "preferences")) fail("INVALID_STORED_DATA");
        if (parsed.recordHistory && !Object.hasOwn(parsed, "activeSession")) fail("INVALID_STORED_DATA");
        let prefs = Object.hasOwn(parsed, "preferences") ? migratePracticePreferences(parsed.preferences, parsed.version) : clone(DEFAULTS), records = normalizeHistory(parsed.history, parsed.version), checkpoint2 = Object.hasOwn(parsed, "activeSession") ? active(parsed.activeSession, parsed.version < 3, parsed.version) : null;
        if (parsed.version < 6) {
          prefs = retireAudio(prefs);
          if (checkpoint2) checkpoint2 = { ...checkpoint2, sound: "silent", cuePlan: { startCue: "silent", intervalCue: "silent", endCue: "silent" }, legacyCuePlan: true };
        }
        data = { preferences: parsed.remember ? prefs : retireAudio(clone(DEFAULTS)), history: records.history, remember: parsed.remember, recordHistory: parsed.recordHistory, activeSession: parsed.recordHistory ? checkpoint2 : null, truncated: parsed.truncated || records.truncated };
        const notices = [];
        if (parsed.version < 6) notices.push(retiredAudioWarning);
        if (!parsed.recordHistory && checkpoint2) notices.push("\u5386\u53F2\u8BB0\u5F55\u5DF2\u5173\u95ED\uFF1B\u5DF2\u5FFD\u7565\u65E7\u6D3B\u52A8\u8FDB\u5EA6\uFF0C\u5C1A\u672A\u81EA\u52A8\u6539\u5199\u672C\u673A\u6570\u636E\u3002");
        else if (records.duplicates) notices.push("\u672C\u673A\u5386\u53F2\u4E2D\u91CD\u590D\u7684\u8BB0\u5F55ID\u5DF2\u53BB\u91CD\uFF0C\u5C1A\u672A\u81EA\u52A8\u6539\u5199\u539F\u6570\u636E\u3002");
        warning = notices.length ? notices.join(" ") : null;
      } catch {
        protectedData = true;
        protectedRaw = typeof raw === "string" ? raw : null;
        available = false;
        warning = "\u672C\u673A\u6570\u636E\u65E0\u6CD5\u5B89\u5168\u8BFB\u53D6\uFF08\u683C\u5F0F\u635F\u574F\u3001\u7248\u672C\u4E0D\u652F\u6301\u6216\u5B57\u6BB5\u65E0\u6548\uFF09\uFF1B\u539F\u6570\u636E\u5DF2\u53D7\u4FDD\u62A4\u3002\u666E\u901A\u64CD\u4F5C\u4EC5\u7559\u5728\u5185\u5B58\uFF0C\u8BF7\u5148\u672C\u5730\u5907\u4EFD\u518D\u660E\u786E\u91CD\u7F6E\u3002";
      }
    }
  }
  function read() {
    return clone({ ...data, available, protectedData, conflict, warning: warning || (data.truncated ? "\u5386\u53F2\u4EC5\u4FDD\u7559\u6700\u8FD1500\u6761\uFF1B\u66F4\u65E9\u8BB0\u5F55\u5DF2\u622A\u65AD\u3002" : null) });
  }
  function payload(value = data) {
    const stored = { version: VERSION, remember: value.remember, recordHistory: value.recordHistory, history: value.history, truncated: value.truncated };
    if (value.recordHistory) stored.activeSession = value.activeSession;
    if (value.remember) stored.preferences = value.preferences;
    return stored;
  }
  function markConflict() {
    conflict = true;
    available = false;
    warning = "\u53E6\u4E00\u4E2A\u9875\u9762\u5DF2\u4FEE\u6539\u672C\u673A\u6570\u636E\uFF1B\u6B64\u6B21\u4FEE\u6539\u4EC5\u4FDD\u7559\u5185\u5B58\uFF0C\u672A\u8986\u76D6\u672C\u673A\u8BB0\u5F55\u3002\u8BF7\u5237\u65B0\u540E\u91CD\u8BD5\uFF0C\u6216\u5148\u5BFC\u51FA\u672C\u9875\u6570\u636E\u3002";
    return false;
  }
  function canWrite(allowProtected = false) {
    if (conflict || !allowProtected && protectedData) return false;
    if (!handle) {
      available = false;
      warning = "\u672C\u673A\u50A8\u5B58\u4E0D\u53EF\u7528\uFF1B\u6B64\u6B21\u4FEE\u6539\u672A\u4FDD\u5B58\uFF0C\u4EC5\u5728\u5F53\u524D\u9875\u9762\u53EF\u7528\u3002";
      return false;
    }
    let current;
    try {
      current = handle.getItem(PRACTICE_STORAGE_KEY);
      if (current === void 0) current = null;
    } catch {
      available = false;
      warning = "\u4FDD\u5B58\u524D\u65E0\u6CD5\u6838\u5BF9\u672C\u673A\u6570\u636E\uFF1B\u672A\u5199\u5165\uFF0C\u4EC5\u5728\u5F53\u524D\u9875\u9762\u53EF\u7528\u3002";
      return false;
    }
    if (!observed || current !== lastRaw) return markConflict();
    return true;
  }
  function persist(failureDetail = "\u6B64\u6B21\u4FEE\u6539\u672A\u4FDD\u5B58\uFF0C\u4EC5\u5728\u5F53\u524D\u9875\u9762\u53EF\u7528\u3002") {
    if (!canWrite()) return read();
    try {
      const encoded = JSON.stringify(payload());
      handle.setItem(PRACTICE_STORAGE_KEY, encoded);
      lastRaw = encoded;
      available = true;
      warning = null;
    } catch (error) {
      available = false;
      warning = (error?.name === "QuotaExceededError" ? "\u672C\u673A\u50A8\u5B58\u7A7A\u95F4\u4E0D\u8DB3\uFF1B" : "\u65E0\u6CD5\u4FDD\u5B58\u81F3\u672C\u673A\uFF1B") + failureDetail;
    }
    return read();
  }
  return {
    read,
    // Raw bytes are returned only on an explicit call, for a user-initiated local backup of protected data.
    rawBackup() {
      return protectedData ? protectedRaw : null;
    },
    resetProtectedData() {
      if (!protectedData || !canWrite(true)) return read();
      const next = freshData();
      try {
        const encoded = JSON.stringify(payload(next));
        handle.setItem(PRACTICE_STORAGE_KEY, encoded);
        lastRaw = encoded;
        data = next;
        protectedData = false;
        protectedRaw = null;
        available = true;
        warning = null;
      } catch {
        available = false;
        warning = "\u663E\u5F0F\u91CD\u7F6E\u672A\u4FDD\u5B58\uFF1B\u539F\u59CB\u672C\u673A\u6570\u636E\u4ECD\u53D7\u4FDD\u62A4\uFF0C\u8BF7\u5148\u5907\u4EFD\u6216\u68C0\u67E5\u50A8\u5B58\u6743\u9650\u3002";
      }
      return read();
    },
    resetPreferences() {
      data.preferences = clone(DEFAULTS);
      return data.remember ? persist() : read();
    },
    restoreBackup({ records = [], settings = null, isCurrent = () => true } = {}) {
      if (typeof isCurrent !== "function" || !Array.isArray(records) || records.length > MAX_HISTORY) fail("INVALID_BACKUP_COMMIT");
      const additions = records.map((row) => session(row)), prefs = settings === null ? null : preferences(settings), next = clone(data), byId = new Map(next.history.map((r) => [r.id, r]));
      for (const r of additions) {
        if (byId.has(r.id)) {
          if (practiceSessionKey(byId.get(r.id)) !== practiceSessionKey(r)) fail("BACKUP_ID_CONFLICT");
        } else byId.set(r.id, r);
      }
      if (byId.size > MAX_HISTORY) fail("BACKUP_CAPACITY");
      if (prefs && next.activeSession) fail("BACKUP_SETTINGS_ACTIVE");
      next.history = normalizeHistory([...byId.values()]).history;
      if (prefs) next.preferences = prefs;
      if (!isCurrent()) return { ...read(), restoreResult: { status: "cancelled", changed: false } };
      if (protectedData || conflict) return { ...read(), restoreResult: { status: "refused", changed: false } };
      const changed = JSON.stringify(next) !== JSON.stringify(data);
      if (!changed) return { ...read(), restoreResult: { status: "committed", changed: false, scope: handle ? "storage" : "memory-only" } };
      if (!handle) {
        if (!isCurrent()) return { ...read(), restoreResult: { status: "cancelled", changed: false } };
        data = next;
        available = false;
        warning = "\u6062\u590D\u4EC5\u4FDD\u7559\u5728\u672C\u9875\u5185\u5B58\uFF0C\u672A\u5199\u5165\u672C\u673A\u50A8\u5B58\u3002";
        return { ...read(), restoreResult: { status: "committed", changed: true, scope: "memory-only" } };
      }
      if (!canWrite()) return { ...read(), restoreResult: { status: "refused", changed: false } };
      if (!isCurrent()) return { ...read(), restoreResult: { status: "cancelled", changed: false } };
      const encoded = JSON.stringify(payload(next));
      if (encoded.length > MAX_STORED_CHARACTERS) fail("BACKUP_CAPACITY");
      if (!isCurrent()) return { ...read(), restoreResult: { status: "cancelled", changed: false } };
      try {
        handle.setItem(PRACTICE_STORAGE_KEY, encoded);
        lastRaw = encoded;
        data = next;
        available = true;
        warning = null;
      } catch {
        available = false;
        warning = "\u6062\u590D\u672A\u4FDD\u5B58\uFF1B\u539F\u672C\u673A\u6570\u636E\u672A\u88AB\u66FF\u6362\uFF0C\u8BF7\u4FDD\u7559\u5907\u4EFD\u5E76\u91CD\u8BD5\u3002";
        return { ...read(), restoreResult: { status: "failed", changed: false } };
      }
      return { ...read(), restoreResult: { status: "committed", changed: true, scope: "storage" } };
    },
    setPreferences(patch) {
      const next = preferences(patch, true);
      data.preferences = { ...data.preferences, ...next };
      return data.remember ? persist() : read();
    },
    setRemember(value) {
      if (typeof value !== "boolean") fail("INVALID_REMEMBER");
      data.remember = value;
      return persist(value ? "\u6B64\u6B21\u4FEE\u6539\u672A\u4FDD\u5B58\uFF0C\u4EC5\u5728\u5F53\u524D\u9875\u9762\u53EF\u7528\u3002" : "\u5173\u95ED\u8BB0\u5FC6\u672A\u4FDD\u5B58\uFF0C\u65E7\u504F\u597D\u53EF\u80FD\u4ECD\u5728\u672C\u673A\u3002");
    },
    setHistoryEnabled(value) {
      if (typeof value !== "boolean") fail("INVALID_HISTORY_SETTING");
      data.recordHistory = value;
      return persist(value ? void 0 : "\u5173\u95ED\u5386\u53F2\u8BB0\u5F55\u672A\u4FDD\u5B58\uFF0C\u65E7\u6D3B\u52A8\u8FDB\u5EA6\u53EF\u80FD\u4ECD\u5728\u672C\u673A\u3002");
    },
    setActiveSession(record) {
      data.activeSession = active(record);
      return data.recordHistory ? persist(record === null ? "\u7ED3\u675F\u8FDB\u5EA6\u672A\u4FDD\u5B58\uFF0C\u65E7\u8FDB\u5EA6\u53EF\u80FD\u4ECD\u5728\u672C\u673A\u3002" : void 0) : read();
    },
    addSession(record) {
      const row = session(record), already = data.history.some((item) => item.id === row.id);
      let changed = false;
      if (data.activeSession?.id === row.id) {
        data.activeSession = null;
        changed = true;
      }
      if (data.recordHistory && !already) {
        const normalized = normalizeHistory([...data.history, row]);
        data.history = normalized.history;
        data.truncated = data.truncated || normalized.truncated;
        changed = true;
      }
      return changed && data.recordHistory ? persist() : read();
    },
    deleteSession(id) {
      if (!identifier(id)) fail("INVALID_SESSION_ID");
      const next = data.history.filter((row) => row.id !== id);
      if (next.length === data.history.length) return read();
      data.history = next;
      return persist("\u5220\u9664\u8BB0\u5F55\u672A\u4FDD\u5B58\uFF0C\u8BE5\u8BB0\u5F55\u53EF\u80FD\u4ECD\u5728\u672C\u673A\u3002");
    },
    clearHistory() {
      data.history = [];
      data.truncated = false;
      return persist("\u6E05\u9664\u5386\u53F2\u672A\u4FDD\u5B58\uFF0C\u5DF2\u6709\u8BB0\u5F55\u53EF\u80FD\u4ECD\u5728\u672C\u673A\u3002");
    },
    // History opt-out keeps a checkpoint in RAM only; even explicit export omits that RAM-only checkpoint.
    exportData() {
      const exportedAt = now();
      if (!timestamp(exportedAt)) fail("INVALID_CLOCK");
      return JSON.stringify({ version: VERSION, exportedAt, ...clone(data), activeSession: data.recordHistory ? clone(data.activeSession) : null });
    }
  };
}
var validatePracticeSession = session;
var validatePracticeActive = active;
function validatePracticePreferences(value, { version = VERSION } = {}) {
  if (![1, 2, 3, 4, 5, 6, 7].includes(version)) fail("INVALID_VERSION");
  return preferences(value, false, version);
}
function migratePracticePreferences(value, version) {
  const p = { ...clone(DEFAULTS), ...validatePracticePreferences(value, { version }) };
  return version < 6 ? retireAudio(p) : p;
}
function practiceSessionKey(value) {
  const r = session(value);
  return JSON.stringify(sessionKeys.map((k) => r[k]));
}

// ../../../../../../../private/tmp/dg-practice-stage/practice/backup.mjs
var plain = (v) => v !== null && typeof v === "object" && !Array.isArray(v) && [Object.prototype, null].includes(Object.getPrototypeOf(v));
var fields = ["version", "exportedAt", "preferences", "history", "remember", "recordHistory", "activeSession", "truncated", "unsavedCount"];
function parsePracticeBackup(text) {
  if (typeof text !== "string" || text.length > 3e5 || new TextEncoder().encode(text).length > 512e3) throw TypeError("BACKUP_SIZE");
  let d;
  try {
    d = JSON.parse(text);
  } catch {
    throw TypeError("BACKUP_JSON");
  }
  if (!plain(d) || !Number.isFinite(d.exportedAt) || d.exportedAt < 0 || d.exportedAt > 864e13 || !Array.isArray(d.history) || d.history.length > 500) throw TypeError("BACKUP_SCHEMA");
  const selected = d.kind === "practice-history-selection";
  let preferences2 = null;
  if (selected) {
    if (d.version !== 7 || !d.history.length || Object.keys(d).some((k) => !["kind", "version", "exportedAt", "history"].includes(k))) throw TypeError("BACKUP_SCHEMA");
  } else {
    if (Object.keys(d).some((k) => !fields.includes(k)) || fields.filter((k) => k !== "unsavedCount").some((k) => !Object.hasOwn(d, k)) || ![1, 2, 3, 4, 5, 6, 7].includes(d.version) || typeof d.remember !== "boolean" || typeof d.recordHistory !== "boolean" || typeof d.truncated !== "boolean" || Object.hasOwn(d, "unsavedCount") && (!Number.isInteger(d.unsavedCount) || d.unsavedCount < 0 || d.unsavedCount > 500)) throw TypeError("BACKUP_SCHEMA");
    preferences2 = migratePracticePreferences(d.preferences, d.version);
    validatePracticeActive(d.activeSession, d.version < 3, d.version);
  }
  const unique = /* @__PURE__ */ new Map(), conflictIds = /* @__PURE__ */ new Set();
  let duplicateCount = 0;
  for (const value of d.history) {
    const r = validatePracticeSession(value, d.version);
    if (unique.has(r.id)) {
      if (practiceSessionKey(unique.get(r.id)) === practiceSessionKey(r)) duplicateCount++;
      else conflictIds.add(r.id);
    } else unique.set(r.id, r);
  }
  return { sourceVersion: d.version, retiredAudio: d.version < 6, preferences: preferences2, history: [...unique.values()], conflictIds: [...conflictIds], duplicateCount, sourceCount: d.history.length, activeIgnored: !selected && d.activeSession !== null, unsavedIgnored: d.unsavedCount || 0, truncated: d.truncated === true };
}
function previewPracticeBackup(parsed, current) {
  const byId = new Map(current.history.map((r) => [r.id, r])), internal = new Set(parsed.conflictIds), candidates = [];
  let duplicateCount = parsed.duplicateCount, conflictCount = internal.size;
  for (const r of parsed.history) {
    if (internal.has(r.id)) continue;
    const existing = byId.get(r.id);
    if (existing) {
      if (practiceSessionKey(existing) === practiceSessionKey(r)) duplicateCount++;
      else conflictCount++;
    } else candidates.push(r);
  }
  const capacityRemaining = Math.max(0, 500 - byId.size), records = candidates.slice(0, capacityRemaining);
  return { records: structuredClone(records), settings: structuredClone(parsed.preferences), summary: { sourceVersion: parsed.sourceVersion, sourceCount: parsed.sourceCount, sourceTruncated: parsed.truncated, newCount: candidates.length, importableCount: records.length, duplicateCount, conflictCount, capacityRemaining, capacitySkipped: Math.max(0, candidates.length - records.length), newIds: candidates.map((r) => r.id), activeIgnored: parsed.activeIgnored, unsavedIgnored: parsed.unsavedIgnored, retiredAudio: parsed.retiredAudio === true, warning: (parsed.retiredAudio ? "\u65E7\u5907\u4EFD\u7684\u5408\u6210\u58F0\u97F3\u5DF2\u505C\u7528\uFF1B\u4EC5\u6062\u590D\u65E0\u58F0\u8BBE\u7F6E\uFF0C\u4E0D\u4F1A\u66FF\u6362\u4E3A\u5176\u4ED6\u5F55\u97F3\u3002 " : "") + "\u672A\u5728\u5F53\u524D\u5E93\u4E2D\u7684ID\u53EF\u80FD\u662F\u66FE\u5220\u9664\u7684\u8BB0\u5F55\uFF1B\u4EC5\u5728\u660E\u786E\u9009\u62E9\u540E\u6062\u590D\u3002\u539F\u6709\u8BB0\u5F55\u4FDD\u7559\uFF0C\u4E0D\u8986\u76D6\u540CID\u51B2\u7A81\u3002" } };
}

// ../../../../../../../private/tmp/dg-practice-stage/practice/coordinator.js
var DATA_LOCK = "dharmagate.practice.data";
var ACTIVE_LOCK = "dharmagate.practice.active";
var clone2 = (x) => structuredClone(x);
function createPracticeCoordinator({ storage: storage2, locks, now = Date.now } = {}) {
  const atomic = Boolean(locks && typeof locks.request === "function"), listeners = /* @__PURE__ */ new Set(), outbox = /* @__PURE__ */ new Map(), outboxBases = /* @__PURE__ */ new Map();
  let store2 = createPracticeStore({ storage: atomic ? storage2 : void 0, now }), snapshot = store2.read(), activeOwned = false, releaseHold = null, acquiring = null, activeGeneration = 0, lockWarning = null, outboxConflict = false, backupPreview = null, backupGeneration = 0;
  function read() {
    const d = clone2(snapshot);
    if (outbox.size) {
      const byId = new Map(d.history.map((r) => [r.id, r]));
      for (const r of outbox.values()) if (!byId.has(r.id)) byId.set(r.id, clone2(r));
      d.history = [...byId.values()].sort((a, b) => b.endedAt - a.endedAt || a.id.localeCompare(b.id, "en")).slice(0, 500);
    }
    return { ...d, atomicCoordination: atomic, activeOwned, unsavedCount: outbox.size, available: atomic && d.available && !outbox.size && !lockWarning, warning: lockWarning || (outboxConflict ? "\u672C\u673A\u6570\u636E\u5DF2\u66F4\u65B0\uFF1B\u5F85\u4FDD\u5B58\u8BB0\u5F55\u4EC5\u4FDD\u7559\u672C\u9875\uFF0C\u4E3A\u907F\u514D\u590D\u6D3B\u5220\u9664\u8BB0\u5F55\u5DF2\u505C\u6B62\u91CD\u8BD5\uFF0C\u8BF7\u5BFC\u51FA\u3002" : !atomic ? "\u6B64\u6D4F\u89C8\u5668\u6CA1\u6709\u53EF\u7528\u7684\u8DE8\u9875\u9501\uFF1B\u672C\u9875\u4EC5\u4F7F\u7528\u5185\u5B58\uFF0C\u5237\u65B0\u540E\u4E0D\u4F1A\u4FDD\u5B58\uFF0C\u4E5F\u4E0D\u4FDD\u8BC1\u8DE8\u9875\u72EC\u5360\u3002" : outbox.size ? "\u6709\u7EC3\u4E60\u8BB0\u5F55\u5C1A\u672A\u4FDD\u5B58\uFF0C\u4EC5\u4FDD\u7559\u672C\u9875\u5185\u5B58\uFF1B\u53EF\u663E\u5F0F\u91CD\u8BD5\u3002" : d.warning) };
  }
  function notify() {
    const d = read();
    for (const fn of listeners) {
      try {
        fn(clone2(d));
      } catch {
      }
    }
    return d;
  }
  function fresh() {
    const next = createPracticeStore({ storage: storage2, now }), d = next.read();
    if (!d.remember) next.setPreferences(snapshot.preferences);
    if (!d.recordHistory && activeOwned && snapshot.activeSession) next.setActiveSession(snapshot.activeSession);
    if (d.protectedData && snapshot.protectedData && next.rawBackup() === store2.rawBackup()) return store2;
    return next;
  }
  async function transaction(operation) {
    if (!atomic) {
      const result = operation(store2);
      if (result && typeof result.then === "function") await result;
      snapshot = store2.read();
      return notify();
    }
    let entered = false;
    try {
      return await locks.request(DATA_LOCK, { mode: "exclusive" }, async () => {
        entered = true;
        lockWarning = null;
        store2 = fresh();
        const result = operation(store2);
        if (result && typeof result.then === "function") await result;
        snapshot = store2.read();
        return notify();
      });
    } catch (error) {
      if (entered) {
        notify();
        throw error;
      }
      lockWarning = "\u8DE8\u9875\u6570\u636E\u9501\u4E0D\u53EF\u7528\uFF1B\u6B64\u6B21\u64CD\u4F5C\u672A\u5199\u5165\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002";
      return notify();
    }
  }
  const methods = {};
  for (const name of ["setPreferences", "resetPreferences", "setRemember", "setHistoryEnabled", "setActiveSession", "deleteSession", "clearHistory", "resetProtectedData"]) methods[name] = (value) => transaction((s) => {
    if (name === "setActiveSession" && !activeOwned) throw Error("ACTIVE_OWNERSHIP_REQUIRED");
    const result = s[name](value);
    if (name === "setHistoryEnabled" && value === false && !activeOwned) s.setActiveSession(null);
    if (name === "deleteSession") {
      outbox.delete(value);
      outboxBases.delete(value);
    }
    if (name === "clearHistory") {
      outbox.clear();
      outboxBases.clear();
      outboxConflict = false;
    }
    if (name === "resetProtectedData" && !result.protectedData && !result.conflict && result.available) {
      outbox.clear();
      outboxBases.clear();
      outboxConflict = false;
    }
  });
  function backupStateKey(s) {
    const value = JSON.parse(s.exportData());
    delete value.exportedAt;
    return JSON.stringify({ data: value, outbox: [...outbox.values()] });
  }
  function invalidateBackupPreview(id) {
    if (id === void 0 || backupPreview?.id === id) {
      backupGeneration++;
      backupPreview = null;
    }
  }
  async function previewBackup(text) {
    const generation = ++backupGeneration;
    backupPreview = null;
    const parsed = parsePracticeBackup(text);
    let response = null;
    const state = await transaction((s) => {
      if (generation !== backupGeneration) return;
      if (outbox.size) {
        response = { previewId: null, status: "refused", reason: "OUTBOX_PENDING" };
        return;
      }
      if (s.read().protectedData || s.read().conflict || atomic && !s.read().available) {
        response = { previewId: null, status: "refused", reason: "CURRENT_DATA_UNAVAILABLE" };
        return;
      }
      const raw = atomic ? storage2.getItem(PRACTICE_STORAGE_KEY) ?? null : null, preview = previewPracticeBackup(parsed, s.read()), id = "backup_" + generation;
      backupPreview = { id, generation, parsed, raw, stateKey: backupStateKey(s) };
      response = { previewId: id, status: "preview", summary: preview.summary, settings: preview.settings, defaults: { history: false, settings: false }, scope: atomic ? "storage" : "memory-only" };
    });
    return response || { previewId: null, status: generation !== backupGeneration ? "cancelled" : "failed", warning: state.warning };
  }
  async function commitBackup(previewId, { history: history2 = false, settings = false, isCurrent = () => true, ...extra } = {}) {
    if (typeof history2 !== "boolean" || typeof settings !== "boolean" || typeof isCurrent !== "function" || Object.keys(extra).length) throw TypeError("INVALID_BACKUP_SELECTION");
    let outcome = null;
    const selected = backupPreview;
    const state = await transaction((s) => {
      const current = () => backupPreview === selected && selected?.id === previewId && selected?.generation === backupGeneration && isCurrent();
      if (!current()) {
        outcome = { status: "cancelled", changed: false };
        return;
      }
      if (outbox.size) {
        outcome = { status: "refused", changed: false, reason: "OUTBOX_PENDING" };
        return;
      }
      if (s.read().protectedData || s.read().conflict || atomic && !s.read().available) {
        outcome = { status: "refused", changed: false, reason: "CURRENT_DATA_UNAVAILABLE" };
        return;
      }
      const raw = atomic ? storage2.getItem(PRACTICE_STORAGE_KEY) ?? null : null;
      if (raw !== selected.raw || backupStateKey(s) !== selected.stateKey) {
        outcome = { status: "refused", changed: false, reason: "PREVIEW_STALE" };
        return;
      }
      if (settings && !selected.parsed.preferences) {
        outcome = { status: "refused", changed: false, reason: "NO_SETTINGS" };
        return;
      }
      if (settings && (activeOwned || s.read().activeSession || outbox.size)) {
        outcome = { status: "refused", changed: false, reason: "SETTINGS_ACTIVE" };
        return;
      }
      if (!history2 && !settings) {
        outcome = { status: "refused", changed: false, reason: "NOTHING_SELECTED" };
        return;
      }
      const p = previewPracticeBackup(selected.parsed, s.read());
      const applied = s.restoreBackup({ records: history2 ? p.records : [], settings: settings ? p.settings : null, isCurrent: current });
      outcome = { ...applied.restoreResult, importedCount: applied.restoreResult.status === "committed" && history2 ? p.records.length : 0, settingsApplied: applied.restoreResult.status === "committed" && settings, summary: p.summary };
    });
    if (backupPreview === selected) invalidateBackupPreview(previewId);
    return { ...state, importResult: outcome || { status: "failed", changed: false, reason: "LOCK_UNAVAILABLE" } };
  }
  return {
    read,
    previewBackup,
    commitBackup,
    invalidateBackupPreview,
    subscribe(fn) {
      if (typeof fn !== "function") throw TypeError("INVALID_SUBSCRIBER");
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    ...methods,
    async addSession(record) {
      createPracticeStore().addSession(record);
      let applied = false;
      try {
        const result = await transaction((s) => {
          applied = true;
          const before = s.read();
          if (atomic && (!before.available || before.protectedData)) return;
          const base = atomic ? storage2.getItem(PRACTICE_STORAGE_KEY) ?? null : null;
          const enabled = before.recordHistory, result2 = s.addSession(record);
          if (atomic && enabled && !result2.available) {
            outbox.set(record.id, clone2(record));
            outboxBases.set(record.id, base);
          } else if (result2.available || !enabled) {
            outbox.delete(record.id);
            outboxBases.delete(record.id);
          }
        });
        if (!applied && atomic) return notify();
        return result;
      } catch (error) {
        throw error;
      }
    },
    async refresh() {
      let entered = false;
      const result = await transaction(() => {
        entered = true;
      });
      return { ...result, refreshConfirmed: !atomic || entered };
    },
    retryUnsaved() {
      return transaction((s) => {
        if (!atomic || !outbox.size || !s.read().recordHistory || !s.read().available) return;
        const current = storage2.getItem(PRACTICE_STORAGE_KEY) ?? null;
        if (outboxConflict || [...outbox.keys()].some((id) => outboxBases.get(id) !== current)) {
          outboxConflict = true;
          return;
        }
        for (const [id, r] of outbox) {
          const result = s.addSession(r);
          if (!result.available) break;
          outbox.delete(id);
          outboxBases.delete(id);
          const saved = storage2.getItem(PRACTICE_STORAGE_KEY) ?? null;
          for (const remaining of outbox.keys()) outboxBases.set(remaining, saved);
        }
      });
    },
    exportSelected(records) {
      const state = read();
      if (!records.length || state.protectedData || state.conflict || state.unsavedCount || atomic && !state.available) return null;
      const current = new Map(state.history.map((record) => [record.id, record]));
      for (const record of records) {
        const latest = current.get(record.id);
        if (!latest || practiceSessionKey(record) !== practiceSessionKey(latest)) return null;
        current.delete(record.id);
      }
      return JSON.stringify({ kind: "practice-history-selection", version: 7, exportedAt: now(), history: records });
    },
    exportData() {
      const d = JSON.parse(store2.exportData());
      d.history = read().history;
      return JSON.stringify({ ...d, unsavedCount: outbox.size });
    },
    rawBackup() {
      return store2.rawBackup();
    },
    acquireActive() {
      if (activeOwned) return Promise.resolve(true);
      if (acquiring) return acquiring;
      if (!atomic) {
        activeOwned = true;
        notify();
        return Promise.resolve(true);
      }
      const generation = ++activeGeneration;
      let resolveAcquired;
      acquiring = new Promise((resolve) => {
        resolveAcquired = resolve;
      });
      const requested = acquiring;
      Promise.resolve().then(() => locks.request(ACTIVE_LOCK, { mode: "exclusive", ifAvailable: true }, async (lock) => {
        if (!lock || generation !== activeGeneration) {
          resolveAcquired(false);
          return;
        }
        let resolveHold;
        const hold = new Promise((resolve) => {
          resolveHold = resolve;
        });
        releaseHold = resolveHold;
        activeOwned = true;
        resolveAcquired(true);
        notify();
        await hold;
        if (generation === activeGeneration) {
          activeOwned = false;
          releaseHold = null;
          notify();
        }
      })).catch(() => {
        lockWarning = "\u65E0\u6CD5\u53D6\u5F97\u8DE8\u9875\u7EC3\u4E60\u9501\uFF1B\u672A\u63A5\u7BA1\u5176\u4ED6\u9875\u9762\u7684\u7EC3\u4E60\u3002";
        resolveAcquired(false);
        notify();
      }).finally(() => {
        if (acquiring === requested) acquiring = null;
      });
      return requested;
    },
    releaseActive() {
      activeGeneration++;
      activeOwned = false;
      const release = releaseHold;
      releaseHold = null;
      acquiring = null;
      if (release) release();
      notify();
    }
  };
}

// ../../../../../../../private/tmp/dg-practice-stage/practice/cue-schedule.js
function createCueSchedule() {
  let started = false, ended = false, interval = 0;
  const kinds = new Set(CUE_IDS);
  return { reset() {
    started = false;
    ended = false;
    interval = 0;
  }, observe(snapshot, { startCue = "silent", intervalCue = "silent", endCue = "silent", audible = true } = {}) {
    for (const kind of [startCue, intervalCue, endCue]) if (!kinds.has(kind)) throw new TypeError("INVALID_CUE");
    const events = [], emit = (kind, phase, index) => {
      if (audible && kind !== "silent") events.push({ kind, phase, ...index === void 0 ? {} : { index } });
    };
    const count = Number.isInteger(snapshot.intervalsCompleted) && snapshot.intervalsCompleted >= 0 ? snapshot.intervalsCompleted : 0;
    if (snapshot.state === "finished") {
      interval = Math.max(interval, count);
      started = true;
      if (!ended) {
        ended = true;
        emit(endCue, "end");
      }
      return { events };
    }
    if (snapshot.state === "idle" || snapshot.phase === "preparation") return { events };
    if (snapshot.state !== "running" && snapshot.state !== "paused") return { events };
    if (!started) {
      started = true;
      if (snapshot.state === "running") emit(startCue, "start");
    }
    if (count > interval) {
      interval = count;
      if (snapshot.state === "running") emit(intervalCue, "interval", count);
    }
    return { events };
  } };
}

// ../../../../../../../private/tmp/dg-practice-stage/practice/progress-model.js
function sectorPath(progress) {
  if (!Number.isFinite(progress)) throw Error("INVALID_PROGRESS");
  const p = Math.max(0, Math.min(1, progress));
  if (p === 0) return "";
  if (p === 1) return "M100 4 A96 96 0 1 1 100 196 A96 96 0 1 1 100 4 Z";
  const angle = p * Math.PI * 2 - Math.PI / 2, x = (100 + 96 * Math.cos(angle)).toFixed(3), y = (100 + 96 * Math.sin(angle)).toFixed(3);
  return `M100 100 L100 4 A96 96 0 ${p > 0.5 ? 1 : 0} 1 ${x} ${y} Z`;
}
function sittingProgress(snapshot) {
  if (!Number.isFinite(snapshot.durationMs) || snapshot.durationMs <= 0 || !Number.isFinite(snapshot.meditationElapsedMs)) throw Error("INVALID_SNAPSHOT");
  return Math.max(0, Math.min(1, snapshot.meditationElapsedMs / snapshot.durationMs));
}

// ../../../../../../../private/tmp/dg-practice-stage/practice/plan-model.js
function intervalPlan(minutes, intervalMinutes, preparationSeconds = 0) {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180 || !Number.isInteger(intervalMinutes) || intervalMinutes < 0 || intervalMinutes > 180 || ![0, 10, 30].includes(preparationSeconds)) throw Error("INVALID_PLAN");
  const duration2 = minutes * 60, interval = intervalMinutes * 60, count = interval ? Math.floor((duration2 - 1) / interval) : 0;
  return { count, offsets: Array.from({ length: count }, (_, i) => preparationSeconds + (i + 1) * interval), startAfterSeconds: preparationSeconds, endAfterSeconds: preparationSeconds + duration2 };
}
function restoredVolume(saved) {
  if (!Number.isInteger(saved) || saved < 0 || saved > 100) throw Error("INVALID_VOLUME");
  return { volume: Math.min(saved, 25), needsConfirmation: saved > 25, savedVolume: saved };
}

// ../../../../../../../private/tmp/dg-practice-stage/practice/history-plan.js
function reusableMinutes(record) {
  const seconds2 = record?.plannedSeconds;
  return Number.isInteger(seconds2) && seconds2 >= 60 && seconds2 <= 10800 && seconds2 % 60 === 0 ? seconds2 / 60 : null;
}
function cueTimeline({ minutes, preparationSeconds, intervalMinutes, count, startName, intervalName, endName, intervalSilent = false }) {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180 || ![0, 10, 30].includes(preparationSeconds) || !Number.isInteger(intervalMinutes) || intervalMinutes < 0 || !Number.isInteger(count) || count < 0) throw Error("INVALID_TIMELINE");
  return `${preparationSeconds ? "\u51C6\u5907" + preparationSeconds + "\u79D2 \u2192 " : ""}\u5F00\u59CB\uFF1A${startName} \u2192 ${count ? "\u95F4\u9694\uFF1A\u6BCF" + intervalMinutes + "\u5206\u949F" + intervalName + "\uFF0C" + count + "\u4E2A\u8282\u70B9" + (intervalSilent ? "\uFF08\u65E0\u58F0\uFF09" : "") : "\u95F4\u9694\uFF1A\u65E0"} \u2192 ${minutes}\u5206\u949F\u7ED3\u675F\uFF1A${endName}\u3002\u63D0\u524D\u7ED3\u675F\u4E0D\u54CD\u7ED3\u675F\u63D0\u793A\u3002`;
}

// ../../../../../../../private/tmp/dg-practice-stage/practice/history-view.js
function groupHistoryByDay(rows, { timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone, preserveOrder = false } = {}) {
  const keyFormat = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }), labelFormat = new Intl.DateTimeFormat("zh-CN", { timeZone, dateStyle: "full" }), groups = /* @__PURE__ */ new Map();
  for (const row of rows) {
    if (!Number.isFinite(row.startedAt) || !Number.isInteger(row.elapsedSeconds) || row.elapsedSeconds < 0) throw Error("INVALID_HISTORY_ROW");
    const parts = Object.fromEntries(keyFormat.formatToParts(row.startedAt).filter((p) => p.type !== "literal").map((p) => [p.type, p.value])), key = parts.year + "-" + parts.month + "-" + parts.day;
    let group = groups.get(key);
    if (!group) {
      group = { key, label: labelFormat.format(row.startedAt), timeZone, rows: [], elapsedSeconds: 0 };
      groups.set(key, group);
    }
    group.rows.push(row);
    group.elapsedSeconds += row.elapsedSeconds;
  }
  const result = [...groups.values()];
  if (!preserveOrder) result.sort((a, b) => b.key.localeCompare(a.key));
  return result.map((g) => ({ ...g, rows: preserveOrder ? g.rows.slice() : g.rows.slice().sort((a, b) => b.startedAt - a.startedAt || b.endedAt - a.endedAt || a.id.localeCompare(b.id)) }));
}
function exportSnapshotKey(text) {
  const value = JSON.parse(text);
  delete value.exportedAt;
  return JSON.stringify(value);
}
function exportDescription(text, { formatDate = (n) => new Date(n).toISOString() } = {}) {
  const d = JSON.parse(text), rows = d.history;
  if (!Array.isArray(rows)) throw Error("INVALID_EXPORT");
  const times = rows.map((r) => r.startedAt);
  if (d.kind === "practice-history-selection") return `\u9009\u4E2D${rows.length}\u6761\u7EC3\u4E60\u8BB0\u5F55\uFF0C\u5305\u542B\u7EC3\u4E60\u65F6\u95F4\u3001\u65F6\u957F\u3001\u7ED3\u675F\u65B9\u5F0F\u3001\u6CD5\u95E8\u53CA\u58F0\u97F3\u9009\u62E9\u3002`;
  return `${rows.length}\u6761\u7EC3\u4E60\u8BB0\u5F55${times.length ? "\uFF0C\u5F00\u59CB\u65F6\u95F4\u8303\u56F4\uFF1A" + formatDate(Math.min(...times)) + "\u81F3" + formatDate(Math.max(...times)) : ""}\u3002\u5305\u62EC\u5F53\u524D\u5916\u89C2\u3001\u58F0\u97F3\u53CA\u8BB0\u5F55\u5F00\u5173\u8BBE\u7F6E\uFF1B${d.activeSession ? "\u5305\u542B\u672A\u7ED3\u675F\u7684\u8FDB\u5EA6" : "\u6CA1\u6709\u672A\u7ED3\u675F\u8FDB\u5EA6"}\uFF1B${d.unsavedCount || 0}\u6761\u5C1A\u672A\u4FDD\u5B58\u7684\u672C\u9875\u8BB0\u5F55\u3002\u6587\u4EF6\u4EC5\u4E0B\u8F7D\u5230\u672C\u673A\uFF0C\u4E0D\u4E0A\u4F20\uFF1B\u4E0B\u8F7D\u540E\u8BF7\u59A5\u5584\u4FDD\u7BA1\u3002`;
}

// ../../../../../../../private/tmp/dg-practice-stage/practice/history-browser.js
var enums = { period: ["all", "today", "7d", "30d"], outcome: ["all", "completed", "ended", "interrupted"], duration: ["all", "short", "medium", "long"], sound: ["all", ...SOUND_IDS], sort: ["newest", "oldest", "longest"] };
function browseHistory(rows, filters = {}, { now = Date.now(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone } = {}) {
  if (!Array.isArray(rows) || !filters || typeof filters !== "object" || Array.isArray(filters) || Object.keys(filters).some((k) => !Object.hasOwn(enums, k) && k !== "page")) throw TypeError("INVALID_HISTORY_FILTER");
  const f = { period: "all", outcome: "all", duration: "all", sound: "all", sort: "newest", page: 1, ...filters };
  for (const [k, values] of Object.entries(enums)) if (!values.includes(f[k])) throw TypeError("INVALID_HISTORY_FILTER");
  if (!Number.isInteger(f.page) || f.page < 1) throw TypeError("INVALID_HISTORY_PAGE");
  if (!Number.isFinite(now) || !Number.isFinite(new Date(now).getTime())) throw TypeError("INVALID_HISTORY_CLOCK");
  const formatter = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  const day = (t) => {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(t)).filter((p) => p.type !== "literal").map((p) => [p.type, p.value]));
    return Math.floor(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)) / 864e5);
  };
  const today = day(now), days = f.period === "today" ? 1 : f.period === "7d" ? 7 : f.period === "30d" ? 30 : Infinity;
  const checked = rows.map((r) => {
    if (!r || typeof r !== "object" || typeof r.id !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(r.id) || !Number.isFinite(r.startedAt) || r.startedAt < 0 || !Number.isFinite(new Date(r.startedAt).getTime()) || !Number.isFinite(r.endedAt) || r.endedAt < r.startedAt || !Number.isFinite(new Date(r.endedAt).getTime()) || !Number.isInteger(r.plannedSeconds) || r.plannedSeconds < 1 || r.plannedSeconds > 10800 || !Number.isInteger(r.elapsedSeconds) || r.elapsedSeconds < 0 || r.elapsedSeconds > r.plannedSeconds || !enums.outcome.slice(1).includes(r.outcome) || r.outcome === "completed" && r.elapsedSeconds !== r.plannedSeconds || !enums.sound.slice(1).includes(r.sound) || Object.hasOwn(r, "backgroundId") && r.backgroundId !== "none" && !BACKGROUND_IDS.includes(r.backgroundId)) throw TypeError("INVALID_HISTORY_ROW");
    return structuredClone(r);
  });
  const filteredRows = checked.filter((r) => {
    const delta = today - day(r.startedAt);
    return (f.period === "all" || delta >= 0 && delta < days) && (f.outcome === "all" || r.outcome === f.outcome) && (f.sound === "all" || r.sound === f.sound) && (f.duration === "all" || (f.duration === "short" ? r.elapsedSeconds < 300 : f.duration === "medium" ? r.elapsedSeconds >= 300 && r.elapsedSeconds < 1200 : r.elapsedSeconds >= 1200));
  });
  const idTie = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  filteredRows.sort((a, b) => (f.sort === "longest" ? b.elapsedSeconds - a.elapsedSeconds || b.startedAt - a.startedAt : f.sort === "oldest" ? a.startedAt - b.startedAt : b.startedAt - a.startedAt) || idTie(a, b));
  const total = filteredRows.length, pageSize = 20, pageCount = Math.max(1, Math.ceil(total / pageSize)), page = Math.min(f.page, pageCount), offset = (page - 1) * pageSize;
  const stats = { count: total, elapsedSeconds: 0, completedCount: 0, endedCount: 0, interruptedCount: 0, earliestStart: null, latestStart: null };
  for (const r of filteredRows) {
    stats.elapsedSeconds += r.elapsedSeconds;
    stats[r.outcome + "Count"]++;
    stats.earliestStart = stats.earliestStart === null ? r.startedAt : Math.min(stats.earliestStart, r.startedAt);
    stats.latestStart = stats.latestStart === null ? r.startedAt : Math.max(stats.latestStart, r.startedAt);
  }
  return { filteredRows, rowsPage: filteredRows.slice(offset, offset + pageSize), page, pageSize, total, pageCount, from: total ? offset + 1 : 0, to: Math.min(offset + pageSize, total), stats };
}

// ../../../../../../../private/tmp/dg-practice-stage/practice/export-file.js
function preparePracticeExport(text, { Blob: BlobCtor = globalThis.Blob, URL: urls = globalThis.URL } = {}) {
  if (typeof text !== "string") throw TypeError("INVALID_EXPORT_TEXT");
  const d = JSON.parse(text);
  if (!Number.isFinite(d.exportedAt) || !Number.isFinite(new Date(d.exportedAt).getTime())) throw TypeError("INVALID_EXPORT_TIME");
  const filename = "dharmagate-practice-" + new Date(d.exportedAt).toISOString().replace(/[:.]/g, "-") + ".json", bytes = new TextEncoder().encode(text).byteLength;
  let url = null, revoked = false;
  try {
    url = urls.createObjectURL(new BlobCtor([text], { type: "application/json" }));
  } catch {
  }
  return { filename, bytes, url, revoke() {
    if (!revoked && url) {
      revoked = true;
      urls.revokeObjectURL(url);
    }
  } };
}

// ../../../../../../../private/tmp/dg-practice-stage/practice/client.js
var $ = (id) => document.getElementById(id);
var timer = createMeditationTimer();
var storage;
try {
  storage = window.localStorage;
} catch {
}
var store = createPracticeCoordinator({ storage, locks: globalThis.navigator?.locks });
var background2 = createBackgroundAudio({ catalogue: BACKGROUND_BY_ID });
var backgroundGeneration = 0;
var savedBackgroundVolume = 9;
var backgroundUiIssue = "";
var backgroundSelection = "none";
var backgroundLoopSelection = false;
var audio = createPracticeAudio();
var audioGeneration = 0;
var tick = null;
var previousState = "idle";
var lastInterval = 0;
var cueReady = false;
var startGeneration = 0;
var starting = false;
var soundWasPlaying = false;
var activeSession = null;
var pendingSession = store.read().activeSession;
var lastCheckpoint = -1;
var viewName = "timer";
var cueSchedule = createCueSchedule();
var cueEvents = [];
var cuePlan = { startCue: "silent", intervalCue: "silent", endCue: "silent" };
var previewGeneration = 0;
var playingSound = null;
var settingsOpener = null;
var cuePrepareGeneration = 0;
var previewingCue = null;
var auditionCueId = null;
var previewCueId = null;
var arrangementTabs = null;
var selectedHistory = /* @__PURE__ */ new Map();
var historyPage = 1;
var lastHistoryBrowse = null;
var importedScope = null;
var importGeneration = 0;
var importText = null;
var importPreview = null;
var importWorking = false;
var importContext = null;
var lastImportContext = null;
var lastImportedIds = [];
var sectionIds = { timerSettings: "timer-settings", progressLegend: "progress-legend", historyFilters: "history-filters", evidence: "evidence", modernThree: "modern-three", modernFive: "modern-five", cueEvents: "cue-events-panel" };
var sectionPreferences = { timerSettings: true, progressLegend: false, historyFilters: false, evidence: false, modernThree: false, modernFive: false, cueEvents: false };
var pageNavigationGeneration = 0;
var audioIssue = "";
var viewRevision = 0;
var readingTarget = "sound-panel";
var savedVolumePreference = 9;
var savingRecord = false;
var clockWarningShown = false;
var lifecycleFlush = Promise.resolve();
var viewPositions = /* @__PURE__ */ new Map();
var cueNames = Object.fromEntries(CUE_CHOICES.map((x) => [x.id, x.name]));
var cueControls = () => ({ startCue: $("start-cue").value || "silent", intervalCue: $("interval-cue").value || "silent", endCue: $("end-cue").value || "silent" });
var outcomeNames = { completed: "\u5DF2\u5B8C\u6210", ended: "\u63D0\u524D\u7ED3\u675F", interrupted: "\u5DF2\u4E2D\u65AD" };
var soundNames = Object.fromEntries(Object.values(SOUND_BY_ID).map((x) => [x.id, x.name + (x.available === false ? "\uFF08\u5DF2\u505C\u7528\uFF09" : "")]));
var writeText = (id, text) => {
  if ($(id).textContent !== text) $(id).textContent = text;
};
var say = (text, id = "practice-status") => {
  writeText(id, text);
  if (id === "practice-status") $("practice-status").dataset.notice = String(!["\u51C6\u5907\u597D\u65F6\uFF0C\u6309\u4E0B\u5F00\u59CB\u3002", "\u5DF2\u6838\u5BF9\u5F53\u524D\u8BA1\u65F6\uFF1B\u58F0\u97F3\u4E0D\u4F1A\u81EA\u52A8\u91CD\u64AD\u3002", "\u8BA1\u65F6\u5DF2\u5F00\u59CB\u3002\u540E\u53F0\u63D0\u793A\u97F3\u53EF\u80FD\u65E0\u6CD5\u64AD\u653E\uFF1B\u79BB\u5F00\u9875\u9762\u4F1A\u4FDD\u5B88\u6682\u505C\u3002", "\u5DF2\u6682\u505C\u8BA1\u65F6\u4E0E\u58F0\u666F\u3002", "\u672C\u6B21\u8BA1\u65F6\u5DF2\u7ED3\u675F\u3002"].includes(text));
  if (id === "practice-status" && $("timer-panel").hidden) writeText("sound-status", text);
};
var secondsLabel = (n) => n < 60 ? `${n}\u79D2` : `${Math.floor(n / 60)}\u5206${n % 60 ? String(n % 60) + "\u79D2" : ""}`;
var dateLabel = (n) => new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "medium" }).format(n);
function storageFeedback() {
  const d = store.read();
  $("unsaved-actions").hidden = !d.unsavedCount;
  $("retry-save-session").disabled = savingRecord;
  $("storage-status").textContent = d.warning || `\u4EC5\u5728\u5F53\u524D\u6D4F\u89C8\u5668${d.remember ? "\u8BB0\u4F4F\u9009\u62E9" : "\u4E0D\u8BB0\u4F4F\u9009\u62E9"} \xB7 ${d.recordHistory ? "\u4FDD\u5B58\u7EC3\u4E60\u5386\u53F2" : "\u4E0D\u65B0\u589E\u5386\u53F2"} \xB7 \u4E0D\u8DE8\u8BBE\u5907\u540C\u6B65`;
  $("remember-preferences").checked = d.remember;
  $("record-history").checked = d.recordHistory;
  $("storage-recovery").hidden = !(d.protectedData || d.conflict);
  $("reset-protected-data").hidden = !d.protectedData;
  $("backup-raw-data").disabled = !d.protectedData;
  $("recovery-description").textContent = d.conflict ? "\u53E6\u4E00\u6807\u7B7E\u9875\u5DF2\u66F4\u6539\u672C\u673A\u6570\u636E\u3002\u4E3A\u9632\u8986\u76D6\uFF0C\u672C\u9875\u6682\u53EA\u5728\u5185\u5B58\u5DE5\u4F5C\u3002\u53EF\u5148\u5BFC\u51FA\u672C\u9875\u8BB0\u5F55\uFF0C\u7ED3\u675F\u7EC3\u4E60\u540E\u5237\u65B0\u4EE5\u8BFB\u53D6\u6700\u65B0\u6570\u636E\u3002" : d.protectedData ? "\u539F\u6570\u636E\u683C\u5F0F\u635F\u574F\u6216\u6765\u81EA\u5F53\u524D\u5E94\u7528\u4E0D\u652F\u6301\u7684\u7248\u672C\uFF0C\u539F\u59CB\u5B57\u8282\u4FDD\u6301\u4E0D\u53D8\u3002\u53EF\u5148\u4E0B\u8F7D\u539F\u59CB\u5907\u4EFD\uFF1B\u53EA\u6709\u660E\u786E\u91CD\u7F6E\u540E\u624D\u4F1A\u91CD\u65B0\u5199\u5165\u3002" : "";
  return d;
}
async function persistPreferences(patch) {
  try {
    if (!patch) throw Error("MISSING_PREFERENCE_PATCH");
    await store.setPreferences(patch);
    storageFeedback();
  } catch {
    say("\u8FD9\u6B21\u9009\u62E9\u5C1A\u672A\u4FDD\u5B58\uFF0C\u8BF7\u4FDD\u7559\u5F53\u524D\u9875\u9762\u3002", "data-status");
  }
}
function applyPreferences(p) {
  applyBackgroundPreferences(p);
  const browse = p.historyBrowse || { period: "all", outcome: "all", duration: "all", sound: "all", sort: "newest", page: 1 };
  historyPage = browse.page;
  for (const key of ["period", "outcome", "duration", "sound", "sort"]) $("history-" + key).value = browse[key];
  sectionPreferences = { ...sectionPreferences, ...p.sections };
  for (const [key, id] of Object.entries(sectionIds)) $(id).open = sectionPreferences[key];
  $("duration").value = String(p.minutes);
  $("preparation").value = String(p.preparationSeconds);
  $("interval").value = String(p.intervalMinutes);
  $("sound").value = p.sound;
  savedVolumePreference = p.volume;
  applyRestoredVolume();
  $("bell-enabled").checked = p.bellEnabled;
  for (const key of ["start", "interval", "end"]) $(key + "-cue").value = p[key + "Cue"];
  audio.setMuted(p.muted);
  background2.setMuted(p.muted);
  $("mute").setAttribute("aria-pressed", String(p.muted));
  $("mute").textContent = p.muted ? "\u53D6\u6D88\u9759\u97F3" : "\u9759\u97F3";
  $("focus-mute").setAttribute("aria-pressed", String(p.muted));
  $("focus-mute").textContent = p.muted ? "\u53D6\u6D88\u9759\u97F3" : "\u9759\u97F3";
  document.body.dataset.theme = p.theme;
  for (const b of document.querySelectorAll("button[data-theme]")) b.setAttribute("aria-pressed", String(b.dataset.theme === p.theme));
  for (const b of document.querySelectorAll("[data-minutes]")) b.setAttribute("aria-pressed", String(Number(b.dataset.minutes) === p.minutes));
  updateSoundCards();
  if (arrangementTabs) $("timer-settings").open = true;
}
var cueTone = Object.fromEntries(CUE_CHOICES.map((x) => [x.id, x.description]));
function updateCueArts() {
  for (const b of document.querySelectorAll("[data-preview-cue]")) {
    const slot = b.dataset.previewCue, kind = $(slot + "-cue").value;
    b.textContent = kind === "silent" ? "\u65E0\u58F0" : "\u8BD5\u542C";
    b.setAttribute("aria-label", { start: "\u6B63\u5F0F\u5F00\u59CB", interval: "\u95F4\u9694\u63D0\u793A", end: "\u7EC3\u4E60\u7ED3\u675F" }[slot] + "\uFF1A" + (kind === "silent" ? "\u5DF2\u9009\u65E0\u58F0\uFF0C\u65E0\u9700\u8BD5\u542C" : "\u8BD5\u542C" + cueNames[kind]));
    b.setAttribute("aria-disabled", String(kind === "silent"));
    b.disabled = kind === "silent";
  }
  for (const slot of ["start", "interval", "end"]) writeText(slot + "-cue-tone", cueTone[$(slot + "-cue").value]);
  for (const e of document.querySelectorAll("[data-cue-art-slot]")) e.hidden = e.dataset.cueArtKind !== $(e.dataset.cueArtSlot + "-cue").value;
}
function applyRestoredVolume() {
  const v = restoredVolume(savedVolumePreference);
  $("volume").value = String(v.volume);
  $("volume-value").textContent = v.volume + "%";
  audio.setVolume(v.volume / 100);
  $("restored-volume-note").hidden = !v.needsConfirmation;
  $("confirm-restored-volume").hidden = !v.needsConfirmation;
  $("restored-volume-note").textContent = v.needsConfirmation ? `\u4E0A\u6B21\u9009\u62E9${v.savedVolume}%\uFF0C\u672C\u6B21\u5148\u4EE5${v.volume}%\u6062\u590D\u3002\u662F\u5426\u63D0\u9AD8\u7531\u4F60\u51B3\u5B9A\uFF1B\u767E\u5206\u6BD4\u4E0D\u4EE3\u8868\u58F0\u538B\u5B89\u5168\u3002` : "";
}
$("confirm-restored-volume").onclick = () => {
  $("volume").value = String(savedVolumePreference);
  $("volume-value").textContent = savedVolumePreference + "%";
  audio.setVolume(savedVolumePreference / 100);
  $("confirm-restored-volume").hidden = true;
  $("restored-volume-note").textContent = "\u5DF2\u6309\u672C\u6B21\u70B9\u51FB\u91C7\u7528\u4E0A\u6B21\u97F3\u91CF\uFF1B\u4ECD\u9700\u624B\u52A8\u64AD\u653E\u3002";
};
function validateDuration(show = false) {
  let valid = true;
  try {
    minutesValue($("duration").value);
  } catch {
    valid = false;
  }
  const error = $("duration-error");
  $("duration").setAttribute("aria-invalid", String(!valid));
  if (valid) {
    error.hidden = true;
    error.textContent = "";
  } else if (show) {
    error.hidden = false;
    const text = "\u8BF7\u8F93\u51651\u81F3180\u4E4B\u95F4\u7684\u6574\u6570\u5206\u949F\u3002";
    if (error.textContent !== text) error.textContent = text;
  }
  return valid;
}
function config() {
  for (const b of document.querySelectorAll("[data-minutes]")) b.setAttribute("aria-pressed", String(Number(b.dataset.minutes) === Number($("duration").value)));
  $("arrangement-status").textContent = "";
  timer.configure({ minutes: $("duration").value, preparationSeconds: $("preparation").value, intervalMinutes: $("interval").value });
  const cues = cueControls(), plan = intervalPlan(Number($("duration").value), Number($("interval").value), Number($("preparation").value));
  updateCueArts();
  $("cue-plan-timeline").textContent = cueTimeline({ minutes: Number($("duration").value), preparationSeconds: Number($("preparation").value), intervalMinutes: Number($("interval").value), count: plan.count, startName: cueNames[cues.startCue], intervalName: cueNames[cues.intervalCue], endName: cueNames[cues.endCue], intervalSilent: cues.intervalCue === "silent" });
  $("config-summary").textContent = `${$("duration").value}\u5206\u949F \xB7 \u51C6\u5907${$("preparation").value}\u79D2 \xB7 \u7ED3\u675F${cueNames[cues.endCue]}`;
  $("focus-plan").textContent = `\u9759\u5750${$("duration").value}\u5206\u949F \xB7 \u51C6\u5907${$("preparation").value}\u79D2 \xB7 ${plan.count ? cues.intervalCue === "silent" ? "\u95F4\u9694\u8282\u70B9" + plan.count + "\u4E2A\uFF08\u65E0\u58F0\uFF09" : "\u95F4\u9694\u63D0\u793A" + plan.count + "\u6B21" : "\u65E0\u95F4\u9694\u63D0\u793A"}`;
  $("start-plan-description").textContent = Number($("preparation").value) ? "\u51C6\u5907" + $("preparation").value + "\u79D2\u540E\u4E00\u6B21" : "\u6B63\u5F0F\u5F00\u59CB\u65F6\u4E00\u6B21";
  $("interval-plan-description").textContent = plan.count ? `\u672C\u6B21${plan.count}\u4E2A\u95F4\u9694\u8282\u70B9${cues.intervalCue === "silent" ? "\uFF0C\u5DF2\u9009\u62E9\u65E0\u58F0" : ""}\uFF1B\u4E0D\u542B\u7ED3\u675F\u70B9\u3002` : "\u672C\u6B21\u65E0\u95F4\u9694\u63D0\u793A\uFF1B\u7ED3\u675F\u70B9\u4EC5\u6309\u7ED3\u675F\u8BBE\u7F6E\u5904\u7406\u3002";
  $("end-plan-description").textContent = "\u9759\u5750" + $("duration").value + "\u5206\u949F\u81EA\u7136\u5B8C\u6210\u65F6\u4E00\u6B21\uFF1B\u63D0\u524D\u7ED3\u675F\u4E0D\u54CD\u3002";
}
function auditionIsPlaying() {
  const a = audio.status();
  return playingSound && SOUND_BY_ID[playingSound]?.continuous ? a.backgroundPlaying === true && a.backgroundKind === playingSound : !!playingSound && a.cuePlaying === true && a.activeCueId === auditionCueId && a.cueKind === playingSound;
}
function updateSoundCards() {
  const selected = $("sound").value;
  for (const b of document.querySelectorAll("[data-sound-choice]")) b.setAttribute("aria-pressed", String(b.dataset.soundChoice === selected));
  for (const card of document.querySelectorAll("[data-sound-card]")) {
    card.dataset.selected = String(card.dataset.soundCard === selected);
    card.dataset.playing = String(card.dataset.soundCard === playingSound && auditionIsPlaying());
  }
  for (const b of document.querySelectorAll("[data-preview-sound]")) {
    const k = b.dataset.previewSound;
    b.textContent = k === "silent" ? "\u9009\u62E9\u5B89\u9759" : playingSound === k && auditionIsPlaying() ? "\u505C\u6B62" + soundNames[k] : "\u8BD5\u542C" + soundNames[k];
  }
  for (const k of ACTIVE_SOUND_IDS) $("sound-card-state-" + k).textContent = playingSound === k && auditionIsPlaying() ? audio.status().muted ? "\u64AD\u653E\u4E2D \xB7 \u5DF2\u9759\u97F3" : Number($("volume").value) === 0 ? "\u64AD\u653E\u8FDB\u5EA6\u4E2D \xB7 \u97F3\u91CF\u4E3A0" : "\u6B63\u5728\u8BD5\u542C" : k === selected ? "\u5DF2\u9009\u62E9" : "";
}
function openSettings(opener, showPlan = false) {
  settingsOpener = opener;
  arrangementTabs?.select(showPlan ? "duration" : arrangementTabs.current || "duration");
  $("timer-settings").open = arrangementTabs ? true : showPlan || sectionPreferences.timerSettings;
  const d = $("timer-dialog");
  if (typeof d.showModal === "function") d.showModal();
  else {
    d.setAttribute("open", "");
    d.setAttribute("role", "dialog");
    d.setAttribute("aria-modal", "false");
  }
  $("close-settings").focus?.();
}
function closeSettings() {
  previewGeneration++;
  if (previewingCue) stopSound();
  const d = $("timer-dialog");
  if (typeof d.close === "function") d.close();
  else d.removeAttribute("open");
  settingsOpener?.focus?.();
}
$("open-settings").onclick = () => openSettings($("open-settings"));
$("sound-open-settings").onclick = () => openSettings($("sound-open-settings"));
$("close-settings").onclick = closeSettings;
$("done-arrangement").onclick = () => {
  closeSettings();
  view("timer", true);
  $("open-settings").focus?.();
};
$("arrange-again").onclick = () => openSettings($("arrange-again"), true);
$("timer-dialog").addEventListener?.("cancel", () => {
  previewGeneration++;
  if (previewingCue) stopSound();
});
$("timer-dialog").addEventListener?.("close", () => {
  previewGeneration++;
  if (previewingCue) stopSound();
  settingsOpener?.focus?.();
});
$("native-fullscreen").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    else throw Error("UNSUPPORTED");
  } catch {
    say("\u5F53\u524D\u6D4F\u89C8\u5668\u672A\u542F\u7528\u539F\u751F\u5168\u5C4F\uFF1B\u4E13\u6CE8\u753B\u5E03\u4ECD\u53EF\u6B63\u5E38\u4F7F\u7528\u3002");
  }
};
document.addEventListener("fullscreenchange", () => {
  $("native-fullscreen").textContent = document.fullscreenElement ? "\u9000\u51FA\u5168\u5C4F" : "\u5168\u5C4F\u663E\u793A";
});
function stopSound() {
  previewGeneration++;
  if (previewingCue) $("cue-preview-status").textContent = "\u9884\u542C\u5DF2\u505C\u6B62\u3002";
  previewingCue = null;
  previewCueId = null;
  audio.stop();
  playingSound = null;
  auditionCueId = null;
  soundWasPlaying = false;
  $("sound-state").textContent = "\u58F0\u97F3\u5DF2\u505C\u6B62";
  $("play-sound").textContent = "\u64AD\u653E\u58F0\u97F3";
  $("sound-quick").hidden = true;
  $("focus-audition").hidden = true;
  writeText("focus-audition-name", "");
  updateSoundCards();
}
async function checkpoint(force = false) {
  if (!activeSession || savingRecord || !store.read().activeOwned) return;
  const s = timer.snapshot();
  if (!["running", "paused"].includes(s.state)) return;
  const elapsed = Math.min(activeSession.plannedSeconds - 1, Math.floor(s.meditationElapsedMs / 1e3)), bucket = Math.floor(elapsed / 15);
  if (!force && bucket === lastCheckpoint) return;
  lastCheckpoint = bucket;
  const record = { ...activeSession, elapsedSeconds: elapsed, preparationRemainingMs: Math.max(0, Math.floor(s.preparationRemainingMs)), cuePlan: { ...cuePlan }, state: s.state, updatedAt: Math.max(activeSession.startedAt, Date.now()) };
  activeSession = record;
  try {
    await store.setActiveSession(record);
    storageFeedback();
  } catch {
    lastCheckpoint = -1;
    say("\u672C\u6B21\u8FDB\u5EA6\u5C1A\u672A\u4FDD\u5B58\uFF1B\u8BF7\u5148\u4FDD\u7559\u672C\u9875\uFF0C\u7ED3\u675F\u540E\u68C0\u67E5\u8BB0\u5F55\u3002", "data-status");
  }
}
var dashboardMinute = null;
var historyCalendar = null;
function historyCalendarKey() {
  const now = new Date(Date.now());
  return now.toDateString() + " " + Intl.DateTimeFormat().resolvedOptions().timeZone;
}
function refreshHistoryClock() {
  if (viewName !== "history" || dashboardMinute === Math.floor(Date.now() / 6e4)) return;
  if (historyCalendar !== historyCalendarKey()) renderHistory();
  else renderDashboard();
}
function renderDashboard(d = store.read()) {
  dashboardMinute = Math.floor(Date.now() / 6e4);
  const panel = $("practice-dashboard");
  if (!panel) return;
  if (d.protectedData || d.conflict) {
    panel.innerHTML = '<h3 id="dashboard-heading">\u5148\u786E\u8BA4\u672C\u673A\u8BB0\u5F55</h3><p>\u672C\u673A\u6570\u636E\u9700\u8981\u786E\u8BA4\uFF0C\u6682\u4E0D\u8BA1\u7B97\u5B9E\u4FEE\u7EDF\u8BA1\u3002</p>';
    $("dashboard-start").disabled = true;
    $("dashboard-short").disabled = true;
    return;
  }
  const model = practiceDashboard(d.history), oldDetails = panel.querySelector?.(".dashboard-data"), expanded = oldDetails?.open, hadFocus = oldDetails?.querySelector?.("summary") === document.activeElement && !!document.activeElement;
  panel.innerHTML = dashboardHtml(model);
  const newDetails = panel.querySelector?.(".dashboard-data");
  if (newDetails) {
    newDetails.open = !!expanded;
    if (hadFocus) newDetails.querySelector?.("summary")?.focus?.({ preventScroll: true });
  }
  $("dashboard-start").disabled = false;
  $("dashboard-short").disabled = false;
  writeText("dashboard-recording-note", (d.recordHistory ? "\u56FE\u8868\u4EC5\u5728\u672C\u673A\u8BA1\u7B97\uFF0C\u4E0D\u4E0A\u4F20\u7EC3\u4E60\u8BB0\u5F55\u3002" : "\u7EC3\u4E60\u8BB0\u5F55\u5DF2\u5173\u95ED\uFF1A\u53EF\u4EE5\u7EE7\u7EED\u9759\u5750\uFF0C\u65B0\u7EC3\u4E60\u4E0D\u4F1A\u52A0\u5165\u56FE\u8868\u3002") + (d.recordHistory && d.activeSession ? " \u5F53\u524D\u7EC3\u4E60\u7ED3\u675F\u540E\u624D\u52A0\u5165\u7EDF\u8BA1\u3002" : "") + (d.unsavedCount ? " \u542B\u5C1A\u672A\u4FDD\u5B58\u7684\u672C\u9875\u8BB0\u5F55\uFF0C\u8BF7\u5148\u5904\u7406\u4FDD\u5B58\u63D0\u793A\u3002" : ""));
}
function renderHistory() {
  historyCalendar = historyCalendarKey();
  const d = storageFeedback(), list = $("history-list");
  renderDashboard(d);
  if (typeof list.replaceChildren !== "function") return;
  list.replaceChildren();
  $("history-empty").hidden = d.history.length > 0;
  $("history-cap").hidden = !d.truncated;
  const total = d.history.reduce((n, r) => n + r.elapsedSeconds, 0);
  $("history-summary").textContent = d.history.length ? `${d.history.length}\u6B21\u8BB0\u5F55 \xB7 \u7D2F\u8BA1\u5B9E\u9645\u9759\u5750${secondsLabel(total)}\u3002\u6BCF\u4E00\u6B21\u90FD\u53EF\u4EE5\u6709\u4E0D\u540C\u7684\u957F\u5EA6\u3002` : "\u5F00\u59CB\u540E\u4F1A\u8BB0\u5F55\u5B9E\u9645\u9759\u5750\u65F6\u957F\uFF0C\u4E0D\u5305\u542B\u51C6\u5907\u3001\u6682\u505C\u6216\u9875\u9762\u5173\u95ED\u540E\u7684\u65F6\u95F4\u3002";
  const make = (tag, text, cls) => {
    const e = document.createElement(tag);
    if (text !== void 0) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  };
  const filters = historyFilters(), scopeRows = importedScope ? d.history.filter((r) => importedScope.has(r.id)) : d.history, result = browseHistory(scopeRows, { ...filters, page: historyPage });
  lastHistoryBrowse = result;
  historyPage = result.page;
  const stats = result.stats;
  writeText("history-range-stats", `\u7B5B\u9009\u8303\u56F4${stats.count}\u6761 \xB7 \u5B9E\u9645\u5408\u8BA1${secondsLabel(stats.elapsedSeconds)} \xB7 \u5B8C\u6210${stats.completedCount}\u3001\u63D0\u524D\u7ED3\u675F${stats.endedCount}\u3001\u4E2D\u65AD${stats.interruptedCount}\u3002\u7EDF\u8BA1\u8986\u76D6\u5168\u90E8\u7B5B\u9009\u7ED3\u679C\uFF0C\u4E0D\u53EA\u5F53\u524D\u9875\u3002`);
  $("history-filter-empty").hidden = !(d.history.length > 0 && result.total === 0);
  $("history-import-scope").hidden = !importedScope;
  $("history-filter-label").textContent = (Object.entries(filters).some(([k, v]) => k !== "sort" && v !== "all") ? "\u5DF2\u7B5B\u9009" : importedScope ? "\u672C\u6B21\u6062\u590D" : "\u5168\u90E8\u8BB0\u5F55") + " \xB7 " + result.total + "\u6761 \xB7 " + { newest: "\u7531\u8FD1\u5230\u8FDC", oldest: "\u7531\u8FDC\u5230\u8FD1", longest: "\u65F6\u957F\u7531\u957F\u5230\u77ED" }[filters.sort];
  $("history-page-position").textContent = `\u7B2C${result.page}/${result.pageCount}\u9875 \xB7 \u7B2C${result.from}\u2013${result.to}\u6761\uFF0C\u5171${result.total}\u6761`;
  $("history-prev").disabled = result.page <= 1;
  $("history-next").disabled = result.page >= result.pageCount;
  $("history-page-input").value = String(result.page);
  $("history-page-input").max = String(result.pageCount);
  $("history-page-input").setAttribute("aria-invalid", "false");
  $("history-page-error").hidden = true;
  $("history-expand-page").disabled = !result.total;
  $("history-collapse-page").disabled = !result.total;
  const ordered = result.rowsPage, groups = filters.sort === "longest" ? [{ key: "sorted-duration", label: "\u6309\u5B9E\u9645\u9759\u5750\u65F6\u957F\u6392\u5217", rows: ordered, elapsedSeconds: ordered.reduce((n, r) => n + r.elapsedSeconds, 0) }] : groupHistoryByDay(ordered, { preserveOrder: true });
  $("history-timezone").textContent = "\u672C\u673A\u65F6\u533A\uFF1A" + new Intl.DateTimeFormat().resolvedOptions().timeZone + (filters.sort === "longest" ? " \xB7 \u5F53\u524D\u6309\u5B9E\u9645\u65F6\u957F\u6392\u5E8F\uFF1B\u65E5\u671F\u89C1\u6BCF\u6761\u8BB0\u5F55\u3002" : " \xB7 \u6309\u5F00\u59CB\u65E5\u671F\u5206\u7EC4\u3002");
  let ordinal = result.from - 1;
  for (const group of groups) {
    const section = make("section", void 0, "history-day"), heading = make("h3", group.label);
    heading.id = "history-day-" + group.key;
    section.setAttribute("aria-labelledby", heading.id);
    const rows = make("ol", void 0, "history-rows");
    section.append(heading, make("p", "\u672C\u9875" + group.rows.length + "\u6B21 \xB7 \u5B9E\u9645\u9759\u5750" + secondsLabel(group.elapsedSeconds), "small muted"), rows);
    for (const row of group.rows) {
      const index = ordinal++, li = make("li", void 0, "history-row");
      li.id = "history-row-" + row.id;
      const details = make("details"), summary = make("summary"), heading2 = make("span", outcomeNames[row.outcome] + " \xB7 \u7B2C" + (index + 1) + "\u6761"), time = make("time", dateLabel(row.startedAt));
      time.dateTime = new Date(row.startedAt).toISOString();
      heading2.append(make("br"), time);
      summary.append(heading2, make("span", secondsLabel(row.elapsedSeconds), "history-metric"));
      const detail = make("div", void 0, "history-detail");
      detail.append(make("p", `\u8BA1\u5212${secondsLabel(row.plannedSeconds)} \xB7 \u5B9E\u9645${secondsLabel(row.elapsedSeconds)} \xB7 ${soundNames[row.sound]} \xB7 \u6700\u540E\u64AD\u653E\u7684\u80CC\u666F\uFF1A${backgroundRecordName(row)}\uFF08\u64AD\u653E\u5668\u72B6\u6001\uFF0C\u4E0D\u4EE3\u8868\u5B8C\u6574\u542C\u5B8C\u6216\u5B9E\u9645\u542C\u89C1\uFF09`), make("p", `${dateLabel(row.startedAt)}\u5F00\u59CB\uFF0C${dateLabel(row.endedAt)}\u7ED3\u675F\u3002`));
      const selection = make("label", void 0, "check"), checkbox = make("input");
      checkbox.type = "checkbox";
      checkbox.checked = selectedHistory.has(row.id);
      checkbox.setAttribute("aria-label", "\u9009\u62E9\u5BFC\u51FA\u7B2C" + (index + 1) + "\u6761 \xB7 " + dateLabel(row.startedAt));
      checkbox.onchange = () => {
        if (checkbox.checked) selectedHistory.set(row.id, row);
        else selectedHistory.delete(row.id);
        updateSelectionButton();
      };
      selection.append(checkbox, "\u9009\u62E9\u5BFC\u51FA");
      detail.append(selection);
      const remove = make("button", "\u5220\u9664\u8FD9\u6761\u8BB0\u5F55");
      remove.type = "button";
      remove.setAttribute("aria-label", "\u5220\u9664\u7B2C" + (index + 1) + "\u6761 \xB7 " + dateLabel(row.startedAt) + " \xB7 " + outcomeNames[row.outcome] + " \xB7 " + secondsLabel(row.elapsedSeconds));
      remove.onclick = async () => {
        const position = ordered.findIndex((r) => r.id === row.id), next = ordered[position + 1]?.id || ordered[position - 1]?.id;
        await store.deleteSession(row.id);
        renderHistory();
        const target = next ? document.getElementById("history-row-" + next)?.querySelector?.("summary") : $("history-page-position");
        (target || $("history-page-position")).focus?.();
        say(store.read().warning || "\u8FD9\u6761\u8BB0\u5F55\u5DF2\u4ECE\u672C\u673A\u5220\u9664\u3002", "history-status");
      };
      const reuse = make("button", "\u518D\u7528\u8FD9\u6BB5\u65F6\u957F");
      reuse.type = "button";
      reuse.setAttribute("aria-label", "\u518D\u7528\u7B2C" + (index + 1) + "\u6761\u7684\u8BA1\u5212\u65F6\u957F \xB7 " + secondsLabel(row.plannedSeconds));
      reuse.disabled = reusableMinutes(row) === null;
      reuse.onclick = () => reuseDuration(row);
      detail.append(make("p", "\u4EC5\u91C7\u7528\u8BA1\u5212\u65F6\u957F\uFF1B\u51C6\u5907\u3001\u58F0\u97F3\u548C\u4E09\u4E2A\u63D0\u793A\u6CBF\u7528\u5F53\u524D\u5B89\u6392\uFF0C\u4E0D\u81EA\u52A8\u5F00\u59CB\u3002"), reuse, remove);
      details.append(summary, detail);
      li.append(details);
      rows.append(li);
    }
    list.append(section);
  }
}
function historyFilters() {
  return Object.fromEntries(["period", "outcome", "duration", "sound", "sort"].map((key) => [key, $("history-" + key).value || (key === "sort" ? "newest" : "all")]));
}
async function persistBrowsePreferences() {
  try {
    await store.setPreferences({ historyBrowse: { ...historyFilters(), page: historyPage } });
    storageFeedback();
  } catch {
    say("\u6D4F\u89C8\u9009\u62E9\u672A\u4FDD\u5B58\uFF0C\u5F53\u524D\u8BB0\u5F55\u4ECD\u4FDD\u7559\u3002", "history-status");
  }
}
function setupSectionMemory() {
  for (const [key, id] of Object.entries(sectionIds)) {
    const details = $(id), summary = details.querySelector?.("summary");
    summary?.addEventListener?.("click", () => {
      setTimeout(async () => {
        sectionPreferences[key] = details.open === true;
        try {
          await store.setPreferences({ sections: { ...sectionPreferences } });
          storageFeedback();
        } catch {
          say("\u533A\u5757\u9009\u62E9\u672A\u4FDD\u5B58\u3002", "data-status");
        }
      }, 0);
    });
  }
}
async function clearHistoryFilters() {
  importedScope = null;
  for (const key of ["period", "outcome", "duration", "sound", "sort"]) $("history-" + key).value = key === "sort" ? "newest" : "all";
  historyPage = 1;
  $("history-page-error").hidden = true;
  renderHistory();
  say("\u5DF2\u6062\u590D\u5168\u90E8\u8BB0\u5F55\u53CA\u9ED8\u8BA4\u6392\u5E8F\u3002", "history-status");
  await persistBrowsePreferences();
}
for (const key of ["period", "outcome", "duration", "sound", "sort"]) $("history-" + key).onchange = async () => {
  historyPage = 1;
  $("history-page-error").hidden = true;
  renderHistory();
  await persistBrowsePreferences();
};
$("history-reset-filters").onclick = clearHistoryFilters;
$("history-empty-reset").onclick = clearHistoryFilters;
async function historyMove(page) {
  historyPage = page;
  renderHistory();
  $("history-page-position").focus?.({ preventScroll: true });
  $("history-page-position").scrollIntoView?.({ block: "center" });
  await persistBrowsePreferences();
}
$("history-prev").onclick = () => historyMove(Math.max(1, historyPage - 1));
$("history-next").onclick = () => historyMove(Math.min(lastHistoryBrowse?.pageCount || 1, historyPage + 1));
$("history-go-page").onclick = () => {
  const page = Number($("history-page-input").value), valid = Number.isInteger(page) && page >= 1 && page <= (lastHistoryBrowse?.pageCount || 1);
  $("history-page-input").setAttribute("aria-invalid", String(!valid));
  $("history-page-error").hidden = valid;
  if (!valid) {
    $("history-page-error").textContent = "\u8BF7\u8F93\u51651\u81F3" + (lastHistoryBrowse?.pageCount || 1) + "\u4E4B\u95F4\u7684\u6574\u6570\u9875\u7801\u3002";
    return;
  }
  historyMove(page);
};
for (const [id, open] of [["history-expand-page", true], ["history-collapse-page", false]]) $(id).onclick = () => {
  const nodes = document.querySelectorAll("#history-list .history-row details");
  for (const node of nodes) node.open = open;
  say((open ? "\u5DF2\u5C55\u5F00" : "\u5DF2\u6536\u8D77") + "\u5F53\u524D\u9875" + nodes.length + "\u6761\u8BE6\u60C5\uFF1B\u5176\u4ED6\u9875\u4FDD\u6301\u4E0D\u53D8\u3002", "history-status");
};
async function finishRecord(outcome, snapshot) {
  if (!activeSession || savingRecord) return;
  sampleAccountSitting(snapshot, true);
  savingRecord = true;
  const current = activeSession, record = { id: current.id, startedAt: current.startedAt, endedAt: Math.max(current.startedAt, Date.now()), plannedSeconds: current.plannedSeconds, elapsedSeconds: Math.min(current.plannedSeconds, Math.floor(snapshot.meditationElapsedMs / 1e3)), outcome, practiceId: current.practiceId, sound: current.sound, ...Object.hasOwn(current, "backgroundId") ? { backgroundId: current.backgroundId } : {} };
  if (outcome === "completed") record.elapsedSeconds = record.plannedSeconds;
  let writeFailed = false;
  try {
    await store.addSession(record);
  } catch {
    writeFailed = true;
  } finally {
    activeSession = null;
    lastCheckpoint = -1;
    store.releaseActive();
    savingRecord = false;
  }
  $("session-summary").hidden = false;
  $("summary-title").textContent = outcome === "completed" ? "\u8FD9\u4E00\u6BB5\u7EC3\u4E60\u5DF2\u5B8C\u6210\u3002" : outcome === "ended" ? "\u8FD9\u6B21\u5148\u5230\u8FD9\u91CC\u3002" : "\u8FD9\u6BB5\u7EC3\u4E60\u5DF2\u8BB0\u4E3A\u4E2D\u65AD\u3002";
  $("summary-detail").textContent = `\u5B9E\u9645\u9759\u5750${secondsLabel(record.elapsedSeconds)}\uFF0C\u8BA1\u5212${secondsLabel(record.plannedSeconds)}\u3002\u51C6\u5907\u4E0E\u6682\u505C\u65F6\u95F4\u4E0D\u8BA1\u5165\u3002`;
  const d = store.read();
  const saved = d.history.find((row) => row.id === record.id);
  const matched = saved && Object.entries(record).every(([key, value]) => saved[key] === value);
  let message = d.warning;
  if (!message) {
    if (!d.recordHistory) message = "\u672C\u6B21\u672A\u4FDD\u5B58\u5386\u53F2\uFF1B\u4F60\u5DF2\u5173\u95ED\u8BB0\u5F55\u3002";
    else if (writeFailed || !matched) message = "\u672A\u80FD\u6838\u5B9E\u672C\u6B21\u8BB0\u5F55\u5DF2\u4FDD\u5B58\u3002\u8BF7\u6838\u5BF9\u672C\u673A\u5386\u53F2\u3002";
    else message = d.available ? "\u5DF2\u4FDD\u5B58\u5230\u5F53\u524D\u6D4F\u89C8\u5668\u7684\u6700\u8FD1\u7EC3\u4E60\u3002" : "\u672C\u6B21\u4EC5\u4FDD\u7559\u5728\u5F53\u524D\u9875\u9762\uFF0C\u5C1A\u672A\u6301\u4E45\u4FDD\u5B58\u3002";
  }
  $("summary-saved").textContent = message;
  renderHistory();
  $("start").disabled = !validateDuration();
}
function sampleAccountSitting(snapshot, ending = false) {
  if (activeSession?.practiceId === "quiet-sitting") window.dgPracticeSittingSample?.(!ending && !savingRecord && snapshot.state === "running" && snapshot.phase === "meditation", snapshot.meditationElapsedMs);
}
function render() {
  refreshHistoryClock();
  renderAudioHealth();
  renderBackground();
  if (starting) return;
  if (previewingCue && (audio.status().cuePlaying === false || audio.status().activeCueId !== previewCueId)) {
    say("\u9884\u542C\u5DF2\u7ED3\u675F\u3002", "cue-preview-status");
    previewingCue = null;
  }
  const playing = auditionIsPlaying();
  document.body.dataset.soundPlaying = String(playing);
  if (playing) writeText("sound-state", soundNames[playingSound] + " \xB7 " + (audio.status().muted ? "\u5DF2\u9759\u97F3" : Number($("volume").value) === 0 ? "\u64AD\u653E\u8FDB\u5EA6\u4E2D \xB7 \u97F3\u91CF\u4E3A0" : "\u6B63\u5728\u8BD5\u542C"));
  if (soundWasPlaying && !playing) {
    $("sound-state").textContent = "\u58F0\u97F3\u5DF2\u7ED3\u675F";
    $("play-sound").textContent = "\u64AD\u653E\u58F0\u97F3";
    playingSound = null;
  }
  soundWasPlaying = playing;
  $("sound-quick").hidden = !playing;
  $("sound-quick-label").textContent = playing ? `${soundNames[playingSound]} \xB7 ${audio.status().muted ? "\u5DF2\u9759\u97F3" : Number($("volume").value) === 0 ? "\u64AD\u653E\u8FDB\u5EA6\u4E2D \xB7 \u97F3\u91CF\u4E3A0" : "\u6B63\u5728\u64AD\u653E"}` : "";
  const s = timer.snapshot();
  sampleAccountSitting(s);
  const frozen = activeSession;
  const live = cueControls();
  writeText("focus-cue-description", `\u5F00\u59CB\uFF1A${cueNames[(frozen?.cuePlan || live).startCue]}\uFF1B\u95F4\u9694\uFF1A${(frozen?.intervalMinutes ?? Number($("interval").value)) === 0 ? "\u672C\u6B21\u65E0\u95F4\u9694\u63D0\u793A\uFF08\u4FDD\u7559\u6240\u9009" + cueNames[(frozen?.cuePlan || live).intervalCue] + "\uFF09" : cueNames[(frozen?.cuePlan || live).intervalCue]}\uFF1B\u7ED3\u675F\uFF1A${cueNames[(frozen?.cuePlan || live).endCue]}\u3002\u51C6\u5907${frozen?.preparationSeconds ?? Number($("preparation").value)}\u79D2\uFF1B\u95F4\u9694${frozen?.intervalMinutes ?? Number($("interval").value)}\u5206\u949F\u3002${frozen ? "\u672C\u6B21\u5DF2\u51BB\u7ED3\u5B89\u6392" : "\u5C1A\u672A\u5F00\u59CB\uFF0C\u53EF\u5728\u5B89\u6392\u4E2D\u8C03\u6574"}\u3002`);
  $("focus-audition").hidden = !playing;
  writeText("focus-audition-name", playing ? `${soundNames[playingSound]} \xB7 ${audio.status().muted ? "\u5DF2\u9759\u97F3" : Number($("volume").value) === 0 ? "\u97F3\u91CF\u4E3A0" : "\u64AD\u653E\u4E2D"}` : "");
  const seconds2 = Math.ceil(s.phaseRemainingMs / 1e3), display = String(Math.floor(seconds2 / 60)).padStart(2, "0") + ":" + String(seconds2 % 60).padStart(2, "0");
  if ($("clock").textContent !== display) $("clock").textContent = display;
  $("clock").dataset.long = String(display.length > 5);
  writeText("phase", s.state === "idle" ? "\u51C6\u5907\u597D\uFF0C\u518D\u5F00\u59CB" : s.state === "paused" ? s.phase === "preparation" ? "\u51C6\u5907\u5DF2\u6682\u505C" : "\u9759\u5750\u5DF2\u6682\u505C" : s.phase === "preparation" ? "\u51C6\u5907\u5165\u5750" : s.state === "finished" ? "\u672C\u6B21\u7EC3\u4E60\u5DF2\u7ED3\u675F" : "\u5B89\u4F4F\u5F53\u4E0B");
  const progress = sittingProgress(s);
  $("timer-progress").value = progress;
  const progressDescription = `\u5DF2\u8BA1\u65F6${secondsLabel(Math.floor(s.meditationElapsedMs / 1e3))}\uFF0C\u8BA1\u5212${secondsLabel(s.durationMs / 1e3)}\uFF0C${Math.floor(progress * 100)}%\u3002\u51C6\u5907\u53CA\u6682\u505C\u4E0D\u8BA1\u5165\u3002`;
  if ($("timer-progress").getAttribute("aria-valuetext") !== progressDescription) $("timer-progress").setAttribute("aria-valuetext", progressDescription);
  $("timer-sector-fill").setAttribute("d", sectorPath(progress));
  $("timer-ring").setAttribute("stroke-dasharray", `${(progress * 100).toFixed(3)} 100`);
  $("focus-elapsed").textContent = s.state === "idle" ? window.dgPracticeSittingSample ? "\u5DF2\u5F00\u542F\u8D26\u6237\u9759\u5750\u7EDF\u8BA1" : "\u672C\u673A\u8BB0\u5F55 \xB7 \u4E0D\u4E0A\u4F20" : s.phase === "preparation" ? "\u51C6\u5907\u65F6\u95F4\u4E0D\u8BA1\u5165\u9759\u5750" : `\u5DF2\u9759\u5750${secondsLabel(Math.floor(s.meditationElapsedMs / 1e3))}`;
  $("start").hidden = !["idle", "finished"].includes(s.state);
  $("start").disabled = starting || savingRecord || !validateDuration();
  $("pause").hidden = s.state !== "running";
  $("resume").hidden = s.state !== "paused";
  $("end").hidden = !["running", "paused"].includes(s.state);
  document.body.dataset.sessionState = s.state;
  $("start").textContent = Number($("preparation").value) > 0 ? "\u5F00\u59CB\u51C6\u5907" : "\u5F00\u59CB\u9759\u5750";
  $("active-plan-help").hidden = !["running", "paused"].includes(s.state);
  $("initial-orientation").hidden = s.state !== "idle" || !!activeSession || !!pendingSession || !$("session-summary").hidden;
  writeText("sound-to-timer", activeSession ? "\u8FD4\u56DE\u6B63\u5728\u8FDB\u884C\u7684\u8BA1\u65F6 \u2192" : "\u8FD4\u56DE\u8BA1\u65F6\uFF0C\u4FDD\u7559\u58F0\u97F3\u9009\u62E9 \u2192");
  writeText("sound-selection-summary", "\u5DF2\u9009" + soundNames[$("sound").value] + " \xB7 " + (playing ? "\u5F53\u524D" + soundNames[playingSound] + (audio.status().muted ? "\u5DF2\u9759\u97F3" : Number($("volume").value) === 0 ? "\u97F3\u91CF\u4E3A0" : "\u64AD\u653E\u4E2D") : "\u672A\u64AD\u653E\u58F0\u666F"));
  for (const e of document.querySelectorAll("[data-timer-config]")) e.disabled = ["running", "paused"].includes(s.state);
  for (const b of document.querySelectorAll("[data-preview-cue]")) {
    b.disabled = ["running", "paused"].includes(s.state) || $(b.dataset.previewCue + "-cue").value === "silent";
    b.setAttribute("aria-disabled", String(b.disabled));
  }
  $("active-context").hidden = viewName === "timer" || !["running", "paused"].includes(s.state);
  $("context-label").textContent = `${s.state === "paused" ? "\u9759\u5750\u5DF2\u6682\u505C" : "\u9759\u5750\u8FDB\u884C\u4E2D"} \xB7 ${display}`;
  if (s.clockUncertain && !clockWarningShown) {
    clockWarningShown = true;
    cueReady = false;
    stopSound();
    cueSchedule.reset();
    cueSchedule.observe(s, { ...cuePlan, audible: false });
    say("\u8BBE\u5907\u65F6\u95F4\u53D1\u751F\u5F02\u5E38\u53D8\u5316\uFF1B\u5DF2\u6309\u6700\u540E\u786E\u8BA4\u8FDB\u5EA6\u6682\u505C\uFF0C\u4E0D\u786E\u5B9A\u671F\u95F4\u65F6\u95F4\u672A\u8BA1\u5165\uFF0C\u672A\u8865\u8BB0\u5B8C\u6210\u3002\u8BF7\u786E\u8BA4\u540E\u624B\u52A8\u7EE7\u7EED\u3002");
  }
  const signals = cueSchedule.observe(s, { ...cuePlan, audible: cueReady && !document.hidden && !s.clockUncertain });
  if (s.state === "finished" && previousState !== "finished") {
    backgroundGeneration++;
    background2.finishTimer({ fadeMs: 600 });
    stopSound();
    finishRecord("completed", s);
    say(cuePlan.endCue !== "silent" && !cueReady ? "\u8BA1\u65F6\u5B8C\u6210\uFF1B\u672C\u6B21\u63D0\u793A\u97F3\u672A\u51C6\u5907\uFF0C\u672A\u64AD\u653E\u3002" : "\u8BA1\u65F6\u5B8C\u6210\u3002\u53EF\u4EE5\u7559\u610F\u6B64\u523B\u7684\u611F\u53D7\u3002");
  }
  for (const event of signals.events) {
    audio.stopCues?.();
    if (playingSound && !SOUND_BY_ID[playingSound]?.continuous) {
      playingSound = null;
      auditionCueId = null;
      soundWasPlaying = false;
      $("sound-state").textContent = "\u949F\u97F3\u8BD5\u542C\u5DF2\u7531\u8BA1\u65F6\u63D0\u793A\u63A5\u66FF\u3002";
    }
    const ok = audio.cue(event.kind);
    if (!ok) say("\u8BA1\u65F6\u7EE7\u7EED\uFF1B\u6B64\u523B\u63D0\u793A\u97F3\u672A\u80FD\u64AD\u653E\u3002");
    else {
      const phase = { start: "\u6B63\u5F0F\u5F00\u59CB", interval: "\u95F4\u9694", end: "\u7EC3\u4E60\u7ED3\u675F" }[event.phase];
      $("cue-preview-status").dataset.phase = event.phase;
      $("cue-preview-status").dataset.cue = event.kind;
      cueEvents.push({ phase, kind: event.kind, at: (/* @__PURE__ */ new Date()).toLocaleTimeString("zh-CN") });
      cueEvents = cueEvents.slice(-12);
      const list = $("cue-event-list");
      if (typeof list.replaceChildren === "function") {
        list.replaceChildren();
        for (const e of cueEvents) {
          const li = document.createElement("li");
          li.textContent = e.at + " \xB7 " + e.phase + " \xB7 " + cueNames[e.kind];
          list.append(li);
        }
      }
      say(phase + "\u63D0\u793A \xB7 " + cueNames[event.kind] + (audio.status().muted ? " \xB7 \u5DF2\u9759\u97F3" : Number($("volume").value) === 0 ? " \xB7 \u97F3\u91CF\u4E3A0\uFF0C\u672A\u8F93\u51FA\u53EF\u542C\u63D0\u793A" : " \xB7 \u63D0\u793A\u5DF2\u53D1\u51FA"), "cue-preview-status");
    }
  }
  updateSoundCards();
  previousState = s.state;
  checkpoint();
}
$("start").onclick = async () => {
  pageNavigationGeneration++;
  if (starting || savingRecord) return;
  if (store.read().unsavedCount) {
    say("\u672C\u9875\u8FD8\u6709\u672A\u4FDD\u5B58\u8BB0\u5F55\uFF1B\u8BF7\u5148\u91CD\u8BD5\u3001\u5BFC\u51FA\u6216\u660E\u786E\u6E05\u9664\u5904\u7406\uFF0C\u672A\u5F00\u59CB\u65B0\u7EC3\u4E60\u3002");
    return;
  }
  if (!validateDuration(true)) {
    say("\u8BF7\u5148\u4FEE\u6B63\u672C\u6B21\u9759\u5750\u65F6\u957F\u3002");
    openSettings($("open-settings"), true);
    return;
  }
  if (pendingSession) {
    say("\u5148\u9009\u62E9\u7EE7\u7EED\u4E0A\u6B21\u7EC3\u4E60\uFF0C\u6216\u7ED3\u675F\u5E76\u8BB0\u5F55\u4E3A\u4E2D\u65AD\u3002");
    $("resume-session").hidden = false;
    return;
  }
  const unlockEngine = audio, unlock = Object.values(cueControls()).some((v) => v !== "silent") ? unlockEngine.prepare(Object.values(cueControls())).then(() => ({ ok: true }), (error) => ({ ok: false, error })) : Promise.resolve({ ok: false, skipped: true });
  const attempt = ++startGeneration, backgroundAttempt = primeBackgroundForTimer();
  starting = true;
  $("start").disabled = true;
  $("end").hidden = false;
  $("end").textContent = "\u53D6\u6D88\u5F00\u59CB";
  for (const e of document.querySelectorAll("[data-timer-config]")) e.disabled = true;
  try {
    if (!await store.acquireActive()) {
      say("\u53E6\u4E00\u9875\u9762\u6B63\u5728\u7EC3\u4E60\uFF1B\u672C\u9875\u6CA1\u6709\u63A5\u7BA1\u8BA1\u65F6\u3002");
      return;
    }
    if (attempt !== startGeneration) {
      store.releaseActive();
      return;
    }
    await store.refresh();
    if (attempt !== startGeneration) {
      store.releaseActive();
      return;
    }
    const pending = store.read().activeSession;
    if (pending) {
      pendingSession = pending;
      pendingUI();
      store.releaseActive();
      say("\u5DF2\u627E\u5230\u4E0A\u6B21\u8FDB\u5EA6\uFF0C\u8BF7\u660E\u786E\u9009\u62E9\u6062\u590D\u6216\u7ED3\u675F\u3002");
      return;
    }
    config();
    clockWarningShown = false;
    cuePlan = cueControls();
    cueReady = false;
    previewGeneration++;
    audio.stopCues?.();
    if (Object.values(cuePlan).some((v) => v !== "silent")) {
      const result = await unlock;
      if (attempt !== startGeneration || unlockEngine !== audio) {
        store.releaseActive();
        return;
      }
      cueReady = result.ok && audio.status().ready;
      if (cueReady) audioIssue = "";
      else audioIssue = result.error?.message || "\u63D0\u793A\u97F3\u5C1A\u672A\u542F\u7528\uFF0C\u8BF7\u70B9\u542F\u7528\u58F0\u97F3\u91CD\u8BD5\uFF1B\u9759\u9ED8\u8BA1\u65F6\u4ECD\u53EF\u4F7F\u7528\u3002";
    }
    if (attempt !== startGeneration) {
      store.releaseActive();
      return;
    }
    lastInterval = 0;
    cueEvents = [];
    if (typeof $("cue-event-list").replaceChildren === "function") $("cue-event-list").replaceChildren();
    cueSchedule.reset();
    $("zen-tools").open = false;
    $("timer-panel").scrollTo?.({ top: 0, behavior: "auto" });
    timer.start();
    activeSession = { id: "p_" + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + "_" + Math.random().toString(36).slice(2)), startedAt: Date.now(), plannedSeconds: Number($("duration").value) * 60, elapsedSeconds: 0, preparationSeconds: Number($("preparation").value), intervalMinutes: Number($("interval").value), practiceId: viewName === "sounds" ? "open-listening" : "quiet-sitting", sound: "silent", backgroundId: "none", cuePlan: { ...cuePlan }, legacyCuePlan: false, preparationRemainingMs: Number($("preparation").value) * 1e3, legacyPreparation: false, state: "running", updatedAt: Date.now() };
    activateTimerBackground(backgroundAttempt, attempt, activeSession.id);
    await checkpoint(true);
    $("timer-settings").open = false;
    $("session-summary").hidden = true;
    say(store.read().warning || "\u8BA1\u65F6\u5DF2\u5F00\u59CB\u3002\u540E\u53F0\u63D0\u793A\u97F3\u53EF\u80FD\u65E0\u6CD5\u64AD\u653E\uFF1B\u79BB\u5F00\u9875\u9762\u4F1A\u4FDD\u5B88\u6682\u505C\u3002");
  } catch (e) {
    if (!activeSession) store.releaseActive();
    if (attempt === startGeneration) say(e.message);
  } finally {
    if (backgroundAttempt && backgroundAttempt.generation === backgroundGeneration && (!activeSession || timer.snapshot().state !== "running")) stopBackground("start-not-running");
    if (attempt === startGeneration) {
      starting = false;
      $("start").disabled = false;
      $("end").textContent = "\u7ED3\u675F\u672C\u6B21";
      render();
    }
  }
};
$("pause").onclick = async () => {
  timer.pause();
  stopBackground("timer-paused");
  stopSound();
  await checkpoint(true);
  say("\u5DF2\u6682\u505C\u8BA1\u65F6\u4E0E\u58F0\u666F\u3002");
  render();
};
$("resume").onclick = async () => {
  pageNavigationGeneration++;
  if (!store.read().activeOwned) {
    say("\u6B64\u9875\u5DF2\u91CA\u653E\u7EC3\u4E60\u6240\u6709\u6743\uFF0C\u8BF7\u4F7F\u7528\u4E0A\u6B21\u8FDB\u5EA6\u5165\u53E3\u6062\u590D\u3002");
    return;
  }
  clockWarningShown = false;
  timer.resume();
  if (!cueReady && Object.values(cuePlan).some((v) => v !== "silent")) {
    const token = ++cuePrepareGeneration;
    audio.prepare(Object.values(cuePlan)).then(() => {
      if (token === cuePrepareGeneration && timer.snapshot().state === "running") cueReady = true;
    }).catch(() => say("\u8BA1\u65F6\u7EE7\u7EED\uFF0C\u63D0\u793A\u97F3\u6682\u4E0D\u53EF\u7528\u3002"));
  }
  await checkpoint(true);
  say("\u8BA1\u65F6\u5DF2\u7EE7\u7EED\uFF1B\u58F0\u666F\u9700\u624B\u52A8\u64AD\u653E\u3002");
  render();
};
async function endSession() {
  if (savingRecord) return;
  stopBackground("timer-ended");
  cuePrepareGeneration++;
  startGeneration++;
  starting = false;
  $("start").disabled = false;
  $("end").textContent = "\u7ED3\u675F\u672C\u6B21";
  const s = timer.snapshot();
  await finishRecord(s.state === "finished" ? "completed" : "ended", s);
  store.releaseActive();
  timer.finish();
  stopSound();
  cueReady = false;
  say("\u672C\u6B21\u8BA1\u65F6\u5DF2\u7ED3\u675F\u3002");
  $("timer-settings").open = true;
  render();
}
$("end").onclick = endSession;
$("context-end").onclick = endSession;
for (const b of document.querySelectorAll("[data-minutes]")) b.onclick = async () => {
  $("duration").value = b.dataset.minutes;
  for (const other of document.querySelectorAll("[data-minutes]")) other.setAttribute("aria-pressed", String(other === b));
  config();
  await persistPreferences({ minutes: Number($("duration").value) });
  render();
};
$("duration").oninput = async () => {
  if (!validateDuration(true)) {
    $("start").disabled = true;
    say("\u8BF7\u5728\u5B89\u6392\u4E2D\u8BBE\u7F6E1\u81F3180\u5206\u949F\u7684\u6574\u6570\u3002");
    return;
  }
  for (const b of document.querySelectorAll("[data-minutes]")) b.setAttribute("aria-pressed", String(Number(b.dataset.minutes) === Number($("duration").value)));
  try {
    config();
    await persistPreferences({ minutes: Number($("duration").value) });
    render();
  } catch {
  }
};
for (const id of ["preparation", "interval", "start-cue", "interval-cue", "end-cue", "bell-enabled"]) $(id).onchange = async () => {
  try {
    config();
    const keys2 = { preparation: "preparationSeconds", interval: "intervalMinutes", "start-cue": "startCue", "interval-cue": "intervalCue", "end-cue": "endCue", "bell-enabled": "bellEnabled" }, value = id === "bell-enabled" ? $("bell-enabled").checked : ["preparation", "interval"].includes(id) ? Number($(id).value) : $(id).value, patch = { [keys2[id]]: value };
    if (id.endsWith("-cue")) patch.bellEnabled = Object.values(cueControls()).some((v) => v !== "silent");
    await persistPreferences(patch);
    render();
  } catch (e) {
    say(e.message);
  }
};
$("play-sound").onclick = async () => {
  if ($("sound").value === "silent") {
    stopSound();
    say("\u5DF2\u9009\u62E9\u5B89\u9759\uFF0C\u4E0D\u64AD\u653E\u58F0\u97F3\u3002", "sound-status");
    return;
  }
  const engine = audio, attempt = audioGeneration, token = ++previewGeneration, kind = $("sound").value;
  try {
    const played = await engine.play(kind);
    if (played && attempt === audioGeneration && token === previewGeneration && engine === audio && kind === $("sound").value) {
      cueReady = Object.values(cuePlan).some((v) => v !== "silent") && engine.status().ready;
      audioIssue = "";
      soundWasPlaying = engine.status().playing === true;
      playingSound = $("sound").value;
      auditionCueId = !SOUND_BY_ID[playingSound]?.continuous ? engine.status().activeCueId : null;
      soundWasPlaying = auditionIsPlaying();
      if (activeSession) {
        activeSession.sound = kind;
        await checkpoint(true);
      }
      if (token !== previewGeneration || attempt !== audioGeneration || engine !== audio || kind !== $("sound").value) return;
      $("sound-state").textContent = $("sound").selectedOptions[0].textContent + (engine.status().muted ? " \xB7 \u5DF2\u9759\u97F3" : Number($("volume").value) === 0 ? " \xB7 \u64AD\u653E\u8FDB\u5EA6\u4E2D \xB7 \u97F3\u91CF\u4E3A0" : " \xB7 \u6B63\u5728\u8BD5\u542C");
      $("play-sound").textContent = "\u91CD\u65B0\u64AD\u653E";
      say("\u4ECE\u8212\u9002\u4F4E\u97F3\u91CF\u5F00\u59CB\uFF1B\u4E0D\u9002\u65F6\u8BF7\u7ACB\u5373\u505C\u6B62\u3002", "sound-status");
      render();
    } else if (!played && attempt === audioGeneration && token === previewGeneration && engine === audio && kind === $("sound").value) {
      audioIssue = "\u8FD9\u6B21\u58F0\u97F3\u672A\u542F\u52A8\uFF0C\u8BF7\u7A0D\u5019\u518D\u6B21\u70B9\u51FB\u8BD5\u542C\u3002";
      renderAudioHealth();
      say(audioIssue, "sound-status");
    }
  } catch (e) {
    if (attempt === audioGeneration && token === previewGeneration && engine === audio && kind === $("sound").value) {
      audioIssue = e.message || "\u6D4F\u89C8\u5668\u65E0\u6CD5\u64AD\u653E\u97F3\u9891\uFF0C\u8BF7\u70B9\u542F\u7528\u58F0\u97F3\u540E\u91CD\u8BD5\u3002";
      renderAudioHealth();
      say(audioIssue, "sound-status");
    }
  }
};
$("focus-stop-audition").onclick = stopSound;
$("stop-sound").onclick = stopSound;
$("quick-stop-sound").onclick = () => {
  stopSound();
  const target = $(readingTarget);
  target?.setAttribute("tabindex", "-1");
  target?.focus?.({ preventScroll: true });
};
$("volume").oninput = async () => {
  savedVolumePreference = Number($("volume").value);
  $("restored-volume-note").hidden = true;
  $("confirm-restored-volume").hidden = true;
  audio.setVolume(Number($("volume").value) / 100);
  $("volume-value").textContent = $("volume").value + "%";
  await persistPreferences({ volume: savedVolumePreference });
  render();
};
$("mute").onclick = async () => {
  const muted = !audio.status().muted;
  audio.setMuted(muted);
  background2.setMuted(muted);
  $("mute").setAttribute("aria-pressed", String(muted));
  $("mute").textContent = muted ? "\u53D6\u6D88\u9759\u97F3" : "\u9759\u97F3";
  $("focus-mute").setAttribute("aria-pressed", String(muted));
  $("focus-mute").textContent = muted ? "\u53D6\u6D88\u9759\u97F3" : "\u9759\u97F3";
  await persistPreferences({ muted });
  render();
};
$("focus-mute").onclick = () => $("mute").onclick();
$("sound").onchange = async () => {
  stopSound();
  await persistPreferences({ sound: $("sound").value });
  say("\u5DF2\u5207\u6362\u58F0\u97F3\u7C7B\u578B\uFF0C\u8BF7\u70B9\u51FB\u64AD\u653E\u3002", "sound-status");
};
for (const b of document.querySelectorAll("[data-sound-choice]")) b.onclick = async () => {
  stopSound();
  $("sound").value = b.dataset.soundChoice;
  await persistPreferences({ sound: b.dataset.soundChoice });
  updateSoundCards();
  say("\u5DF2\u9009\u62E9" + soundNames[$("sound").value] + "\uFF0C\u58F0\u97F3\u4E0D\u4F1A\u81EA\u52A8\u5F00\u59CB\u3002", "sound-status");
};
for (const b of document.querySelectorAll("[data-preview-sound]")) b.onclick = async () => {
  const kind = b.dataset.previewSound;
  if (playingSound === kind && auditionIsPlaying()) {
    stopSound();
    return;
  }
  stopSound();
  $("sound").value = kind;
  updateSoundCards();
  const playback = $("play-sound").onclick();
  await persistPreferences({ sound: kind });
  return playback;
};
for (const b of document.querySelectorAll("[data-preview-cue]")) b.onclick = async () => {
  if (starting || ["running", "paused"].includes(timer.snapshot().state)) return;
  const kind = $(b.dataset.previewCue + "-cue").value;
  if (kind === "silent") {
    say("\u6B64\u9879\u9009\u62E9\u65E0\u58F0\uFF0C\u65E0\u9700\u8BD5\u542C\u3002", "cue-preview-status");
    return;
  }
  stopSound();
  const token = previewGeneration, engine = audio;
  try {
    await engine.prepare([kind]);
    if (token !== previewGeneration || engine !== audio || starting || ["running", "paused"].includes(timer.snapshot().state)) return;
    const ok = engine.cue(kind);
    if (ok) {
      previewingCue = kind;
      previewCueId = engine.status().activeCueId;
    }
    say(ok ? engine.status().muted ? "\u6B64\u9879\u63D0\u793A\u5DF2\u9759\u97F3\u3002" : Number($("volume").value) === 0 ? "\u6B64\u9879\u9884\u542C\u8FDB\u5EA6\u4E2D \xB7 \u97F3\u91CF\u4E3A0 \xB7 " : "\u6B63\u5728\u9884\u542C" + cueNames[kind] + " \xB7 \u4E0D\u542F\u52A8\u8BA1\u65F6\u3002" : "\u63D0\u793A\u97F3\u672A\u64AD\u653E\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002", "cue-preview-status");
  } catch {
    if (token === previewGeneration) say("\u6D4F\u89C8\u5668\u672A\u5141\u8BB8\u8FD9\u6B21\u9884\u542C\uFF1B\u8BA1\u65F6\u4E0D\u53D7\u5F71\u54CD\u3002", "cue-preview-status");
  }
};
$("stop-cue-preview").onclick = () => {
  stopSound();
  say("\u6240\u6709\u58F0\u97F3\u5DF2\u505C\u6B62\u3002", "cue-preview-status");
};
for (const b of document.querySelectorAll("button[data-theme]")) b.onclick = async () => {
  document.body.dataset.theme = b.dataset.theme;
  for (const x of document.querySelectorAll("button[data-theme]")) x.setAttribute("aria-pressed", String(x.dataset.theme === b.dataset.theme));
  await persistPreferences({ theme: b.dataset.theme });
};
function importBusyReason() {
  return starting || savingRecord || activeSession || pendingSession || store.read().activeSession || store.read().unsavedCount || ["running", "paused"].includes(timer.snapshot().state);
}
function updateImportConfirmation() {
  const busy = Boolean(importBusyReason());
  $("confirm-import").disabled = importWorking || !importPreview || busy || !($("import-history").checked || $("import-settings").checked);
  $("import-history").disabled = importWorking;
  $("import-settings").disabled = importWorking || !importPreview?.settings;
  if (busy) say("\u8BF7\u5148\u7ED3\u675F\u6216\u5904\u7406\u5F53\u524D\u7EC3\u4E60\u53CA\u5F85\u4FDD\u5B58\u8BB0\u5F55\uFF0C\u518D\u6062\u590D\u5907\u4EFD\u3002", "import-status");
}
function invalidateImport() {
  importGeneration++;
  store.invalidateBackupPreview();
  importPreview = null;
  importText = null;
  importWorking = false;
  $("backup-file").value = "";
  $("backup-text").value = "";
  $("open-backup-import").disabled = true;
  $("confirm-import").disabled = true;
  if ($("import-dialog").open) $("import-dialog").close?.();
}
function importPreviewText(result) {
  const p = result.summary;
  return `\u5907\u4EFD\u7248\u672C${p.sourceVersion}\uFF0C\u542B${p.sourceCount}\u6761\u8BB0\u5F55\uFF1B\u5F53\u524D\u672A\u6709${p.newCount}\u4E2AID\uFF0C\u5176\u4E2D\u5BB9\u91CF\u5185\u53EF\u52A0\u5165${p.importableCount}\u6761\u3002\u91CD\u590D${p.duplicateCount}\u6761\u3001\u540CID\u5185\u5BB9\u51B2\u7A81${p.conflictCount}\u4E2A\uFF0C\u5747\u4E0D\u8986\u76D6\u73B0\u6709\u8BB0\u5F55\uFF1B\u5BB9\u91CF\u4E0D\u8DB3${p.capacitySkipped}\u6761\u4E0D\u52A0\u5165\u3002${p.sourceTruncated ? "\u5907\u4EFD\u5DF2\u6807\u6CE8\u66FE\u8FBE\u5230\u5BB9\u91CF\u4E0A\u9650\uFF0C\u4E0D\u4EE3\u8868\u7EC8\u8EAB\u5B8C\u6574\u8BB0\u5F55\u3002" : ""}${p.activeIgnored ? "\u5907\u4EFD\u4E2D\u7684\u6D3B\u52A8\u8FDB\u5EA6\u4E0D\u6062\u590D\u3002" : ""}${p.unsavedIgnored ? "\u5F85\u4FDD\u5B58\u961F\u5217\u72B6\u6001\u4E0D\u6062\u590D\uFF1B\u5176\u4E2D\u5408\u6CD5\u5386\u53F2\u4ECD\u6309\u6240\u9009\u8303\u56F4\u5904\u7406\u3002" : ""}${result.settings ? "\u5386\u53F2\u4E0E\u8BBE\u7F6E\u5747\u9700\u4F60\u660E\u786E\u9009\u62E9\u3002" : "\u8FD9\u4EFD\u6587\u4EF6\u4EC5\u542B\u6240\u9009\u5386\u53F2\u3002"}\u73B0\u6709\u8BB0\u5FC6\u548C\u8BB0\u5F55\u5F00\u5173\u4FDD\u6301\u4E0D\u53D8\u3002${result.scope === "memory-only" ? "\u5F53\u524D\u4EC5\u53EF\u6062\u590D\u5230\u672C\u9875\u5185\u5B58\uFF0C\u5237\u65B0\u540E\u4E0D\u4F1A\u4FDD\u7559\u3002" : ""}`;
}
function importSettingsDescription(p) {
  const current = store.read().preferences, theme = { paper: "\u7EB8\u8272", white: "\u660E\u4EAE", night: "\u591C\u8BFB" }, period = { all: "\u5168\u90E8\u65E5\u671F", today: "\u4ECA\u5929", "7d": "\u8FD17\u65E5", "30d": "\u8FD130\u65E5" }, outcome = { all: "\u5168\u90E8\u65B9\u5F0F", completed: "\u5DF2\u5B8C\u6210", ended: "\u63D0\u524D\u7ED3\u675F", interrupted: "\u5DF2\u4E2D\u65AD" }, duration2 = { all: "\u5168\u90E8\u65F6\u957F", short: "\u4E0D\u8DB35\u5206\u949F", medium: "5\u81F3\u4E0D\u8DB320\u5206\u949F", long: "20\u5206\u949F\u53CA\u4EE5\u4E0A" }, sort = { newest: "\u7531\u8FD1\u5230\u8FDC", oldest: "\u7531\u8FDC\u5230\u8FD1", longest: "\u5B9E\u9645\u65F6\u957F\u4ECE\u957F\u5230\u77ED" }, names = { timerSettings: "\u65F6\u957F\u5B89\u6392", progressLegend: "\u5706\u73AF\u56FE\u4F8B", historyFilters: "\u5386\u53F2\u7B5B\u9009", evidence: "\u7814\u7A76\u8BF4\u660E", modernThree: "3\u5206\u949F\u89C2\u5BDF", modernFive: "5\u5206\u949F\u89C2\u5BDF", cueEvents: "\u63D0\u793A\u65F6\u523B" }, b = p.historyBrowse;
  return `\u65F6\u957F\uFF1A\u5F53\u524D${current.minutes} \u2192 \u5907\u4EFD${p.minutes}\u5206\u949F\uFF1B\u51C6\u5907${p.preparationSeconds}\u79D2\u3002
\u5916\u89C2\uFF1A${theme[current.theme]} \u2192 ${theme[p.theme]}\u3002\u58F0\u97F3\uFF1A${soundNames[p.sound]}\uFF1B\u539F\u9009\u97F3\u91CF${p.volume}%\uFF08\u672C\u6B21\u5148${Math.min(p.volume, 25)}%\uFF09\u3002\u767E\u5206\u6BD4\u4E0D\u8868\u793A\u5206\u8D1D\u3002
\u63D0\u793A\uFF1A\u5F00\u59CB${cueNames[p.startCue]}\uFF0C\u95F4\u9694${p.intervalMinutes ? p.intervalMinutes + "\u5206\u949F\uFF0F" + cueNames[p.intervalCue] : "\u65E0"}\uFF0C\u7ED3\u675F${cueNames[p.endCue]}\u3002
\u80CC\u666F\uFF1A${backgroundName(p.backgroundId)}\uFF1B\u97F3\u91CF${p.backgroundVolume}%\uFF08\u6062\u590D\u5148${Math.min(p.backgroundVolume, 25)}%\uFF09\uFF1B${p.backgroundLoop ? "\u6574\u66F2\u5FAA\u73AF" : "\u4E0D\u5FAA\u73AF"}\u3002
\u6D4F\u89C8\uFF1A${period[b.period]}\uFF0F${outcome[b.outcome]}\uFF0F${duration2[b.duration]}\uFF0F${b.sound === "all" ? "\u5168\u90E8\u58F0\u97F3" : soundNames[b.sound]}\uFF0F${sort[b.sort]}\uFF0C\u7B2C${b.page}\u9875\uFF08\u6309\u5B9E\u9645\u7ED3\u679C\u5939\u7D27\uFF09\u3002
\u533A\u5757\uFF1A${Object.entries(p.sections).map(([key, open]) => (open ? "\u5C55\u5F00" : "\u6536\u8D77") + names[key]).join("\u3001")}\u3002
\u4E0D\u4F1A\u91C7\u7528\u5907\u4EFD\u4E2D\u7684\u8BB0\u5FC6\u6216\u8BB0\u5F55\u5F00\u5173\uFF0C\u4E0D\u6062\u590D\u8FD0\u884C\u3001\u64AD\u653E\u6216\u5168\u5C4F\u3002`;
}
function captureImportContext() {
  importContext = { view: viewName, filters: historyFilters(), page: historyPage, scrollY: window.scrollY || 0 };
  $("import-result").hidden = true;
}
async function prepareBackupText(text, token, origin, identity = "\u5907\u4EFD\u6587\u5B57") {
  if (token !== importGeneration || origin !== viewRevision) return;
  const result = await store.previewBackup(text);
  if (token !== importGeneration || origin !== viewRevision) {
    store.invalidateBackupPreview(result.previewId);
    return;
  }
  if (result.status !== "preview") {
    say("\u5F53\u524D\u6570\u636E\u4E0D\u80FD\u51C6\u5907\u6062\u590D\uFF0C\u8BF7\u5148\u5904\u7406\u5F85\u5B58\u8BB0\u5F55\u6216\u672C\u673A\u6570\u636E\u4FDD\u62A4\u63D0\u793A\u3002", "backup-file-status");
    return;
  }
  importText = text;
  importPreview = result;
  $("open-backup-import").disabled = false;
  say(identity + "\u5DF2\u6821\u9A8C\u3002\u8BF7\u70B9\u9884\u89C8\uFF0C\u518D\u660E\u786E\u9009\u62E9\u6062\u590D\u8303\u56F4\uFF1B\u5185\u5BB9\u4E0D\u4E0A\u4F20\u3002", "backup-file-status");
}
$("backup-file").onchange = async () => {
  const file = $("backup-file").files?.[0];
  invalidateImport();
  if (!file) return;
  const token = ++importGeneration, origin = viewRevision;
  captureImportContext();
  if (!Number.isInteger(file.size) || file.size < 1 || file.size > 512e3) {
    say("\u8BF7\u9009\u62E9512KB\u4EE5\u5185\u7684\u672C\u5E94\u7528JSON\u5907\u4EFD\uFF1B\u672A\u4FEE\u6539\u4EFB\u4F55\u8BB0\u5F55\u3002", "backup-file-status");
    return;
  }
  try {
    await prepareBackupText(await file.text(), token, origin, String(file.name || "\u672C\u673A\u5907\u4EFD").replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "").slice(0, 80) + "\uFF08" + file.size + "\u5B57\u8282\uFF09");
  } catch {
    if (token === importGeneration) say("\u5907\u4EFD\u683C\u5F0F\u3001\u7248\u672C\u6216\u5185\u5BB9\u4E0D\u53D7\u652F\u6301\uFF0C\u672A\u4FEE\u6539\u539F\u6570\u636E\u3002\u8BF7\u9009\u62E9\u672C\u5E94\u7528\u5BFC\u51FA\u7684JSON\u3002", "backup-file-status");
  }
};
$("validate-backup-text").onclick = async () => {
  const text = $("backup-text").value;
  invalidateImport();
  const token = ++importGeneration, origin = viewRevision;
  captureImportContext();
  if (!text.trim()) {
    say("\u8BF7\u5148\u7C98\u8D34\u672C\u5E94\u7528\u7684\u5907\u4EFD\u6587\u5B57\uFF0C\u539F\u8BB0\u5F55\u672A\u4FEE\u6539\u3002", "backup-file-status");
    return;
  }
  try {
    await prepareBackupText(text, token, origin);
  } catch {
    if (token === importGeneration) say("\u5907\u4EFD\u683C\u5F0F\u3001\u5927\u5C0F\u6216\u7248\u672C\u4E0D\u53D7\u652F\u6301\uFF1B\u672A\u4FEE\u6539\u539F\u6570\u636E\u3002", "backup-file-status");
  }
};
async function showImportPreview() {
  if (!importText || importWorking) return;
  const token = ++importGeneration, origin = viewRevision, text = importText;
  importWorking = true;
  stopBackground("backup-preview");
  stopSound();
  try {
    const result = await store.previewBackup(text);
    if (token !== importGeneration || origin !== viewRevision) {
      store.invalidateBackupPreview(result.previewId);
      return;
    }
    if (result.status !== "preview") {
      importPreview = null;
      say("\u6682\u65F6\u4E0D\u80FD\u6062\u590D\uFF1A\u8BF7\u5148\u5904\u7406\u5F85\u4FDD\u5B58\u8BB0\u5F55\u6216\u672C\u673A\u6570\u636E\u4FDD\u62A4\u63D0\u793A\u3002", "backup-file-status");
      return;
    }
    importPreview = result;
    $("import-summary").textContent = importPreviewText(result);
    $("import-settings-review").hidden = !result.settings;
    $("import-settings-summary").textContent = result.settings ? importSettingsDescription(result.settings) : "";
    $("import-settings-review").open = false;
    $("import-history").checked = false;
    $("import-settings").checked = false;
    $("import-status").textContent = "";
    if (!$("import-dialog").open) $("import-dialog").showModal?.();
    $("cancel-import").focus?.();
  } catch {
    if (token === importGeneration) say("\u5907\u4EFD\u9884\u89C8\u672A\u5B8C\u6210\uFF0C\u539F\u6570\u636E\u4FDD\u6301\u4E0D\u53D8\u3002", "backup-file-status");
  } finally {
    if (token === importGeneration) {
      importWorking = false;
      updateImportConfirmation();
    }
  }
}
$("open-backup-import").onclick = showImportPreview;
$("refresh-import-preview").onclick = showImportPreview;
$("cancel-import").onclick = () => {
  invalidateImport();
  say("\u5DF2\u53D6\u6D88\u6062\u590D\uFF0C\u73B0\u6709\u6570\u636E\u4FDD\u6301\u4E0D\u53D8\u3002", "backup-file-status");
  $("backup-file").focus?.();
};
$("import-dialog").addEventListener?.("cancel", invalidateImport);
$("import-dialog").addEventListener?.("close", () => {
  if (!$("import-dialog").open && importPreview) invalidateImport();
});
$("import-history").onchange = updateImportConfirmation;
$("import-settings").onchange = updateImportConfirmation;
$("confirm-import").onclick = async () => {
  if (!importPreview || importWorking) return;
  if (importBusyReason()) {
    updateImportConfirmation();
    return;
  }
  const historySelected = $("import-history").checked, settingsSelected = $("import-settings").checked;
  if (!historySelected && !settingsSelected) {
    updateImportConfirmation();
    return;
  }
  const token = importGeneration, origin = viewRevision, preview = importPreview, context = importContext, beforeIds = new Set(store.read().history.map((r) => r.id));
  importWorking = true;
  updateImportConfirmation();
  try {
    const response = await store.commitBackup(preview.previewId, { history: historySelected, settings: settingsSelected, isCurrent: () => token === importGeneration && origin === viewRevision && $("import-history").checked === historySelected && $("import-settings").checked === settingsSelected && !importBusyReason() });
    if (token !== importGeneration || origin !== viewRevision) return;
    const result = response.importResult;
    if (result.status !== "committed") {
      importPreview = null;
      say(result.reason === "PREVIEW_STALE" ? "\u672C\u673A\u8BB0\u5F55\u6216\u9009\u62E9\u5DF2\u53D8\u5316\uFF0C\u672A\u6062\u590D\u3002\u8BF7\u91CD\u65B0\u6821\u9A8C\u9884\u89C8\u3001\u91CD\u65B0\u9009\u62E9\u5E76\u786E\u8BA4\u3002" : "\u6062\u590D\u672A\u5B8C\u6210\uFF0C\u539F\u8BB0\u5F55\u4FDD\u7559\u3002\u8BF7\u5904\u7406\u5F85\u5B58\u6216\u50A8\u5B58\u95EE\u9898\u540E\u91CD\u65B0\u6821\u9A8C\u3002", "import-status");
      return;
    }
    lastImportContext = context;
    lastImportedIds = response.history.filter((r) => !beforeIds.has(r.id)).map((r) => r.id);
    invalidateImport();
    if (result.settingsApplied) {
      stopBackground("restore-settings");
      stopSound();
      applyPreferences(response.preferences);
      config();
    }
    renderHistory();
    storageFeedback();
    view("history", true);
    $("import-result").hidden = false;
    $("import-result-summary").textContent = `\u660E\u786E\u6062\u590D\u4E86${result.importedCount}\u6761\u5F53\u524D\u672A\u6709\u7684\u8BB0\u5F55\uFF1B\u91CD\u590D\u4E0E\u51B2\u7A81\u6CA1\u6709\u8986\u76D6\u3002${result.importedCount ? result.scope === "memory-only" ? "\u6240\u9009\u5386\u53F2\u4EC5\u5728\u672C\u9875\u6062\u590D\uFF0C\u5237\u65B0\u540E\u4E0D\u4FDD\u7559\u3002" : "\u6240\u9009\u5386\u53F2\u5DF2\u5199\u5165\u672C\u673A\u3002" : "\u6CA1\u6709\u589E\u52A0\u5386\u53F2\u8BB0\u5F55\uFF0C\u73B0\u6709\u5386\u53F2\u4FDD\u6301\u4E0D\u53D8\u3002"}${result.settingsApplied ? response.remember ? "\u5DF2\u91C7\u7528\u5907\u4EFD\u4E2D\u7684\u5141\u8BB8\u8BBE\u7F6E\uFF1B\u58F0\u97F3\u4ECD\u9700\u624B\u52A8\u64AD\u653E\u3002" : "\u8BBE\u7F6E\u4EC5\u5728\u672C\u9875\u91C7\u7528\uFF1B\u4F60\u5DF2\u5173\u95ED\u8BB0\u5FC6\u3002" : "\u5F53\u524D\u8BBE\u7F6E\u4FDD\u6301\u4E0D\u53D8\u3002"}${!response.recordHistory ? "\u65B0\u589E\u7EC3\u4E60\u7684\u5386\u53F2\u8BB0\u5F55\u5F00\u5173\u4ECD\u5173\u95ED\u3002" : ""}${result.settingsApplied && response.preferences.volume > 25 ? "\u4E0A\u6B21\u9AD8\u97F3\u91CF\u5148\u630925%\u6062\u590D\uFF0C\u9700\u53E6\u884C\u660E\u786E\u63D0\u9AD8\u3002" : ""}`;
    $("import-view-history").disabled = !lastImportedIds.length;
    $("import-result-heading").setAttribute("tabindex", "-1");
    $("import-result-heading").focus?.({ preventScroll: true });
    $("import-result").scrollIntoView?.({ block: "center" });
  } catch {
    if (token === importGeneration) {
      importPreview = null;
      say("\u6062\u590D\u672A\u5B8C\u6210\uFF0C\u8BF7\u4FDD\u7559\u539F\u5907\u4EFD\u5E76\u91CD\u65B0\u6821\u9A8C\uFF1B\u672A\u663E\u793A\u6210\u529F\u3002", "import-status");
    }
  } finally {
    if (token === importGeneration) {
      importWorking = false;
      updateImportConfirmation();
    }
  }
};
$("import-view-history").onclick = async () => {
  importedScope = new Set(lastImportedIds);
  for (const key of ["period", "outcome", "duration", "sound", "sort"]) $("history-" + key).value = key === "sort" ? "newest" : "all";
  historyPage = 1;
  $("import-result").hidden = true;
  view("history", true);
  await persistBrowsePreferences();
};
$("history-clear-import-scope").onclick = clearHistoryFilters;
$("import-back-to-browse").onclick = async () => {
  if (!lastImportContext) return;
  const context = lastImportContext;
  importedScope = null;
  for (const [key, value] of Object.entries(context.filters)) $("history-" + key).value = value;
  historyPage = context.page;
  $("import-result").hidden = true;
  view(context.view, true, { scrollY: context.scrollY });
  await persistBrowsePreferences();
};
async function reuseDuration(row, feedback = "history-status") {
  if (starting || savingRecord || activeSession || pendingSession || store.read().unsavedCount || ["running", "paused"].includes(timer.snapshot().state)) {
    say("\u8BF7\u5148\u5904\u7406\u5F53\u524D\u7EC3\u4E60\u6216\u672A\u4FDD\u5B58\u8FDB\u5EA6\uFF0C\u518D\u91C7\u7528\u65F6\u957F\u3002", feedback);
    return;
  }
  const minutes = reusableMinutes(row);
  if (minutes === null) {
    say("\u6B64\u8BB0\u5F55\u7684\u8BA1\u5212\u65F6\u957F\u4E0D\u9002\u7528\u4E8E\u6574\u5206\u949F\u5B89\u6392\uFF0C\u672A\u6539\u53D8\u8BBE\u7F6E\u3002", feedback);
    return;
  }
  const origin = viewRevision;
  $("duration").value = String(minutes);
  config();
  await persistPreferences({ minutes });
  if (viewRevision !== origin || starting || activeSession || ["running", "paused"].includes(timer.snapshot().state)) return;
  view("timer", true);
  openSettings($("open-settings"), true);
  say("\u5DF2\u91C7\u7528" + minutes + "\u5206\u949F\u8BA1\u5212\u3002\u5176\u4F59\u5B89\u6392\u6CBF\u7528\u5F53\u524D\u9009\u62E9\uFF1B\u8BF7\u6838\u5BF9\u540E\u624B\u52A8\u5F00\u59CB\u3002", "arrangement-status");
}
$("empty-short-session").onclick = () => reuseDuration({ plannedSeconds: 300 });
$("dashboard-start").onclick = () => reuseDuration({ plannedSeconds: 300 }, "dashboard-status");
$("dashboard-short").onclick = () => reuseDuration({ plannedSeconds: 60 }, "dashboard-status");
$("sound-volume-shortcut").onclick = () => {
  openSettings($("sound-volume-shortcut"));
  arrangementTabs?.select("volume");
  $("volume").scrollIntoView?.({ block: "center" });
  $("volume").focus?.();
};
for (const a of document.querySelectorAll("[data-section-target]")) a.onclick = (e) => {
  e.preventDefault();
  const target = $(a.dataset.sectionTarget);
  if (!target) return;
  if (a.dataset.sectionTarget !== "sound-settings") pauseForReading();
  readingTarget = a.dataset.sectionTarget;
  if (target.tagName === "DETAILS") {
    target.open = true;
    if (a.dataset.sectionTarget === "evidence") {
      sectionPreferences.evidence = true;
      store.setPreferences({ sections: { ...sectionPreferences } }).then(storageFeedback).catch(() => {
      });
    }
  }
  target.setAttribute("tabindex", "-1");
  target.focus?.({ preventScroll: true });
  target.scrollIntoView?.({ block: "start", behavior: "auto" });
};
function view(name, push = false, restorePosition) {
  pageNavigationGeneration++;
  viewRevision++;
  invalidateImport();
  invalidateExport();
  if ($("export-dialog").open) $("export-dialog").close?.();
  if (push) {
    viewPositions.set(viewName, window.scrollY || 0);
    if (typeof history.replaceState === "function") history.replaceState({ view: viewName, scrollY: window.scrollY || 0 }, "", location.href);
  }
  if ($("timer-dialog").open) closeSettings();
  viewName = ["timer", "sounds", "history"].includes(name) ? name : "timer";
  document.body.dataset.view = viewName;
  $("timer-panel").hidden = viewName !== "timer";
  $("sound-panel").hidden = viewName === "history";
  $("practice-layout").hidden = viewName === "history";
  $("history-panel").hidden = viewName !== "history";
  $("reflection").hidden = viewName !== "sounds";
  if (viewName === "sounds") $("sound-settings").open = true;
  for (const a of document.querySelectorAll("a[data-view]")) {
    if (a.dataset.view === viewName) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  if (push) history.pushState({ view: viewName }, "", "/practice/" + viewName);
  $("app-heading").textContent = viewName === "sounds" ? "\u542C\u89C1\u58F0\u97F3\uFF0C\u89C9\u5BDF\u5F53\u4E0B\u3002" : viewName === "history" ? "\u628A\u7EC3\u4E60\uFF0C\u5E26\u8FDB\u6BCF\u4E00\u5929\u3002" : "\u7559\u4E00\u6BB5\u65F6\u95F4\uFF0C\u5B89\u9759\u5750\u4E0B\u3002";
  if (viewName === "history") renderHistory();
  render();
  if (push || restorePosition) {
    const target = viewName === "timer" ? $("timer-heading") : viewName === "history" ? $("history-heading") : $("app-heading");
    target.focus?.({ preventScroll: true });
    window.scrollTo?.({ top: restorePosition?.scrollY ?? (push ? 0 : viewPositions.get(viewName) || 0), behavior: "auto" });
  }
}
var pathView = () => location.pathname.endsWith("/sounds") ? "sounds" : location.pathname.endsWith("/history") ? "history" : "timer";
for (const a of document.querySelectorAll("a[data-view]")) a.onclick = (e) => {
  e.preventDefault();
  view(a.dataset.view, true);
};
window.addEventListener("popstate", (event) => view(pathView(), false, event?.state || { scrollY: 0 }));
$("clear-reflection").onclick = () => {
  stopBackground("clear-reflection");
  $("reflection-note").value = "";
  say("\u672C\u9875\u89C9\u5BDF\u6587\u5B57\u5DF2\u6E05\u9664\u3002", "reflection-status");
};
$("remember-preferences").onchange = async () => {
  await store.setRemember($("remember-preferences").checked);
  storageFeedback();
  say(store.read().warning || ($("remember-preferences").checked ? "\u5DF2\u5728\u6B64\u8BBE\u5907\u5F00\u542F\u9009\u62E9\u8BB0\u5FC6\u3002" : "\u5DF2\u5173\u95ED\u9009\u62E9\u8BB0\u5FC6\uFF1B\u5386\u53F2\u8BB0\u5F55\u5F00\u5173\u4FDD\u6301\u4E0D\u53D8\u3002"), "data-status");
};
$("record-history").onchange = async () => {
  await store.setHistoryEnabled($("record-history").checked);
  if (!activeSession && !starting) {
    pendingSession = store.read().activeSession;
    pendingUI();
  }
  storageFeedback();
  say(store.read().warning || ($("record-history").checked ? "\u4E4B\u540E\u7684\u7EC3\u4E60\u4F1A\u4FDD\u5B58\u5728\u672C\u673A\u3002" : "\u4E0D\u518D\u65B0\u589E\u5386\u53F2\u3002\u5DF2\u6709\u8BB0\u5F55\u53EF\u5355\u72EC\u6E05\u9664\u3002"), "data-status");
};
$("reset-preferences").onclick = async () => {
  if (["running", "paused"].includes(timer.snapshot().state)) {
    say("\u8BF7\u5148\u7ED3\u675F\u5F53\u524D\u7EC3\u4E60\uFF0C\u518D\u6062\u590D\u9ED8\u8BA4\u9009\u62E9\u3002", "data-status");
    return;
  }
  stopBackground("reset-preferences");
  stopSound();
  await store.resetPreferences();
  applyPreferences(store.read().preferences);
  importedScope = null;
  config();
  renderHistory();
  render();
  storageFeedback();
  say(store.read().warning || "\u5DF2\u6062\u590D\u5168\u90E8\u9ED8\u8BA4\u9009\u62E9\uFF0C\u5386\u53F2\u4E0E\u8BB0\u5F55\u5F00\u5173\u4FDD\u7559\u3002", "data-status");
};
$("clear-history").onclick = () => {
  $("confirm-clear-history").hidden = false;
  $("cancel-clear-history").hidden = false;
  $("clear-history").hidden = true;
};
function cancelClear() {
  $("confirm-clear-history").hidden = true;
  $("cancel-clear-history").hidden = true;
  $("clear-history").hidden = false;
}
$("cancel-clear-history").onclick = cancelClear;
$("confirm-clear-history").onclick = async () => {
  stopBackground("clear-history");
  await store.clearHistory();
  cancelClear();
  renderHistory();
  say(store.read().warning || "\u672C\u673A\u5386\u53F2\u5DF2\u6E05\u9664\u3002\u5F53\u524D\u7EC3\u4E60\u672A\u7ED3\u675F\uFF0C\u7ED3\u675F\u65F6\u4ECD\u6309\u8BB0\u5F55\u5F00\u5173\u4FDD\u5B58\u3002", "history-status");
};
var exportSnapshot = null;
var exportGeneration = 0;
var exportFile = null;
var exportRows = null;
function updateSelectionButton() {
  const button = $("export-selected-history");
  button.disabled = !selectedHistory.size;
  button.textContent = selectedHistory.size ? "\u5BFC\u51FA\u6240\u9009\u8BB0\u5F55\uFF08" + selectedHistory.size + "\uFF09" : "\u5BFC\u51FA\u6240\u9009\u8BB0\u5F55";
}
function currentExport() {
  return exportRows ? store.exportSelected(exportRows) : store.exportData();
}
function rejectSelection() {
  invalidateExport();
  selectedHistory.clear();
  updateSelectionButton();
  $("export-dialog").close?.();
  renderHistory();
  say("\u6240\u9009\u8BB0\u5F55\u5DF2\u66F4\u6539\u3001\u79FB\u9664\u6216\u6682\u4E0D\u53EF\u8BFB\uFF0C\u8BF7\u6838\u5BF9\u540E\u91CD\u65B0\u9009\u62E9\u3002", "history-status");
}
function clearPreparedExport() {
  exportFile?.revoke();
  exportFile = null;
  $("export-file-ready").hidden = true;
  $("export-download-link").hidden = true;
  $("export-download-link").removeAttribute("href");
  $("export-copy-text").value = "";
  $("confirm-export").hidden = false;
  $("cancel-export").textContent = "\u53D6\u6D88";
}
function invalidateExport() {
  exportGeneration++;
  clearPreparedExport();
  exportSnapshot = null;
  exportRows = null;
  $("confirm-export").disabled = false;
}
function exportPreview(text) {
  clearPreparedExport();
  exportSnapshot = text;
  $("confirm-export").disabled = false;
  $("export-summary").textContent = exportDescription(text, { formatDate: dateLabel });
}
async function openExport(records) {
  const origin = viewRevision, token = ++exportGeneration;
  exportRows = records;
  exportSnapshot = null;
  try {
    const fresh = await store.refresh();
    if (token !== exportGeneration || origin !== viewRevision || viewName !== "history") return;
    if (!fresh.refreshConfirmed || fresh.protectedData || fresh.conflict) {
      say("\u672A\u80FD\u786E\u8BA4\u53EF\u8BFB\u7684\u6700\u65B0\u8BB0\u5F55\uFF0C\u672A\u51C6\u5907\u5BFC\u51FA\u3002\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002", "history-status");
      return;
    }
    const text = currentExport();
    if (!text) {
      rejectSelection();
      return;
    }
    exportPreview(text);
    $("export-dialog").showModal?.();
    $("cancel-export").focus?.();
  } catch {
    if (token === exportGeneration) say("\u6682\u65F6\u65E0\u6CD5\u51C6\u5907\u5BFC\u51FA\uFF1B\u539F\u8BB0\u5F55\u4ECD\u4FDD\u7559\u3002", "history-status");
  }
}
$("export-history").onclick = () => openExport(null);
$("export-selected-history").onclick = () => selectedHistory.size && openExport([...selectedHistory.values()]);
$("cancel-export").onclick = () => {
  const opener = exportRows ? "export-selected-history" : "export-history";
  invalidateExport();
  $("export-dialog").close?.();
  $(opener).focus?.();
};
$("export-dialog").addEventListener?.("cancel", invalidateExport);
$("export-dialog").addEventListener?.("close", () => {
  if (!$("export-dialog").open && exportSnapshot) invalidateExport();
});
$("confirm-export").onclick = async () => {
  const token = exportGeneration, snapshot = exportSnapshot;
  if (!snapshot) return;
  $("confirm-export").disabled = true;
  try {
    const fresh = await store.refresh();
    if (token !== exportGeneration || snapshot !== exportSnapshot) return;
    if (!fresh.refreshConfirmed || fresh.protectedData || fresh.conflict) {
      $("export-summary").textContent = "\u672A\u80FD\u786E\u8BA4\u6700\u65B0\u8BB0\u5F55\uFF0C\u672A\u751F\u6210\u6587\u4EF6\u3002\u8BF7\u91CD\u8BD5\uFF1B\u539F\u9884\u89C8\u4E0D\u662F\u6700\u65B0\u8BB0\u5F55\u7684\u8BC1\u660E\u3002";
      return;
    }
    const latest = currentExport();
    if (!latest) {
      rejectSelection();
      return;
    }
    if (exportSnapshotKey(latest) !== exportSnapshotKey(snapshot)) {
      exportGeneration++;
      exportPreview(latest);
      $("export-summary").textContent = "\u8BB0\u5F55\u6216\u8BBE\u7F6E\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u6838\u5BF9\u540E\u518D\u70B9\u4E0B\u8F7D\u3002" + $("export-summary").textContent;
      return;
    }
    exportFile = preparePracticeExport(snapshot, { Blob, URL });
    $("export-file-ready").hidden = false;
    $("export-copy-text").value = snapshot;
    $("export-file-status").textContent = (exportRows ? "\u6587\u4EF6\u5305\u542B\u6240\u9009\u7EC3\u4E60\u8BB0\u5F55\u3002" : "\u5907\u4EFD\u662F\u51C6\u5907\u65F6\u7684\u8BB0\u5F55\u4E0E\u8BBE\u7F6E\u5FEB\u7167\uFF1B\u4E4B\u540E\u7684\u53D8\u5316\u4E0D\u5305\u542B\uFF0C\u672C\u9875\u5DF2\u77E5\u53D8\u5316\u4F1A\u4F7F\u5176\u5931\u6548\u3002") + "\u5171" + exportFile.bytes + "\u5B57\u8282\u3002\u70B9\u51FB\u4E0B\u8F7D\uFF0C\u6216\u5C55\u5F00\u590D\u5236\u5907\u4EFD\u6587\u5B57\uFF1B\u4E0D\u4F1A\u81EA\u52A8\u4E0B\u8F7D\u6216\u4E0A\u4F20\u3002";
    $("export-download-link").textContent = "\u4E0B\u8F7D\u8FD9\u4EFD\u5907\u4EFD";
    $("export-download-link").href = exportFile.url || "";
    $("export-download-link").download = exportFile.filename;
    $("export-download-link").hidden = !exportFile.url;
    $("confirm-export").hidden = true;
    $("cancel-export").textContent = "\u5173\u95ED";
    if (exportFile.url) $("export-download-link").focus?.();
    else $("export-copy-text").focus?.();
  } catch {
    if (token === exportGeneration) $("export-summary").textContent = "\u5BFC\u51FA\u672A\u5B8C\u6210\uFF1B\u8BF7\u786E\u8BA4\u6D4F\u89C8\u5668\u5141\u8BB8\u4E0B\u8F7D\u3002";
  } finally {
    if (token === exportGeneration) $("confirm-export").disabled = false;
  }
};
function stalePreparedExport() {
  if (!exportFile) return;
  exportGeneration++;
  exportPreview(currentExport());
  $("export-summary").textContent = "\u8BB0\u5F55\u6216\u8BBE\u7F6E\u5DF2\u53D8\u5316\uFF0C\u539F\u51C6\u5907\u6587\u4EF6\u5DF2\u5931\u6548\u3002\u8BF7\u91CD\u65B0\u6838\u5BF9\u5E76\u51C6\u5907\u3002" + $("export-summary").textContent;
  if ($("export-dialog").open) {
    $("confirm-export").focus?.();
    say("\u5907\u4EFD\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u51C6\u5907\u3002", "export-file-status");
  }
}
$("export-download-link").onclick = () => {
  if (exportFile?.url) say("\u5DF2\u8BF7\u6C42\u4E0B\u8F7D\u51C6\u5907\u65F6\u7684\u5FEB\u7167\uFF0C\u8BF7\u68C0\u67E5\u6D4F\u89C8\u5668\u4E0B\u8F7D\uFF1B\u8FD9\u4E0D\u8868\u793A\u5DF2\u786E\u8BA4\u4FDD\u5B58\u5230\u8BBE\u5907\u3002", "export-file-status");
};
store.subscribe(() => {
  if (!exportFile) return;
  const latest = currentExport();
  if (!latest) {
    rejectSelection();
    return;
  }
  if (exportSnapshotKey(latest) !== exportSnapshotKey(exportSnapshot)) stalePreparedExport();
});
function downloadLocal(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" })), a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1e3);
}
$("backup-raw-data").onclick = () => {
  try {
    const raw = store.rawBackup();
    if (typeof raw !== "string") throw Error("NO_BACKUP");
    downloadLocal(raw, "dharmagate-original-backup.json");
    say("\u5DF2\u751F\u6210\u539F\u59CB\u5B57\u8282\u5907\u4EFD\uFF0C\u4E0D\u4E0A\u4F20\u3002\u5907\u4EFD\u53EF\u80FD\u542B\u5386\u53F2\u4E0E\u65F6\u95F4\u4FE1\u606F\uFF0C\u8BF7\u59A5\u5584\u4FDD\u7BA1\u3002", "recovery-status");
  } catch {
    say("\u539F\u59CB\u5907\u4EFD\u672A\u751F\u6210\uFF0C\u539F\u6570\u636E\u4ECD\u4FDD\u6301\u4E0D\u53D8\u3002", "recovery-status");
  }
};
function cancelReset() {
  $("confirm-reset-protected").hidden = true;
  $("cancel-reset-protected").hidden = true;
}
$("reset-protected-data").onclick = () => {
  if (activeSession || pendingSession) {
    say("\u8BF7\u5148\u7ED3\u675F\u6216\u5904\u7406\u5F53\u524D\u7EC3\u4E60\uFF0C\u518D\u91CD\u7F6E\u6570\u636E\u3002", "recovery-status");
    return;
  }
  $("confirm-reset-protected").hidden = false;
  $("cancel-reset-protected").hidden = false;
};
$("cancel-reset-protected").onclick = cancelReset;
$("confirm-reset-protected").onclick = async () => {
  if (activeSession || pendingSession) {
    say("\u5F53\u524D\u4ECD\u6709\u7EC3\u4E60\u8FDB\u5EA6\uFF0C\u672A\u91CD\u7F6E\u3002", "recovery-status");
    return;
  }
  stopBackground("reset-data");
  await store.resetProtectedData();
  cancelReset();
  const d = storageFeedback();
  if (d.protectedData || d.conflict) {
    say(d.warning || "\u672A\u91CD\u7F6E\u539F\u6570\u636E\u3002", "recovery-status");
    return;
  }
  applyPreferences(d.preferences);
  config();
  renderHistory();
  render();
  say("\u5DF2\u6309\u786E\u8BA4\u91CD\u7F6E\u672C\u673A\u6570\u636E\u3002\u539F\u6570\u636E\u53EF\u4F7F\u7528\u6B64\u524D\u4E0B\u8F7D\u7684\u5907\u4EFD\u4FDD\u7559\u3002", "data-status");
};
function pendingUI() {
  $("resume-session").hidden = !pendingSession;
  if (pendingSession) $("resume-description").textContent = `${dateLabel(pendingSession.startedAt)}\u5F00\u59CB\uFF0C\u5DF2\u786E\u8BA4\u9759\u5750${secondsLabel(pendingSession.elapsedSeconds)}\uFF0C\u8BA1\u5212${secondsLabel(pendingSession.plannedSeconds)}\u3002\u6700\u540E\u786E\u8BA4\uFF1A${dateLabel(pendingSession.updatedAt)}\uFF1B\u6B63\u5E38\u4FDD\u5B58\u65F6\u7EA6\u6BCF15\u79D2\u786E\u8BA4\uFF1B\u5199\u5165\u5931\u8D25\u6216\u6D4F\u89C8\u5668\u4E2D\u65AD\u53EF\u80FD\u7F3A\u5931\u66F4\u591A\u3002\u4EC5\u6062\u590D\u6700\u540E\u786E\u8BA4\u8FDB\u5EA6\uFF0C\u79BB\u5F00\u540E\u4E0D\u8865\u8BB0\u3002${pendingSession.preparationRemainingMs > 0 ? "\u5C1A\u4F59\u51C6\u5907" + Math.ceil(pendingSession.preparationRemainingMs / 1e3) + "\u79D2\u3002" : ""}${pendingSession.legacyCuePlan || pendingSession.legacyPreparation ? "\u65E7\u8FDB\u5EA6\u7F3A\u5C11\u63D0\u793A\u6216\u51C6\u5907\u4FE1\u606F\uFF0C\u5C06\u4FDD\u5B88\u9759\u9ED8\u6062\u590D\uFF0C\u4E0D\u8865\u8BB0\u672A\u77E5\u51C6\u5907\u65F6\u95F4\u3002" : ""}`;
}
async function readPendingCheckpoint(expected) {
  const state = await store.refresh();
  if (!state.refreshConfirmed || state.atomicCoordination && !state.available) {
    say(state.warning || "\u6682\u65F6\u65E0\u6CD5\u6838\u5BF9\u7EC3\u4E60\u8FDB\u5EA6\uFF0C\u8BF7\u91CD\u8BD5\u3002");
    return null;
  }
  const current = state.activeSession || (!state.atomicCoordination ? expected : null);
  if (!current || current.id !== expected.id || current.startedAt !== expected.startedAt) {
    pendingSession = current;
    pendingUI();
    say(current ? "\u5176\u4ED6\u9875\u9762\u5DF2\u66F4\u6362\u7EC3\u4E60\uFF0C\u8BF7\u6838\u5BF9\u5F53\u524D\u8FDB\u5EA6\u540E\u91CD\u65B0\u9009\u62E9\u3002" : "\u6B64\u8FDB\u5EA6\u5DF2\u7531\u5176\u4ED6\u9875\u9762\u5904\u7406\uFF0C\u8BF7\u91CD\u65B0\u67E5\u770B\u5386\u53F2\u3002");
    return null;
  }
  return current;
}
$("restore-session").onclick = async () => {
  if (!pendingSession || starting || savingRecord) return;
  const expected = pendingSession;
  starting = true;
  try {
    if (!await store.acquireActive()) {
      say("\u53E6\u4E00\u9875\u9762\u6B63\u5728\u7EC3\u4E60\uFF1B\u6CA1\u6709\u63A5\u7BA1\u6216\u4FEE\u6539\u4E0A\u6B21\u8FDB\u5EA6\u3002");
      return;
    }
    const p = await readPendingCheckpoint(expected);
    if (!p) {
      store.releaseActive();
      return;
    }
    stopBackground("restore-session");
    stopSound();
    for (const field of ["background-select", "timer-background"]) {
      $(field).value = p.backgroundId && BACKGROUND_BY_ID[p.backgroundId] ? p.backgroundId : "none";
    }
    backgroundSelection = $("background-select").value;
    timer.finish();
    $("duration").value = String(p.plannedSeconds / 60);
    $("preparation").value = String(p.preparationSeconds);
    $("interval").value = String(p.intervalMinutes);
    cuePlan = { ...p.cuePlan };
    for (const key of ["startCue", "intervalCue", "endCue"]) $(key.replace("Cue", "-cue")).value = cuePlan[key];
    config();
    timer.restore({ elapsedSeconds: p.elapsedSeconds, preparationRemainingMs: p.preparationRemainingMs });
    activeSession = { ...p, state: "paused", updatedAt: Math.max(p.startedAt, Date.now()) };
    pendingSession = null;
    pendingUI();
    lastInterval = timer.snapshot().intervalsCompleted;
    cueReady = false;
    cueSchedule.reset();
    cueSchedule.observe(timer.snapshot(), { ...cuePlan, audible: false });
    previousState = "paused";
    await checkpoint(true);
    view("timer", true);
    $("timer-settings").open = false;
    say("\u5DF2\u4FDD\u7559\u4E0A\u6B21\u786E\u8BA4\u8FDB\u5EA6\u4E0E\u63D0\u793A\u5B89\u6392\uFF0C\u5F53\u524D\u6682\u505C\uFF1B\u58F0\u97F3\u5173\u95ED\u3002" + (p.legacyCuePlan || p.legacyPreparation ? "\u65E7\u8FDB\u5EA6\u7F3A\u5C11\u63D0\u793A\u6216\u51C6\u5907\u4FE1\u606F\uFF0C\u6309\u9759\u9ED8\uFF0F\u51C6\u5907\u4E0D\u8865\u8BB0\u6062\u590D\u3002" : ""));
  } catch {
    if (!activeSession) store.releaseActive();
    say("\u6062\u590D\u672A\u5B8C\u6210\uFF0C\u672A\u81EA\u52A8\u5F00\u59CB\u8BA1\u65F6\u6216\u64AD\u653E\u3002");
  } finally {
    starting = false;
    render();
  }
};
$("discard-session").onclick = async () => {
  if (!pendingSession || starting || savingRecord) return;
  const expected = pendingSession;
  savingRecord = true;
  let owned = false;
  try {
    owned = await store.acquireActive();
    if (!owned) {
      say("\u53E6\u4E00\u9875\u9762\u6B63\u5728\u4F7F\u7528\u8BE5\u8FDB\u5EA6\uFF0C\u672A\u7ED3\u675F\u5176\u7EC3\u4E60\u3002");
      return;
    }
    const p = await readPendingCheckpoint(expected);
    if (!p) return;
    const state = await store.addSession({ id: p.id, startedAt: p.startedAt, endedAt: Math.max(p.startedAt, p.updatedAt), plannedSeconds: p.plannedSeconds, elapsedSeconds: p.elapsedSeconds, outcome: "interrupted", practiceId: p.practiceId, sound: p.sound, ...Object.hasOwn(p, "backgroundId") ? { backgroundId: p.backgroundId } : {} });
    if (!state.activeSession || state.unsavedCount) pendingSession = null;
    pendingUI();
    renderHistory();
    say(state.warning || "\u5DF2\u7ED3\u675F\u4E0A\u6B21\u8FDB\u5EA6\uFF0C\u5E76\u6309\u5F53\u524D\u8BB0\u5F55\u5F00\u5173\u5904\u7406\u3002");
  } catch {
    say("\u4E0A\u6B21\u8FDB\u5EA6\u672A\u6210\u529F\u5904\u7406\uFF0C\u8BF7\u4FDD\u7559\u672C\u9875\u5E76\u91CD\u8BD5\u3002");
  } finally {
    if (owned) store.releaseActive();
    savingRecord = false;
  }
};
$("retry-save-session").onclick = async () => {
  try {
    await store.retryUnsaved();
    const d = storageFeedback();
    if (!activeSession) {
      pendingSession = d.activeSession;
      pendingUI();
    }
    renderHistory();
    $("summary-saved").textContent = d.warning || (d.available ? "\u672C\u9875\u5F85\u4FDD\u5B58\u8BB0\u5F55\u5DF2\u4FDD\u5B58\u3002" : "\u672C\u9875\u4ECD\u672A\u6301\u4E45\u4FDD\u5B58\u3002");
  } catch {
    say("\u91CD\u8BD5\u672A\u5B8C\u6210\uFF0C\u8BB0\u5F55\u4ECD\u5728\u672C\u9875\uFF1B\u53EF\u5148\u5BFC\u51FA\u3002", "history-status");
  }
};
$("export-unsaved-session").onclick = () => {
  view("history", true);
  return $("export-history").onclick();
};
function cancelPending() {
  cuePrepareGeneration++;
  previewGeneration++;
  startGeneration++;
  audioGeneration++;
  starting = false;
  $("start").disabled = false;
  $("end").textContent = "\u7ED3\u675F\u672C\u6B21";
}
async function renderSilently() {
  const current = timer.snapshot();
  lastInterval = current.intervalsCompleted;
  cueSchedule.observe(current, { ...cuePlan, audible: false });
  const was = previousState;
  previousState = current.state;
  if (current.state === "finished" && was !== "finished") await finishRecord("completed", current);
  render();
  return current;
}
if (typeof ResizeObserver === "function") {
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) {
      if (entry.target !== $("sound-quick")) continue;
      const height = entry.target.getBoundingClientRect().height;
      if (height > 0) document.body.style.setProperty("--sound-stop-clearance", Math.ceil(height + 48) + "px");
    }
  });
  observer.observe($("sound-quick"));
}
function pauseForReading() {
  stopBackground("reading");
  const state = timer.snapshot();
  if (!activeSession || !["running", "paused"].includes(state.state)) return Promise.resolve();
  if (state.state === "running") timer.pause();
  stopSound();
  render();
  say("\u5DF2\u4E3A\u9605\u8BFB\u6682\u505C\u8BA1\u65F6\uFF1B\u9605\u8BFB\u65F6\u95F4\u4E0D\u8865\u8BB0\uFF0C\u56DE\u6765\u540E\u8BF7\u624B\u52A8\u7EE7\u7EED\u3002");
  return checkpoint(true);
}
document.addEventListener("click", async (event) => {
  if (event.defaultPrevented || event.button > 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target?.closest?.("a");
  if (!link || link.hasAttribute("download") || link.hasAttribute("data-view")) return;
  let target;
  try {
    target = new URL(link.href, location.href);
  } catch {
    return;
  }
  if (!["http:", "https:"].includes(target.protocol)) return;
  const here = new URL(location.href), samePage = target.origin === here.origin && target.pathname === here.pathname && target.search === here.search;
  if (samePage && !target.hash) return;
  if (!activeSession) return;
  const flushing = pauseForReading();
  if (samePage || link.target === "_blank") return;
  event.preventDefault();
  const token = ++pageNavigationGeneration;
  let timeout;
  await Promise.race([flushing, new Promise((resolve) => {
    timeout = setTimeout(resolve, 2e3);
  })]);
  clearTimeout(timeout);
  if (token === pageNavigationGeneration) location.assign(target.href);
});
function startTick() {
  if (tick !== null) clearInterval(tick);
  tick = setInterval(render, 250);
}
document.addEventListener("visibilitychange", async () => {
  stopBackground("visibility-change");
  cancelPending();
  stopSound();
  const current = await renderSilently();
  await checkpoint(true);
  if (current.clockUncertain) say("\u8BBE\u5907\u65F6\u949F\u53D8\u5316\uFF0C\u5DF2\u4FDD\u5B88\u6682\u505C\uFF1B\u4E0D\u786E\u5B9A\u671F\u95F4\u65F6\u95F4\u672A\u8BA1\u5165\u3001\u672A\u8865\u8BB0\u5B8C\u6210\uFF0C\u8BF7\u624B\u52A8\u786E\u8BA4\u7EE7\u7EED\u3002");
  else if (document.hidden) say("\u9875\u9762\u8FDB\u5165\u540E\u53F0\uFF0C\u58F0\u666F\u5DF2\u505C\u6B62\uFF1B\u8BA1\u65F6\u4EC5\u6309\u53EF\u4FE1\u65F6\u949F\u8BA1\u7B97\u3002");
  else say(current.state === "finished" ? "\u8BA1\u65F6\u5DF2\u5728\u540E\u53F0\u7ED3\u675F\uFF0C\u672A\u8865\u64AD\u63D0\u793A\u97F3\u3002" : "\u5DF2\u6838\u5BF9\u5F53\u524D\u8BA1\u65F6\uFF1B\u58F0\u97F3\u4E0D\u4F1A\u81EA\u52A8\u91CD\u64AD\u3002");
});
window.addEventListener("pagehide", () => {
  stopBackground("pagehide");
  invalidateImport();
  invalidateExport();
  cancelPending();
  cueReady = false;
  if (tick !== null) {
    clearInterval(tick);
    tick = null;
  }
  stopSound();
  if (timer.snapshot().state === "running") timer.pause();
  lifecycleFlush = (async () => {
    try {
      await renderSilently();
      await checkpoint(true);
    } finally {
      store.releaseActive();
    }
  })();
  audio.close().catch(() => {
  });
  return lifecycleFlush;
});
window.addEventListener("pageshow", async (event) => {
  if (!event.persisted) return;
  await lifecycleFlush;
  cancelPending();
  cueReady = false;
  audio = createPracticeAudio();
  applyRestoredVolume();
  audio.setMuted($("mute").getAttribute("aria-pressed") === "true");
  await store.refresh();
  pendingSession = activeSession || store.read().activeSession;
  activeSession = null;
  timer.finish();
  pendingUI();
  startTick();
  render();
  say("\u79BB\u5F00\u9875\u9762\u65F6\u5DF2\u4FDD\u5B88\u6682\u505C\uFF1B\u79BB\u5F00\u540E\u7684\u65F6\u95F4\u672A\u8865\u8BB0\u3002\u8BF7\u660E\u786E\u6062\u590D\u8FDB\u5EA6\uFF0C\u58F0\u97F3\u4FDD\u6301\u5173\u95ED\u3002");
});
window.addEventListener("storage", async (event) => {
  if (event?.key && event.key !== "dharmagate.practice.v1") return;
  try {
    await store.refresh();
    if (!activeSession && !starting) {
      pendingSession = store.read().activeSession;
      pendingUI();
      stopBackground("external-preferences");
      stopSound();
      applyPreferences(store.read().preferences);
      config();
    }
    renderHistory();
    say("\u5DF2\u8BFB\u53D6\u5176\u4ED6\u9875\u9762\u7684\u6700\u65B0\u672C\u673A\u8BBE\u7F6E\u4E0E\u8BB0\u5F55\uFF1B\u672A\u81EA\u52A8\u5F00\u59CB\u6216\u64AD\u653E\u3002", "data-status");
  } catch {
    say("\u5176\u4ED6\u9875\u9762\u6570\u636E\u6682\u672A\u540C\u6B65\uFF1B\u672A\u8986\u76D6\u672C\u673A\u8BB0\u5F55\u3002", "data-status");
  }
});
applyPreferences(store.read().preferences);
storageFeedback();
config();
pendingUI();
renderHistory();
view(pathView());
render();
startTick();
setupSectionMemory();
$("adopt-modern-three").onclick = () => reuseDuration({ plannedSeconds: 180 }, "sound-status");
$("adopt-modern-five").onclick = () => reuseDuration({ plannedSeconds: 300 }, "sound-status");
for (const card of document.querySelectorAll("[data-sound-choice]")) {
  card.setAttribute("aria-describedby", "sound-keyboard-help");
  card.onkeydown = (e) => {
    const keys2 = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"];
    if (!keys2.includes(e.key)) return;
    e.preventDefault();
    const choices = [...document.querySelectorAll("[data-sound-choice]")], i = choices.indexOf(card), j = e.key === "Home" ? 0 : e.key === "End" ? choices.length - 1 : (i + (["ArrowRight", "ArrowDown"].includes(e.key) ? 1 : -1) + choices.length) % choices.length;
    choices[j].focus?.();
    choices[j].click();
  };
}
if (!document.documentElement.requestFullscreen) {
  $("native-fullscreen").hidden = true;
  $("fullscreen-help").hidden = false;
  $("fullscreen-help").textContent = "\u4E13\u6CE8\u753B\u5E03\u5DF2\u5F00\u542F\uFF1B\u6B64\u6D4F\u89C8\u5668\u4E0D\u652F\u6301\u539F\u751F\u5168\u5C4F\u3002";
}
$("learning-return-sounds").onclick = () => {
  $("sound-settings").open = true;
  $("sound-selection-title").focus?.({ preventScroll: true });
  $("sound-settings").scrollIntoView?.({ block: "start" });
  readingTarget = "sound-settings";
};
function renderAudioHealth() {
  const a = audio.status();
  $("zen-audio-help").hidden = !(a.lastError || a.loadingState === "error" || a.unlockState === "blocked" || a.contextState === "interrupted" || a.sessionState === "interrupted");
  const state = a.contextState || (a.ready ? "running" : "not-created");
  let message = a.muted ? "\u7F51\u9875\u5DF2\u9759\u97F3\uFF1B\u8BF7\u53D6\u6D88\u9759\u97F3\u540E\u8BD5\u542C\u3002" : Number($("volume").value) === 0 ? "\u7F51\u9875\u97F3\u91CF\u4E3A0\uFF1B\u8BF7\u8C03\u6574\u97F3\u91CF\u540E\u8BD5\u542C\u3002" : state === "interrupted" || a.sessionState === "interrupted" ? "\u97F3\u9891\u88AB\u8BBE\u5907\u4E2D\u65AD\uFF0C\u8BF7\u70B9\u542F\u7528\u58F0\u97F3\u91CD\u8BD5\uFF1B\u4E0D\u4F1A\u8865\u64AD\u65E7\u63D0\u793A\u3002" : audioIssue || (a.unlockState === "unlocking" ? "\u6B63\u5728\u542F\u7528\u58F0\u97F3\uFF0C\u8BF7\u7A0D\u5019\u2026" : a.ready ? "\u97F3\u9891\u5F15\u64CE\u5DF2\u5C31\u7EEA\uFF1B\u662F\u5426\u5B9E\u9645\u542C\u89C1\u4ECD\u8BF7\u8BD5\u542C\u786E\u8BA4\u3002" : "\u70B9\u542F\u7528\u5E76\u8BD5\u542C\uFF0C\u5728\u672C\u6B21\u70B9\u51FB\u4E2D\u5141\u8BB8\u64AD\u653E\u3002");
  if (a.sessionMode === "unsupported" || a.sessionMode === "unavailable") message += " \u6B64\u6D4F\u89C8\u5668\u672A\u786E\u8BA4\u5A92\u4F53\u4F1A\u8BDD\u652F\u6301\uFF1BiPhone\u8BF7\u68C0\u67E5\u9759\u97F3\u5F00\u5173\u3001\u5A92\u4F53\u97F3\u91CF\u548C\u84DD\u7259\u8F93\u51FA\u3002";
  writeText("audio-health", message);
  writeText("sound-audio-health", message);
}
async function enablePracticeAudio() {
  stopSound();
  const engine = audio, token = previewGeneration;
  const ready = engine.prepare([...Object.values(activeSession ? cuePlan : cueControls()), "recorded-bowl-struck"]);
  audioIssue = "";
  renderAudioHealth();
  try {
    await ready;
    if (engine !== audio || token !== previewGeneration) return;
    audioIssue = "";
    if (engine.status().muted || Number($("volume").value) === 0) {
      audioIssue = "\u5F15\u64CE\u5DF2\u542F\u7528\uFF0C\u4F46\u7F51\u9875\u9759\u97F3\u6216\u97F3\u91CF\u4E3A0\uFF1B\u8BF7\u8C03\u6574\u540E\u518D\u8BD5\u542C\u3002";
    } else if (!engine.cue("recorded-bowl-struck")) audioIssue = "\u8FD9\u6B21\u6D4B\u8BD5\u97F3\u672A\u53D1\u51FA\uFF0C\u8BF7\u518D\u6B21\u70B9\u51FB\u542F\u7528\u58F0\u97F3\u3002";
    else audioIssue = "\u5DF2\u8BF7\u6C42\u64AD\u653E\u9882\u94B5\u5F55\u97F3\u6D4B\u8BD5\u97F3\uFF1B\u8BF7\u786E\u8BA4\u662F\u5426\u542C\u89C1\u3002";
    cueReady = engine.status().ready && Object.values(cuePlan).some((v) => v !== "silent");
  } catch (error) {
    if (engine === audio && token === previewGeneration) audioIssue = error.message || "\u97F3\u9891\u542F\u7528\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002";
  } finally {
    renderAudioHealth();
    render();
  }
}
$("settings-enable-audio").onclick = enablePracticeAudio;
$("enable-audio").onclick = enablePracticeAudio;
$("sound-enable-audio").onclick = enablePracticeAudio;
for (const button of document.querySelectorAll("[data-audio-feedback]")) button.onclick = () => {
  audioIssue = button.dataset.audioFeedback === "heard" ? "\u4F60\u5DF2\u786E\u8BA4\u8FD9\u6B21\u6D4B\u8BD5\u97F3\u53EF\u542C\uFF1B\u8BBE\u5907\u8F93\u51FA\u6539\u53D8\u540E\u8BF7\u91CD\u65B0\u8BD5\u542C\u3002" : "\u4ECD\u672A\u542C\u89C1\uFF1F\u8BF7\u68C0\u67E5\u7F51\u9875\u97F3\u91CF\u3001\u8BBE\u5907\u5A92\u4F53\u97F3\u91CF\u3001\u84DD\u7259\u8F93\u51FA\uFF1B\u65E7\u6D4F\u89C8\u5668\u8FD8\u9700\u68C0\u67E5\u9759\u97F3\u5F00\u5173\uFF0C\u518D\u70B9\u542F\u7528\u58F0\u97F3\u3002";
  renderAudioHealth();
};
function backgroundRecordName(record) {
  return !Object.hasOwn(record, "backgroundId") ? "\u672A\u77E5\uFF08\u65E7\u8BB0\u5F55\u672A\u4FDD\u5B58\u80CC\u666F\uFF09" : backgroundName(record.backgroundId);
}
function backgroundName(id) {
  return !id || id === "none" ? "\u65E0\u80CC\u666F" : BACKGROUND_BY_ID[id]?.name || "\u65E7\u80CC\u666F\u5B89\u6392\uFF08\u5F53\u524D\u4E0D\u53EF\u7528\uFF09";
}
function applyBackgroundPreferences(p) {
  if (typeof p.backgroundId !== "string" || !Number.isFinite(p.backgroundVolume) || typeof p.backgroundLoop !== "boolean") throw TypeError("BACKGROUND_PREFERENCES_SCHEMA_REQUIRED");
  backgroundSelection = p.backgroundId;
  backgroundLoopSelection = p.backgroundLoop;
  for (const id of ["background-select", "timer-background"]) $(id).value = p.backgroundId;
  for (const id of ["background-loop", "timer-background-loop"]) $(id).checked = p.backgroundLoop;
  savedBackgroundVolume = p.backgroundVolume;
  setBackgroundVolumeControls(Math.min(savedBackgroundVolume, 25));
  $("background-confirm-volume").hidden = savedBackgroundVolume <= 25;
  $("background-volume-note").hidden = savedBackgroundVolume <= 25;
  $("background-volume-note").textContent = savedBackgroundVolume > 25 ? `\u4E0A\u6B21\u80CC\u666F\u97F3\u91CF${savedBackgroundVolume}%\uFF0C\u672C\u6B21\u5148\u630925%\u6062\u590D\uFF1B\u767E\u5206\u6BD4\u4E0D\u662F\u5206\u8D1D\u3002` : "";
}
function setBackgroundVolumeControls(value) {
  for (const prefix of ["background", "timer-background"]) {
    $(prefix + "-volume").value = String(value);
    writeText(prefix + "-volume-value", value + "%");
  }
  background2.setVolume(value / 100);
}
function stopBackground(reason = "user") {
  backgroundGeneration++;
  backgroundUiIssue = "";
  background2.stop(reason);
  renderBackground();
}
function backgroundBusy() {
  return starting || savingRecord || !!activeSession || !!pendingSession || store.read().unsavedCount > 0;
}
function renderBackground() {
  const a = background2.status(), selected = $("background-select").value || "none", track = BACKGROUND_BY_ID[selected], busy = backgroundBusy();
  for (const id of ["background-select", "timer-background", "background-loop", "timer-background-loop"]) $(id).disabled = busy;
  for (const card of document.querySelectorAll("[data-background-choice]")) {
    card.setAttribute("aria-pressed", String(card.dataset.backgroundChoice === selected));
    card.disabled = busy;
  }
  const gated = a.gated === true || ["priming", "primed"].includes(a.state), labels = { idle: "\u672A\u64AD\u653E", loading: gated ? "\u6B63\u5728\u51C6\u5907\uFF0C\u4FDD\u6301\u9759\u97F3" : "\u6B63\u5728\u52A0\u8F7D\uFF0C\u8BF7\u7A0D\u5019", priming: "\u6B63\u5728\u51C6\u5907\uFF0C\u4FDD\u6301\u9759\u97F3", primed: "\u5DF2\u51C6\u5907\uFF0C\u7B49\u5F85\u8BA1\u65F6\u5F00\u59CB", playing: gated ? "\u5DF2\u51C6\u5907\uFF0C\u4FDD\u6301\u9759\u97F3" : "\u64AD\u653E\u5668\u6B63\u5728\u8FD0\u884C\uFF08\u8BF7\u81EA\u884C\u786E\u8BA4\u662F\u5426\u542C\u89C1\uFF09", paused: "\u5DF2\u6682\u505C\uFF1B\u7EE7\u7EED\u9700\u8981\u624B\u52A8\u70B9\u51FB", stopped: "\u5DF2\u505C\u6B62\uFF1B\u4E0D\u4F1A\u81EA\u52A8\u91CD\u64AD", ended: "\u672C\u66F2\u5DF2\u7ED3\u675F", blocked: "\u6D4F\u89C8\u5668\u672A\u5141\u8BB8\u64AD\u653E", error: "\u914D\u4E50\u6682\u4E0D\u53EF\u7528", fading: "\u6B63\u5728\u6DE1\u51FA\u5E76\u505C\u6B62", closed: "\u64AD\u653E\u5668\u5DF2\u5173\u95ED" };
  let message = backgroundUiIssue || a.error || `${backgroundName(a.activeId || selected)} \xB7 ${labels[a.state] || "\u5C1A\u672A\u64AD\u653E"}`;
  if (a.muted) message += " \xB7 \u7F51\u9875\u5DF2\u9759\u97F3";
  else if (Number($("background-volume").value) === 0) message += " \xB7 \u80CC\u666F\u97F3\u91CF\u4E3A0";
  if (track && selected === a.activeId && a.loop) message += " \xB7 \u6574\u66F2\u5FAA\u73AF";
  writeText("background-status", message);
  writeText("focus-background-plan", `\u6240\u9009\u914D\u4E50\uFF1A${backgroundName(selected)}\u3002${activeSession ? "\u672C\u6B21\u6700\u540E\u64AD\u653E\uFF1A" + backgroundRecordName(activeSession) + "\uFF08\u64AD\u653E\u5668\u72B6\u6001\uFF0C\u4E0D\u4EE3\u8868\u5B8C\u6574\u542C\u5B8C\u6216\u5B9E\u9645\u542C\u89C1\uFF09\u3002" : ""}\u6682\u505C\u3001\u79BB\u9875\u6216\u540E\u53F0\u540E\u505C\u6B62\uFF0C\u8FD4\u56DE\u9700\u624B\u52A8\u64AD\u653E\u3002`);
  const hasMedia = !!a.activeId && !["idle", "stopped", "ended", "closed", "error", "blocked"].includes(a.state) || !!activeSession && selected !== "none";
  $("focus-background").hidden = !hasMedia;
  writeText("focus-background-name", hasMedia ? backgroundName(a.activeId || selected) + " \xB7 " + (a.error || labels[a.state] || a.state) : "");
  $("background-play").disabled = starting || selected === "none";
  $("background-pause").disabled = !["playing", "loading", "priming", "primed"].includes(a.state);
  $("background-resume").disabled = starting || a.state !== "paused";
  $("background-stop").disabled = !a.activeId;
  for (const card of document.querySelectorAll("[data-background-card]")) card.dataset.selected = String(card.dataset.backgroundCard === selected);
  for (const node of document.querySelectorAll("[data-background-state]")) node.textContent = node.dataset.backgroundState === a.activeId ? labels[a.state] || a.state : node.dataset.backgroundState === selected ? "\u5DF2\u9009\u62E9 \xB7 \u4E0D\u81EA\u52A8\u64AD\u653E" : "";
}
function primeBackgroundForTimer() {
  stopBackground("timer-start");
  const id = $("background-select").value;
  if (!id || id === "none") return null;
  const generation = backgroundGeneration;
  let request;
  try {
    request = background2.prime(id, { loop: $("background-loop").checked });
  } catch (error) {
    backgroundUiIssue = error.message || "\u80CC\u666F\u51C6\u5907\u5931\u8D25\uFF1B\u672C\u6B21\u53EF\u4EE5\u9759\u9ED8\u8BA1\u65F6\u3002";
    return null;
  }
  const ready = Promise.resolve(request).then(Boolean, (error) => {
    if (generation === backgroundGeneration) {
      backgroundUiIssue = error.message || "\u80CC\u666F\u51C6\u5907\u5931\u8D25\uFF1B\u672C\u6B21\u7EE7\u7EED\u9759\u9ED8\u3002";
      renderBackground();
    }
    return false;
  });
  return { id, generation, activationToken: request.activationToken, ready };
}
function activateTimerBackground(attempt, startAttempt, sessionId) {
  if (!attempt) return;
  attempt.ready.then((ok) => {
    if (attempt.generation !== backgroundGeneration || startAttempt !== startGeneration || activeSession?.id !== sessionId || timer.snapshot().state !== "running") return;
    if (!ok) {
      const error = background2.status().error;
      stopBackground("prepare-failed");
      backgroundUiIssue = error || "\u80CC\u666F\u672A\u80FD\u51C6\u5907\uFF1B\u8BA1\u65F6\u7EE7\u7EED\uFF0C\u6CA1\u6709\u5207\u6362\u6210\u5176\u4ED6\u58F0\u97F3\u3002";
      renderBackground();
      return;
    }
    if (!background2.activate(attempt.activationToken)) {
      stopBackground("activation-refused");
      backgroundUiIssue = "\u80CC\u666F\u672A\u80FD\u542F\u7528\uFF1B\u8BA1\u65F6\u7EE7\u7EED\uFF0C\u8BF7\u624B\u52A8\u8BD5\u542C\u3002";
      renderBackground();
    }
  }, () => {
  });
}
async function chooseBackground(id) {
  if (backgroundBusy()) {
    for (const field of ["background-select", "timer-background"]) $(field).value = backgroundSelection;
    backgroundUiIssue = "\u8BF7\u5148\u7ED3\u675F\u6216\u5904\u7406\u5F53\u524D\u7EC3\u4E60\uFF0C\u518D\u66F4\u6362\u80CC\u666F\u5B89\u6392\u3002";
    renderBackground();
    return;
  }
  if (id !== "none" && !BACKGROUND_BY_ID[id]) {
    backgroundUiIssue = "\u8FD9\u9996\u80CC\u666F\u6682\u4E0D\u53EF\u7528\uFF0C\u672A\u6539\u53D8\u9009\u62E9\u3002";
    renderBackground();
    return;
  }
  stopBackground("selection-changed");
  backgroundSelection = id;
  for (const field of ["background-select", "timer-background"]) $(field).value = id;
  renderBackground();
  await persistPreferences({ backgroundId: id });
}
$("background-select").onchange = () => chooseBackground($("background-select").value);
$("timer-background").onchange = () => chooseBackground($("timer-background").value);
for (const card of document.querySelectorAll("[data-background-choice]")) card.onclick = () => chooseBackground(card.dataset.backgroundChoice);
for (const prefix of ["background", "timer-background"]) {
  $(prefix + "-volume").oninput = async () => {
    const value = Number($(prefix + "-volume").value);
    if (!Number.isFinite(value) || value < 0 || value > 100) return;
    savedBackgroundVolume = value;
    setBackgroundVolumeControls(value);
    $("background-confirm-volume").hidden = true;
    $("background-volume-note").hidden = true;
    renderBackground();
    await persistPreferences({ backgroundVolume: value });
  };
  $(prefix + "-loop").onchange = async () => {
    if (backgroundBusy()) {
      for (const key of ["background-loop", "timer-background-loop"]) $(key).checked = backgroundLoopSelection;
      renderBackground();
      return;
    }
    const loop = $(prefix + "-loop").checked;
    stopBackground("loop-changed");
    backgroundLoopSelection = loop;
    for (const key of ["background-loop", "timer-background-loop"]) $(key).checked = loop;
    await persistPreferences({ backgroundLoop: loop });
    renderBackground();
  };
}
$("background-confirm-volume").onclick = () => {
  setBackgroundVolumeControls(savedBackgroundVolume);
  $("background-confirm-volume").hidden = true;
  writeText("background-volume-note", "\u5DF2\u91C7\u7528\u4E0A\u6B21\u80CC\u666F\u97F3\u91CF\uFF1B\u4ECD\u9700\u624B\u52A8\u64AD\u653E\u3002");
  renderBackground();
};
$("background-play").onclick = async () => {
  if (starting) {
    backgroundUiIssue = "\u6B63\u5728\u51C6\u5907\u8BA1\u65F6\uFF0C\u8BF7\u7A0D\u5019\uFF1B\u672A\u5F00\u59CB\u65B0\u7684\u8BD5\u542C\u3002";
    renderBackground();
    return;
  }
  const id = $("background-select").value;
  if (id === "none") {
    stopBackground("none-selected");
    return;
  }
  const token = ++backgroundGeneration;
  backgroundUiIssue = "";
  let pending;
  try {
    pending = background2.play(id, { loop: $("background-loop").checked });
    renderBackground();
    const accepted = await pending;
    if (token !== backgroundGeneration) return;
    if (token !== backgroundGeneration) return;
    if (!accepted) backgroundUiIssue = background2.status().error || "\u914D\u4E50\u672A\u80FD\u5F00\u59CB\uFF0C\u8BF7\u91CD\u65B0\u70B9\u51FB\u8BD5\u542C\u3002";
    renderBackground();
  } catch (error) {
    if (token === backgroundGeneration) {
      backgroundUiIssue = error.message || "\u914D\u4E50\u672A\u80FD\u5F00\u59CB\u3002";
      renderBackground();
    }
  }
};
$("background-pause").onclick = () => {
  backgroundGeneration++;
  background2.pause();
  renderBackground();
};
$("background-resume").onclick = async () => {
  if (starting) return;
  const token = ++backgroundGeneration;
  let pending;
  try {
    pending = background2.status().outputEnabled === true ? background2.resume() : background2.play($("background-select").value, { loop: $("background-loop").checked });
    backgroundUiIssue = "";
    renderBackground();
    const accepted = await pending;
    if (token !== backgroundGeneration) return;
    if (!accepted) backgroundUiIssue = background2.status().error || "\u80CC\u666F\u672A\u80FD\u7EE7\u7EED\uFF0C\u8BF7\u91CD\u65B0\u8BD5\u542C\u3002";
    renderBackground();
  } catch (error) {
    if (token === backgroundGeneration) {
      backgroundUiIssue = error.message || "\u80CC\u666F\u672A\u80FD\u7EE7\u7EED\u3002";
      renderBackground();
    }
  }
};
$("focus-retry-background").onclick = () => $("background-play").onclick();
$("background-stop").onclick = () => stopBackground("user");
$("focus-stop-background").onclick = () => stopBackground("user");
background2.subscribe(() => {
  const state = background2.status();
  if (activeSession && state.state === "playing" && state.outputEnabled === true && BACKGROUND_BY_ID[state.activeId] && activeSession.backgroundId !== state.activeId) {
    activeSession.backgroundId = state.activeId;
    checkpoint(true).catch(() => {
    });
  }
  renderBackground();
});
renderBackground();
arrangementTabs = createArrangementTabs({ tabs: document.querySelectorAll("[data-arrangement-tab]"), getPanel: (id) => $(id), onSelect: (id, previous) => {
  if (previous === "cues" && id !== "cues") {
    previewGeneration++;
    if (previewingCue) stopSound();
  }
  if (id === "duration") $("timer-settings").open = true;
  $("timer-dialog").scrollTo?.({ top: 0, behavior: "auto" });
} });
if (arrangementTabs) $("timer-dialog").dataset.tabsReady = "true";
$("zen-audio-help").onclick = () => {
  $("zen-tools").open = true;
  $("enable-audio").focus?.({ preventScroll: true });
};
