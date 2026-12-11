// ================================================================ networking 1/3: transports, links, rooms, host election
// NET is the room layer every other module talks to. It knows nothing about the game: it moves bytes between the
// players of one room, keeps a roster, measures pings and hands the host role on when the host leaves.
//
// Topology: a star around the host. Every client keeps one PeerLink to the host; the host keeps one per client.
// Each link carries its own reliable ordered stream (sequence numbers, acks, resends, fragments) and an unreliable
// stream, so it works the same over every carrier underneath:
//   webrtc  native RTCPeerConnection with two data channels ('r' ordered and reliable, 'u' unordered, no resends),
//           signalled through the bus. Tried for every client link unless ?rtc=0.
//   mqtt    public MQTT brokers over secure WebSockets, several at once, duplicates dropped (default bus)
//   relay   this repository's relay.mjs (?relay=ws://host:port), a zero dependency Node WebSocket relay
//   local   BroadcastChannel between tabs of one browser (?net=local)
// The bus also carries discovery (public room list), join requests and host announcements.
//
// Query options: ?relay=ws://host:port  ?net=mqtt|relay|local  ?brokers=wss://a,wss://b  ?ice=stun:x,turn:y (or a
// JSON RTCIceServer list)  ?rtc=0  ?netsim=150,5 (adds 150 ms round trip latency and 5 percent packet loss, for tests).
// window.BFX_BROKERS and window.BFX_ICE override the defaults too. No TURN credentials are built in.
//
// API (see also 76_net_sync.js for the game layer):
//   await NET.listRooms(ms)              -> [{code, name, mode, area, n, max, host, phase}]
//   await NET.host({name, mode, area, max, pub, seed})   creates a room, returns its 4 character code
//   await NET.join(code)                 throws with a readable message on failure
//   NET.leave()
//   NET.send(type, bytes, {to, reliable}) to: a peer id, 'host', or omitted for everyone (host relays for clients)
//   NET.on(event, fn)  events: 'msg:<type>' (from, reader), 'peerjoin', 'peerleave', 'roster', 'host' (became host),
//                      'hostchange', 'status', 'chat', 'phase', 'welcome'
//   NET.peers (Map id -> {id, name, team, ready, ping, transport, netId, k, d, score}), NET.myId, NET.isHost, NET.hostId
//   NET.chat(text), NET.setMe({name, team, ready}), NET.setPhase('lobby'|'playing') (host)
const NET_VER = 1, NET_ROOT = 'bfx' + NET_VER;
const NetCfg = (() => {
  const q = typeof QS !== 'undefined' ? QS : new URLSearchParams('');
  const G = typeof window !== 'undefined' ? window : globalThis;
  const list = (s) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : null);
  const iceQ = q.get('ice');
  let ice = G.BFX_ICE || [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  if (iceQ) { try { ice = iceQ.trim()[0] === '[' ? JSON.parse(iceQ) : list(iceQ).map((u) => ({ urls: u })); } catch (e) { /* keep defaults */ } }
  const sim = (q.get('netsim') || '').split(',').map(Number);
  return {
    relay: q.get('relay') || '', transport: q.get('net') || '', rtc: q.get('rtc') !== '0', ice,
    brokers: list(q.get('brokers')) || G.BFX_BROKERS || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'],
    simLatency: sim[0] || 0, simLoss: (sim[1] || 0) / 100,
  };
})();

// ---------------------------------------------------------------- compact binary encoding
const _netTE = new TextEncoder(), _netTD = new TextDecoder();
class NetW {
  constructor(n = 128) { this.b = new Uint8Array(n); this.dv = new DataView(this.b.buffer); this.n = 0; }
  need(k) { if (this.n + k <= this.b.length) return; const nb = new Uint8Array(Math.max(this.b.length * 2, this.n + k + 64)); nb.set(this.b.subarray(0, this.n)); this.b = nb; this.dv = new DataView(nb.buffer); }
  u8(v) { this.need(1); this.b[this.n++] = v & 255; return this; }
  u16(v) { this.need(2); this.dv.setUint16(this.n, v & 65535); this.n += 2; return this; }
  u32(v) { this.need(4); this.dv.setUint32(this.n, v >>> 0); this.n += 4; return this; }
  f32(v) { this.need(4); this.dv.setFloat32(this.n, v); this.n += 4; return this; }
  f64(v) { this.need(8); this.dv.setFloat64(this.n, v); this.n += 8; return this; }
  uv(v) { v = Math.max(0, Math.floor(v)); this.need(8); while (v >= 128) { this.b[this.n++] = (v % 128) | 128; v = Math.floor(v / 128); } this.b[this.n++] = v; return this; }
  sv(v) { v = Math.round(v); return this.uv(v >= 0 ? v * 2 : -v * 2 - 1); }
  raw(u8) { this.need(u8.length); this.b.set(u8, this.n); this.n += u8.length; return this; }
  bytes(u8) { this.uv(u8.length); return this.raw(u8); }
  str(s) { return this.bytes(_netTE.encode(String(s))); }
  json(o) { return this.str(JSON.stringify(o)); }
  done() { return this.b.slice(0, this.n); }
}
class NetR {
  constructor(u8, off = 0) { this.b = u8; this.dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); this.p = off; }
  left() { return this.b.length - this.p; }
  u8() { return this.b[this.p++]; }
  u16() { const v = this.dv.getUint16(this.p); this.p += 2; return v; }
  u32() { const v = this.dv.getUint32(this.p); this.p += 4; return v; }
  f32() { const v = this.dv.getFloat32(this.p); this.p += 4; return v; }
  f64() { const v = this.dv.getFloat64(this.p); this.p += 8; return v; }
  uv() { let v = 0, m = 1, b; do { b = this.b[this.p++]; v += (b & 127) * m; m *= 128; } while (b & 128 && this.p < this.b.length); return v; }
  sv() { const u = this.uv(); return u % 2 ? -(u + 1) / 2 : u / 2; }
  raw(n) { const o = this.b.subarray(this.p, this.p + n); this.p += n; return o; }
  bytes() { return this.raw(this.uv()); }
  str() { return _netTD.decode(this.bytes()); }
  json() { return JSON.parse(this.str()); }
}

// ---------------------------------------------------------------- a small hand written MQTT 3.1.1 codec and client
const MQTT = {
  str(s) { const b = _netTE.encode(s); const o = new Uint8Array(2 + b.length); o[0] = b.length >> 8; o[1] = b.length & 255; o.set(b, 2); return o; },
  len(n) { const o = []; do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; o.push(d); } while (n > 0); return o; },
  packet(head, ...parts) {
    let len = 0; for (const p of parts) len += p.length;
    const L = MQTT.len(len), o = new Uint8Array(1 + L.length + len);
    o[0] = head; o.set(L, 1); let i = 1 + L.length; for (const p of parts) { o.set(p, i); i += p.length; }
    return o;
  },
  connect(clientId, keepAlive = 30, will = null) {
    const flags = 0x02 | (will ? 0x04 : 0);
    const parts = [MQTT.str('MQTT'), new Uint8Array([4, flags, keepAlive >> 8, keepAlive & 255]), MQTT.str(clientId)];
    if (will) { parts.push(MQTT.str(will.topic)); const p = will.payload; parts.push(new Uint8Array([p.length >> 8, p.length & 255]), p); }
    return MQTT.packet(0x10, ...parts);
  },
  subscribe(pid, topic) { return MQTT.packet(0x82, new Uint8Array([pid >> 8, pid & 255]), MQTT.str(topic), new Uint8Array([0])); },
  unsubscribe(pid, topic) { return MQTT.packet(0xa2, new Uint8Array([pid >> 8, pid & 255]), MQTT.str(topic)); },
  publish(topic, payload, retain = false) { return MQTT.packet(0x30 | (retain ? 1 : 0), MQTT.str(topic), payload); },
  ping() { return new Uint8Array([0xc0, 0]); },
  disconnect() { return new Uint8Array([0xe0, 0]); },
  // stream parser: feed bytes as they arrive, get whole packets back
  parser() {
    let buf = new Uint8Array(0);
    return {
      feed(d) {
        const n = new Uint8Array(buf.length + d.length); n.set(buf); n.set(d, buf.length); buf = n;
        const out = [];
        while (buf.length >= 2) {
          let mul = 1, len = 0, i = 1, b, ok = true;
          do { if (i >= buf.length) { ok = false; break; } b = buf[i++]; len += (b & 127) * mul; mul *= 128; } while (b & 128);
          if (!ok || buf.length < i + len) break;
          out.push({ type: buf[0] >> 4, flags: buf[0] & 15, body: buf.slice(i, i + len) });
          buf = buf.slice(i + len);
        }
        return out;
      },
    };
  },
  decodePublish(flags, body) {
    const tl = (body[0] << 8) | body[1], topic = _netTD.decode(body.subarray(2, 2 + tl));
    let k = 2 + tl; if ((flags >> 1) & 3) k += 2;
    return { topic, payload: body.subarray(k) };
  },
};
function mqttLink(url, clientId, will, onMsg, onState) {
  let ws = null, up = false, dead = false, pid = 1, lastRx = 0, parser = null;
  const subs = new Set();
  const send = (u8) => { try { if (ws && ws.readyState === 1) { ws.send(u8); return true; } } catch (e) { /* closed */ } return false; };
  const nextPid = () => (pid = (pid % 60000) + 1);
  function open() {
    if (dead) return;
    try { ws = new WebSocket(url, ['mqtt']); } catch (e) { onState(false); setTimeout(open, 5000); return; }
    ws.binaryType = 'arraybuffer'; parser = MQTT.parser();
    const t0 = setTimeout(() => { if (!up) try { ws.close(); } catch (e) { /* ignore */ } }, 7000);
    ws.onopen = () => send(MQTT.connect(clientId, 30, will));
    ws.onmessage = (e) => {
      lastRx = Date.now();
      for (const p of parser.feed(new Uint8Array(e.data))) {
        if (p.type === 2) {
          if (p.body[1] === 0) { up = true; for (const s of subs) send(MQTT.subscribe(nextPid(), s)); onState(true); } else { dead = true; try { ws.close(); } catch (er) { /* ignore */ } }
        } else if (p.type === 3) { const m = MQTT.decodePublish(p.flags, p.body); try { onMsg(m.topic, m.payload); } catch (er) { console.error(er); } }
      }
    };
    ws.onclose = () => { clearTimeout(t0); const was = up; up = false; onState(false, was); if (!dead) setTimeout(open, was ? 800 : 4000); };
    ws.onerror = () => {};
  }
  // a connection can look open after wifi drops: ping often and give up on a silent one quickly
  const pingT = setInterval(() => { if (!up) return; send(MQTT.ping()); if (Date.now() - lastRx > 7000) { try { ws.close(); } catch (e) { /* ignore */ } } }, 2500);
  open();
  return {
    isUp: () => up,
    buffered: () => { try { return ws ? ws.bufferedAmount : 0; } catch (e) { return 0; } },
    subscribe(t) { subs.add(t); if (up) send(MQTT.subscribe(nextPid(), t)); },
    unsubscribe(t) { subs.delete(t); if (up) send(MQTT.unsubscribe(nextPid(), t)); },
    publish(t, payload) { return up && send(MQTT.publish(t, payload)); },
    close() { dead = true; clearInterval(pingT); try { if (up) send(MQTT.disconnect()); ws && ws.close(); } catch (e) { /* ignore */ } },
  };
}

// ---------------------------------------------------------------- buses: room wide publish and subscribe
// every bus: { kind, label, start(id, willTopic, willBytes) -> Promise<bool>, sub(t), unsub(t), pub(t, u8), up(), close(), onmsg(t, u8) }
function MqttBus(urls) {
  const bus = { kind: 'mqtt', label: 'MQTT relay', onmsg: null, links: [] };
  const subs = new Set();
  bus.start = (id, willTopic, willBytes) => new Promise((res) => {
    let done = false;
    const finish = (v) => { if (!done) { done = true; res(v); } };
    bus.links = urls.map((u, i) => mqttLink(u, 'bfx' + id.toString(36) + i, { topic: willTopic, payload: willBytes }, (t, p) => bus.onmsg && bus.onmsg(t, p), (isUp) => { if (isUp) setTimeout(() => finish(true), 700); }));
    for (const t of subs) bus.links.forEach((l) => l.subscribe(t));
    setTimeout(() => finish(bus.links.some((l) => l.isUp())), 9000);
  });
  bus.sub = (t) => { subs.add(t); bus.links.forEach((l) => l.subscribe(t)); };
  bus.unsub = (t) => { subs.delete(t); bus.links.forEach((l) => l.unsubscribe(t)); };
  bus.pub = (t, u8) => { let ok = false; for (const l of bus.links) if (l.isUp() && l.buffered() < 256 * 1024) ok = l.publish(t, u8) || ok; return ok; };
  bus.up = () => bus.links.filter((l) => l.isUp()).length;
  bus.close = () => bus.links.forEach((l) => l.close());
  return bus;
}
// relay.mjs speaks a tiny frame protocol: [op u8][topic length u16][topic][payload]
// ops: 1 subscribe, 2 unsubscribe, 3 publish, 4 set will (published when the socket closes), 5 ping, 6 pong
function WsRelayBus(url) {
  const bus = { kind: 'relay', label: 'Self-hosted relay', onmsg: null };
  const subs = new Set();
  let ws = null, isUp = false, dead = false, will = null, lastRx = 0, pingT = null;
  const frame = (op, topic, payload) => { const t = _netTE.encode(topic || ''), p = payload || new Uint8Array(0); const o = new Uint8Array(3 + t.length + p.length); o[0] = op; o[1] = t.length >> 8; o[2] = t.length & 255; o.set(t, 3); o.set(p, 3 + t.length); return o; };
  const send = (u8) => { try { if (ws && ws.readyState === 1) { ws.send(u8); return true; } } catch (e) { /* closed */ } return false; };
  function open(res) {
    if (dead) return;
    try { ws = new WebSocket(url); } catch (e) { res && res(false); return; }
    ws.binaryType = 'arraybuffer';
    const t0 = setTimeout(() => { if (!isUp) { try { ws.close(); } catch (e) { /* ignore */ } res && res(false); res = null; } }, 6000);
    ws.onopen = () => {
      clearTimeout(t0); isUp = true; lastRx = Date.now();
      if (will) send(frame(4, will[0], will[1]));
      for (const t of subs) send(frame(1, t));
      res && res(true); res = null;
    };
    ws.onmessage = (e) => {
      lastRx = Date.now();
      const d = new Uint8Array(e.data); if (d.length < 3) return;
      const tl = (d[1] << 8) | d[2], topic = _netTD.decode(d.subarray(3, 3 + tl));
      if (d[0] === 3 && bus.onmsg) bus.onmsg(topic, d.subarray(3 + tl));
    };
    ws.onclose = () => { clearTimeout(t0); const was = isUp; isUp = false; if (!dead) setTimeout(() => open(null), was ? 600 : 3000); res && res(false); res = null; };
    ws.onerror = () => {};
  }
  bus.start = (id, willTopic, willBytes) => new Promise((res) => {
    will = [willTopic, willBytes];
    open(res);
    pingT = setInterval(() => { if (!isUp) return; send(frame(5, '')); if (Date.now() - lastRx > 8000) try { ws.close(); } catch (e) { /* ignore */ } }, 2000);
  });
  bus.sub = (t) => { subs.add(t); send(frame(1, t)); };
  bus.unsub = (t) => { subs.delete(t); send(frame(2, t)); };
  bus.pub = (t, u8) => isUp && ws.bufferedAmount < 512 * 1024 && send(frame(3, t, u8));
  bus.up = () => (isUp ? 1 : 0);
  bus.close = () => { dead = true; clearInterval(pingT); try { if (will) send(frame(3, will[0], will[1])); ws && ws.close(); } catch (e) { /* ignore */ } };
  return bus;
}
function LocalBus() {
  const bus = { kind: 'local', label: 'This browser (tabs)', onmsg: null };
  const subs = new Set();
  let ch = null, will = null;
  const onHide = () => { if (will && ch) ch.postMessage({ t: will[0], d: will[1] }); };
  bus.start = (id, willTopic, willBytes) => {
    will = [willTopic, willBytes];
    ch = new BroadcastChannel(NET_ROOT + '-local');
    ch.onmessage = (e) => { const m = e.data; if (m && subs.has(m.t) && bus.onmsg) bus.onmsg(m.t, new Uint8Array(m.d)); };
    addEventListener('pagehide', onHide);
    return Promise.resolve(true);
  };
  bus.sub = (t) => subs.add(t);
  bus.unsub = (t) => subs.delete(t);
  bus.pub = (t, u8) => { if (!ch) return false; ch.postMessage({ t, d: u8 }); return true; };
  bus.up = () => (ch ? 1 : 0);
  bus.close = () => { onHide(); removeEventListener('pagehide', onHide); if (ch) ch.close(); ch = null; };
  return bus;
}

// ---------------------------------------------------------------- one link between two peers: reliable ordered + unreliable
const P_UNREL = 1, P_REL = 2, P_ACK = 3, P_PING = 4, P_PONG = 5;
const NET_FRAG = 7000;
class PeerLink {
  constructor(net, id) {
    this.net = net; this.id = id;
    this.sendSeq = 1; this.unacked = new Map(); this.recvNext = 1; this.ooo = new Map(); this.fragBuf = [];
    this.rtt = 0; this.srtt = 150; this.rttvar = 50; this.lastRx = performance.now(); this.lastPing = 0; this.ackDirty = false; this.lastAck = 0;
    this.rtc = null; this.pc = null; this.rtcTried = false;
    this.txBytes = 0; this.rxBytes = 0; this.resends = 0;
  }
  get transport() { return this.rtc ? 'webrtc' : this.net.bus ? this.net.bus.kind : 'none'; }
  sendReliable(u8) {
    for (let off = 0, first = true; first || off < u8.length; first = false) {
      const part = u8.subarray(off, off + NET_FRAG); off += NET_FRAG;
      const flag = u8.length <= NET_FRAG ? 0 : off >= u8.length ? 2 : 1;
      const pkt = new NetW(part.length + 8).u8(P_REL).u32(this.sendSeq).u8(flag).raw(part).done();
      this.unacked.set(this.sendSeq, { pkt, t0: performance.now(), t: performance.now(), tries: 1 });
      this.sendSeq++;
      this.raw(pkt, true);
    }
  }
  sendUnreliable(u8) { const pkt = new Uint8Array(u8.length + 1); pkt[0] = P_UNREL; pkt.set(u8, 1); this.raw(pkt, false); }
  raw(pkt, reliable) { this.txBytes += pkt.length; this.net._rawSend(this, pkt, reliable); }
  onPacket(u8) {
    this.lastRx = performance.now(); this.rxBytes += u8.length;
    const r = new NetR(u8), type = r.u8();
    if (type === P_UNREL) this.net._deliver(this.id, u8.subarray(1), false);
    else if (type === P_REL) {
      const seq = r.u32();
      this.ackDirty = true;
      if (seq < this.recvNext || this.ooo.has(seq)) return;
      this.ooo.set(seq, u8.subarray(5));
      while (this.ooo.has(this.recvNext)) {
        const body = this.ooo.get(this.recvNext); this.ooo.delete(this.recvNext); this.recvNext++;
        const flag = body[0], data = body.subarray(1);
        if (flag === 0) this.net._deliver(this.id, data, true);
        else {
          this.fragBuf.push(data);
          if (flag === 2) { let n = 0; for (const f of this.fragBuf) n += f.length; const all = new Uint8Array(n); let o = 0; for (const f of this.fragBuf) { all.set(f, o); o += f.length; } this.fragBuf = []; this.net._deliver(this.id, all, true); }
        }
      }
    } else if (type === P_ACK) {
      const cum = r.u32(), mask = r.u32(), now = performance.now();
      const take = (s) => { const e = this.unacked.get(s); if (!e) return; if (e.tries === 1) this._rttSample(now - e.t0); this.unacked.delete(s); };
      for (const s of [...this.unacked.keys()]) if (s <= cum) take(s);
      for (let i = 0; i < 32; i++) if (mask & (1 << i)) take(cum + 2 + i);   // bit i: seq cum + 2 + i (cum + 1 is the gap)
    } else if (type === P_PING) { const t = r.f64(); this.raw(new NetW(9).u8(P_PONG).f64(t).done(), false); }
    else if (type === P_PONG) this._rttSample(performance.now() - r.f64());
  }
  _rttSample(ms) {
    ms = Math.max(0, ms);
    if (!this.rtt) { this.srtt = ms; this.rttvar = ms / 2; }
    this.rttvar = this.rttvar * 0.75 + Math.abs(this.srtt - ms) * 0.25;
    this.srtt = this.srtt * 0.8 + ms * 0.2; this.rtt = ms;
  }
  get rto() { return clamp(this.srtt + this.rttvar * 4 + 30, 90, 2000); }
  get ping() { return Math.round(this.srtt); }
  tick(now) {
    if (this.ackDirty && now - this.lastAck > 15) {
      let mask = 0; for (let i = 0; i < 32; i++) if (this.ooo.has(this.recvNext + 1 + i)) mask |= 1 << i;
      this.raw(new NetW(9).u8(P_ACK).u32(this.recvNext - 1).u32(mask >>> 0).done(), false);
      this.ackDirty = false; this.lastAck = now;
    }
    const rto = this.rto;
    let budget = 64;
    for (const [, e] of this.unacked) {
      if (now - e.t < rto * Math.min(4, e.tries)) continue;
      if (budget-- <= 0) break;
      e.t = now; e.tries++; this.resends++; this.raw(e.pkt, true);
    }
    if (now - this.lastPing > 700) { this.lastPing = now; this.raw(new NetW(9).u8(P_PING).f64(now).done(), false); }
  }
  close() { this.closeRtc(); }
  closeRtc() { try { this.pc && this.pc.close(); } catch (e) { /* ignore */ } this.pc = null; this.rtc = null; }
}

// ---------------------------------------------------------------- the room layer
const NETC = { HELLO: 1, WELCOME: 2, REJECT: 3, ROSTER: 4, BYE: 5, HOSTA: 6, RTC: 7, PEERUP: 8, ALIVE: 9, CHAT: 10, RELAY: 11, PHASE: 12, ANNOUNCE: 13, RELAYED: 14 };
const NET_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const NET = {
  cfg: NetCfg, bus: null, busKind: '', myId: 0, name: 'Player', team: 0, ready: false,
  active: false, isHost: false, hostId: 0, code: '', room: null, phase: 'lobby', epoch: 0, joinOrder: 0, nextOrder: 1,
  peers: new Map(), links: new Map(), handlers: {}, status: 'offline', note: '', rooms: new Map(),
  stats: { tx: 0, rx: 0, txRate: 0, rxRate: 0, t: 0, ltx: 0, lrx: 0, dup: 0 },
  _seen: new Map(), _busSeq: 1, _pump: null, _hostSeen: 0, _election: null, _helloT: 0, _joinRes: null,

  // ---------------------------------------------------------------- events
  on(ev, fn) { (this.handlers[ev] || (this.handlers[ev] = [])).push(fn); return fn; },
  off(ev, fn) { const l = this.handlers[ev]; if (l) { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); } },
  emit(ev, ...a) { const l = this.handlers[ev]; if (l) for (const fn of l.slice()) { try { fn(...a); } catch (e) { console.error('NET handler ' + ev, e); } } },
  setStatus(status, note) { this.status = status; if (note !== undefined) this.note = note; this.emit('status', status, this.note); },

  // ---------------------------------------------------------------- bus and topics
  T(...p) { return [NET_ROOT, ...p].join('/'); },
  pickBus() {
    const c = this.cfg, k = c.transport || (c.relay ? 'relay' : 'mqtt');
    if (k === 'local') return LocalBus();
    if (k === 'relay') return WsRelayBus(c.relay || 'ws://' + location.hostname + ':41234');
    return MqttBus(c.brokers);
  },
  async connectBus() {
    if (this.bus) return true;
    if (!this.myId) this.myId = (crypto.getRandomValues(new Uint32Array(1))[0] | 1) >>> 0;
    const bus = this.pickBus();
    bus.onmsg = (t, u8) => this._busMsg(t, u8);
    this.setStatus('connecting', 'Connecting through ' + bus.label.toLowerCase() + '...');
    const ok = await bus.start(this.myId, this.T('bye'), this._env(0, 1, new NetW().u8(NETC.BYE).done(), 0));
    if (!ok) { bus.close(); this.setStatus('failed', 'Could not reach the ' + bus.label.toLowerCase() + '. Check the network, or use ?relay=ws://host:port or ?net=local.'); return false; }
    this.bus = bus; this.busKind = bus.kind;
    bus.sub(this.T('bye'));
    if (!this._pump) this._pump = setInterval(() => this.pump(), 15);
    this.setStatus('online', 'Connected through ' + bus.label.toLowerCase());
    return true;
  },
  // envelope: [0xBF][from u32][to u32][bus seq u32][kind u8: 0 link packet, 1 room control][payload]
  _env(to, kind, payload, seq) {
    const w = new NetW(payload.length + 14).u8(0xbf).u32(this.myId).u32(to).u32(seq === undefined ? this._busSeq++ : seq).u8(kind).raw(payload);
    return w.done();
  },
  _dupe(from, seq) {
    if (seq === 0) return false;
    let s = this._seen.get(from);
    if (!s) { s = { max: seq, bits: new Set([seq]) }; this._seen.set(from, s); return false; }
    if (s.bits.has(seq)) return true;
    if (seq + 4096 < s.max) return true;
    s.bits.add(seq); if (seq > s.max) s.max = seq;
    if (s.bits.size > 6000) { for (const v of s.bits) if (v + 4096 < s.max) s.bits.delete(v); }
    return false;
  },
  _busMsg(topic, u8) {
    if (u8.length < 14 || u8[0] !== 0xbf) return;
    const r = new NetR(u8, 1), from = r.u32(), to = r.u32(), seq = r.u32(), kind = r.u8();
    if (from === this.myId || (to && to !== this.myId)) return;
    if (this._dupe(from, seq)) { this.stats.dup++; return; }
    this.stats.rx += u8.length;
    const body = u8.subarray(14);
    // simulated latency and loss are applied on the sending side only (see _rawSend), so both directions add up
    if (kind === 0) {
      let l = this.links.get(from);
      // a client accepts a link from whoever answers its hello; the host only from players in its roster
      if (!l && this.active && (this.isHost ? this.peers.has(from) : this._joinRes || this._resume || from === this.hostId)) l = this._link(from);
      if (l) l.onPacket(body);
    }
    else if (kind === 1) this._control(from, new NetR(body), topic);
  },
  _sim(fn) {
    const c = this.cfg;
    if (c.simLoss && Math.random() < c.simLoss) return;
    if (c.simLatency) setTimeout(fn, (c.simLatency / 2) * (0.9 + Math.random() * 0.2)); else fn();
  },
  _rawSend(link, pkt, reliable) {
    this._sim(() => {
      if (link.rtc) {
        const ch = reliable ? link.rtc.r : link.rtc.u;
        if (ch.readyState === 'open') { if (ch.bufferedAmount < 1 << 20) ch.send(pkt); this.stats.tx += pkt.length; return; }
        link.closeRtc();
      }
      if (!this.bus) return;
      const env = this._env(link.id, 0, pkt);
      this.stats.tx += env.length;
      this.bus.pub(this.T('r', this.code, 'p', link.id), env);
    });
  },
  _ctl(to, type, obj) {
    // room control: small JSON messages on the room topics, sent through the same simulated network
    if (!this.bus || !this.code) return;
    const env = this._env(to || 0, 1, new NetW().u8(type).json(obj || {}).done());
    this._sim(() => { if (!this.bus) return; this.stats.tx += env.length; this.bus.pub(to ? this.T('r', this.code, 'p', to) : this.T('r', this.code, 'all'), env); });
  },

  // ---------------------------------------------------------------- discovery
  async listRooms(ms = 2500) {
    if (!(await this.connectBus())) return [];
    this.bus.sub(this.T('lobby'));
    await sleep(ms);
    const now = performance.now(), out = [];
    for (const [code, r] of this.rooms) { if (now - r.t > 6000) this.rooms.delete(code); else out.push(r); }
    return out.sort((a, b) => b.n - a.n);
  },
  newCode() { let c = ''; const r = crypto.getRandomValues(new Uint8Array(4)); for (let i = 0; i < 4; i++) c += NET_CODE_CHARS[r[i] % NET_CODE_CHARS.length]; return c; },
  cleanCode(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); },

  // ---------------------------------------------------------------- hosting and joining
  _enterRoom(code) {
    this.code = code;
    this.bus.sub(this.T('r', code, 'all')); this.bus.sub(this.T('r', code, 'p', this.myId));
    this.active = true;
  },
  _me() { return { id: this.myId, name: this.name, team: this.team, ready: this.ready, joinOrder: this.joinOrder, netId: this.joinOrder, k: 0, d: 0, score: 0, ping: 0, transport: 'host', lastSeen: performance.now() }; },
  async host(opts = {}) {
    if (this.active) this.leave();
    if (!(await this.connectBus())) throw new Error(this.note);
    const code = this.cleanCode(opts.code) || this.newCode();
    this.room = { name: String(opts.name || this.name + "'s game").slice(0, 32), mode: opts.mode || 'survival', area: opts.area || 'heartlands', max: clamp(opts.max | 0 || 8, 2, 32), pub: opts.pub !== false, seed: opts.seed >>> 0 || ((Math.random() * 0xffffffff) >>> 0), match: opts.match || 'free', cheatsOn: opts.cheatsOn !== false };
    this.isHost = true; this.hostId = this.myId; this.epoch = 1; this.joinOrder = 1; this.nextOrder = 2; this.phase = 'lobby';
    this.peers.clear(); this.peers.set(this.myId, this._me());
    this._enterRoom(code);
    this.setStatus('lobby', 'Hosting room ' + code);
    this.emit('host', true); this.emit('roster');
    return code;
  },
  async join(code) {
    code = this.cleanCode(code);
    if (code.length !== 4) throw new Error('Room codes are 4 letters or numbers.');
    if (this.active) this.leave();
    if (!(await this.connectBus())) throw new Error(this.note);
    this.isHost = false; this.hostId = 0; this.peers.clear(); this.epoch = 0;
    this._enterRoom(code);
    this.setStatus('joining', 'Looking for room ' + code + '...');
    const ok = await new Promise((res) => {
      this._joinRes = res; this._helloT = 0;
      setTimeout(() => { if (this._joinRes === res) { this._joinRes = null; res('No room ' + code + ' answered. Check the code, and that you use the same connection type as the host.'); } }, 20000);
    });
    if (ok !== true) { this.leave(); this.setStatus('failed', ok); throw new Error(ok); }
    return true;
  },
  leave() {
    if (!this.active) return;
    if (this.bus) {
      this._ctl(0, NETC.BYE, {});
      this.bus.unsub(this.T('r', this.code, 'all')); this.bus.unsub(this.T('r', this.code, 'p', this.myId));
    }
    for (const l of this.links.values()) l.close();
    this.links.clear(); this.peers.clear();
    this.active = false; this.isHost = false; this.hostId = 0; this.code = ''; this.room = null; this._election = null; this._resume = false; this._joinRes = null;
    this.setStatus('online', 'Left the room');
    this.emit('left');
  },
  setMe(patch) {
    if (patch.name !== undefined) this.name = String(patch.name).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 18) || 'Player';
    if (patch.team !== undefined) this.team = patch.team | 0;
    if (patch.ready !== undefined) this.ready = !!patch.ready;
    const me = this.peers.get(this.myId);
    if (me) Object.assign(me, { name: this.name, team: this.team, ready: this.ready });
    if (!this.active) return;
    if (this.isHost) { this._rosterDirty = true; this.emit('roster'); } else this.sendCtlToHost(NETC.PEERUP, { name: this.name, team: this.team, ready: this.ready });
  },
  setPhase(phase) { if (!this.isHost) return; this.phase = phase; this._rosterDirty = true; this.emit('phase', phase); },
  setScore(id, patch) { const p = this.peers.get(id); if (p && this.isHost) { Object.assign(p, patch); this._rosterDirty = true; } },
  sendCtlToHost(type, obj) { const l = this.links.get(this.hostId); if (l) l.sendReliable(new NetW().u8(0).u8(type).json(obj).done()); },

  // ---------------------------------------------------------------- messaging
  // app messages: [type u8 >= 20][body]; core messages over links: [0][control type][json]
  send(type, data, opts = {}) {
    if (!this.active) return;
    const body = data instanceof NetW ? data.done() : data;
    const msg = new Uint8Array(body.length + 1); msg[0] = type; msg.set(body, 1);
    const to = opts.to === 'host' ? this.hostId : opts.to;
    const go = (l) => (opts.reliable ? l.sendReliable(msg) : l.sendUnreliable(msg));
    if (to) { const l = this.links.get(to); if (l) go(l); else if (to === this.myId) this._deliver(this.myId, msg, !!opts.reliable); return; }
    if (this.isHost) for (const l of this.links.values()) go(l);
    else { const l = this.links.get(this.hostId); if (l) l.sendReliable(new NetW(msg.length + 4).u8(0).u8(NETC.RELAY).bytes(msg).done()); }
  },
  broadcast(type, data, reliable = true) { this.send(type, data, { reliable }); },
  _deliver(from, u8, reliable) {
    if (!u8.length) return;
    const type = u8[0];
    if (type === 0) {
      const r = new NetR(u8, 1), ct = r.u8();
      if (ct === NETC.RELAY) {
        const inner = r.bytes();
        if (this.isHost) { for (const [id, l] of this.links) if (id !== from) l.sendReliable(new NetW(inner.length + 8).u8(0).u8(NETC.RELAYED).u32(from).bytes(inner).done()); this._deliverApp(from, inner); }
        return;
      }
      if (ct === NETC.RELAYED) { const src = r.u32(); this._deliverApp(src, r.bytes()); return; }
      this._linkCtl(from, ct, r);
      return;
    }
    this._deliverApp(from, u8);
  },
  _deliverApp(from, u8) {
    this.emit('msg:' + u8[0], from, new NetR(u8, 1));
  },

  // ---------------------------------------------------------------- control messages
  _link(id) {
    let l = this.links.get(id);
    if (!l) { l = new PeerLink(this, id); this.links.set(id, l); }
    return l;
  },
  _control(from, r, topic) {
    const type = r.u8();
    if (type === NETC.BYE) { this._peerGone(from, 'left'); return; }
    if (type === NETC.ANNOUNCE) { const o = r.json(); o.t = performance.now(); this.rooms.set(o.code, o); return; }
    if (!this.active) return;
    const o = r.json();
    if (type === NETC.HELLO && this.isHost) {
      const known = this.peers.get(from);
      const humans = [...this.peers.values()].length;
      if (!known && humans >= this.room.max) { this._ctl(from, NETC.REJECT, { why: 'That room is full (' + this.room.max + ' players).' }); return; }
      if (!known) {
        const order = o.order && !this.peers.size ? o.order : this.nextOrder++;
        const p = { id: from, name: String(o.name || 'Player').slice(0, 18), team: o.team | 0, ready: false, joinOrder: order, netId: order, k: o.k | 0, d: o.d | 0, score: o.score | 0, ping: 0, transport: this.busKind, lastSeen: performance.now() };
        if (o.resume && o.order) { p.joinOrder = p.netId = o.order; this.nextOrder = Math.max(this.nextOrder, o.order + 1); }
        p.welcomed = true;
        this.peers.set(from, p);
        const l = this._link(from);
        l.sendReliable(new NetW().u8(0).u8(NETC.WELCOME).json({ host: this.myId, epoch: this.epoch, order: p.joinOrder, room: this.room, phase: this.phase, roster: this._roster() }).done());
        this._rosterDirty = true;
        this.emit('peerjoin', p, o);
        this.emit('roster');
      } else {
        known.lastSeen = performance.now();
        if (!known.welcomed) {
          // a player coming back to a new host after migration
          known.welcomed = true; known.transport = this.busKind;
          if (o.k !== undefined) Object.assign(known, { k: o.k | 0, d: o.d | 0, score: o.score | 0 });
          this._link(from).sendReliable(new NetW().u8(0).u8(NETC.WELCOME).json({ host: this.myId, epoch: this.epoch, order: known.joinOrder, room: this.room, phase: this.phase, roster: this._roster() }).done());
          this.emit('peerjoin', known, o);
        }
      }
      return;
    }
    if (type === NETC.REJECT && this._joinRes) { const res = this._joinRes; this._joinRes = null; res(o.why || 'The host turned the join down.'); return; }
    if (type === NETC.HOSTA) {
      if (this.isHost && from !== this.myId) {
        // two hosts after a split: the older epoch, then the earlier joiner, keeps the room
        const mine = [this.epoch, -this.joinOrder], theirs = [o.epoch, -(o.order || 1e9)];
        if (theirs[0] > mine[0] || (theirs[0] === mine[0] && theirs[1] > mine[1])) this._demote(from, o);
        return;
      }
      if (!this.isHost && (from === this.hostId || o.epoch > this.epoch || !this.hostId)) {
        if (from !== this.hostId && this.hostId && o.epoch >= this.epoch) this._switchHost(from, o);
        this._hostSeen = performance.now();
      }
      return;
    }
    if (type === NETC.ALIVE) { const p = this.peers.get(from); if (p) p.aliveAt = performance.now(); return; }
  },
  _linkCtl(from, ct, r) {
    const o = r.json();
    if (ct === NETC.WELCOME) {
      this.hostId = o.host; this.epoch = o.epoch; this.joinOrder = o.order; this.room = o.room; this.phase = o.phase; this._hostSeen = performance.now(); this._election = null;
      this._applyRoster(o.roster);
      this.setStatus(this.phase === 'playing' ? 'playing' : 'lobby', 'Connected to ' + (o.room.name || 'the room'));
      if (this._joinRes) { const res = this._joinRes; this._joinRes = null; res(true); }
      this.emit('welcome', o);
      if (this.cfg.rtc && this.busKind !== 'local' && typeof RTCPeerConnection !== 'undefined') this._rtcOffer(this.links.get(from));
      return;
    }
    if (ct === NETC.ROSTER) { if (from === this.hostId) { const ph = this.phase; this.phase = o.phase; this._applyRoster(o.roster); if (ph !== o.phase) this.emit('phase', o.phase); } return; }
    if (ct === NETC.PEERUP && this.isHost) { const p = this.peers.get(from); if (p) { p.name = String(o.name || p.name).slice(0, 18); p.team = o.team | 0; p.ready = !!o.ready; this._rosterDirty = true; this.emit('roster'); } return; }
    if (ct === NETC.CHAT) {
      if (this.isHost && from !== this.myId) { const p = this.peers.get(from); this.chat(o.text, p); return; }
      this.emit('chat', o); return;
    }
    if (ct === NETC.RTC) { this._rtcSignal(from, o); return; }
  },
  chat(text, asPeer) {
    text = String(text || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 200);
    if (!text || !this.active) return;
    if (!this.isHost) { this.sendCtlToHost(NETC.CHAT, { text }); return; }
    const p = asPeer || this.peers.get(this.myId);
    const msg = { id: p.id, name: p.name, team: p.team, text, t: Date.now() };
    for (const l of this.links.values()) l.sendReliable(new NetW().u8(0).u8(NETC.CHAT).json(msg).done());
    this.emit('chat', msg);
  },
  _roster() { return [...this.peers.values()].map((p) => ({ id: p.id, name: p.name, team: p.team, ready: p.ready, order: p.joinOrder, netId: p.netId, ping: p.id === this.myId ? 0 : p.ping, tr: p.transport, k: p.k, d: p.d, score: p.score })); },
  _applyRoster(list) {
    const keep = new Set();
    for (const q of list) {
      keep.add(q.id);
      let p = this.peers.get(q.id);
      if (!p) { p = { id: q.id, lastSeen: performance.now(), aliveAt: performance.now() }; this.peers.set(q.id, p); if (q.id !== this.myId) this.emit('peerjoin', p, {}); }
      Object.assign(p, { name: q.name, team: q.team, ready: q.ready, joinOrder: q.order, netId: q.netId, ping: q.ping, transport: q.tr, k: q.k, d: q.d, score: q.score });
      if (q.id === this.myId) { this.joinOrder = q.order; }
    }
    for (const id of [...this.peers.keys()]) if (!keep.has(id)) { const p = this.peers.get(id); this.peers.delete(id); this.emit('peerleave', p); }
    const mine = this.peers.get(this.myId); if (mine) { mine.name = this.name; }
    this.emit('roster');
  },
  _peerGone(id, why) {
    if (!this.active) return;
    if (!this.isHost && id === this.hostId) { this._startElection('The host ' + why); return; }
    const p = this.peers.get(id);
    const l = this.links.get(id); if (l) { l.close(); this.links.delete(id); }
    if (p && this.isHost) { this.peers.delete(id); this._rosterDirty = true; this.emit('peerleave', p); this.emit('roster'); }
  },

  // ---------------------------------------------------------------- host migration
  _startElection(why) {
    if (this._election) return;
    const old = this.hostId;
    const l = this.links.get(old); if (l) { l.close(); this.links.delete(old); }
    const oldPeer = this.peers.get(old); this.peers.delete(old);
    if (oldPeer) this.emit('peerleave', oldPeer);
    this._election = { old, tried: new Set([old]), t: performance.now() };
    this.setStatus('migrating', why + '. Choosing a new host...');
    this._elect();
  },
  _elect() {
    const E = this._election, now = performance.now();
    const cands = [...this.peers.values()].filter((p) => !E.tried.has(p.id) && (p.id === this.myId || now - (p.aliveAt || 0) < 4000)).sort((a, b) => a.joinOrder - b.joinOrder);
    const c = cands[0];
    if (!c) { this.setStatus('failed', 'Everyone else left the room.'); return; }
    E.cand = c.id; E.t = now;
    if (c.id === this.myId) this._promote();
  },
  _promote() {
    this._election = null;
    this.isHost = true; this.hostId = this.myId; this.epoch++;
    let maxOrder = this.joinOrder;
    for (const p of this.peers.values()) maxOrder = Math.max(maxOrder, p.joinOrder || 0);
    this.nextOrder = maxOrder + 1;
    for (const [id, l] of this.links) { l.close(); this.links.delete(id); }
    // keep the other players in the roster: they will say hello to the new host within a second
    for (const p of this.peers.values()) { p.lastSeen = performance.now(); p.welcomed = p.id === this.myId; if (p.id !== this.myId) { p.transport = this.busKind; this._link(p.id); } }
    this._rosterDirty = true;
    this.setStatus(this.phase === 'playing' ? 'playing' : 'lobby', 'You are now the host of room ' + this.code);
    this._hostA(); this.emit('host', true); this.emit('hostchange', this.myId); this.emit('roster');
  },
  _switchHost(id, o) {
    for (const [lid, l] of this.links) if (lid !== id) { l.close(); this.links.delete(lid); }
    const prev = this.hostId;
    this.hostId = id; this.epoch = o.epoch; this._election = null; this._hostSeen = performance.now();
    if (prev && prev !== id) { const pp = this.peers.get(prev); if (pp && !this.isHost) { this.peers.delete(prev); this.emit('peerleave', pp); } }
    this._link(id);
    this._helloT = 0; this._resume = true;
    this.setStatus(this.phase === 'playing' ? 'playing' : 'lobby', 'Reconnected to the new host');
    this.emit('hostchange', id);
  },
  _demote(newHost, o) {
    this.isHost = false; this.emit('host', false);
    this._switchHost(newHost, o);
  },
  _hostA() { this._ctl(0, NETC.HOSTA, { epoch: this.epoch, order: this.joinOrder, name: this.name }); },

  // ---------------------------------------------------------------- WebRTC upgrade, signalled over the link
  _rtcNew(link) {
    const pc = new RTCPeerConnection({ iceServers: this.cfg.ice });
    link.pc = pc;
    pc.onicecandidate = (e) => { if (e.candidate) this._rtcSend(link, { c: e.candidate.toJSON() }); };
    const ch = {};
    const ready = () => { if (ch.r && ch.u && ch.r.readyState === 'open' && ch.u.readyState === 'open' && link.pc === pc) { link.rtc = ch; const p = this.peers.get(link.id); if (p) { p.transport = 'webrtc'; this._rosterDirty = true; } this.emit('roster'); } };
    const wire = (c) => {
      c.binaryType = 'arraybuffer';
      ch[c.label] = c;
      c.onopen = ready;
      c.onmessage = (e) => { this.stats.rx += e.data.byteLength; link.onPacket(new Uint8Array(e.data)); };
      c.onclose = () => { if (link.rtc === ch) { link.rtc = null; const p = this.peers.get(link.id); if (p) p.transport = this.busKind; } };
    };
    pc.ondatachannel = (e) => wire(e.channel);
    link._wire = wire;
    setTimeout(() => { if (link.pc === pc && !link.rtc) link.closeRtc(); }, 12000);
    return pc;
  },
  _rtcSend(link, o) { link.sendReliable(new NetW().u8(0).u8(NETC.RTC).json(o).done()); },
  async _rtcOffer(link) {
    if (!link || link.rtcTried) return; link.rtcTried = true;
    try {
      const pc = this._rtcNew(link);
      link._wire(pc.createDataChannel('r', { ordered: true }));
      link._wire(pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 }));
      await pc.setLocalDescription(await pc.createOffer());
      this._rtcSend(link, { sdp: pc.localDescription.toJSON() });
    } catch (e) { link.closeRtc(); }
  },
  async _rtcSignal(from, o) {
    const link = this.links.get(from); if (!link) return;
    try {
      if (o.sdp && o.sdp.type === 'offer') {
        link.closeRtc();
        const pc = this._rtcNew(link);
        await pc.setRemoteDescription(o.sdp);
        await pc.setLocalDescription(await pc.createAnswer());
        this._rtcSend(link, { sdp: pc.localDescription.toJSON() });
      } else if (o.sdp && link.pc) await link.pc.setRemoteDescription(o.sdp);
      else if (o.c && link.pc) await link.pc.addIceCandidate(o.c);
    } catch (e) { /* a failed upgrade just keeps the bus */ }
  },

  // ---------------------------------------------------------------- the pump: timers for links, heartbeats, migration
  pump() {
    const now = performance.now();
    if (now - this.stats.t > 1000) { const dt = (now - this.stats.t) / 1000; this.stats.txRate = (this.stats.tx - this.stats.ltx) / dt; this.stats.rxRate = (this.stats.rx - this.stats.lrx) / dt; this.stats.ltx = this.stats.tx; this.stats.lrx = this.stats.rx; this.stats.t = now; }
    if (!this.active) { this.emit('pump', now); return; }
    for (const l of this.links.values()) l.tick(now);
    this._beat = (this._beat || 0) + 1;
    if (this.isHost) {
      if (now - (this._hostAT || 0) > 1000) { this._hostAT = now; this._hostA(); if (this.room.pub) this.bus.pub(this.T('lobby'), this._env(0, 1, new NetW().u8(NETC.ANNOUNCE).json({ code: this.code, name: this.room.name, mode: this.room.mode, area: this.room.area, n: this.peers.size, max: this.room.max, host: this.name, phase: this.phase }).done())); }
      for (const [id, l] of this.links) {
        const p = this.peers.get(id);
        if (p) { p.ping = l.ping; if (l.lastRx > p.lastSeen) p.lastSeen = l.lastRx; if (!l.rtc && p.transport === 'webrtc') p.transport = this.busKind; }
        if (now - l.lastRx > 5000) this._peerGone(id, 'timed out');
      }
      if ((this._rosterDirty && now - (this._rosterT || 0) > 250) || now - (this._rosterT || 0) > 1000) {
        this._rosterDirty = false; this._rosterT = now;
        const msg = new NetW().u8(0).u8(NETC.ROSTER).json({ phase: this.phase, roster: this._roster() }).done();
        for (const l of this.links.values()) l.sendReliable(msg);
      }
    } else {
      if (now - (this._aliveT || 0) > 1000) { this._aliveT = now; this._ctl(0, NETC.ALIVE, {}); }
      const hl = this.links.get(this.hostId);
      if (hl && now - hl.lastRx < 1500) this._hostSeen = Math.max(this._hostSeen, hl.lastRx);
      if (this._election) {
        if (now - this._election.t > 8000) { this._election.tried.add(this._election.cand); this._elect(); }
      } else if (this.hostId && now - this._hostSeen > 15000 && this.phase !== undefined && !this._joinRes) this._startElection('The host stopped answering');
      if ((this._joinRes || this._resume) && now - this._helloT > 900) {
        this._helloT = now;
        const extra = this._resume ? this._resumeInfo() : {};
        this._ctl(this._resume ? this.hostId : 0, NETC.HELLO, Object.assign({ name: this.name, team: this.team }, extra));
        if (this._resume && this.links.get(this.hostId) && this.links.get(this.hostId).recvNext > 1) this._resume = false;
      }
    }
    this.emit('pump', now);
  },
  _resumeInfo() { const me = this.peers.get(this.myId) || {}; return { resume: 1, order: this.joinOrder, k: me.k, d: me.d, score: me.score }; },

  // ---------------------------------------------------------------- readouts for the interface and tests
  transportLabel() {
    if (!this.bus) return 'offline';
    const hl = this.links.get(this.hostId);
    if (!this.isHost && hl && hl.rtc) return 'WebRTC direct (signalled via ' + this.bus.label + ')';
    if (this.isHost && [...this.links.values()].some((l) => l.rtc)) return 'WebRTC direct + ' + this.bus.label;
    return this.bus.label;
  },
  pingTo(id) { const l = this.links.get(id || this.hostId); return l ? l.ping : 0; },
  debug() {
    return { me: this.myId, host: this.hostId, isHost: this.isHost, code: this.code, epoch: this.epoch, status: this.status, phase: this.phase, peers: [...this.peers.values()].map((p) => [p.id, p.name, p.joinOrder, p.ping, p.transport]), links: [...this.links.values()].map((l) => ({ id: l.id, ping: l.ping, unacked: l.unacked.size, resends: l.resends, tr: l.transport })), tx: Math.round(this.stats.txRate), rx: Math.round(this.stats.rxRate), dup: this.stats.dup };
  },
};
