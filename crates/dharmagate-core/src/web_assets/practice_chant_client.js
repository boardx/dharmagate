// ../../../../../../../private/tmp/dg-practice-stage/practice/chant/record-receipts.js
var fields = ["id", "rawGroups", "groupSize", "ruleVersion", "startedAt", "endedAt", "timerEnabled", "elapsedSeconds", "minutes", "outcome"];
var recordPayload = (row) => Object.fromEntries(fields.map((key) => [key, row[key]]));
async function recordDigest(row) {
  const bytes = new TextEncoder().encode(JSON.stringify(recordPayload(row)));
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
}
async function resolveRecord({ row, account, group, api, assertScope, submit }) {
  const path = "/groups/" + encodeURIComponent(group) + "/records";
  const digest = await recordDigest(row);
  assertScope();
  const receipt = await api(path + "/" + encodeURIComponent(row.id) + "/receipt", "GET", void 0, account);
  assertScope();
  function matches(value) {
    return value?.account === account && value?.group === group && value?.id === row.id;
  }
  if (!matches(receipt)) throw Error("\u56DE\u6267\u8EAB\u4EFD\u4E0E\u6240\u9009\u8BB0\u5F55\u4E0D\u7B26\uFF0C\u8BF7\u91CD\u65B0\u6838\u5BF9\u3002");
  if (receipt.digest !== null && receipt.digest !== digest) return "conflict";
  if (receipt.status === "allocated" && receipt.digest === digest) return "allocated";
  if (receipt.status !== "absent") throw Error("\u65E0\u6CD5\u786E\u8BA4\u5F53\u524D\u5C0F\u7EC4\u56DE\u6267\u3002");
  if (!submit) return "absent";
  try {
    const result = await api(path, "POST", recordPayload(row), account);
    assertScope();
    if (!matches(result) || result.digest !== digest || result.status !== "allocated") throw Error();
    return result.allocated ? "created" : "allocated";
  } catch {
    throw Error("\u63D0\u4EA4\u56DE\u6267\u672A\u786E\u8BA4\uFF0C\u5DF2\u505C\u6B62\u3002\u8BF7\u5148\u70B9\u201C\u53EA\u8BFB\u6838\u5BF9\u56DE\u6267\u201D\u3002");
  }
}

// ../../../../../../../private/tmp/dg-practice-stage/practice/chant/live.js
function createLiveUpdater({ read, onData, onState = () => {
}, visible: visible2 = () => true, online = () => true, setTimer = setTimeout, clearTimer = clearTimeout, interval = 3e3 } = {}) {
  let timer = null, controller = null, generation = 0, enabled = false, failures = 0;
  const cancel = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
    controller?.abort();
    controller = null;
    generation++;
  };
  function schedule(ms) {
    if (enabled && visible2()) timer = setTimer(() => {
      timer = null;
      void run();
    }, ms);
  }
  async function run() {
    if (!enabled || !visible2()) return;
    if (!online()) {
      onState("offline");
      return;
    }
    const version = ++generation, abort = new AbortController();
    controller = abort;
    onState("updating");
    let timeout = setTimer(() => abort.abort(), 12e3), delay = interval;
    try {
      const value = await read(abort.signal);
      if (!enabled || version !== generation || !visible2()) return;
      await onData(value);
      if (version !== generation) return;
      failures = 0;
      onState("live", value.serverTime);
    } catch (error) {
      if (version !== generation || !enabled) return;
      failures++;
      delay = error?.status === 401 ? 3e4 : Math.min(3e4, interval * 2 ** Math.min(failures - 1, 4));
      onState(error?.status === 401 ? "login" : online() ? "retry" : "offline", error);
    } finally {
      clearTimer(timeout);
      if (version === generation) {
        controller = null;
        schedule(delay);
      }
    }
  }
  return { refresh() {
    enabled = true;
    cancel();
    failures = 0;
    return run();
  }, start() {
    if (enabled) return;
    enabled = true;
    void run();
  }, stop() {
    enabled = false;
    cancel();
    onState("paused");
  }, get active() {
    return enabled;
  } };
}

// ../../../../../../../private/tmp/dg-practice-stage/practice/chant/community-client.js
function mountChantCommunity({ getRecords, onView }) {
  const $2 = (id) => document.getElementById(id), fmt2 = (n) => new Intl.NumberFormat("zh-CN").format(n);
  const initialGroup = new URL(location.href).searchParams.get("group");
  let actor = null, current = null, selectedId = /^[A-Za-z0-9_-]{1,100}$/.test(initialGroup || "") ? initialGroup : null, dirtyPrefs = false, groupsKey = "", membersKey = "", lastSuccess = null;
  const status = $2("chant-community-status"), make2 = (tag, text) => {
    const e = document.createElement(tag);
    if (text !== void 0) e.textContent = text;
    return e;
  }, say2 = (text) => status.textContent = text;
  const setText = (id, text) => {
    if ($2(id).textContent !== text) $2(id).textContent = text;
  };
  const visible2 = () => !document.hidden && !$2("chant-community").hidden;
  function groupURL(id) {
    const u = new URL(location.href);
    if (id) u.searchParams.set("group", id);
    else u.searchParams.delete("group");
    history.replaceState(null, "", u.pathname + u.search + u.hash);
  }
  let receiptEnabled = false, selectionKey = "", busy2 = false;
  function clearIdentity() {
    selectionKey = "";
    receiptEnabled = false;
    $2("chant-upload-rows").replaceChildren();
    actor = null;
    current = null;
    dirtyPrefs = false;
    groupsKey = "";
    membersKey = "";
    $2("chant-group-tools").hidden = true;
    $2("chant-group-detail").hidden = true;
    $2("chant-invite-registration").hidden = false;
    $2("chant-cloud-records").replaceChildren();
    $2("chant-members").replaceChildren();
    $2("chant-group-list").replaceChildren();
    $2("chant-invite-link").value = "";
    setText("chant-group-title", "");
    setText("chant-group-description", "");
    setText("chant-group-total", "");
    setText("chant-cloud-summary", "\u767B\u5F55\u540E\u81EA\u52A8\u6838\u5BF9\u672C\u4EBA\u4E91\u7AEF\u8EAB\u4EFD\uFF1B\u53EF\u8BFB\u53D6\u5DF2\u540C\u6B65\u8BB0\u5F55\u3002");
    setText("chant-community-account", "\u5C1A\u672A\u53D6\u5F97\u6709\u6548\u7684Dharmagate\u767B\u5F55\u8EAB\u4EFD");
    setText("chant-login-state", "\u672C\u673A\u7EC3\u4E60\u53EF\u4E0D\u767B\u5F55\uFF1B\u5C0F\u7EC4\u5171\u4FEE\u9700\u8981\u767B\u5F55\u3002");
    setText("chant-project-real-total", "\u767B\u5F55\u540E\u81EA\u52A8\u8BFB\u53D6\u5171\u540C\u76EE\u6807\u8FDB\u5EA6\u3002");
    $2("chant-project-progress").hidden = true;
    setText("chant-project-percent", "");
    lastSuccess = null;
    setText("chant-live-time", "");
  }
  async function api(path, method = "GET", body, expectedAccount = actor?.id, { signal } = {}) {
    const r = await fetch("/api/chant" + path, { method, credentials: "same-origin", cache: "no-store", signal, headers: method === "GET" ? expectedAccount ? { "X-DG-Chant-Account": expectedAccount } : {} : { "Content-Type": "application/json", "X-DG-Chant": "1", "X-DG-Chant-Account": expectedAccount || "" }, ...body !== void 0 ? { body: JSON.stringify(body) } : {} });
    let data;
    try {
      data = await r.json();
    } catch {
      throw Error("\u5171\u4FEE\u670D\u52A1\u54CD\u5E94\u5F02\u5E38\u3002");
    }
    if (!r.ok) {
      const messages = { COMMUNITY_NOT_CONNECTED: "\u767B\u5F55\u4E0E\u5171\u4FEE\u6570\u636E\u5E93\u5C1A\u672A\u63A5\u5165\uFF1B\u6CA1\u6709\u865A\u6784\u5C0F\u7EC4\u6216\u6210\u5458\u3002", INVITE_UNAVAILABLE: "\u9080\u8BF7\u5DF2\u5931\u6548\u3001\u5C0F\u7EC4\u5DF2\u6EE1\u6216\u5DF2\u5173\u95ED\u3002", OWNER_REQUIRED: "\u6B64\u64CD\u4F5C\u4EC5\u9650\u5F53\u524D\u7EC4\u957F\u3002", OWNER_MUST_CLOSE_GROUP: "\u7EC4\u957F\u8BF7\u4F7F\u7528\u5173\u95ED\u5C0F\u7EC4\uFF1B\u666E\u901A\u6210\u5458\u624D\u53EF\u9000\u51FA\u3002", RECORD_CONFLICT_OR_ACCESS_CHANGED: "\u8BB0\u5F55\u5DF2\u5B58\u5728\u4E14\u5185\u5BB9\u4E0D\u540C\uFF0C\u6216\u8BBF\u95EE\u6743\u9650\u5DF2\u6539\u53D8\uFF1B\u672A\u91CD\u590D\u589E\u52A0\u3002" };
      if (r.status === 401) clearIdentity();
      const e = Error(r.status === 401 ? "\u8BF7\u5148\u4F7F\u7528Dharmagate\u73B0\u6709\u8D26\u6237\u767B\u5F55\u3002\u767B\u5F55\u540E\u8FD4\u56DE\u672C\u9875\u4F1A\u81EA\u52A8\u6838\u5BF9\u3002" : messages[data.error] || "\u5171\u4FEE\u64CD\u4F5C\u672A\u5B8C\u6210\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002");
      e.status = r.status;
      throw e;
    }
    return data;
  }
  const safe2 = (fn) => async (e) => {
    try {
      await fn(e);
    } catch (error) {
      say2(error.message);
    }
  };
  function paintGroup(group) {
    const changed = current?.id !== group?.id;
    current = group;
    if (!group) {
      selectionKey = "";
      $2("chant-upload-rows").replaceChildren();
      $2("chant-group-detail").hidden = true;
      membersKey = "";
      return;
    }
    if (changed) {
      dirtyPrefs = false;
      membersKey = "";
      for (const id of ["chant-invite-output", "chant-confirm-close", "chant-confirm-leave"]) $2(id).hidden = true;
    }
    paintSelection();
    $2("chant-group-detail").hidden = false;
    setText("chant-group-title", group.name);
    setText("chant-group-description", group.description);
    setText("chant-group-total", `\u5C0F\u7EC4\u5DF2\u6388\u6743\u8D21\u732E ${fmt2(group.rawGroups)} \u6B21\u8BB0\u5F55\uFF0C\u6298\u7B97 ${fmt2(group.voices)} \u58F0\u3002`);
    const me = group.members.find((m) => m.id === actor.id);
    if (!dirtyPrefs) {
      $2("chant-share-count").checked = !!me?.share_count;
      $2("chant-contribute-group").checked = !!me?.contribute;
    }
    $2("chant-invite-new").hidden = me?.role !== "owner";
    $2("chant-group-close").hidden = me?.role !== "owner";
    $2("chant-group-leave").hidden = me?.role === "owner";
    const key = JSON.stringify(group.members);
    if (key !== membersKey) {
      membersKey = key;
      const list = $2("chant-members");
      list.replaceChildren();
      for (const m of group.members) {
        const row = make2("div");
        row.className = "list-row";
        row.append(make2("span", (m.name || "\u672A\u8BBE\u7F6E\u663E\u793A\u540D") + (m.id === actor.id ? "\uFF08\u6211\uFF09" : "") + (m.role === "owner" ? " \xB7 \u7EC4\u957F" : "")), make2("span", m.raw_groups === null ? "\u672A\u516C\u5F00\u4E2A\u4EBA\u6570\u91CF" : `${fmt2(m.raw_groups)} \u6B21 / ${fmt2(m.voices)} \u58F0`));
        list.append(row);
      }
    }
  }
  function applySnapshot(data) {
    if (actor && actor.id !== data.user.id) {
      clearIdentity();
      $2("chant-cloud-records").replaceChildren();
    }
    actor = data.user;
    receiptEnabled = data.capabilities?.recordReceipts === "chant-record-receipts-v1";
    $2("chant-group-tools").hidden = false;
    $2("chant-invite-registration").hidden = true;
    setText("chant-community-account", "\u5F53\u524D\u767B\u5F55\uFF1A" + actor.name);
    setText("chant-login-state", "Dharmagate\u5F53\u524D\u8D26\u6237\uFF1A" + actor.name);
    const key = JSON.stringify(data.groups);
    if (key !== groupsKey) {
      groupsKey = key;
      const list = $2("chant-group-list");
      list.replaceChildren();
      if (!data.groups.length) list.append(make2("p", "\u4F60\u8FD8\u6CA1\u6709\u52A0\u5165\u5C0F\u7EC4\u3002\u53EF\u4EE5\u521B\u5EFA\u4E00\u4E2A\uFF0C\u6216\u8F93\u5165\u9080\u8BF7\u540E\u786E\u8BA4\u52A0\u5165\u3002"));
      for (const g of data.groups) {
        const b = make2("button", `${g.name} \xB7 ${g.member_count}\u4F4D\u6210\u5458`);
        b.type = "button";
        b.dataset.group = g.id;
        b.onclick = safe2(() => openGroup(g.id));
        list.append(b);
      }
    }
    for (const b of $2("chant-group-list").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.group === selectedId));
    const { project, target } = data, voices = project.voices;
    setText("chant-project-real-total", `\u9879\u76EE\u5DF2\u6388\u6743\u7D2F\u8BA1 ${fmt2(project.rawGroups)} \u6B21\u8BB0\u5F55\uFF0C\u6298\u7B97 ${fmt2(voices)} \u58F0\uFF08\u540C\u4E00\u8BB0\u5F55\u8DE8\u7EC4\u4E0D\u91CD\u590D\uFF09\u3002`);
    const progress = $2("chant-project-progress");
    progress.hidden = false;
    progress.max = target;
    progress.value = Math.min(target, voices);
    const percent = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 10 }).format(Math.min(100, voices / target * 100));
    setText("chant-project-percent", `${percent}% \xB7 \u76EE\u6807 ${fmt2(target)} \u58F0 \xB7 \u8FD8\u5DEE ${fmt2(Math.max(0, target - voices))} \u58F0`);
    if (selectedId && !data.group) {
      selectedId = null;
      groupURL(null);
      say2("\u539F\u5C0F\u7EC4\u5DF2\u5173\u95ED\u3001\u5DF2\u9000\u51FA\u6216\u4E0D\u518D\u53EF\u7528\u3002");
    }
    paintGroup(data.group);
    if (!selectedId && data.groups.length === 1) {
      selectedId = data.groups[0].id;
      groupURL(selectedId);
      queueMicrotask(() => void live.refresh());
    }
    lastSuccess = data.serverTime;
    setText("chant-live-time", "\u6700\u8FD1\u6838\u5BF9\uFF1A" + new Date(lastSuccess).toLocaleTimeString("zh-CN") + "\uFF1B\u540E\u53F0\u6682\u505C\uFF0C\u56DE\u5230\u524D\u53F0\u7ACB\u5373\u8865\u9F50\u3002");
  }
  const live = createLiveUpdater({ read: (signal) => api("/live" + (selectedId ? "?group=" + encodeURIComponent(selectedId) : ""), "GET", void 0, void 0, { signal }), onData: applySnapshot, visible: visible2, online: () => navigator.onLine !== false, onState(state) {
    const labels = { live: "\u81EA\u52A8\u66F4\u65B0\u4E2D \xB7 \u6BCF3\u79D2\u6838\u5BF9", updating: lastSuccess ? "\u81EA\u52A8\u66F4\u65B0\u4E2D \xB7 \u6BCF3\u79D2\u6838\u5BF9" : "\u6B63\u5728\u6838\u5BF9\u6700\u65B0\u6570\u636E\u2026", offline: "\u5F53\u524D\u79BB\u7EBF\uFF1B\u663E\u793A\u4E0A\u6B21\u7ED3\u679C\uFF0C\u8054\u7F51\u540E\u81EA\u52A8\u6062\u590D", retry: "\u8FDE\u63A5\u6682\u65F6\u4E0D\u7A33\u5B9A\uFF1B\u4FDD\u7559\u4E0A\u6B21\u7ED3\u679C\uFF0C\u6B63\u5728\u81EA\u52A8\u91CD\u8BD5", login: "\u8BF7\u5148\u767B\u5F55\uFF1B\u8FD4\u56DE\u672C\u9875\u540E\u81EA\u52A8\u6062\u590D", paused: "\u81EA\u52A8\u66F4\u65B0\u5DF2\u6682\u505C\uFF1B\u8FD4\u56DE\u5171\u4FEE\u9875\u9762\u540E\u6062\u590D" };
    setText("chant-live-state", labels[state] || "");
    if (state === "login") clearIdentity();
  } });
  async function load() {
    return live.refresh();
  }
  async function openGroup(id) {
    selectedId = id;
    groupURL(id);
    if (current?.id !== id) paintGroup(null);
    await load();
    if (current?.id === id) say2("\u6210\u5458\u6765\u81EADharmagate\u767B\u5F55\u8D26\u6237\uFF1B\u6570\u91CF\u6309\u5404\u81EA\u6388\u6743\u81EA\u52A8\u66F4\u65B0\u3002");
  }
  for (const id of ["chant-share-count", "chant-contribute-group"]) $2(id).addEventListener("change", () => {
    dirtyPrefs = true;
  });
  const wake = () => {
    if (visible2()) void live.refresh();
    else live.stop();
  };
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("focus", wake);
  window.addEventListener("online", wake);
  window.addEventListener("offline", wake);
  window.addEventListener("pagehide", () => live.stop());
  window.addEventListener("pageshow", wake);
  $2("chant-community-refresh").onclick = () => void load();
  $2("chant-create-group").onsubmit = safe2(async (e) => {
    e.preventDefault();
    const b = $2("chant-create-submit");
    b.disabled = true;
    try {
      const data = await api("/groups", "POST", { name: $2("chant-group-name").value, description: $2("chant-group-note").value });
      await load();
      await openGroup(data.id);
      say2("\u5C0F\u7EC4\u5DF2\u521B\u5EFA\uFF0C\u76EE\u524D\u53EA\u6709\u4F60\u4E00\u4F4D\u6210\u5458\u3002\u751F\u6210\u9080\u8BF7\u540E\uFF0C\u53EF\u8BF7\u5176\u4ED6\u5DF2\u767B\u5F55\u7528\u6237\u786E\u8BA4\u52A0\u5165\u3002");
    } finally {
      b.disabled = false;
    }
  });
  $2("chant-join-form").onsubmit = safe2(async (e) => {
    e.preventDefault();
    let token2 = $2("chant-invite-token").value.trim();
    try {
      if (token2.includes("://")) token2 = new URLSearchParams(new URL(token2).hash.slice(1)).get("join") || "";
    } catch {
      token2 = "";
    }
    if (!/^[A-Za-z0-9_-]{43}$/.test(token2)) {
      say2("\u8BF7\u8F93\u5165\u6709\u6548\u9080\u8BF7\u94FE\u63A5\u621643\u4F4D\u9080\u8BF7\u7801\u3002");
      return;
    }
    const data = await api("/join", "POST", { token: token2 });
    $2("chant-invite-token").value = "";
    if (location.hash.startsWith("#join=")) history.replaceState(null, "", location.pathname + location.search);
    await load();
    await openGroup(data.id);
    say2("\u5DF2\u52A0\u5165\u3002\u9ED8\u8BA4\u4E0D\u516C\u5F00\u4E2A\u4EBA\u8BA1\u6570\uFF0C\u4E5F\u4E0D\u8D21\u732E\u6570\u91CF\uFF1B\u53EF\u5728\u5C0F\u7EC4\u8BBE\u7F6E\u4E2D\u81EA\u4E3B\u9009\u62E9\u3002");
  });
  $2("chant-invite-new").onclick = safe2(async () => {
    if (!current) return;
    const data = await api("/groups/" + current.id + "/invite", "POST", {});
    $2("chant-invite-link").value = new URL(data.path, location.origin).href;
    $2("chant-invite-output").hidden = false;
    $2("chant-invite-expiry").textContent = "7\u5929\u5185\u6709\u6548\uFF0C\u53EF\u9080\u8BF7\u5DF2\u6709\u8D26\u53F7\u6216\u65B0\u540C\u4FEE\u51ED\u9080\u8BF7\u6CE8\u518C\uFF1B\u6700\u591A50\u6B21\u6CE8\u518C\u3002\u751F\u6210\u65B0\u9080\u8BF7\u4F1A\u64A4\u9500\u4E4B\u524D\u7684\u94FE\u63A5\u3002\u8BF7\u4EC5\u5206\u4EAB\u7ED9\u60F3\u9080\u8BF7\u7684\u4EBA\u3002";
  });
  $2("chant-copy-invite").onclick = safe2(async () => {
    await navigator.clipboard.writeText($2("chant-invite-link").value);
    say2("\u9080\u8BF7\u94FE\u63A5\u5DF2\u590D\u5236\uFF1B\u5C1A\u672A\u53D1\u9001\u7ED9\u4EFB\u4F55\u4EBA\u3002");
  });
  $2("chant-save-group-preferences").onclick = safe2(async () => {
    if (!current) return;
    await api("/groups/" + current.id + "/preferences", "POST", { shareCount: $2("chant-share-count").checked, contribute: $2("chant-contribute-group").checked });
    dirtyPrefs = false;
    await openGroup(current.id);
    say2("\u5C0F\u7EC4\u5C55\u793A\u4E0E\u8D21\u732E\u9009\u62E9\u5DF2\u4FDD\u5B58\u3002\u5173\u95ED\u8D21\u732E\u6216\u9000\u51FA\u540E\uFF0C\u6B64\u7EC4\u6709\u6548\u8D21\u732E\u4F1A\u968F\u4E4B\u64A4\u56DE\u3002");
  });
  async function cloudRecords() {
    const accountId = actor?.id;
    let after = "", rows = [];
    do {
      const data = await api("/records" + (after ? "?after=" + encodeURIComponent(after) : ""));
      if (data.userId !== accountId || actor?.id !== accountId) throw Error("\u767B\u5F55\u8D26\u53F7\u5DF2\u53D8\u5316\uFF0C\u8BF7\u5237\u65B0\u540E\u91CD\u65B0\u8BFB\u53D6\u3002");
      rows.push(...data.records);
      after = data.next || "";
      if (rows.length > 5e4) throw Error("\u4E91\u7AEF\u8BB0\u5F55\u8F83\u591A\uFF0C\u8BF7\u7A0D\u540E\u5206\u6279\u67E5\u770B\u3002");
    } while (after);
    return rows;
  }
  $2("chant-cloud-refresh").onclick = safe2(async () => {
    const rows = await cloudRecords(), list = $2("chant-cloud-records");
    list.replaceChildren();
    $2("chant-cloud-summary").textContent = `\u672C\u4EBA\u4E91\u7AEF\u5171${rows.length}\u6BB5\u7EC3\u4E60\uFF0C${fmt2(rows.reduce((n, r) => n + r.rawGroups, 0) * 10)}\u58F0\u3002\u4E0B\u5217\u5C55\u793A\u6700\u8FD120\u6BB5\uFF0C\u4E0D\u5305\u542B\u5176\u4ED6\u4EBA\u7684\u8BB0\u5F55\u3002`;
    for (const r of rows.sort((a, b) => b.startedAt - a.startedAt).slice(0, 20)) list.append(make2("p", `${new Date(r.startedAt).toLocaleString("zh-CN")} \xB7 ${fmt2(r.rawGroups)}\u6B21\u8BB0\u5F55 / ${fmt2(r.rawGroups * 10)}\u58F0`));
  });
  function paintSelection() {
    const rows = getRecords(), list = $2("chant-upload-rows");
    const key = JSON.stringify([actor?.id, current?.id, receiptEnabled, rows]);
    if (key !== selectionKey) {
      selectionKey = key;
      list.replaceChildren();
      if (!receiptEnabled) list.append(make2("p", "\u5171\u4FEE\u5BBF\u4E3B\u5C1A\u672A\u63D0\u4F9B\u53EF\u67E5\u56DE\u6267\u3002"));
      else if (!rows.length) list.append(make2("p", "\u672C\u673A\u8FD8\u6CA1\u6709\u5DF2\u7ED3\u675F\u7684\u8BB0\u5F55\u3002"));
      else for (const row of rows) {
        const label = make2("label"), input = make2("input");
        input.type = "checkbox";
        input.value = row.id;
        label.append(input, document.createTextNode(new Date(row.startedAt).toLocaleString("zh-CN") + " \xB7 " + fmt2(row.rawGroups) + "\u6B21 "), make2("span", ""));
        list.append(label);
      }
    }
    for (const id of ["chant-group-check", "chant-group-upload"]) $2(id).disabled = busy2 || !receiptEnabled || !rows.length;
  }
  async function reconcile(submit) {
    if (busy2 || !actor || !current || !receiptEnabled) return;
    const account = actor.id, group = current.id, stamp = selectionKey;
    const selected = new Map([...$2("chant-upload-rows").querySelectorAll("input:checked")].map((el) => [el.value, el]));
    const rows = getRecords().filter((row) => selected.has(row.id));
    if (!rows.length) {
      say2("\u8BF7\u5148\u9009\u4E2D\u5C5E\u4E8E\u672C\u4EBA\u7684\u8BB0\u5F55\u3002");
      return;
    }
    const counts = { allocated: 0, absent: 0, conflict: 0, created: 0 };
    const assertScope = () => {
      if (actor?.id !== account || current?.id !== group || selectionKey !== stamp || !receiptEnabled) throw Error("\u8D26\u6237\u3001\u5C0F\u7EC4\u6216\u8BB0\u5F55\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u9009\u62E9\u3002");
    };
    busy2 = true;
    paintSelection();
    try {
      for (const row of rows) {
        const result = await resolveRecord({ row, account, group, api, assertScope, submit });
        assertScope();
        selected.get(row.id).parentElement.lastElementChild.textContent = { allocated: "\u5DF2\u6709\u56DE\u6267", absent: "\u5C1A\u672A\u5173\u8054", conflict: "\u540C\u7F16\u53F7\u5185\u5BB9\u51B2\u7A81", created: "\u5DF2\u5173\u8054" }[result];
        counts[result]++;
      }
      say2("\u6240\u9009 " + rows.length + " \u6761\uFF1A\u5DF2\u6709\u56DE\u6267 " + counts.allocated + "\uFF0C\u5C1A\u672A\u5173\u8054 " + counts.absent + "\uFF0C\u672C\u6B21\u65B0\u589E\u5173\u8054 " + counts.created + "\uFF0C\u5185\u5BB9\u51B2\u7A81 " + counts.conflict + "\u3002");
    } finally {
      busy2 = false;
      if (current) paintSelection();
    }
  }
  $2("chant-group-check").onclick = safe2(() => reconcile(false));
  $2("chant-group-upload").onclick = safe2(() => reconcile(true));
  $2("chant-group-leave").onclick = () => {
    $2("chant-confirm-leave").hidden = false;
  };
  $2("chant-group-close").onclick = () => {
    $2("chant-confirm-close").hidden = false;
  };
  $2("chant-cancel-leave").onclick = () => {
    $2("chant-confirm-leave").hidden = true;
  };
  $2("chant-cancel-close").onclick = () => {
    $2("chant-confirm-close").hidden = true;
  };
  for (const action of ["leave", "close"]) $2("chant-apply-" + action).onclick = safe2(async () => {
    if (!current) return;
    await api("/groups/" + current.id + "/" + action, "POST", {});
    current = null;
    await load();
    say2(action === "close" ? "\u5C0F\u7EC4\u5DF2\u5173\u95ED\uFF0C\u9080\u8BF7\u5931\u6548\uFF1B\u4E2A\u4EBA\u8BB0\u5F55\u4ECD\u5F52\u672C\u4EBA\u3002" : "\u5DF2\u9000\u51FA\u5C0F\u7EC4\uFF1B\u4E0D\u518D\u516C\u5F00\u8BA1\u6570\u6216\u8D21\u732E\u5230\u6B64\u7EC4\u3002");
  });
  $2("chant-register-form").onsubmit = safe2(async (e) => {
    e.preventDefault();
    let token2 = $2("chant-register-invite").value.trim();
    try {
      if (token2.includes("://")) token2 = new URLSearchParams(new URL(token2).hash.slice(1)).get("join") || "";
    } catch {
      token2 = "";
    }
    if (!/^[A-Za-z0-9_-]{43}$/.test(token2)) {
      say2("\u9700\u8981\u6709\u6548\u9080\u8BF7\u624D\u80FD\u6CE8\u518C\u3002");
      return;
    }
    const b = $2("chant-register-submit");
    b.disabled = true;
    try {
      const r = await fetch("/auth-v2/invite/request", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-DG-Auth": "1" }, body: JSON.stringify({ email: $2("chant-register-email").value.trim(), inviteToken: token2 }) });
      if (r.status !== 202) throw Error("\u9A8C\u8BC1\u7533\u8BF7\u672A\u5B8C\u6210\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002");
      $2("chant-register-status").textContent = "\u7533\u8BF7\u5DF2\u63A5\u6536\u3002\u82E5\u9080\u8BF7\u4E0E\u90AE\u7BB1\u7B26\u5408\u6761\u4EF6\uFF0C\u4F1A\u6536\u523010\u5206\u949F\u5185\u6709\u6548\u7684\u9A8C\u8BC1\u94FE\u63A5\u3002\u8BF7\u5728\u5F53\u524D\u6D4F\u89C8\u5668\u786E\u8BA4\uFF1B\u786E\u8BA4\u6210\u529F\u540E\u8FD4\u56DE\u672C\u9875\u5237\u65B0\u767B\u5F55\u72B6\u6001\uFF0C\u518D\u786E\u8BA4\u52A0\u5165\u5C0F\u7EC4\u3002";
    } finally {
      b.disabled = false;
    }
  });
  const token = new URLSearchParams(location.hash.slice(1)).get("join");
  if (token) {
    $2("chant-invite-token").value = token;
    $2("chant-register-invite").value = token;
    onView("community");
    say2("\u8FD9\u662F\u52A0\u5165\u9080\u8BF7\u3002\u8BF7\u5148\u767B\u5F55\uFF0C\u518D\u9605\u8BFB\u8BF4\u660E\u5E76\u786E\u8BA4\u52A0\u5165\uFF1B\u4E0D\u4F1A\u81EA\u52A8\u52A0\u5165\u3002");
  }
  return { refresh: load, setActive(active2) {
    if (active2) void load();
    else live.stop();
  } };
}

// ../../../../../../../private/tmp/dg-practice-stage/practice/timer-model.js
function minutesValue(value) {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (!Number.isInteger(n) || n < 1 || n > 180) throw new RangeError("\u8BF7\u8BBE\u7F6E1\u81F3180\u5206\u949F\u7684\u6574\u6570\u65F6\u957F");
  return n;
}
function createMeditationTimer({ wallNow = Date.now, monotonicNow = () => globalThis.performance.now() } = {}) {
  let state = "idle", duration = 12e5, preparation = 1e4, remaining = duration + preparation, deadline = null, interval = 0, baseline = null, clockUncertain = false, clockReason = null;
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
      if (now !== void 0) remaining = Math.max(0, Math.min(duration + preparation, deadline - now));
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
    const meditationRemaining = Math.min(duration, remaining), preparing = remaining > duration;
    return { state, phase: state === "idle" ? "ready" : preparing ? "preparation" : state === "finished" ? "finished" : "meditation", remainingMs: remaining, phaseRemainingMs: state === "idle" ? duration : preparing ? remaining - duration : meditationRemaining, durationMs: duration, preparationMs: preparation, preparationRemainingMs: Math.max(0, remaining - duration), meditationElapsedMs: duration - meditationRemaining, lastConfirmedElapsedMs: duration - meditationRemaining, clockUncertain, clockReason, intervalsCompleted: interval ? Math.floor((duration - meditationRemaining) / interval) : 0, progress: (duration + preparation - remaining) / (duration + preparation) };
  }
  return { snapshot, restore({ elapsedSeconds, preparationRemainingMs = 0 }) {
    if (!Number.isInteger(elapsedSeconds) || elapsedSeconds < 0 || elapsedSeconds >= duration / 1e3 || !finite(preparationRemainingMs) || preparationRemainingMs < 0 || preparationRemainingMs > preparation || elapsedSeconds > 0 && preparationRemainingMs > 0) throw Error("INVALID_CHECKPOINT");
    if (state === "running" || state === "paused") throw Error("TIMER_ALREADY_ACTIVE");
    remaining = duration - elapsedSeconds * 1e3 + preparationRemainingMs;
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
    duration = nextDuration;
    preparation = Number(preparationSeconds) * 1e3;
    interval = v * 6e4;
    remaining = duration + preparation;
    state = "idle";
    deadline = null;
    baseline = null;
    clockUncertain = false;
    clockReason = null;
    return snapshot();
  }, start(now) {
    if (!["idle", "finished"].includes(state)) throw Error("TIMER_ALREADY_ACTIVE");
    remaining = duration + preparation;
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
    remaining = duration + preparation;
    deadline = null;
    baseline = null;
    state = "idle";
    clockUncertain = false;
    clockReason = null;
    return snapshot(now);
  } };
}

// ../../../../../../../private/tmp/dg-practice-stage/practice/chant/model.js
var CHANT_RULE = Object.freeze({ version: "ten-v1", groupSize: 10, target: 1e12, maxGroups: 1e6 });
var CHANT_STORAGE_KEY = "dharmagate.chant.ten-v1";
function recitations(groups) {
  if (!Number.isSafeInteger(groups) || groups < 0 || groups > CHANT_RULE.maxGroups) throw Error("INVALID_GROUP_COUNT");
  return groups * 10;
}
var timestamp = (value) => Number.isSafeInteger(value) && value > 0 && value <= 864e13;
function validRecord(r) {
  return !!r && typeof r.id === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(r.id) && Number.isSafeInteger(r.rawGroups) && r.rawGroups >= 0 && r.rawGroups <= CHANT_RULE.maxGroups && r.groupSize === 10 && r.ruleVersion === CHANT_RULE.version && timestamp(r.startedAt) && timestamp(r.endedAt) && r.endedAt >= r.startedAt && typeof r.timerEnabled === "boolean" && Number.isInteger(r.elapsedSeconds) && r.elapsedSeconds >= 0 && r.elapsedSeconds <= 10800 && Number.isInteger(r.minutes) && r.minutes >= 1 && r.minutes <= 180 && ["completed", "ended"].includes(r.outcome);
}
function validDraft(d) {
  return !!d && typeof d.id === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(d.id) && timestamp(d.startedAt) && Number.isInteger(d.rawGroups) && d.rawGroups >= 0 && d.rawGroups <= CHANT_RULE.maxGroups && typeof d.timerEnabled === "boolean" && Number.isInteger(d.minutes) && d.minutes >= 1 && d.minutes <= 180 && [0, 10, 30].includes(d.preparationSeconds) && Number.isInteger(d.elapsedSeconds) && d.elapsedSeconds >= 0 && d.elapsedSeconds < d.minutes * 60 && Number.isFinite(d.preparationRemainingMs) && d.preparationRemainingMs >= 0 && d.preparationRemainingMs <= d.preparationSeconds * 1e3 && !(d.elapsedSeconds > 0 && d.preparationRemainingMs > 0);
}
function emptyState() {
  return { version: 2, ruleVersion: CHANT_RULE.version, records: [], draft: null, goalVoices: 5e3, recordHistory: true };
}
function validateState(s) {
  return !!s && (s.version === 1 && !Object.hasOwn(s, "recordHistory") || s.version === 2 && typeof s.recordHistory === "boolean") && s.ruleVersion === CHANT_RULE.version && Array.isArray(s.records) && s.records.length <= 5e3 && s.records.every(validRecord) && new Set(s.records.map((r) => r.id)).size === s.records.length && (s.draft === null || validDraft(s.draft)) && Number.isSafeInteger(s.goalVoices) && s.goalVoices >= 0 && s.goalVoices <= 1e9 && s.goalVoices % 10 === 0;
}
function createChantSession({ timer = createMeditationTimer(), now = Date.now } = {}) {
  let state = "idle", session3 = null, rawGroups = 0;
  function snapshot() {
    const t = session3?.timerEnabled ? timer.snapshot() : null;
    if (t?.state === "finished") state = "finished";
    else if (t?.state === "paused") state = "paused";
    return { state, rawGroups, voices: recitations(rawGroups), session: session3 ? { ...session3 } : null, timer: t, canCount: state === "running" && (!t || t.phase === "meditation") && rawGroups < CHANT_RULE.maxGroups };
  }
  function configure(s) {
    if (!validDraft({ ...s, rawGroups: 0, elapsedSeconds: 0, preparationRemainingMs: 0 })) throw Error("INVALID_CHANT_SESSION");
    if (s.timerEnabled) timer.configure({ minutes: s.minutes, preparationSeconds: s.preparationSeconds, intervalMinutes: 0 });
  }
  return {
    snapshot,
    start({ id, minutes = 20, preparationSeconds = 0, timerEnabled = true } = {}) {
      if (state !== "idle") throw Error("SESSION_ACTIVE");
      const next = { id, startedAt: now(), minutes, preparationSeconds, timerEnabled };
      configure(next);
      session3 = next;
      rawGroups = 0;
      state = "running";
      if (timerEnabled) timer.start();
      return snapshot();
    },
    restore(draft) {
      if (state !== "idle" || !validDraft(draft)) throw Error("INVALID_DRAFT");
      configure(draft);
      session3 = { id: draft.id, startedAt: draft.startedAt, minutes: draft.minutes, preparationSeconds: draft.preparationSeconds, timerEnabled: draft.timerEnabled };
      rawGroups = draft.rawGroups;
      state = "paused";
      if (session3.timerEnabled) timer.restore({ elapsedSeconds: draft.elapsedSeconds, preparationRemainingMs: draft.preparationRemainingMs });
      return snapshot();
    },
    increment() {
      if (!snapshot().canCount) throw Error("COUNT_NOT_AVAILABLE");
      rawGroups++;
      return snapshot();
    },
    undo() {
      if (!["running", "paused"].includes(snapshot().state) || rawGroups === 0) throw Error("UNDO_NOT_AVAILABLE");
      rawGroups--;
      return snapshot();
    },
    pause() {
      if (snapshot().state === "running") {
        if (session3.timerEnabled) timer.pause();
        state = "paused";
      }
      return snapshot();
    },
    resume() {
      if (snapshot().state !== "paused") throw Error("SESSION_NOT_PAUSED");
      if (session3.timerEnabled) timer.resume();
      state = "running";
      return snapshot();
    },
    draft() {
      const s = snapshot();
      if (!session3 || !["running", "paused"].includes(s.state)) return null;
      return { ...session3, rawGroups, elapsedSeconds: Math.floor((s.timer?.meditationElapsedMs || 0) / 1e3), preparationRemainingMs: s.timer?.preparationRemainingMs || 0 };
    },
    finish() {
      const s = snapshot();
      if (!session3 || s.state === "idle") throw Error("NO_ACTIVE_SESSION");
      const r = { ...session3, endedAt: Math.max(session3.startedAt, now()), rawGroups, groupSize: 10, ruleVersion: CHANT_RULE.version, elapsedSeconds: Math.floor((s.timer?.meditationElapsedMs || 0) / 1e3), outcome: s.state === "finished" ? "completed" : "ended" };
      delete r.preparationSeconds;
      if (!validRecord(r)) throw Error("INVALID_RECORD");
      if (session3.timerEnabled) timer.finish();
      session3 = null;
      rawGroups = 0;
      state = "idle";
      return r;
    }
  };
}
function createChantStore({ storage: storage2, locks } = {}) {
  let memory = emptyState(), warning = "", durable = !!(storage2 && locks?.request), protectedData = false;
  function load() {
    if (!durable) return;
    try {
      const raw = storage2.getItem(CHANT_STORAGE_KEY);
      if (raw === null) {
        memory = emptyState();
        return;
      }
      const s = JSON.parse(raw);
      if (!validateState(s)) throw Error("INVALID_STATE");
      memory = { ...structuredClone(s), version: 2, recordHistory: s.version === 1 ? true : s.recordHistory };
      if (!memory.recordHistory) memory.draft = null;
      if (memory.draft && memory.records.some((r) => r.id === memory.draft.id)) memory.draft = null;
    } catch {
      protectedData = true;
      durable = false;
      warning = "\u539F\u6709\u5FF5\u4F5B\u6570\u636E\u65E0\u6CD5\u8BFB\u53D6\uFF0C\u5DF2\u4FDD\u7559\u539F\u59CB\u5B57\u8282\uFF1B\u672C\u9875\u6682\u5728\u5185\u5B58\u4E2D\u8BB0\u5F55\u3002";
    }
  }
  if (!durable) warning = "\u65E0\u6CD5\u4F7F\u7528\u672C\u673A\u6301\u4E45\u4FDD\u5B58\u6216\u8DE8\u9875\u9501\uFF1B\u672C\u9875\u4EC5\u5185\u5B58\u8BB0\u5F55\uFF0C\u8BF7\u53CA\u65F6\u5BFC\u51FA\u3002";
  else load();
  const read = () => ({ state: structuredClone(memory), durable, warning, protectedData });
  async function update(op, failureWarning = "\u5FF5\u4F5B\u8BB0\u5F55\u672A\u80FD\u5199\u5165\u672C\u673A\uFF0C\u5F53\u524D\u4EC5\u4FDD\u7559\u5185\u5B58\uFF1B\u8BF7\u5BFC\u51FA\u5907\u4EFD\u3002") {
    const run = () => {
      if (durable) load();
      const next = structuredClone(memory);
      op(next);
      if (!validateState(next)) throw Error("INVALID_UPDATE");
      if (JSON.stringify(next) === JSON.stringify(memory)) return read();
      memory = next;
      if (durable) {
        try {
          storage2.setItem(CHANT_STORAGE_KEY, JSON.stringify(next));
        } catch {
          durable = false;
          warning = failureWarning;
        }
      }
      return read();
    };
    if (durable) {
      try {
        return await locks.request("dharmagate.chant.data", { mode: "exclusive" }, run);
      } catch (error) {
        if (["INVALID_UPDATE", "INVALID_RECORD", "HISTORY_LIMIT", "INVALID_RECORD_ID", "INVALID_HISTORY_SETTING"].includes(error.message)) throw error;
        throw Error("LOCAL_LOCK_FAILED");
      }
    }
    return run();
  }
  return { read, refresh: () => update(() => {
  }), setHistoryEnabled: (enabled) => update((s) => {
    if (typeof enabled !== "boolean") throw Error("INVALID_HISTORY_SETTING");
    s.recordHistory = enabled;
    if (!enabled) s.draft = null;
  }, enabled ? void 0 : "\u5173\u95ED\u672C\u673A\u4FDD\u5B58\u672A\u80FD\u6301\u4E45\u5316\uFF1B\u672C\u9875\u5DF2\u505C\u6B62\u4FDD\u5B58\uFF0C\u4F46\u65E7\u8BBE\u7F6E\u548C\u6062\u590D\u8349\u7A3F\u53EF\u80FD\u4ECD\u5728\u672C\u673A\u3002\u8BF7\u4E0D\u8981\u628A\u91CD\u8F7D\u5F53\u4F5C\u5173\u95ED\u6210\u529F\u3002"), deleteRecord: (id) => update((s) => {
    if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) throw Error("INVALID_RECORD_ID");
    s.records = s.records.filter((r) => r.id !== id);
  }), clearHistory: () => update((s) => {
    s.records = [];
  }), setDraft: (d) => update((s) => {
    s.draft = !s.recordHistory || d && s.records.some((r) => r.id === d.id) ? null : d;
  }), save: (r) => update((s) => {
    if (!validRecord(r)) throw Error("INVALID_RECORD");
    if (s.recordHistory && !s.records.some((x) => x.id === r.id)) {
      if (s.records.length >= 5e3) throw Error("HISTORY_LIMIT");
      s.records.push(structuredClone(r));
    }
    if (s.draft?.id === r.id) s.draft = null;
  }), setGoal: (n) => update((s) => {
    s.goalVoices = n;
  }) };
}
function localDate(ms, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);
}
function summarize(records, { now = Date.now(), days = 7, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone } = {}) {
  const today = localDate(now, timeZone), dates = Array.from({ length: days }, (_, i) => {
    const d = /* @__PURE__ */ new Date(today + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() - (days - 1 - i));
    return d.toISOString().slice(0, 10);
  }), daily = dates.map((date) => {
    const rows = records.filter((r) => localDate(r.startedAt, timeZone) === date);
    const groups = rows.reduce((n, r) => n + r.rawGroups, 0);
    return { date, rawGroups: groups, voices: groups * 10, observed: rows.length > 0 };
  }), observed = daily.filter((d) => d.observed), voices = observed.reduce((n, d) => n + d.voices, 0);
  return { today, dates, daily, voices, rawGroups: voices / 10, observedDays: observed.length, mean: observed.length ? voices / observed.length : null, totalGroups: records.reduce((n, r) => n + r.rawGroups, 0), todayGroups: daily.at(-1).rawGroups };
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
var timestamp2 = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 864e13;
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
  if (!keys(value, version < 7 ? sessionKeys.filter((k) => k !== "backgroundId") : sessionKeys, sessionKeys.filter((k) => k !== "backgroundId")) || Object.hasOwn(value, "backgroundId") && !background(value.backgroundId) || !identifier(value.id) || !timestamp2(value.startedAt) || !timestamp2(value.endedAt) || value.endedAt < value.startedAt || !integer(value.plannedSeconds, 1, 10800) || !seconds(value.elapsedSeconds) || value.elapsedSeconds > value.plannedSeconds || value.outcome === "completed" && value.elapsedSeconds !== value.plannedSeconds || !["completed", "ended", "interrupted"].includes(value.outcome) || !practice(value.practiceId) || !sound(value.sound, version)) fail("INVALID_SESSION");
  return clone(value);
}
function active(value, legacy = false, version = VERSION) {
  if (![1, 2, 3, 4, 5, 6, 7].includes(version)) fail("INVALID_VERSION");
  if (value === null) return null;
  if (legacy && object(value)) {
    if (!Object.hasOwn(value, "cuePlan") && !Object.hasOwn(value, "legacyCuePlan")) value = { ...value, cuePlan: { startCue: "silent", intervalCue: "silent", endCue: "silent" }, legacyCuePlan: true };
    if (!Object.hasOwn(value, "preparationRemainingMs") && !Object.hasOwn(value, "legacyPreparation")) value = { ...value, preparationRemainingMs: 0, legacyPreparation: true };
  }
  if (!keys(value, version < 7 ? activeKeys.filter((k) => k !== "backgroundId") : activeKeys, activeKeys.filter((k) => !["legacyCuePlan", "legacyPreparation", "backgroundId"].includes(k))) || Object.hasOwn(value, "backgroundId") && !background(value.backgroundId) || !keys(value.cuePlan, ["startCue", "intervalCue", "endCue"]) || !Object.values(value.cuePlan).every((v) => cue(v, version)) || Object.hasOwn(value, "legacyCuePlan") && typeof value.legacyCuePlan !== "boolean" || value.legacyCuePlan === true && Object.values(value.cuePlan).some((v) => v !== "silent") || !integer(value.preparationRemainingMs, 0, value.preparationSeconds * 1e3) || value.preparationRemainingMs > 0 && value.elapsedSeconds !== 0 || Object.hasOwn(value, "legacyPreparation") && typeof value.legacyPreparation !== "boolean" || value.legacyPreparation === true && value.preparationRemainingMs !== 0 || !identifier(value.id) || !timestamp2(value.startedAt) || !timestamp2(value.updatedAt) || value.updatedAt < value.startedAt || !integer(value.plannedSeconds, 60, 10800) || value.plannedSeconds % 60 !== 0 || !seconds(value.elapsedSeconds) || value.elapsedSeconds >= value.plannedSeconds || ![0, 10, 30].includes(value.preparationSeconds) || !integer(value.intervalMinutes, 0, 180) || !practice(value.practiceId) || !selectedSound(value.sound, version) || !["running", "paused"].includes(value.state)) fail("INVALID_ACTIVE_SESSION");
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
        let prefs = Object.hasOwn(parsed, "preferences") ? migratePracticePreferences(parsed.preferences, parsed.version) : clone(DEFAULTS), records = normalizeHistory(parsed.history, parsed.version), checkpoint = Object.hasOwn(parsed, "activeSession") ? active(parsed.activeSession, parsed.version < 3, parsed.version) : null;
        if (parsed.version < 6) {
          prefs = retireAudio(prefs);
          if (checkpoint) checkpoint = { ...checkpoint, sound: "silent", cuePlan: { startCue: "silent", intervalCue: "silent", endCue: "silent" }, legacyCuePlan: true };
        }
        data = { preferences: parsed.remember ? prefs : retireAudio(clone(DEFAULTS)), history: records.history, remember: parsed.remember, recordHistory: parsed.recordHistory, activeSession: parsed.recordHistory ? checkpoint : null, truncated: parsed.truncated || records.truncated };
        const notices = [];
        if (parsed.version < 6) notices.push(retiredAudioWarning);
        if (!parsed.recordHistory && checkpoint) notices.push("\u5386\u53F2\u8BB0\u5F55\u5DF2\u5173\u95ED\uFF1B\u5DF2\u5FFD\u7565\u65E7\u6D3B\u52A8\u8FDB\u5EA6\uFF0C\u5C1A\u672A\u81EA\u52A8\u6539\u5199\u672C\u673A\u6570\u636E\u3002");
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
      if (!timestamp2(exportedAt)) fail("INVALID_CLOCK");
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
var fields2 = ["version", "exportedAt", "preferences", "history", "remember", "recordHistory", "activeSession", "truncated", "unsavedCount"];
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
    if (Object.keys(d).some((k) => !fields2.includes(k)) || fields2.filter((k) => k !== "unsavedCount").some((k) => !Object.hasOwn(d, k)) || ![1, 2, 3, 4, 5, 6, 7].includes(d.version) || typeof d.remember !== "boolean" || typeof d.recordHistory !== "boolean" || typeof d.truncated !== "boolean" || Object.hasOwn(d, "unsavedCount") && (!Number.isInteger(d.unsavedCount) || d.unsavedCount < 0 || d.unsavedCount > 500)) throw TypeError("BACKUP_SCHEMA");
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

// ../../../../../../../private/tmp/dg-practice-stage/practice/chant/client.js
var $ = (id) => document.getElementById(id);
var fmt = (n) => new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 }).format(n);
var storage;
try {
  storage = localStorage;
} catch {
}
var store = createChantStore({ storage, locks: navigator.locks });
var coord = createPracticeCoordinator({ storage, locks: navigator.locks });
var session2 = createChantSession();
var communityUI = null;
var sessionRecordable = true;
var view = "practice";
var period = 7;
var selectedDate = localDate(Date.now());
var pendingDraft = store.read().state.draft;
var pendingRecord = null;
var busy = false;
var lastCheckpoint = 0;
var writeQueue = Promise.resolve();
var ids = ["practice", "records", "community", "insights", "me"];
function say(text) {
  $("chant-status").textContent = text;
}
function fail2(error) {
  say(error?.message === "HISTORY_LIMIT" ? "\u672C\u673A\u8BB0\u5F55\u5DF2\u8FBE5000\u6761\uFF0C\u8BF7\u5148\u5BFC\u51FA\u5E76\u4FDD\u7559\u5907\u4EFD\u3002" : "\u672C\u6B21\u64CD\u4F5C\u672A\u5B8C\u6210\uFF0C\u8BF7\u4FDD\u7559\u672C\u9875\u5E76\u5BFC\u51FA\u8BB0\u5F55\uFF0C\u6216\u7A0D\u540E\u91CD\u8BD5\u3002");
}
function safe(fn) {
  return (...args) => Promise.resolve().then(() => fn(...args)).catch(fail2);
}
function make(tag, text, cls) {
  const e = document.createElement(tag);
  if (text !== void 0) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function recordDeleteControls(row, recordId) {
  const remove = make("button", "\u5220\u9664\u672C\u673A\u8BB0\u5F55"), cancel = make("button", "\u53D6\u6D88\u5220\u9664");
  remove.type = cancel.type = "button";
  cancel.hidden = true;
  remove.setAttribute("aria-expanded", "false");
  let confirmed = false, deleting = false;
  cancel.onclick = () => {
    if (deleting) return;
    confirmed = false;
    cancel.hidden = true;
    remove.textContent = "\u5220\u9664\u672C\u673A\u8BB0\u5F55";
    remove.setAttribute("aria-expanded", "false");
    remove.focus?.();
    say("\u5DF2\u53D6\u6D88\u5220\u9664\uFF1B\u672C\u673A\u8BB0\u5F55\u672A\u6539\u53D8\u3002");
  };
  remove.onclick = safe(async () => {
    if (deleting) return;
    if (!confirmed) {
      confirmed = true;
      remove.textContent = "\u786E\u8BA4\u5220\u9664\u8FD9\u6761\u672C\u673A\u8BB0\u5F55";
      remove.setAttribute("aria-expanded", "true");
      cancel.hidden = false;
      cancel.focus?.();
      say("\u4EC5\u5220\u9664\u8FD9\u6761\u672C\u673A\u8BB0\u5F55\uFF0C\u4E0D\u5F71\u54CD\u4E91\u7AEF\u526F\u672C\uFF1B\u4E5F\u53EF\u4EE5\u53D6\u6D88\u3002");
      return;
    }
    deleting = true;
    remove.disabled = cancel.disabled = true;
    try {
      await store.deleteRecord(recordId);
      say(store.read().warning || "\u5DF2\u5220\u9664\u8FD9\u6761\u672C\u673A\u8BB0\u5F55\uFF1B\u4E0D\u5F71\u54CD\u4E91\u7AEF\u526F\u672C\u3002");
      refreshRecords();
      render();
    } finally {
      deleting = false;
      remove.disabled = cancel.disabled = false;
    }
  });
  row.append(remove, cancel);
}
function visible(name, push = true) {
  view = ids.includes(name) ? name : "practice";
  for (const id of ids) $("chant-" + id).hidden = id !== view;
  for (const a of document.querySelectorAll("[data-chant-view]")) {
    if (a.dataset.chantView === view) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  if (push) {
    const url = new URL(location.href);
    if (view === "practice") url.searchParams.delete("view");
    else url.searchParams.set("view", view);
    history.pushState({ view }, "", url.pathname + url.search + url.hash);
  }
  render();
  window.scrollTo({ top: 0, behavior: "instant" });
  if (communityUI) communityUI.setActive(view === "community");
}
function draftWrite() {
  const draft = sessionRecordable ? session2.draft() : null;
  writeQueue = writeQueue.catch(() => {
  }).then(() => store.setDraft(draft));
  return writeQueue;
}
function refreshRecords() {
  const { state, warning, durable } = store.read(), s = summarize(state.records, { days: period });
  $("chant-record-history").checked = state.recordHistory !== false;
  $("chant-storage-state").textContent = warning || (durable ? document.body.hasAttribute("data-chant-local-only") ? "\u5F53\u524D\u6D4F\u89C8\u5668\u672C\u673A\u4FDD\u5B58\uFF0C\u53EF\u5BFC\u51FA\u3002" : "\u5F53\u524D\u6D4F\u89C8\u5668\u672C\u673A\u4FDD\u5B58\uFF0C\u53EF\u5BFC\u51FA\uFF1B\u767B\u5F55\u5E76\u4E0A\u4F20\u540E\uFF0C\u53EF\u5728\u5176\u4ED6\u8BBE\u5907\u8BFB\u53D6\u4E91\u7AEF\u8BB0\u5F55\u3002" : "\u4EC5\u5F53\u524D\u9875\u9762\u5185\u5B58\u3002");
  $("chant-goal").value = String(state.goalVoices);
  $("chant-goal-text").textContent = state.goalVoices ? `\u4ECA\u65E5\u5B89\u6392 ${fmt(state.goalVoices)} \u58F0\uFF0C\u5BF9\u5E94 ${fmt(state.goalVoices / 10)} \u6B21\u8BB0\u5F55\u3002` : "\u4ECA\u65E5\u4E0D\u8BBE\u6570\u91CF\u76EE\u6807\uFF0C\u6309\u81EA\u5DF1\u7684\u8282\u594F\u3002";
  $("chant-contribution").textContent = `\u7D2F\u8BA1\u8BB0\u5F55 ${fmt(s.totalGroups)} \u6B21\uFF0C\u6298\u7B97 ${fmt(s.totalGroups * 10)} \u58F0\u3002${document.body.hasAttribute("data-chant-local-only") ? "\u4FDD\u5B58\u5728\u5F53\u524D\u6D4F\u89C8\u5668\u3002" : "\u540C\u6B65\u72B6\u6001\u8BF7\u8BFB\u53D6\u672C\u4EBA\u4E91\u7AEF\u8BB0\u5F55\u6838\u5BF9\u3002"}`;
  $("chant-record-summary").textContent = `\u8FD1${period}\u65E5\uFF1A\u8BB0\u5F55 ${fmt(s.rawGroups)} \u6B21\uFF0C\u6298\u7B97 ${fmt(s.voices)} \u58F0\uFF1B\u6709\u8BB0\u5F55 ${s.observedDays} \u5929\uFF0C\u5176\u4F59\u65E5\u671F\u6682\u65E0\u8BB0\u5F55\u3002`;
  if (!s.dates.includes(selectedDate)) selectedDate = s.today;
  const select = $("chant-date");
  select.replaceChildren();
  for (const date of [...s.dates].reverse()) {
    const option = make("option", date);
    option.value = date;
    option.selected = date === selectedDate;
    select.append(option);
  }
  const days = $("chant-day-list");
  days.replaceChildren();
  for (const d of s.daily) {
    const b = make("button", void 0, "day-row");
    b.type = "button";
    b.setAttribute("aria-pressed", String(selectedDate === d.date));
    b.setAttribute("aria-label", d.date + " " + (d.observed ? `${d.rawGroups}\u6B21\u8BB0\u5F55\uFF0C${d.voices}\u58F0\u4F5B\u53F7` : "\u6682\u65E0\u8BB0\u5F55"));
    b.append(make("span", d.date.slice(5)), make("span", d.observed ? `${fmt(d.rawGroups)}\u6B21 / ${fmt(d.voices)}\u58F0` : "\u6682\u65E0\u8BB0\u5F55"));
    b.onclick = () => {
      selectedDate = d.date;
      refreshRecords();
    };
    days.append(b);
  }
  const list = $("chant-history");
  list.replaceChildren();
  const rows = state.records.filter((r) => localDate(r.startedAt) === selectedDate).sort((a2, b) => b.startedAt - a2.startedAt);
  if (!rows.length) list.append(make("p", "\u8FD9\u4E00\u5929\u6682\u65E0\u8BB0\u5F55\uFF1B\u4E0D\u4EE3\u8868\u6CA1\u6709\u5FF5\u4F5B\u3002", "muted"));
  for (const r of rows) {
    const row = make("article", void 0, "list-row"), info = make("div");
    info.append(make("strong", `${fmt(r.rawGroups)}\u6B21\u8BB0\u5F55 \xB7 ${fmt(recitations(r.rawGroups))}\u58F0\u4F5B\u53F7`), make("p", `${new Date(r.startedAt).toLocaleTimeString("zh-CN")} \xB7 ${r.timerEnabled ? `Timer ${Math.floor(r.elapsedSeconds / 60)}\u5206${r.elapsedSeconds % 60}\u79D2` : "\u672A\u542F\u7528Timer"} \xB7 ${r.outcome === "completed" ? "\u8BA1\u65F6\u5B8C\u6210" : "\u4E3B\u52A8\u7ED3\u675F"}`));
    row.append(info, make("span", durable ? "\u5DF2\u4FDD\u5B58\u5728\u672C\u673A" : "\u4EC5\u672C\u9875\u5185\u5B58"));
    recordDeleteControls(row, r.id);
    list.append(row);
  }
  const a = summarize(state.records, { days: 7 });
  $("chant-insight-summary").textContent = `\u8FD17\u65E5\u5DF2\u8BB0\u5F55 ${fmt(a.rawGroups)} \u6B21\uFF0C\u6298\u7B97 ${fmt(a.voices)} \u58F0\uFF1B\u6709\u8BB0\u5F55 ${a.observedDays} \u5929\u3002`;
  $("chant-advice-title").textContent = a.observedDays < 3 ? "\u5148\u79EF\u7D2F\u8BB0\u5F55\uFF0C\u6162\u6162\u627E\u5230\u81EA\u5DF1\u7684\u8282\u594F" : a.observedDays < 7 ? "\u5148\u770B\u8BB0\u5F55\u662F\u5426\u5B8C\u6574" : "\u4FDD\u7559\u9002\u5408\u81EA\u5DF1\u7684\u5B89\u6392";
  $("chant-advice").textContent = a.observedDays < 3 ? "\u76EE\u524D\u6709\u8BB0\u5F55\u7684\u65E5\u671F\u8F83\u5C11\uFF0C\u4E0D\u4F5C\u8D8B\u52BF\u5224\u65AD\u3002\u53EF\u4EE5\u6309\u65B9\u4FBF\u7684\u65F6\u95F4\u7EE7\u7EED\uFF0C\u6570\u91CF\u4E0D\u5FC5\u589E\u52A0\u3002" : a.observedDays < 7 ? "\u90E8\u5206\u65E5\u671F\u6682\u65E0\u8BB0\u5F55\uFF0C\u53EF\u80FD\u672A\u4F7F\u7528\u6B64\u5DE5\u5177\u3002\u8BF7\u5148\u6838\u5BF9\u8BB0\u5F55\uFF0C\u4E0D\u636E\u6B64\u5224\u65AD\u5FF5\u4F5B\u51CF\u5C11\u3002" : "\u8FD17\u65E5\u6BCF\u5929\u90FD\u6709\u672C\u673A\u8BB0\u5F55\uFF1B\u5982\u679C\u5B89\u6392\u8212\u9002\uFF0C\u53EF\u4EE5\u4FDD\u7559\u3002\u4E0D\u636E\u6B64\u5224\u65AD\u4FEE\u5B66\u5C42\u6B21\uFF0C\u4E5F\u4E0D\u8981\u6C42\u589E\u957F\u3002";
  $("chant-basis").textContent = `\u7A97\u53E3 ${a.dates[0]} \u81F3 ${a.today}\uFF1B\u6709\u8BB0\u5F55\u65E5\u5747 ${a.mean === null ? "\u6837\u672C\u4E0D\u8DB3" : fmt(a.mean) + "\u58F0"}\u3002\u7EDF\u8BA1\u4F9D\u636E\uFF1A\u5B8C\u6574\u7EC4\u6570\xD710\uFF0C\u6309\u672C\u673A\u65F6\u533A ${Intl.DateTimeFormat().resolvedOptions().timeZone} \u7684\u5F00\u59CB\u65E5\u671F\u5F52\u6863\u3002\u53EA\u542B\u672C\u529F\u80FD\u8BB0\u5F55\u3002`;
}
function render() {
  const s = session2.snapshot(), state = store.read().state, total = summarize(state.records, { days: 7 });
  $("chant-count-label").textContent = s.state === "idle" ? "\u4ECA\u65E5\u6298\u7B97\u4F5B\u53F7" : "\u672C\u6B21\u6298\u7B97\u4F5B\u53F7";
  $("chant-voices").textContent = fmt(s.state === "idle" ? total.todayGroups * 10 : s.voices);
  $("chant-groups").textContent = `\u8BB0\u5F55 ${fmt(s.state === "idle" ? total.todayGroups : s.rawGroups)} \u6B21 \xD7 10`;
  $("chant-start").hidden = s.state !== "idle";
  $("chant-start").disabled = busy || !!pendingDraft || !!pendingRecord;
  $("chant-controls").hidden = s.state === "idle";
  $("chant-add").disabled = busy || !s.canCount;
  $("chant-undo").disabled = busy || !["running", "paused"].includes(s.state) || s.rawGroups === 0;
  $("chant-pause").hidden = s.state !== "running";
  $("chant-resume").hidden = s.state !== "paused";
  $("chant-finish").disabled = busy;
  $("chant-timer-settings").querySelectorAll("input,select").forEach((e) => e.disabled = s.state !== "idle" || busy || !!pendingDraft);
  const seconds2 = s.timer ? Math.ceil(s.timer.phaseRemainingMs / 1e3) : Number($("chant-minutes").value || 20) * 60;
  $("chant-clock").textContent = s.session && !s.session.timerEnabled ? "\u672A\u542F\u7528" : String(Math.floor(seconds2 / 60)).padStart(2, "0") + ":" + String(seconds2 % 60).padStart(2, "0");
  $("chant-phase").textContent = s.state === "idle" ? "\u51C6\u5907\u597D\u65F6\uFF0C\u5F00\u59CB\u5FF5\u4F5B\u4E0E\u8BA1\u65F6\u3002" : s.state === "paused" ? "\u5FF5\u4F5B\u4E0ETimer\u5DF2\u6682\u505C\uFF1B\u786E\u8BA4\u540E\u624B\u52A8\u7EE7\u7EED\u3002" : s.state === "finished" ? "Timer\u5DF2\u5B8C\u6210\uFF0C\u6B63\u5728\u4FDD\u5B58\u672C\u6B21\u8BB0\u5F55\u3002" : s.timer?.phase === "preparation" ? "\u51C6\u5907\u65F6\u95F4\u4E2D\uFF1B\u6B63\u5F0F\u5F00\u59CB\u540E\u53EF\u8BB0\u5F55\u5341\u58F0\u7EC4\u3002" : s.session?.timerEnabled ? "\u5FF5\u4F5B\u4E0ETimer\u8FDB\u884C\u4E2D\uFF1B\u6B21\u6570\u53EA\u7531\u4F60\u7684\u8BB0\u5F55\u589E\u52A0\u3002" : "\u672C\u6B21\u4EC5\u8BA1\u6570\uFF0C\u4E0D\u8FD0\u884CTimer\u3002";
  $("chant-active").hidden = view === "practice" || s.state === "idle";
  $("chant-active-text").textContent = `\u672C\u6B21${s.state === "paused" ? "\u5DF2\u6682\u505C" : "\u5FF5\u4F5B\u8FDB\u884C\u4E2D"}\uFF1A${fmt(s.rawGroups)}\u6B21\u8BB0\u5F55\uFF0C${fmt(s.voices)}\u58F0\u3002`;
  $("chant-recovery").hidden = !pendingDraft;
  if (pendingDraft) $("chant-recovery-text").textContent = `\u4E0A\u6B21\u8BB0\u5F55 ${fmt(pendingDraft.rawGroups)} \u6B21\u3001\u6298\u7B97 ${fmt(pendingDraft.rawGroups * 10)} \u58F0\u3002${pendingDraft.timerEnabled ? "\u6700\u540E\u786E\u8BA4\u8BA1\u65F6 " + pendingDraft.elapsedSeconds + " \u79D2\u3002" : "\u5F53\u65F6\u672A\u542F\u7528Timer\u3002"}`;
  $("chant-retry").hidden = !pendingRecord;
}
async function acquire() {
  if (!await coord.acquireActive()) {
    say("\u53E6\u4E00\u4E2A\u4FEE\u5B66\u9875\u9762\u6B63\u5728\u4F7F\u7528Timer\u6216\u7EC3\u4E60\uFF1B\u8BF7\u5148\u7ED3\u675F\uFF0C\u518D\u5F00\u59CB\u5FF5\u4F5B\u3002");
    return false;
  }
  await coord.refresh();
  if (coord.read().activeSession) {
    coord.releaseActive();
    say("\u73B0\u6709Timer\u8FD8\u6709\u672A\u5904\u7406\u8FDB\u5EA6\uFF0C\u8BF7\u5148\u5230\u5B8C\u6574Timer\u6062\u590D\u6216\u7ED3\u675F\u8BE5\u6B21\u7EC3\u4E60\u3002");
    return false;
  }
  return true;
}
$("chant-start").onclick = safe(async () => {
  if (busy || pendingDraft || pendingRecord) return;
  const minutes = Number($("chant-minutes").value), preparationSeconds = Number($("chant-preparation").value), timerEnabled = $("chant-timer-enabled").checked;
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) {
    say("\u8BF7\u8BBE\u7F6E1\u81F3180\u5206\u949F\u7684\u6574\u6570\u65F6\u957F\u3002");
    return;
  }
  busy = true;
  render();
  try {
    if (!await acquire()) return;
    await store.refresh();
    pendingDraft = store.read().state.draft;
    if (pendingDraft) {
      coord.releaseActive();
      say("\u672C\u673A\u6709\u5F85\u6062\u590D\u7684\u5FF5\u4F5B\u8FDB\u5EA6\uFF0C\u8BF7\u5148\u6062\u590D\u6216\u5904\u7406\u3002");
      return;
    }
    sessionRecordable = store.read().state.recordHistory !== false;
    session2.start({ id: crypto.randomUUID(), minutes, preparationSeconds, timerEnabled });
    await draftWrite();
    say(timerEnabled ? "\u5FF5\u4F5B\u4E0E\u73B0\u6709Timer\u5F15\u64CE\u5DF2\u540C\u65F6\u5F00\u59CB\uFF1B\u5FF5\u6EE110\u58F0\u518D\u8BB0\u5F551\u6B21\u3002" : "\u5DF2\u5F00\u59CB\u5FF5\u4F5B\u8BA1\u6570\uFF1B\u672C\u6B21\u672A\u542F\u7528Timer\u3002");
  } catch (e) {
    if (session2.snapshot().state !== "idle") {
      session2.pause();
    } else coord.releaseActive();
    throw e;
  } finally {
    busy = false;
    refreshRecords();
    render();
  }
});
$("chant-add").onclick = safe(async () => {
  if (busy) return;
  session2.increment();
  render();
  await draftWrite();
  if (store.read().warning) say(store.read().warning);
});
$("chant-undo").onclick = safe(async () => {
  if (busy) return;
  session2.undo();
  render();
  await draftWrite();
  say("\u5DF2\u64A4\u95001\u6B21\u8BB0\u5F55\uFF0C\u540C\u65F6\u56DE\u900010\u58F0\u3002");
});
async function pause() {
  if (session2.snapshot().state !== "running") return;
  session2.pause();
  render();
  await draftWrite();
  say("\u5FF5\u4F5B\u4E0ETimer\u5DF2\u4E00\u8D77\u6682\u505C\u3002");
}
$("chant-pause").onclick = safe(pause);
$("chant-resume").onclick = safe(async () => {
  if (busy) return;
  session2.resume();
  await draftWrite();
  say("\u5FF5\u4F5B\u4E0ETimer\u5DF2\u7EE7\u7EED\u3002");
  render();
});
async function finish() {
  if (busy) return;
  busy = true;
  try {
    if (!pendingRecord) pendingRecord = session2.finish();
    await writeQueue.catch(() => {
    });
    const savedRecordable = sessionRecordable && store.read().state.recordHistory !== false;
    if (savedRecordable) await store.save(pendingRecord);
    else await store.setDraft(null);
    const saved = pendingRecord;
    pendingRecord = null;
    pendingDraft = null;
    say(!savedRecordable ? "\u672C\u6B21\u5FF5\u4F5B\u5DF2\u7ED3\u675F\uFF1B\u4F60\u5DF2\u5173\u95ED\u4FDD\u5B58\uFF0C\u672C\u6B21\u6B21\u6570\u548C\u65F6\u957F\u672A\u52A0\u5165\u672C\u673A\u8BB0\u5F55\u3002" : `\u672C\u6B21\u7ED3\u675F\uFF1A${fmt(saved.rawGroups)} \u6B21\u8BB0\u5F55\uFF0C\u6298\u7B97 ${fmt(saved.rawGroups * 10)} \u58F0\u3002${store.read().durable ? "\u5DF2\u4FDD\u5B58\u5728\u672C\u673A\u3002" : "\u4EC5\u4FDD\u7559\u5728\u672C\u9875\u5185\u5B58\u3002"}${store.read().warning || ""}`);
  } finally {
    busy = false;
    coord.releaseActive();
    refreshRecords();
    render();
  }
}
$("chant-finish").onclick = safe(finish);
$("chant-retry").onclick = safe(finish);
async function currentPendingDraft() {
  const expectedId = pendingDraft?.id;
  try {
    await store.refresh();
    const latest = store.read().state.draft;
    if (!latest || latest.id !== expectedId) {
      pendingDraft = latest;
      coord.releaseActive();
      say("\u4E0A\u6B21\u8FDB\u5EA6\u5DF2\u5728\u5176\u4ED6\u9875\u9762\u66F4\u65B0\u6216\u6E05\u9664\uFF0C\u8BF7\u91CD\u65B0\u6838\u5BF9\u3002");
      return false;
    }
    pendingDraft = latest;
    return true;
  } catch (error) {
    coord.releaseActive();
    throw error;
  }
}
$("chant-restore").onclick = safe(async () => {
  if (!pendingDraft || busy) return;
  busy = true;
  try {
    if (!await acquire()) return;
    if (!await currentPendingDraft()) return;
    sessionRecordable = store.read().state.recordHistory !== false;
    session2.restore(pendingDraft);
    pendingDraft = null;
    await draftWrite();
    say("\u5DF2\u6062\u590D\u4E3A\u6682\u505C\uFF1B\u70B9\u51FB\u7EE7\u7EED\u540E\u5FF5\u4F5B\u4E0ETimer\u4E00\u8D77\u7EE7\u7EED\u3002");
  } finally {
    busy = false;
    render();
  }
});
$("chant-save-draft").onclick = safe(async () => {
  if (!pendingDraft || busy) return;
  busy = true;
  try {
    if (!await acquire()) return;
    if (!await currentPendingDraft()) return;
    sessionRecordable = store.read().state.recordHistory !== false;
    session2.restore(pendingDraft);
    pendingDraft = null;
    busy = false;
    await finish();
  } finally {
    busy = false;
    render();
  }
});
$("chant-save-goal").onclick = safe(async () => {
  const n = Number($("chant-goal").value);
  if (!Number.isSafeInteger(n) || n < 0 || n > 1e9 || n % 10 !== 0) {
    say("\u76EE\u6807\u8BF7\u752810\u58F0\u7684\u6574\u6570\u500D\uFF0C\u6216\u586B0\u4E0D\u8BBE\u76EE\u6807\u3002");
    return;
  }
  await store.setGoal(n);
  refreshRecords();
  say(n ? `\u5DF2\u8BBE\u7F6E ${fmt(n)} \u58F0\u76EE\u6807\uFF0C\u5BF9\u5E94 ${fmt(n / 10)} \u6B21\u8BB0\u5F55\u3002` : "\u5DF2\u53D6\u6D88\u6570\u91CF\u76EE\u6807\u3002");
});
$("chant-record-history").onchange = safe(async () => {
  await store.setHistoryEnabled($("chant-record-history").checked);
  if (!store.read().state.recordHistory) {
    pendingDraft = null;
    if (session2.snapshot().state !== "idle" || pendingRecord) sessionRecordable = false;
  }
  refreshRecords();
  render();
  say(store.read().warning || (store.read().state.recordHistory ? "\u5DF2\u5F00\u542F\u672C\u673A\u4FDD\u5B58\uFF1B\u4ECE\u4E0B\u4E00\u6B21\u5F00\u59CB\u7684\u7EC3\u4E60\u8BB0\u5F55\u3002" : "\u5DF2\u5173\u95ED\u672C\u673A\u4FDD\u5B58\uFF0C\u65B0\u6B21\u6570\u3001\u65F6\u957F\u548C\u6062\u590D\u8349\u7A3F\u4E0D\u4F1A\u7559\u5B58\uFF1B\u65E2\u6709\u8BB0\u5F55\u672A\u5220\u9664\u3002"));
});
$("chant-clear-history").onclick = () => {
  $("chant-clear-confirm").hidden = false;
};
$("chant-cancel-clear").onclick = () => {
  $("chant-clear-confirm").hidden = true;
};
$("chant-confirm-clear").onclick = safe(async () => {
  await store.clearHistory();
  $("chant-clear-confirm").hidden = true;
  refreshRecords();
  render();
  say(store.read().warning || "\u5DF2\u6E05\u9664\u672C\u673A\u5FF5\u4F5B\u8BB0\u5F55\uFF1B\u4E0D\u5F71\u54CD\u4E91\u7AEF\u526F\u672C\u3002");
});
function navigateView(name, push = true) {
  visible(name, push);
  document.querySelector(".chant-more")?.removeAttribute("open");
  const panel = $("chant-" + view);
  const heading = $(panel.getAttribute("aria-labelledby"));
  if (heading) {
    heading.tabIndex = -1;
    heading.focus();
  }
}
$("chant-return").onclick = () => navigateView("practice");
for (const a of document.querySelectorAll("[data-chant-view]")) a.onclick = (e) => {
  e.preventDefault();
  navigateView(a.dataset.chantView);
};
window.addEventListener("popstate", () => navigateView(new URL(location.href).searchParams.get("view"), false));
for (const b of document.querySelectorAll("[data-window]")) b.onclick = () => {
  period = Number(b.dataset.window);
  for (const x of document.querySelectorAll("[data-window]")) x.setAttribute("aria-pressed", String(x === b));
  refreshRecords();
};
$("chant-date").onchange = () => {
  selectedDate = $("chant-date").value;
  refreshRecords();
};
$("chant-minutes").onchange = render;
$("chant-timer-enabled").onchange = render;
$("chant-export").onclick = () => {
  const data = { format: "dharmagate-chant-ten-v1", exportedAt: (/* @__PURE__ */ new Date()).toISOString(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, records: store.read().state.records.map((r) => ({ ...r, recitations: recitations(r.rawGroups) })), pendingRecord: sessionRecordable && store.read().state.recordHistory !== false ? pendingRecord : null, activeDraft: sessionRecordable && store.read().state.recordHistory !== false ? session2.draft() || pendingDraft : null, scope: "\u672C\u4EBA\u672C\u673A\u8BB0\u5F55\uFF1B\u4E91\u7AEF\u540C\u6B65\u72B6\u6001\u9700\u53E6\u884C\u6838\u5BF9\uFF1B10\u58F0\u8BB01\u6B21" };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })), a = make("a");
  a.href = url;
  a.download = "dharmagate-chant-ten-records.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1e3);
  say("\u5DF2\u5BFC\u51FA\u672C\u4EBA\u672C\u673A\u5FF5\u4F5B\u8BB0\u5F55\u3002");
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) void pause().catch(fail2);
});
window.addEventListener("pagehide", () => {
  if (session2.snapshot().state === "running") session2.pause();
  if (session2.snapshot().state === "paused") void draftWrite().catch(() => {
  });
  coord.releaseActive();
});
setInterval(() => {
  render();
  const s = session2.snapshot();
  if (s.state === "finished") {
    void finish().catch(fail2);
    return;
  }
  if (["running", "paused"].includes(s.state) && Date.now() - lastCheckpoint > 5e3) {
    lastCheckpoint = Date.now();
    void draftWrite().catch(fail2);
  }
}, 500);
var pref = coord.read().preferences;
if (pref?.minutes) $("chant-minutes").value = String(pref.minutes);
if (store.read().warning) say(store.read().warning);
refreshRecords();
visible(new URL(location.href).searchParams.get("view"), false);
if (!document.body.hasAttribute("data-chant-local-only")) {
  communityUI = mountChantCommunity({ getRecords: () => store.read().state.records, onView: (name) => visible(name, false) });
  communityUI.setActive(view === "community");
}
var chantSettings = $("chant-settings");
var chantSettingsOpener = $("chant-open-settings");
function closeChantSettings() {
  chantSettings.hidden = true;
  chantSettingsOpener.setAttribute("aria-expanded", "false");
  chantSettingsOpener.focus();
}
chantSettingsOpener.onclick = () => {
  visible("practice");
  document.querySelector(".chant-more")?.removeAttribute("open");
  chantSettings.hidden = false;
  chantSettingsOpener.setAttribute("aria-expanded", "true");
  $("chant-close-settings").focus();
};
$("chant-close-settings").onclick = closeChantSettings;
var stillChoice = $("chant-reduce-motion");
try {
  stillChoice.checked = localStorage.getItem("dg-chant-still") === "1";
} catch {
}
document.body.toggleAttribute("data-chant-still", stillChoice.checked);
stillChoice.onchange = () => {
  document.body.toggleAttribute("data-chant-still", stillChoice.checked);
  try {
    localStorage.setItem("dg-chant-still", stillChoice.checked ? "1" : "0");
  } catch {
  }
};
var portrait = document.querySelector(".chant-buddha img");
if (portrait) {
  const hideFailed = () => {
    portrait.closest("figure").hidden = true;
  };
  portrait.addEventListener("error", hideFailed);
  if (portrait.complete && !portrait.naturalWidth) hideFailed();
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !chantSettings.hidden) closeChantSettings();
});
$("chant-fullscreen").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    else say("\u5F53\u524D\u6D4F\u89C8\u5668\u4E0D\u652F\u6301\u9690\u85CF\u5730\u5740\u680F\uFF1B\u5DF2\u4F7F\u7528\u94FA\u6EE1\u9875\u9762\u7684\u5FF5\u4F5B\u754C\u9762\u3002");
  } catch {
    say("\u672A\u8FDB\u5165\u6D4F\u89C8\u5668\u5168\u5C4F\uFF0C\u4ECD\u53EF\u5728\u5F53\u524D\u9875\u9762\u5FF5\u4F5B\u3002");
  }
};
document.addEventListener("keydown", (e) => {
  if (e.key !== "Tab" || chantSettings.hidden) return;
  const fields3 = [...chantSettings.querySelectorAll("button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled)")].filter((el) => el.getClientRects().length);
  const first = fields3[0], last = fields3.at(-1);
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last?.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first?.focus();
  }
});
