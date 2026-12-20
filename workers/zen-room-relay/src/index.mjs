import { isZenSocialPath, renderZenSocialPage } from '../../../apps/web/src/zen-social-page.mjs';
import { handleFeedbackLoopRequest, runAutoCloseSweep } from './feedback-loop.mjs';
import { renderAdminConsolePage } from './admin-console-page.mjs';

// Single Global Cloudflare Durable Object (Signaling-Only Hub v1.5.2)
// Cost-optimized: ONE DO handles room directory, collision-free seats (0..999),
// late-joiner state snapshot (active timer, incense/chant totals, last 12 chats),
// instant Host failover, and lightweight WebRTC signaling (offer/answer/ice).
// Ongoing chat, rituals, 3D presence & mixed pure-voice audio flow P2P via the Room Host's computer!

export class ZenRoomDO {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.rooms = new Map(); // roomCode -> { hostPeer, peers: Map, incense, chant, timer, recentChats: [] }
  }

  getRoom(roomCode) {
    let r = this.rooms.get(roomCode);
    if (!r) {
      r = {
        hostPeer: null,
        peers: new Map(),
        spaceId: null,
        lighting: 'dawn',
        incense: 0,
        chant: 0,
        timer: null, // { minutes, startedAt, endsAt, by }
        recentChats: [], // last 12 messages for late joiners
      };
      this.rooms.set(roomCode, r);
    }
    return r;
  }

  rosterList(roomObj) {
    return [...roomObj.peers.values()]
      .sort((a, b) => a.seat - b.seat)
      .map(s => ({
        peer: s.peer,
        id: s.peer,
        name: s.name,
        seat: s.seat,
        pose: s.pose,
        speaking: Boolean(s.speaking),
        meditating: Boolean(s.meditating),
        isHost: s.peer === roomObj.hostPeer,
        avatar: s.avatar,
      }));
  }

  activeTimerSnapshot(roomObj) {
    if (!roomObj.timer) return null;
    if (Date.now() >= roomObj.timer.endsAt) {
      roomObj.timer = null;
      return null;
    }
    return {
      ...roomObj.timer,
      remainingSec: Math.max(0, Math.ceil((roomObj.timer.endsAt - Date.now()) / 1000)),
    };
  }

  sendSafe(ws, payload) {
    try { ws.send(JSON.stringify(payload)); } catch (_) {}
  }

  broadcastRoom(roomObj, payload, exceptPeer = null) {
    const raw = JSON.stringify(payload);
    for (const [pid, s] of roomObj.peers.entries()) {
      if (exceptPeer && pid === exceptPeer) continue;
      try { s.ws.send(raw); } catch (_) { roomObj.peers.delete(pid); }
    }
  }

  corsHeaders() {
    return {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'access-control-allow-headers': '*',
    };
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/feedback') || url.pathname.startsWith('/api/notifications') || url.pathname.startsWith('/api/admin/')) {
      const fbResp = await handleFeedbackLoopRequest(request, url, this.state.storage.sql, this.env);
      if (fbResp) return fbResp;
    }
    if (url.pathname === '/internal/cron-sweep') {
      const res = await runAutoCloseSweep(this.state.storage.sql, this.env);
      return new Response(JSON.stringify(res), { headers: { 'content-type': 'application/json' } });
    }
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: this.corsHeaders() });
    }
    const roomCode = (url.searchParams.get('room') || 'DG-10-MAIN')
      .trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 48) || 'DG-10-MAIN';

    if (url.pathname.endsWith('/stats')) {
      const r = this.rooms.get(roomCode);
      return new Response(JSON.stringify({
        ok: true,
        room: roomCode,
        host_peer: r?.hostPeer || null,
        peer_count: r ? r.peers.size : 0,
        incense_count: r ? r.incense : 0,
        chant_count: r ? r.chant : 0,
        timer: r ? this.activeTimerSnapshot(r) : null,
        peers: r ? this.rosterList(r) : [],
      }), { headers: { 'content-type': 'application/json', ...this.corsHeaders() } });
    }

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426, headers: this.corsHeaders() });
    }

    const peerId = (url.searchParams.get('peer') || `peer_${Math.random().toString(36).slice(2, 8)}`).slice(0, 64);
    const name = (url.searchParams.get('name') || '同修行者').slice(0, 40);
    const reqSpace = (url.searchParams.get('space') || '').trim().replace(/[^a-z0-9_]/gi, '').slice(0, 32) || null;
    const reqLighting = (url.searchParams.get('lighting') || '').trim().replace(/[^a-z0-9_]/gi, '').slice(0, 24) || null;

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();

    const roomObj = this.getRoom(roomCode);
    // Prune any dead sockets before assigning seat
    for (const [pid, s] of roomObj.peers.entries()) {
      if (Date.now() - s.lastSeen > 90000) roomObj.peers.delete(pid);
    }

    // Deterministic collision-free seat assignment (0..999)
    const usedSeats = new Set([...roomObj.peers.values()].map(s => s.seat));
    let seat = 0;
    while (usedSeats.has(seat) && seat < 1000) seat++;

    const session = {
      ws: server,
      peer: peerId,
      name,
      seat,
      pose: 'sit',
      speaking: false,
      meditating: Boolean(this.activeTimerSnapshot(roomObj)),
      avatar: { display_name: name, robe: 'qing_shan', style: 'song' },
      joinedAt: Date.now(),
      lastSeen: Date.now(),
    };
    roomObj.peers.set(peerId, session);

    if (!roomObj.hostPeer || !roomObj.peers.has(roomObj.hostPeer)) {
      roomObj.hostPeer = peerId;
      if (reqSpace) roomObj.spaceId = reqSpace;
      if (reqLighting) roomObj.lighting = reqLighting;
    }

    // Send full late-joiner state snapshot (including Host's authoritative spaceId, lighting & timer)!
    this.sendSafe(server, {
      type: 'snapshot',
      room: roomCode,
      peer: peerId,
      seat,
      hostPeer: roomObj.hostPeer,
      isHost: roomObj.hostPeer === peerId,
      spaceId: roomObj.spaceId,
      lighting: roomObj.lighting,
      incense_count: roomObj.incense,
      chant_count: roomObj.chant,
      timer: this.activeTimerSnapshot(roomObj),
      recent_chats: roomObj.recentChats,
      peers: this.rosterList(roomObj),
    });

    this.broadcastRoom(roomObj, {
      type: 'peer_join',
      room: roomCode,
      peer: peerId,
      name: session.name,
      seat: session.seat,
      hostPeer: roomObj.hostPeer,
      avatar: session.avatar,
      peers: this.rosterList(roomObj),
    }, peerId);

    server.addEventListener('message', (evt) => {
      session.lastSeen = Date.now();
      try {
        const msg = JSON.parse(String(evt.data || '{}'));
        if (!msg || typeof msg !== 'object') return;
        const t = String(msg.type || '');
        if (t === 'ping') {
          this.sendSafe(server, { type: 'pong', ts: Date.now() });
          return;
        }
        // Lightweight presence / speaking / meditating metadata update
        if (t === 'hello' || t === 'presence' || t === 'avatar_update') {
          if (msg.name) session.name = String(msg.name).slice(0, 40);
          if (msg.avatar && typeof msg.avatar === 'object') {
            session.avatar = { ...session.avatar, ...msg.avatar };
            if (msg.avatar.display_name) session.name = String(msg.avatar.display_name).slice(0, 40);
          }
          if (typeof msg.speaking === 'boolean') session.speaking = msg.speaking;
          if (typeof msg.meditating === 'boolean') session.meditating = msg.meditating;
          if (msg.pose && typeof msg.pose === 'string') session.pose = msg.pose.slice(0, 24);
          this.broadcastRoom(roomObj, {
            type: 'roster',
            room: roomCode,
            hostPeer: roomObj.hostPeer,
            peers: this.rosterList(roomObj),
          });
          return;
        }

        // Host-only authoritative space style & lighting change (broadcast immediately to ALL peers!)
        if (t === 'space_change') {
          if (peerId !== roomObj.hostPeer) return;
          if (msg.spaceId) roomObj.spaceId = String(msg.spaceId).replace(/[^a-z0-9_]/gi, '').slice(0, 32);
          if (msg.lighting) roomObj.lighting = String(msg.lighting).replace(/[^a-z0-9_]/gi, '').slice(0, 24);
          this.broadcastRoom(roomObj, {
            type: 'space_change',
            room: roomCode,
            from: peerId,
            peer: peerId,
            name: session.name,
            spaceId: roomObj.spaceId,
            lighting: roomObj.lighting,
            hostPeer: roomObj.hostPeer,
            ts: Date.now(),
          }, peerId);
          return;
        }

        // Lightweight Host checkpoint so late joiners & failover stay 100% synced
        if (t === 'state_checkpoint' && peerId === roomObj.hostPeer) {
          if (msg.spaceId) roomObj.spaceId = String(msg.spaceId).replace(/[^a-z0-9_]/gi, '').slice(0, 32);
          if (msg.lighting) roomObj.lighting = String(msg.lighting).replace(/[^a-z0-9_]/gi, '').slice(0, 24);
          if (typeof msg.incense_count === 'number') roomObj.incense = Math.max(roomObj.incense, msg.incense_count);
          if (typeof msg.chant_count === 'number') roomObj.chant = Math.max(roomObj.chant, msg.chant_count);
          if (msg.timer !== undefined) roomObj.timer = msg.timer;
          return;
        }

        // Primary role of the Global DO: targeted WebRTC P2P signaling (Guest <-> Host)
        if (msg.to && (t === 'rtc_offer' || t === 'rtc_answer' || t === 'rtc_ice' || t === 'signal')) {
          const target = roomObj.peers.get(String(msg.to));
          if (target) {
            this.sendSafe(target.ws, { ...msg, from: peerId, peer: peerId, name: session.name, room: roomCode });
          }
          return;
        }

        // Host-only authoritative timer control (non-host timer mutations are strictly ignored!)
        if (t === 'timer_start' || t === 'timer_stop' || t === 'meditation') {
          if (peerId !== roomObj.hostPeer) return;
          if (t === 'timer_start' || (t === 'meditation' && msg.action === 'start')) {
            const mins = Math.max(1, Math.min(180, Number(msg.minutes || 20)));
            const remSec = Math.max(1, Number(msg.remainingSec || mins * 60));
            roomObj.timer = { minutes: mins, startedAt: Date.now(), endsAt: Date.now() + remSec * 1000, by: session.name };
            for (const s of roomObj.peers.values()) s.meditating = true;
          } else if (t === 'timer_stop' || (t === 'meditation' && msg.action === 'stop')) {
            roomObj.timer = null;
            for (const s of roomObj.peers.values()) s.meditating = false;
          }
          this.broadcastRoom(roomObj, {
            ...msg,
            room: roomCode,
            peer: peerId,
            from: peerId,
            name: msg.name || session.name,
            hostPeer: roomObj.hostPeer,
            timer: this.activeTimerSnapshot(roomObj),
            remainingSec: this.activeTimerSnapshot(roomObj)?.remainingSec || 0,
            peers: this.rosterList(roomObj),
            ts: Date.now(),
          }, peerId);
          return;
        }

        // Track room counters & recent chats even on fallback path
        if (t === 'incense') roomObj.incense++;
        if (t === 'chant') roomObj.chant += Math.max(1, Number(msg.delta || 1));
        if (t === 'chat' && msg.text) {
          roomObj.recentChats.push({ name: msg.name || session.name, text: String(msg.text).slice(0, 200), ts: Date.now() });
          if (roomObj.recentChats.length > 12) roomObj.recentChats.shift();
        }

        // Fallback relay ONLY if WebRTC P2P DataChannel isn't open (strict NAT/firewall)
        if (msg.viaFallback) {
          this.broadcastRoom(roomObj, {
            ...msg,
            room: roomCode,
            peer: peerId,
            from: peerId,
            name: msg.name || session.name,
            hostPeer: roomObj.hostPeer,
            incense_count: roomObj.incense,
            chant_count: roomObj.chant,
            timer: this.activeTimerSnapshot(roomObj),
            peers: this.rosterList(roomObj),
            ts: Date.now(),
          }, peerId);
        }
      } catch (_) {}
    });

    const cleanup = () => {
      if (roomObj.peers.get(peerId)?.ws === server) {
        roomObj.peers.delete(peerId);
        if (roomObj.peers.size === 0) {
          this.rooms.delete(roomCode);
          return;
        }
        let hostChanged = false;
        if (roomObj.hostPeer === peerId) {
          roomObj.hostPeer = roomObj.peers.keys().next().value || null;
          hostChanged = true;
        }
        this.broadcastRoom(roomObj, {
          type: 'peer_leave',
          room: roomCode,
          peer: peerId,
          name: session.name,
          hostPeer: roomObj.hostPeer,
          hostChanged,
          incense_count: roomObj.incense,
          chant_count: roomObj.chant,
          timer: this.activeTimerSnapshot(roomObj),
          peers: this.rosterList(roomObj),
        });
      }
    };
    server.addEventListener('close', cleanup);
    server.addEventListener('error', cleanup);

    return new Response(null, { status: 101, webSocket: client });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, x-admin-token, authorization', 'access-control-allow-methods': 'GET, POST, OPTIONS' } });
    }
    if (url.pathname === '/admin' || url.pathname === '/admin/') {
      return renderAdminConsolePage();
    }
    if (url.pathname.startsWith('/api/feedback') || url.pathname.startsWith('/api/notifications') || url.pathname.startsWith('/api/admin/')) {
      const fbId = env.ZEN_ROOM.idFromName('GLOBAL-FEEDBACK-HUB');
      return env.ZEN_ROOM.get(fbId).fetch(request);
    }
    if (url.pathname === '/health') {
      return new Response(JSON.stringify({ ok: true, service: 'dharmagate-zen-relay', mode: 'single-global-do-webrtc-host-relay', version: '1.5.3' }), {
        headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
      });
    }
    if (isZenSocialPath(url.pathname)) {
      return renderZenSocialPage(request);
    }
    if (url.pathname.startsWith('/assets/models/') && url.pathname.endsWith('.glb')) {
      const file = url.pathname.split('/').pop().replace(/[^a-z0-9._-]/gi, '');
      const upstream = await fetch(`https://dharmagate.us/downloads/${file}`, { cf: { cacheTtl: 604800, cacheEverything: true } });
      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          'content-type': 'model/gltf-binary',
          'cache-control': 'public, max-age=604800',
          'access-control-allow-origin': '*',
        },
      });
    }
    if (url.pathname === '/assets/zen3d.bundle.js' || url.pathname === '/assets/sites_geo_81.js' || url.pathname === '/assets/sites_3d_dna_81.js' || url.pathname === '/assets/yinqing.mp3' || url.pathname === '/assets/mokugyo.mp3') {
      const file = url.pathname.split('/').pop();
      const isAudio = file.endsWith('.mp3');
      const upstream = await fetch(`https://dharmagate.us/downloads/${file}`, { cf: { cacheTtl: 86400, cacheEverything: true } });
      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          'content-type': isAudio ? 'audio/mpeg' : 'application/javascript; charset=utf-8',
          'cache-control': 'public, max-age=86400',
          'access-control-allow-origin': '*',
        },
      });
    }
    const id = env.ZEN_ROOM.idFromName('GLOBAL-SIGNAL-HUB');
    const stub = env.ZEN_ROOM.get(id);
    return stub.fetch(request);
  },

  async scheduled(_event, env, ctx) {
    const fbId = env.ZEN_ROOM.idFromName('GLOBAL-FEEDBACK-HUB');
    ctx.waitUntil(env.ZEN_ROOM.get(fbId).fetch('https://internal/internal/cron-sweep'));
  },
};
