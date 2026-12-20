// DharmaGate End-to-End Closed-Loop Feedback Engine (Durable Object SQLite + GitHub Issues + Notifications + 72h Auto-Close)

const GITHUB_OWNER = 'boardx';
const GITHUB_REPO = 'dharmagate';
const USER_FEEDBACK_LABEL = 'user feedback';
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

function jsonResp(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type, x-admin-token, authorization',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
    },
  });
}

function genId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function ensureFeedbackTables(sql) {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS feedback_items (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      title TEXT NOT NULL,
      raw_text TEXT NOT NULL,
      structured_requirement TEXT NOT NULL,
      category TEXT NOT NULL,
      priority TEXT NOT NULL,
      current_tab TEXT NOT NULL,
      app_version TEXT NOT NULL,
      attachments_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'submitted',
      admin_note TEXT NOT NULL DEFAULT '',
      merged_into_id TEXT NOT NULL DEFAULT '',
      github_issue_number INTEGER DEFAULT 0,
      github_issue_url TEXT NOT NULL DEFAULT '',
      release_version TEXT NOT NULL DEFAULT '',
      release_notes TEXT NOT NULL DEFAULT '',
      released_at INTEGER DEFAULT 0,
      auto_close_at INTEGER DEFAULT 0,
      closed_at INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS feedback_notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      feedback_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      action_required INTEGER NOT NULL DEFAULT 0,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS admin_sessions (
      token TEXT PRIMARY KEY,
      admin_name TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );
  `);
}

function pushNotification(sql, { user_id, feedback_id, kind, title, body, action_required = 0 }) {
  const id = genId('ntf');
  const now = Date.now();
  sql.exec(
    `INSERT INTO feedback_notifications (id, user_id, feedback_id, kind, title, body, action_required, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    id, user_id, feedback_id, kind, title, body, action_required ? 1 : 0, now
  );
  return id;
}

function rowToItem(row) {
  let attachments = [];
  try { attachments = JSON.parse(row.attachments_json || '[]'); } catch (_) {}
  return {
    id: row.id,
    user_id: row.user_id,
    user_name: row.user_name,
    title: row.title,
    raw_text: row.raw_text,
    structured_requirement: row.structured_requirement,
    category: row.category,
    priority: row.priority,
    current_tab: row.current_tab,
    app_version: row.app_version,
    attachments,
    status: row.status,
    admin_note: row.admin_note,
    merged_into_id: row.merged_into_id,
    github_issue_number: Number(row.github_issue_number || 0),
    github_issue_url: row.github_issue_url || '',
    release_version: row.release_version || '',
    release_notes: row.release_notes || '',
    released_at: Number(row.released_at || 0),
    auto_close_at: Number(row.auto_close_at || 0),
    closed_at: Number(row.closed_at || 0),
    created_at: Number(row.created_at || 0),
    updated_at: Number(row.updated_at || 0),
  };
}

async function githubFetch(env, path, method = 'GET', body = null) {
  const token = env.GITHUB_TOKEN || '';
  if (!token) return { ok: false, skipped: true, error: 'GITHUB_TOKEN not configured' };
  const res = await fetch(`https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}${path}`, {
    method,
    headers: {
      'authorization': `Bearer ${token}`,
      'accept': 'application/vnd.github+json',
      'user-agent': 'DharmaGate-Feedback-Loop/1.5',
      'content-type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

async function ensureUserFeedbackLabel(env) {
  const check = await githubFetch(env, `/labels/${encodeURIComponent(USER_FEEDBACK_LABEL)}`, 'GET');
  if (check.ok || check.skipped) return;
  await githubFetch(env, '/labels', 'POST', {
    name: USER_FEEDBACK_LABEL,
    color: '2d8a64',
    description: 'Verified user feedback triaged from DharmaGate Operations Console',
  });
}

async function createGithubIssueForFeedback(env, item, adminNote) {
  await ensureUserFeedbackLabel(env);
  const attSummary = item.attachments.length
    ? `\n### Attachments (${item.attachments.length})\n` + item.attachments.map((a, i) => `- ${i + 1}. \`${a.name}\` (${a.type || 'file'}, ${Math.round((a.size || 0) / 1024)} KB)`).join('\n')
    : '';
  const body = [
    `> **DharmaGate User Feedback ID:** \`${item.id}\``,
    `> **Submitted by:** ${item.user_name} (\`${item.user_id}\`) · **Version:** ${item.app_version} · **Module:** ${item.current_tab}`,
    `> **Category:** ${item.category} · **Priority:** ${item.priority}`,
    '',
    '### Structured Requirement',
    item.structured_requirement || item.raw_text,
    '',
    '### Original User Feedback',
    item.raw_text,
    attSummary,
    adminNote ? `\n### Admin Triage Note\n${adminNote}` : '',
    '',
    '---',
    '_Synced automatically by DharmaGate Feedback Loop. When released, call `POST /api/admin/feedback/' + item.id + '/action` with `{"action":"mark_released"}` to notify the user for 72h confirmation._',
  ].join('\n');

  const res = await githubFetch(env, '/issues', 'POST', {
    title: `[User Feedback] ${item.title}`,
    body,
    labels: [USER_FEEDBACK_LABEL],
  });
  if (res.ok && res.data?.number) {
    return { ok: true, number: res.data.number, url: res.data.html_url };
  }
  return { ok: false, error: res.data?.message || res.error || 'GitHub API error' };
}

async function commentAndMaybeCloseGithubIssue(env, issueNumber, comment, shouldClose) {
  if (!issueNumber || !env.GITHUB_TOKEN) return;
  if (comment) {
    await githubFetch(env, `/issues/${issueNumber}/comments`, 'POST', { body: comment });
  }
  if (shouldClose) {
    await githubFetch(env, `/issues/${issueNumber}`, 'PATCH', { state: 'closed' });
  }
}

function verifyAdmin(sql, env, request) {
  const token = (request.headers.get('x-admin-token') || '').trim();
  if (!token) return null;
  const masterKey = env.ADMIN_API_KEY || env.ADMIN_PASSWORD || 'dharmagate-admin-2026';
  if (token === masterKey) return { admin_name: 'Automation Agent' };
  const rows = sql.exec(`SELECT admin_name, expires_at FROM admin_sessions WHERE token = ?`, token).toArray();
  if (!rows.length) return null;
  if (Number(rows[0].expires_at) < Date.now()) return null;
  return { admin_name: rows[0].admin_name };
}

export async function runAutoCloseSweep(sql, env, forceId = '') {
  ensureFeedbackTables(sql);
  const now = Date.now();
  const rows = forceId
    ? sql.exec(`SELECT * FROM feedback_items WHERE id = ? AND status = 'released_pending_confirm'`, forceId).toArray()
    : sql.exec(`SELECT * FROM feedback_items WHERE status = 'released_pending_confirm' AND auto_close_at > 0 AND auto_close_at <= ?`, now).toArray();

  const closedIds = [];
  for (const r of rows) {
    const item = rowToItem(r);
    sql.exec(
      `UPDATE feedback_items SET status = 'closed_auto_timeout', closed_at = ?, updated_at = ? WHERE id = ?`,
      now, now, item.id
    );
    await commentAndMaybeCloseGithubIssue(
      env,
      item.github_issue_number,
      `⏰ **Auto-Closed (72h Timeout)**: Released in \`${item.release_version || 'latest'}\` and no objection received from user within 3 days.`,
      true
    );
    pushNotification(sql, {
      user_id: item.user_id,
      feedback_id: item.id,
      kind: 'auto_closed',
      title: `⏰ 反馈已自动关闭：${item.title}`,
      body: `您反馈的问题已发布新版本满 3 天且未收到异议，系统已自动结单并关闭对应 GitHub Issue${item.github_issue_number ? ` #${item.github_issue_number}` : ''}。如仍有任何体验问题，随时欢迎再次反馈！`,
      action_required: 0,
    });
    closedIds.push(item.id);
  }
  return { ok: true, swept_count: closedIds.length, closed_ids: closedIds, at: now };
}

export async function handleFeedbackLoopRequest(request, url, sql, env) {
  ensureFeedbackTables(sql);
  const path = url.pathname;
  const method = request.method;

  // 1. User submits feedback (supports file attachments up to 4 files)
  if (path === '/api/feedback' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const raw_text = String(body.raw_text || body.text || '').trim();
    const title = String(body.title || raw_text.slice(0, 36) || '用户反馈').trim();
    if (!raw_text && !title) return jsonResp({ ok: false, error: '反馈内容不能为空' }, 400);

    const user_id = String(body.user_id || 'anon_user').trim().slice(0, 64);
    const user_name = String(body.user_name || '行者').trim().slice(0, 40);
    const category = String(body.category || '功能建议').trim().slice(0, 32);
    const priority = String(body.priority || 'P2 中').trim().slice(0, 20);
    const current_tab = String(body.current_tab || 'home').trim().slice(0, 32);
    const app_version = String(body.app_version || '1.5.7').trim().slice(0, 20);
    const structured_requirement = String(body.structured_requirement || raw_text).trim();

    // Sanitize up to 4 attachments (each <= 2MB base64 dataUrl)
    const rawAtts = Array.isArray(body.attachments) ? body.attachments.slice(0, 4) : [];
    const attachments = rawAtts
      .filter(a => a && typeof a.name === 'string' && typeof a.dataUrl === 'string' && a.dataUrl.length <= 2_800_000)
      .map(a => ({
        name: a.name.slice(0, 120),
        type: String(a.type || 'application/octet-stream').slice(0, 80),
        size: Number(a.size || a.dataUrl.length),
        dataUrl: a.dataUrl,
      }));

    const id = genId('fb');
    const now = Date.now();
    sql.exec(
      `INSERT INTO feedback_items (id, user_id, user_name, title, raw_text, structured_requirement, category, priority, current_tab, app_version, attachments_json, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?)`,
      id, user_id, user_name, title, raw_text, structured_requirement, category, priority, current_tab, app_version, JSON.stringify(attachments), now, now
    );
    pushNotification(sql, {
      user_id,
      feedback_id: id,
      kind: 'submitted',
      title: `📩 已收到您的反馈：${title}`,
      body: `感谢您的宝贵建议（${attachments.length ? `含 ${attachments.length} 个附件 · ` : ''}单号 ${id}）。运营管理员审核后会第一时间通知您处理进展！`,
      action_required: 0,
    });
    const row = sql.exec(`SELECT * FROM feedback_items WHERE id = ?`, id).toArray()[0];
    return jsonResp({ ok: true, id, item: rowToItem(row) }, 201);
  }

  // 2. User lists their own feedback items
  if (path === '/api/feedback' && method === 'GET') {
    const user_id = (url.searchParams.get('user_id') || '').trim();
    const rows = user_id
      ? sql.exec(`SELECT * FROM feedback_items WHERE user_id = ? ORDER BY created_at DESC LIMIT 80`, user_id).toArray()
      : sql.exec(`SELECT * FROM feedback_items ORDER BY created_at DESC LIMIT 40`).toArray();
    return jsonResp({ ok: true, items: rows.map(rowToItem) });
  }

  // 3. User confirms resolution or re-opens a released feedback item
  const confirmMatch = path.match(/^\/api\/feedback\/([^/]+)\/confirm$/);
  if (confirmMatch && method === 'POST') {
    const id = confirmMatch[1];
    const body = await request.json().catch(() => ({}));
    const action = body.action === 'reopen' ? 'reopen' : 'confirm';
    const note = String(body.note || '').trim();
    const rows = sql.exec(`SELECT * FROM feedback_items WHERE id = ?`, id).toArray();
    if (!rows.length) return jsonResp({ ok: false, error: '反馈单不存在' }, 404);
    const item = rowToItem(rows[0]);
    const now = Date.now();

    if (action === 'confirm') {
      sql.exec(
        `UPDATE feedback_items SET status = 'closed_confirmed', closed_at = ?, updated_at = ? WHERE id = ?`,
        now, now, id
      );
      await commentAndMaybeCloseGithubIssue(
        env,
        item.github_issue_number,
        `✅ **User Confirmed Resolved**: ${item.user_name} confirmed the fix in release \`${item.release_version || 'latest'}\`.${note ? `\n\n> ${note}` : ''}`,
        true
      );
      pushNotification(sql, {
        user_id: item.user_id,
        feedback_id: id,
        kind: 'confirmed_closed',
        title: `🎉 感谢确认！反馈已圆满关闭：${item.title}`,
        body: `对应 GitHub Issue${item.github_issue_number ? ` #${item.github_issue_number}` : ''} 已同步关闭，感恩您共同打磨达摩之门！`,
        action_required: 0,
      });
      return jsonResp({ ok: true, status: 'closed_confirmed', id });
    } else {
      sql.exec(
        `UPDATE feedback_items SET status = 'github_queued', admin_note = ?, updated_at = ? WHERE id = ?`,
        note || '用户反馈尚未完全解决，已重新排入开发队列', now, id
      );
      await commentAndMaybeCloseGithubIssue(
        env,
        item.github_issue_number,
        `🔁 **User Reported Not Yet Resolved**: ${item.user_name} reopened this feedback.\n\n> ${note || 'User indicated the issue still persists.'}`,
        false
      );
      pushNotification(sql, {
        user_id: item.user_id,
        feedback_id: id,
        kind: 'reopened',
        title: `🔁 已重新为您加急排期：${item.title}`,
        body: `我们已将您的补充说明同步至开发队列${item.github_issue_number ? `（GitHub #${item.github_issue_number}）` : ''}，修复发布后将再次通知您确认！`,
        action_required: 0,
      });
      return jsonResp({ ok: true, status: 'github_queued', id });
    }
  }

  // 4. User notifications feed
  if (path === '/api/notifications' && method === 'GET') {
    // Also opportunistically sweep expired 72h items
    await runAutoCloseSweep(sql, env);
    const user_id = (url.searchParams.get('user_id') || '').trim();
    if (!user_id) return jsonResp({ ok: true, items: [], unread_count: 0, pending_confirm_count: 0 });
    const rows = sql.exec(
      `SELECT * FROM feedback_notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 60`,
      user_id
    ).toArray();
    const pendingRows = sql.exec(
      `SELECT id, title, release_version, release_notes, auto_close_at, github_issue_number FROM feedback_items WHERE user_id = ? AND status = 'released_pending_confirm' ORDER BY released_at DESC`,
      user_id
    ).toArray();
    const items = rows.map(r => ({
      id: r.id,
      feedback_id: r.feedback_id,
      kind: r.kind,
      title: r.title,
      body: r.body,
      action_required: Boolean(r.action_required),
      is_read: Boolean(r.is_read),
      created_at: Number(r.created_at),
    }));
    const unread_count = items.filter(x => !x.is_read).length;
    return jsonResp({
      ok: true,
      items,
      unread_count,
      pending_confirm_count: pendingRows.length,
      pending_confirm_items: pendingRows,
    });
  }

  if (path === '/api/notifications/read' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const user_id = String(body.user_id || '').trim();
    const id = String(body.id || '').trim();
    if (id) {
      sql.exec(`UPDATE feedback_notifications SET is_read = 1 WHERE id = ?`, id);
    } else if (user_id) {
      sql.exec(`UPDATE feedback_notifications SET is_read = 1 WHERE user_id = ?`, user_id);
    }
    return jsonResp({ ok: true });
  }

  // 5. Admin Login
  if (path === '/api/admin/login' && method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const password = String(body.password || '').trim();
    const admin_name = String(body.admin_name || '达摩之门运营官').trim().slice(0, 32);
    const expected = env.ADMIN_PASSWORD || 'dharmagate-admin-2026';
    if (!password || password !== expected) {
      return jsonResp({ ok: false, error: '管理员口令错误' }, 401);
    }
    const token = genId('adm') + '_' + Math.random().toString(36).slice(2, 12);
    const now = Date.now();
    sql.exec(
      `INSERT INTO admin_sessions (token, admin_name, created_at, expires_at) VALUES (?, ?, ?, ?)`,
      token, admin_name, now, now + 7 * 24 * 60 * 60 * 1000
    );
    return jsonResp({ ok: true, token, admin_name, github_connected: Boolean(env.GITHUB_TOKEN) });
  }

  // 6. Admin List All Feedback + KPI stats
  if (path === '/api/admin/feedback' && method === 'GET') {
    const admin = verifyAdmin(sql, env, request);
    if (!admin) return jsonResp({ ok: false, error: '需要管理员登录' }, 401);
    await runAutoCloseSweep(sql, env);
    const statusFilter = (url.searchParams.get('status') || 'all').trim();
    const allRows = sql.exec(`SELECT * FROM feedback_items ORDER BY created_at DESC LIMIT 300`).toArray();
    const allItems = allRows.map(rowToItem);
    const counts = {
      total: allItems.length,
      submitted: allItems.filter(x => x.status === 'submitted').length,
      github_queued: allItems.filter(x => x.status === 'github_queued').length,
      released_pending_confirm: allItems.filter(x => x.status === 'released_pending_confirm').length,
      closed: allItems.filter(x => x.status === 'closed_confirmed' || x.status === 'closed_auto_timeout').length,
      merged: allItems.filter(x => x.status === 'merged').length,
      deferred: allItems.filter(x => x.status === 'deferred').length,
      wontfix: allItems.filter(x => x.status === 'wontfix').length,
    };
    const filtered = statusFilter === 'all' ? allItems : allItems.filter(x => x.status === statusFilter);
    return jsonResp({
      ok: true,
      admin,
      github_connected: Boolean(env.GITHUB_TOKEN),
      counts,
      items: filtered,
    });
  }

  // 7. Admin Triage & Lifecycle Actions
  const adminActMatch = path.match(/^\/api\/admin\/feedback\/([^/]+)\/action$/);
  if (adminActMatch && method === 'POST') {
    const admin = verifyAdmin(sql, env, request);
    if (!admin) return jsonResp({ ok: false, error: '需要管理员登录' }, 401);
    const id = adminActMatch[1];
    const body = await request.json().catch(() => ({}));
    const action = String(body.action || '').trim();
    const admin_note = String(body.admin_note || '').trim();
    const rows = sql.exec(`SELECT * FROM feedback_items WHERE id = ?`, id).toArray();
    if (!rows.length) return jsonResp({ ok: false, error: '反馈单不存在' }, 404);
    const item = rowToItem(rows[0]);
    const now = Date.now();

    if (action === 'approve_github') {
      let ghNum = item.github_issue_number;
      let ghUrl = item.github_issue_url;
      let ghError = '';
      if (!ghNum) {
        const ghRes = await createGithubIssueForFeedback(env, item, admin_note);
        if (ghRes.ok) {
          ghNum = ghRes.number;
          ghUrl = ghRes.url;
        } else {
          ghError = ghRes.error || '';
        }
      }
      sql.exec(
        `UPDATE feedback_items SET status = 'github_queued', admin_note = ?, github_issue_number = ?, github_issue_url = ?, updated_at = ? WHERE id = ?`,
        admin_note, ghNum, ghUrl, now, id
      );
      pushNotification(sql, {
        user_id: item.user_id,
        feedback_id: id,
        kind: 'approved_github',
        title: `🚀 您的反馈已确认立项：${item.title}`,
        body: `管理员已审核通过并推送至 GitHub 开发队列${ghNum ? `（Issue #${ghNum} · 标签：user feedback）` : ''}，后台研发 Agent 将周期性自动开发并在发布后通知您确认！${admin_note ? `\n管理员备注：${admin_note}` : ''}`,
        action_required: 0,
      });
      return jsonResp({ ok: true, status: 'github_queued', github_issue_number: ghNum, github_issue_url: ghUrl, github_warning: ghError });
    }

    if (action === 'merge') {
      const target_id = String(body.target_id || '').trim();
      if (!target_id || target_id === id) return jsonResp({ ok: false, error: '请选择要合并的目标反馈单' }, 400);
      const tRows = sql.exec(`SELECT * FROM feedback_items WHERE id = ?`, target_id).toArray();
      if (!tRows.length) return jsonResp({ ok: false, error: '目标反馈单不存在' }, 404);
      const target = rowToItem(tRows[0]);
      sql.exec(
        `UPDATE feedback_items SET status = 'merged', merged_into_id = ?, admin_note = ?, updated_at = ? WHERE id = ?`,
        target_id, admin_note || `已合并至「${target.title}」`, now, id
      );
      if (target.github_issue_number) {
        await commentAndMaybeCloseGithubIssue(
          env,
          target.github_issue_number,
          `🔗 **Merged Related User Feedback** (\`${item.id}\` from ${item.user_name}):\n> ${item.title}\n> ${item.raw_text}`,
          false
        );
      }
      pushNotification(sql, {
        user_id: item.user_id,
        feedback_id: id,
        kind: 'merged',
        title: `🔗 您的反馈已合并至同类需求：${item.title}`,
        body: `您的反馈已与「${target.title}」合并统一推进${target.github_issue_number ? `（GitHub Issue #${target.github_issue_number}）` : ''}，进展将同步通知您。${admin_note ? `\n说明：${admin_note}` : ''}`,
        action_required: 0,
      });
      return jsonResp({ ok: true, status: 'merged', merged_into_id: target_id });
    }

    if (action === 'defer') {
      sql.exec(
        `UPDATE feedback_items SET status = 'deferred', admin_note = ?, updated_at = ? WHERE id = ?`,
        admin_note || '已纳入后续中长期版本规划', now, id
      );
      pushNotification(sql, {
        user_id: item.user_id,
        feedback_id: id,
        kind: 'deferred',
        title: `⏳ 反馈已纳入后续版本规划：${item.title}`,
        body: `管理员评估后决定暂缓至后续版本排期开发。${admin_note ? `说明：${admin_note}` : '感谢您的耐心与建设性建议！'}`,
        action_required: 0,
      });
      return jsonResp({ ok: true, status: 'deferred' });
    }

    if (action === 'wontfix') {
      sql.exec(
        `UPDATE feedback_items SET status = 'wontfix', admin_note = ?, closed_at = ?, updated_at = ? WHERE id = ?`,
        admin_note || '经综合评估暂不纳入开发', now, now, id
      );
      pushNotification(sql, {
        user_id: item.user_id,
        feedback_id: id,
        kind: 'wontfix',
        title: `📋 反馈评估结果（暂不开发）：${item.title}`,
        body: `感谢您的反馈，经产品团队评估暂不计划开发此项。${admin_note ? `原因说明：${admin_note}` : ''}`,
        action_required: 0,
      });
      return jsonResp({ ok: true, status: 'wontfix' });
    }

    if (action === 'mark_released') {
      const release_version = String(body.release_version || 'v1.5.8').trim();
      const release_notes = String(body.release_notes || admin_note || '已完成开发并发布至达摩之门最新版本').trim();
      const autoCloseAt = now + THREE_DAYS_MS;
      sql.exec(
        `UPDATE feedback_items SET status = 'released_pending_confirm', release_version = ?, release_notes = ?, released_at = ?, auto_close_at = ?, updated_at = ? WHERE id = ?`,
        release_version, release_notes, now, autoCloseAt, now, id
      );
      await commentAndMaybeCloseGithubIssue(
        env,
        item.github_issue_number,
        `🚀 **Released in \`${release_version}\`**: ${release_notes}\n\nNotified user **${item.user_name}** for confirmation (auto-closes in 72h if no objection).`,
        false
      );
      pushNotification(sql, {
        user_id: item.user_id,
        feedback_id: id,
        kind: 'released_pending_confirm',
        title: `🎉 您反馈的需求已发布（${release_version}），请确认：${item.title}`,
        body: `${release_notes}\n请在通知中心点击「✅ 确认已解决」或「🔁 仍未解决」。若 3 天内未操作，系统将自动关闭本反馈单。`,
        action_required: 1,
      });
      return jsonResp({ ok: true, status: 'released_pending_confirm', release_version, auto_close_at: autoCloseAt });
    }

    return jsonResp({ ok: false, error: '未知管理员操作：' + action }, 400);
  }

  // 8. Manual or Cron Auto-Close Sweep (72h timeout)
  if (path === '/api/feedback/auto-close-sweep' && method === 'POST') {
    const admin = verifyAdmin(sql, env, request);
    if (!admin) return jsonResp({ ok: false, error: '需要管理员权限' }, 401);
    const forceId = (url.searchParams.get('force_id') || '').trim();
    const res = await runAutoCloseSweep(sql, env, forceId);
    return jsonResp(res);
  }

  return null;
}
