const jsonHeaders = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {status, headers: jsonHeaders});
}

async function readJson(request) {
  const text = await request.text();
  if (!text) return {};
  if (text.length > 2 * 1024 * 1024) throw new Error('Payload too large');
  return JSON.parse(text);
}

export function createLocalApi(db) {
  return {
    async fetch(request) {
      const url = new URL(request.url);
      const path = url.pathname;
      const method = request.method;
      try {
        if (path === '/api/local/summary' && method === 'GET') {
          return json({ok: true, summary: db.getSummary()});
        }
        if (path === '/api/local/catalogue/stats' && method === 'GET') {
          const summary = db.getSummary();
          const total = Object.values(summary.catalogueCounts).reduce((a, b) => a + b, 0);
          return json({ok: true, total, counts: summary.catalogueCounts});
        }
        if (path === '/api/local/sessions') {
          if (method === 'GET') return json({ok: true, items: db.listSessions(url.searchParams.get('limit'))});
          if (method === 'POST') return json({ok: true, item: db.addSession(await readJson(request))}, 201);
        }
        if (path.startsWith('/api/local/sessions/') && method === 'DELETE') {
          const id = Number(path.split('/').pop());
          return json({ok: true, deleted: db.deleteSession(id)});
        }
        if (path === '/api/local/bookmarks') {
          if (method === 'GET') return json({ok: true, items: db.listBookmarks(url.searchParams.get('kind') || '', url.searchParams.get('limit'))});
          if (method === 'POST') return json({ok: true, item: db.upsertBookmark(await readJson(request))}, 201);
        }
        if (path.startsWith('/api/local/bookmarks/') && method === 'DELETE') {
          const id = Number(path.split('/').pop());
          return json({ok: true, deleted: db.deleteBookmark(id)});
        }
        if (path === '/api/local/notes') {
          if (method === 'GET') return json({ok: true, items: db.listNotes(url.searchParams.get('limit'))});
          if (method === 'POST') return json({ok: true, item: db.addNote(await readJson(request))}, 201);
        }
        if (path.startsWith('/api/local/notes/')) {
          const id = Number(path.split('/').pop());
          if (method === 'PUT') {
            const updated = db.updateNote(id, await readJson(request));
            return updated ? json({ok: true, item: updated}) : json({ok: false, error: 'Not found'}, 404);
          }
          if (method === 'DELETE') return json({ok: true, deleted: db.deleteNote(id)});
        }
        if (path === '/api/local/visits') {
          if (method === 'GET') return json({ok: true, items: db.listVisits(url.searchParams.get('limit'))});
          if (method === 'POST') {
            const body = await readJson(request);
            return json({ok: true, item: db.recordVisit(body.siteId, body.siteName, body.lastRoute)}, 201);
          }
        }
        if (path === '/api/local/prefs') {
          if (method === 'GET') return json({ok: true, prefs: db.getPrefs()});
          if (method === 'PUT' || method === 'POST') {
            const body = await readJson(request);
            if (body.key) return json({ok: true, item: db.setPref(body.key, body.value)});
            const saved = [];
            for (const [k, v] of Object.entries(body)) saved.push(db.setPref(k, v));
            return json({ok: true, items: saved});
          }
        }
        if (path === '/api/local/progress') {
          if (method === 'GET') return json({ok: true, items: db.listProgress(url.searchParams.get('limit'))});
          if (method === 'PUT' || method === 'POST') {
            return json({ok: true, item: db.upsertProgress(await readJson(request))});
          }
        }
        if (path === '/api/local/search' && method === 'GET') {
          const q = url.searchParams.get('q') || '';
          const kind = url.searchParams.get('kind') || '';
          const limit = url.searchParams.get('limit') || 30;
          return json({ok: true, query: q, kind, items: db.searchCatalogue(q, kind, limit)});
        }
        if (path === '/api/local/export' && method === 'GET') {
          return new Response(JSON.stringify(db.exportBackup(), null, 2), {
            status: 200,
            headers: {
              ...jsonHeaders,
              'content-disposition': `attachment; filename="dharmagate-local-backup-${new Date().toISOString().slice(0, 10)}.json"`,
            },
          });
        }
        if (path === '/api/local/import' && method === 'POST') {
          const imported = db.importBackup(await readJson(request));
          return json({ok: true, imported});
        }
        return json({ok: false, error: 'Not found'}, 404);
      } catch (error) {
        return json({ok: false, error: error.message || 'Bad request'}, 400);
      }
    },
  };
}
