// Client-side controller for DharmaGate local SQLite workbench pages (/local/records, /local/notes)
(function () {
  async function api(path, init) {
    const res = await fetch(path, init);
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (k === 'className') node.className = v;
        else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
        else node.setAttribute(k, String(v));
      }
    }
    for (const c of [].concat(children || [])) {
      if (c == null) continue;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return node;
  }

  async function initRecordsPage() {
    const root = document.getElementById('dg-local-records');
    if (!root) return;
    const statusEl = document.getElementById('dg-records-status');
    const summaryEl = document.getElementById('dg-records-summary');
    const listEl = document.getElementById('dg-records-list');
    const form = document.getElementById('dg-session-form');
    const importInput = document.getElementById('dg-import-file');

    const setStatus = (msg, isError) => {
      if (!statusEl) return;
      statusEl.textContent = msg;
      statusEl.dataset.state = isError ? 'error' : 'ok';
    };

    async function refresh() {
      try {
        const [{summary}, {items}] = await Promise.all([
          api('/api/local/summary'),
          api('/api/local/sessions?limit=50'),
        ]);
        const catTotal = Object.values(summary.catalogueCounts || {}).reduce((a, b) => a + b, 0);
        summaryEl.replaceChildren(
          el('div', {className: 'stat-grid'}, [
            el('div', {className: 'stat-card'}, [el('strong', null, String(summary.sessions)), el('span', null, '修学记录数')]),
            el('div', {className: 'stat-card'}, [el('strong', null, `${summary.totalMinutes} 分钟`), el('span', null, '累计修学时长')]),
            el('div', {className: 'stat-card'}, [el('strong', null, String(summary.totalChants)), el('span', null, '累计诵持数')]),
            el('div', {className: 'stat-card'}, [el('strong', null, String(summary.visitedSites)), el('span', null, '已参访道场')]),
            el('div', {className: 'stat-card'}, [el('strong', null, String(summary.bookmarks)), el('span', null, '本地收藏')]),
            el('div', {className: 'stat-card'}, [el('strong', null, String(summary.notes)), el('span', null, '修学笔记')]),
            el('div', {className: 'stat-card'}, [el('strong', null, String(catTotal)), el('span', null, '本地索引条目')]),
            el('div', {className: 'stat-card'}, [el('strong', null, `${Math.max(1, Math.round((summary.dbBytes || 0) / 1024))} KB`), el('span', null, 'SQLite 数据库')]),
          ]),
        );
        if (!items.length) {
          listEl.replaceChildren(el('p', null, '暂无本机 SQLite 修学记录，可在上方快速登记一条。'));
          return;
        }
        const modeNames = {timer: '静坐', chant: '诵持', sound: '聆听', reading: '研读'};
        const ul = el('ul', {className: 'record-list'}, items.map(item =>
          el('li', null, [
            el('div', null, [
              el('span', {className: 'badge'}, modeNames[item.mode] || item.mode),
              ' ',
              el('strong', null, item.title || (modeNames[item.mode] || '修学')),
              el('small', null, `${Math.round(item.duration_sec / 60)} 分钟${item.count ? ` · ${item.count} 遍` : ''} · ${item.completed_at.slice(0, 16).replace('T', ' ')}`),
              item.note ? el('p', null, item.note) : null,
            ]),
            el('button', {
              type: 'button',
              className: 'btn-ghost',
              onClick: async () => {
                try {
                  await api(`/api/local/sessions/${item.id}`, {method: 'DELETE'});
                  setStatus('已删除该条本地记录');
                  refresh();
                } catch (e) { setStatus(e.message, true); }
              },
            }, '删除'),
          ]),
        ));
        listEl.replaceChildren(ul);
      } catch (e) {
        setStatus(`加载失败：${e.message}`, true);
      }
    }

    form?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const fd = new FormData(form);
      try {
        await api('/api/local/sessions', {
          method: 'POST',
          headers: {'content-type': 'application/json'},
          body: JSON.stringify({
            mode: fd.get('mode') || 'timer',
            title: fd.get('title') || '',
            durationSec: Math.max(0, Number(fd.get('minutes') || 0) * 60),
            count: Math.max(0, Number(fd.get('count') || 0)),
            note: fd.get('note') || '',
          }),
        });
        form.reset();
        setStatus('已写入本机 SQLite 数据库');
        refresh();
      } catch (e) {
        setStatus(`保存失败：${e.message}`, true);
      }
    });

    importInput?.addEventListener('change', async () => {
      const file = importInput.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const res = await api('/api/local/import', {
          method: 'POST',
          headers: {'content-type': 'application/json'},
          body: text,
        });
        setStatus(`备份导入成功：修学 ${res.imported.sessions} 条，收藏 ${res.imported.bookmarks} 条，笔记 ${res.imported.notes} 条`);
        refresh();
      } catch (e) {
        setStatus(`导入失败：${e.message}`, true);
      } finally {
        importInput.value = '';
      }
    });

    refresh();
  }

  async function initNotesPage() {
    const root = document.getElementById('dg-local-notes');
    if (!root) return;
    const statusEl = document.getElementById('dg-notes-status');
    const notesEl = document.getElementById('dg-notes-list');
    const bookmarksEl = document.getElementById('dg-bookmarks-list');
    const noteForm = document.getElementById('dg-note-form');
    const bookmarkForm = document.getElementById('dg-bookmark-form');

    const setStatus = (msg, isError) => {
      if (!statusEl) return;
      statusEl.textContent = msg;
      statusEl.dataset.state = isError ? 'error' : 'ok';
    };

    async function refresh() {
      try {
        const [nRes, bRes] = await Promise.all([
          api('/api/local/notes?limit=100'),
          api('/api/local/bookmarks?limit=100'),
        ]);
        notesEl.replaceChildren(
          nRes.items.length
            ? el('ul', {className: 'record-list'}, nRes.items.map(n =>
              el('li', null, [
                el('div', null, [
                  el('strong', null, n.ref_title || '通用修学笔记'),
                  el('small', null, `${n.ref_type}${n.ref_id ? ` · ${n.ref_id}` : ''} · 更新于 ${n.updated_at}`),
                  el('p', null, n.content),
                ]),
                el('button', {
                  type: 'button',
                  className: 'btn-ghost',
                  onClick: async () => {
                    await api(`/api/local/notes/${n.id}`, {method: 'DELETE'});
                    setStatus('已删除笔记');
                    refresh();
                  },
                }, '删除'),
              ]),
            ))
            : el('p', null, '暂无本地笔记，可在上方新建。'),
        );
        bookmarksEl.replaceChildren(
          bRes.items.length
            ? el('ul', {className: 'record-list'}, bRes.items.map(b =>
              el('li', null, [
                el('div', null, [
                  el('span', {className: 'badge'}, b.kind),
                  ' ',
                  el('a', {href: b.url}, b.title),
                  el('small', null, `${b.target_id}${b.tags ? ` · ${b.tags}` : ''}`),
                ]),
                el('button', {
                  type: 'button',
                  className: 'btn-ghost',
                  onClick: async () => {
                    await api(`/api/local/bookmarks/${b.id}`, {method: 'DELETE'});
                    setStatus('已移除收藏');
                    refresh();
                  },
                }, '移除'),
              ]),
            ))
            : el('p', null, '暂无本地收藏。'),
        );
      } catch (e) {
        setStatus(`加载失败：${e.message}`, true);
      }
    }

    noteForm?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const fd = new FormData(noteForm);
      try {
        await api('/api/local/notes', {
          method: 'POST',
          headers: {'content-type': 'application/json'},
          body: JSON.stringify({
            refType: fd.get('refType') || 'general',
            refId: fd.get('refId') || '',
            refTitle: fd.get('refTitle') || '',
            content: fd.get('content') || '',
          }),
        });
        noteForm.reset();
        setStatus('笔记已保存到本机 SQLite');
        refresh();
      } catch (e) { setStatus(`保存失败：${e.message}`, true); }
    });

    bookmarkForm?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const fd = new FormData(bookmarkForm);
      try {
        await api('/api/local/bookmarks', {
          method: 'POST',
          headers: {'content-type': 'application/json'},
          body: JSON.stringify({
            kind: fd.get('kind') || 'page',
            targetId: fd.get('targetId') || String(Date.now()),
            title: fd.get('title') || '',
            url: fd.get('url') || '/',
            tags: fd.get('tags') || '',
          }),
        });
        bookmarkForm.reset();
        setStatus('已添加到本机收藏');
        refresh();
      } catch (e) { setStatus(`收藏失败：${e.message}`, true); }
    });

    refresh();
  }

  document.addEventListener('DOMContentLoaded', () => {
    initRecordsPage();
    initNotesPage();
  });
})();
