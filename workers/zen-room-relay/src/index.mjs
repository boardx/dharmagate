// Single Global Cloudflare Durable Object (Signaling-Only Hub)
// Cost-optimized: ONE DO handles lightweight room directory + WebRTC handshake (offer/answer/ice).
// All ongoing room chat, rituals, 3D presence & audio are relayed P2P through the Room Host's computer via WebRTC DataChannel + Media!

export class ZenRoomDO {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.rooms = new Map(); // roomCode -> { hostPeer: string|null, peers: Map<peerId, session> }
  }

  getRoom(roomCode) {
    let r = this.rooms.get(roomCode);
    if (!r) {
      r = { hostPeer: null, peers: new Map() };
      this.rooms.set(roomCode, r);
    }
    return r;
  }

  rosterList(roomObj) {
    return [...roomObj.peers.values()].map(s => ({
      peer: s.peer,
      id: s.peer,
      name: s.name,
      seat: s.seat,
      pose: s.pose,
      isHost: s.peer === roomObj.hostPeer,
      avatar: s.avatar,
    }));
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
        peers: r ? this.rosterList(r) : [],
      }), { headers: { 'content-type': 'application/json', ...this.corsHeaders() } });
    }

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426, headers: this.corsHeaders() });
    }

    const peerId = (url.searchParams.get('peer') || `peer_${Math.random().toString(36).slice(2, 8)}`).slice(0, 64);
    const name = (url.searchParams.get('name') || '同修行者').slice(0, 40);
    const preferHost = url.searchParams.get('role') === 'host';

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();

    const roomObj = this.getRoom(roomCode);
    const usedSeats = new Set([...roomObj.peers.values()].map(s => s.seat));
    let seat = 0;
    while (usedSeats.has(seat) && seat < 1000) seat++;

    const session = {
      ws: server,
      peer: peerId,
      name,
      seat,
      pose: 'sit',
      avatar: { display_name: name, robe: 'qing_shan', style: 'song' },
      joinedAt: Date.now(),
    };
    roomObj.peers.set(peerId, session);

    // Room creator (first peer, or desktop host if no host yet) becomes Room Host Relay!
    if (!roomObj.hostPeer || !roomObj.peers.has(roomObj.hostPeer)) {
      roomObj.hostPeer = peerId;
    } else if (preferHost && roomObj.peers.size === 1) {
      roomObj.hostPeer = peerId;
    }

    this.sendSafe(server, {
      type: 'snapshot',
      room: roomCode,
      peer: peerId,
      seat,
      hostPeer: roomObj.hostPeer,
      isHost: roomObj.hostPeer === peerId,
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
      try {
        const msg = JSON.parse(String(evt.data || '{}'));
        if (!msg || typeof msg !== 'object') return;
        const t = String(msg.type || '');
        if (t === 'ping') {
          this.sendSafe(server, { type: 'pong', ts: Date.now() });
          return;
        }
        // Lightweight presence/avatar metadata update
        if (t === 'hello' || t === 'presence' || t === 'avatar_update') {
          if (msg.name) session.name = String(msg.name).slice(0, 40);
          if (msg.avatar && typeof msg.avatar === 'object') {
            session.avatar = { ...session.avatar, ...msg.avatar };
            if (msg.avatar.display_name) session.name = String(msg.avatar.display_name).slice(0, 40);
          }
          if (typeof msg.seat === 'number' && msg.seat >= 0 && msg.seat < 1000) session.seat = msg.seat;
          if (msg.pose) session.pose = String(msg.pose).slice(0, 24);
          this.broadcastRoom(roomObj, {
            type: 'roster',
            room: roomCode,
            hostPeer: roomObj.hostPeer,
            peers: this.rosterList(roomObj),
          });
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

        // Fallback relay ONLY if a client couldn't open WebRTC DataChannel (strict NAT/firewall)
        if (msg.viaFallback) {
          this.broadcastRoom(roomObj, {
            ...msg,
            room: roomCode,
            peer: peerId,
            from: peerId,
            name: msg.name || session.name,
            hostPeer: roomObj.hostPeer,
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
        // Automatic Host promotion if the previous Room Host leaves
        if (roomObj.hostPeer === peerId) {
          const nextHost = roomObj.peers.keys().next().value || null;
          roomObj.hostPeer = nextHost;
        }
        this.broadcastRoom(roomObj, {
          type: 'peer_leave',
          room: roomCode,
          peer: peerId,
          name: session.name,
          hostPeer: roomObj.hostPeer,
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
      return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    }
    if (url.pathname === '/health') {
      return new Response(JSON.stringify({ ok: true, service: 'dharmagate-zen-relay', mode: 'single-global-do-webrtc-host-relay', version: '1.5.1' }), {
        headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
      });
    }
    if (url.pathname === '/assets/zen3d.bundle.js' || url.pathname === '/assets/sites_geo_81.js') {
      const file = url.pathname.split('/').pop();
      const upstream = await fetch(`https://dharmagate.us/downloads/${file}`, { cf: { cacheTtl: 3600, cacheEverything: true } });
      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          'content-type': 'application/javascript; charset=utf-8',
          'cache-control': 'public, max-age=3600',
          'access-control-allow-origin': '*',
        },
      });
    }
    // Single Global DO instance for all rooms (maximum cost efficiency — signaling only!)
    const id = env.ZEN_ROOM.idFromName('GLOBAL-SIGNAL-HUB');
    const stub = env.ZEN_ROOM.get(id);
    return stub.fetch(request);
  },
};
