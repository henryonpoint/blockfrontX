#!/usr/bin/env node
// BlockfrontX self-hosted relay: a zero dependency WebSocket publish and subscribe server for LAN parties and
// private servers. The WebSocket handshake and framing are implemented here by hand (RFC 6455), so it runs on any
// Node 18 or newer with nothing installed.
//
//   node relay.mjs                      listens on 0.0.0.0:41234
//   node relay.mjs --port 45000         another port
//   node relay.mjs --static .           also serves the game files from this folder (http://host:port/frontlines.html)
//
// Then open the game with ?relay=ws://host:port (for example frontlines.html?relay=ws://192.168.1.20:41234).
// Over HTTPS pages browsers require wss://, so put the relay behind a TLS proxy for public hosting.
//
// Protocol (binary messages): [op u8][topic length u16 big endian][topic utf8][payload]
//   1 subscribe   2 unsubscribe   3 publish (payload forwarded to every other subscriber of the topic)
//   4 set will (published for this socket when it disconnects)   5 ping (answered with 6 pong)
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
export const acceptKey = (key) => crypto.createHash('sha1').update(key + GUID).digest('base64');

// one WebSocket frame from the server: never masked
export function encodeFrame(opcode, payload = Buffer.alloc(0), fin = true) {
  const n = payload.length;
  const head = n < 126 ? Buffer.alloc(2) : n < 65536 ? Buffer.alloc(4) : Buffer.alloc(10);
  head[0] = (fin ? 0x80 : 0) | opcode;
  if (n < 126) head[1] = n;
  else if (n < 65536) { head[1] = 126; head.writeUInt16BE(n, 2); }
  else { head[1] = 127; head.writeUInt32BE(Math.floor(n / 2 ** 32), 2); head.writeUInt32BE(n >>> 0, 6); }
  return Buffer.concat([head, payload]);
}
// client frames are masked; this also builds those, for tests
export function encodeMaskedFrame(opcode, payload = Buffer.alloc(0), fin = true) {
  const plain = encodeFrame(opcode, payload, fin), hl = plain.length - payload.length;
  const mask = crypto.randomBytes(4), out = Buffer.alloc(plain.length + 4);
  plain.copy(out, 0, 0, hl); out[1] |= 0x80; mask.copy(out, hl);
  for (let i = 0; i < payload.length; i++) out[hl + 4 + i] = payload[i] ^ mask[i & 3];
  return out;
}
// incremental parser: push chunks, receive whole messages (continuation frames joined, control frames reported)
export class FrameParser {
  constructor(maxMessage = 4 * 1024 * 1024) { this.buf = Buffer.alloc(0); this.parts = []; this.partOp = 0; this.max = maxMessage; }
  push(chunk) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    const out = [];
    for (;;) {
      const b = this.buf;
      if (b.length < 2) break;
      const fin = (b[0] & 0x80) !== 0, op = b[0] & 15, masked = (b[1] & 0x80) !== 0;
      let len = b[1] & 127, o = 2;
      if (len === 126) { if (b.length < 4) break; len = b.readUInt16BE(2); o = 4; }
      else if (len === 127) { if (b.length < 10) break; len = b.readUInt32BE(2) * 2 ** 32 + b.readUInt32BE(6); o = 10; }
      if (len > this.max) { out.push({ op: -1, error: 'too big' }); this.buf = Buffer.alloc(0); break; }
      const need = o + (masked ? 4 : 0) + len;
      if (b.length < need) break;
      let data = b.subarray(o + (masked ? 4 : 0), need);
      if (masked) { const m = b.subarray(o, o + 4); const d = Buffer.alloc(len); for (let i = 0; i < len; i++) d[i] = data[i] ^ m[i & 3]; data = d; } else data = Buffer.from(data);
      this.buf = b.subarray(need);
      if (op >= 8) { out.push({ op, data }); continue; }
      if (op !== 0) { this.partOp = op; this.parts = []; }
      this.parts.push(data);
      if (fin) { out.push({ op: this.partOp, data: this.parts.length === 1 ? this.parts[0] : Buffer.concat(this.parts) }); this.parts = []; }
    }
    return out;
  }
}
export function relayFrame(op, topic = '', payload = Buffer.alloc(0)) {
  const t = Buffer.from(topic, 'utf8'), h = Buffer.alloc(3);
  h[0] = op; h.writeUInt16BE(t.length, 1);
  return Buffer.concat([h, t, Buffer.from(payload)]);
}

export function startRelay({ port = 41234, host = '0.0.0.0', staticDir = null, quiet = false } = {}) {
  const topics = new Map();              // topic -> Set(client)
  const clients = new Set();
  const stats = { clients: 0, msgs: 0, bytes: 0, started: Date.now() };
  const log = (...a) => { if (!quiet) console.log(new Date().toISOString().slice(11, 19), ...a); };
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };

  const server = http.createServer((req, res) => {
    const url = decodeURIComponent((req.url || '/').split('?')[0]);
    if (url === '/status') { res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify({ ...stats, clients: clients.size, topics: topics.size })); return; }
    if (staticDir) {
      const file = path.join(staticDir, url === '/' ? 'frontlines.html' : url);
      if (file.startsWith(path.resolve(staticDir)) && fs.existsSync(file) && fs.statSync(file).isFile()) {
        res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        fs.createReadStream(file).pipe(res); return;
      }
    }
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('BlockfrontX relay. Open the game with ?relay=ws://' + (req.headers.host || 'this-host') + '\n');
  });

  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    if (!key || (req.headers.upgrade || '').toLowerCase() !== 'websocket') { socket.end('HTTP/1.1 400 Bad Request\r\n\r\n'); return; }
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + acceptKey(key) + '\r\n\r\n');
    socket.setNoDelay(true);
    const c = { socket, subs: new Set(), will: null, parser: new FrameParser(), alive: true };
    clients.add(c); stats.clients++;
    log('connect', req.socket.remoteAddress, 'clients', clients.size);
    const send = (buf) => { if (c.alive && socket.writable && socket.writableLength < 4 * 1024 * 1024) socket.write(encodeFrame(2, buf)); };
    c.send = send;
    const publish = (topic, payload, except) => {
      const set = topics.get(topic); if (!set) return;
      const frame = encodeFrame(2, relayFrame(3, topic, payload));
      for (const o of set) if (o !== except && o.alive && o.socket.writable && o.socket.writableLength < 4 * 1024 * 1024) o.socket.write(frame);
      stats.msgs++; stats.bytes += payload.length;
    };
    const drop = () => {
      if (!c.alive) return;
      c.alive = false; clients.delete(c);
      for (const t of c.subs) { const s = topics.get(t); if (s) { s.delete(c); if (!s.size) topics.delete(t); } }
      if (c.will) publish(c.will[0], c.will[1], c);
      log('disconnect, clients', clients.size);
    };
    socket.on('data', (chunk) => {
      for (const f of c.parser.push(chunk)) {
        if (f.op === -1 || f.op === 8) { try { socket.end(encodeFrame(8)); } catch (e) { /* closed */ } drop(); return; }
        if (f.op === 9) { socket.write(encodeFrame(10, f.data)); continue; }
        if (f.op !== 2 && f.op !== 1) continue;
        const d = f.data; if (d.length < 3) continue;
        const tl = d.readUInt16BE(1), topic = d.subarray(3, 3 + tl).toString('utf8'), payload = d.subarray(3 + tl);
        switch (d[0]) {
          case 1: { c.subs.add(topic); let s = topics.get(topic); if (!s) topics.set(topic, s = new Set()); s.add(c); break; }
          case 2: { c.subs.delete(topic); const s = topics.get(topic); if (s) { s.delete(c); if (!s.size) topics.delete(topic); } break; }
          case 3: publish(topic, payload, c); break;
          case 4: c.will = [topic, Buffer.from(payload)]; break;
          case 5: send(relayFrame(6)); break;
        }
      }
    });
    socket.on('close', drop); socket.on('error', drop); socket.on('end', drop);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const p = server.address().port;
      log('BlockfrontX relay listening on ws://' + host + ':' + p + (staticDir ? '  (serving ' + staticDir + ')' : ''));
      resolve({ server, port: p, stats, clients, topics, close: () => new Promise((r) => { for (const c of clients) c.socket.destroy(); server.close(() => r()); }) });
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
  startRelay({ port: +opt('port', process.env.PORT || 41234), host: opt('host', '0.0.0.0'), staticDir: opt('static', null) ? path.resolve(opt('static')) : null });
}
