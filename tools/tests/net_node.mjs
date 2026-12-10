// Node-only tests for the network layer: MQTT codec, binary encoding, relay.mjs framing, and full NET rooms
// (join, reliable delivery under simulated loss, host migration) running several NET instances over relay.mjs.
// Usage: node tools/tests/net_node.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { startRelay, FrameParser, encodeFrame, encodeMaskedFrame, acceptKey, relayFrame } from '../../relay.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = fs.readFileSync(path.join(ROOT, 'src/main/75_net_transport.js'), 'utf8');
// a fresh copy of the transport file with the few ASHLAR helpers it uses
function loadNet(query = '') {
  const f = new Function('QS', 'clamp', 'sleep', 'location', SRC + '\nreturn { NET, NetW, NetR, MQTT, PeerLink };');
  return f(new URLSearchParams(query), (v, a, b) => Math.min(b, Math.max(a, v)), (ms) => new Promise((r) => setTimeout(r, ms)), { hostname: '127.0.0.1' });
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms, what) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(20); } return Date.now() - t0; };
let passed = 0;
const ok = (name) => { passed++; console.log('  ok  ' + name); };

// ---------------------------------------------------------------- MQTT codec
{
  const { MQTT, NetW, NetR } = loadNet();
  assert.deepEqual(MQTT.len(0), [0]); assert.deepEqual(MQTT.len(127), [127]); assert.deepEqual(MQTT.len(128), [0x80, 1]);
  assert.deepEqual(MQTT.len(16383), [0xff, 0x7f]); assert.deepEqual(MQTT.len(2097152), [0x80, 0x80, 0x80, 1]);
  ok('MQTT remaining length varint');
  const c = MQTT.connect('bfxid', 30, { topic: 'a/b', payload: new Uint8Array([1, 2]) });
  // fixed header 0x10, len, "MQTT", level 4, flags clean+will=0x06, keepalive 30, client id, will topic, will payload
  assert.deepEqual([...c], [0x10, 26, 0, 4, 77, 81, 84, 84, 4, 0x06, 0, 30, 0, 5, 98, 102, 120, 105, 100, 0, 3, 97, 47, 98, 0, 2, 1, 2]);
  ok('MQTT CONNECT bytes (with will)');
  assert.deepEqual([...MQTT.subscribe(7, 'x/#')], [0x82, 8, 0, 7, 0, 3, 120, 47, 35, 0]);
  assert.deepEqual([...MQTT.unsubscribe(9, 'x')], [0xa2, 5, 0, 9, 0, 1, 120]);
  assert.deepEqual([...MQTT.ping()], [0xc0, 0]);
  ok('MQTT SUBSCRIBE, UNSUBSCRIBE, PINGREQ bytes');
  const big = new Uint8Array(70000).map((_, i) => i * 7);
  const pub = MQTT.publish('room/42', big);
  const pubSmall = MQTT.publish('t', new Uint8Array([9, 9]));
  const parser = MQTT.parser();
  const stream = new Uint8Array([...new Uint8Array([0x20, 2, 0, 0]), ...pub, ...pubSmall]);
  const got = [];
  for (let i = 0; i < stream.length; i += 997) got.push(...parser.feed(stream.subarray(i, i + 997)));
  assert.equal(got.length, 3); assert.equal(got[0].type, 2);
  const m = MQTT.decodePublish(got[1].flags, got[1].body);
  assert.equal(m.topic, 'room/42'); assert.equal(m.payload.length, 70000); assert.equal(m.payload[69999], (69999 * 7) & 255);
  assert.deepEqual([...MQTT.decodePublish(got[2].flags, got[2].body).payload], [9, 9]);
  ok('MQTT stream parser across split chunks, 3 byte length, QoS0 publish decode');
  const w = new NetW(4); w.u8(200).u16(65000).u32(4e9).f32(1.5).uv(0).uv(300).uv(2 ** 40).sv(-5).sv(123456).str('héllo').json({ a: [1, 2] });
  const r = new NetR(w.done());
  assert.deepEqual([r.u8(), r.u16(), r.u32(), r.f32(), r.uv(), r.uv(), r.uv(), r.sv(), r.sv(), r.str(), r.json()], [200, 65000, 4e9, 1.5, 0, 300, 2 ** 40, -5, 123456, 'héllo', { a: [1, 2] }]);
  assert.equal(r.left(), 0);
  ok('binary writer and reader round trip (varints, zigzag, strings, json)');
}

// ---------------------------------------------------------------- relay framing
{
  assert.equal(acceptKey('dGhlIHNhbXBsZSBub25jZQ=='), 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=');
  ok('WebSocket accept key (RFC 6455 example)');
  const p = new FrameParser();
  const sizes = [0, 5, 125, 126, 65535, 65536, 200000];
  const frames = Buffer.concat(sizes.map((n) => encodeMaskedFrame(2, Buffer.alloc(n, n & 255))));
  const out = [];
  for (let i = 0; i < frames.length; i += 4093) out.push(...p.push(frames.subarray(i, i + 4093)));
  assert.deepEqual(out.map((f) => f.data.length), sizes);
  assert.ok(out.every((f, i) => f.op === 2 && (sizes[i] === 0 || f.data[sizes[i] - 1] === (sizes[i] & 255))));
  ok('frame parser: masked frames of 7, 16 and 64 bit lengths split across reads');
  const cont = Buffer.concat([encodeMaskedFrame(2, Buffer.from('ab'), false), encodeMaskedFrame(9, Buffer.from('p')), encodeMaskedFrame(0, Buffer.from('cd'), true)]);
  const o2 = new FrameParser().push(cont);
  assert.deepEqual(o2.map((f) => [f.op, f.data.toString()]), [[9, 'p'], [2, 'abcd']]);
  ok('frame parser: continuation frames with an interleaved ping');
  const srv = new FrameParser().push(encodeFrame(2, Buffer.from('xyz')));
  assert.equal(srv[0].data.toString(), 'xyz');
  ok('unmasked server frames parse');
}

// ---------------------------------------------------------------- relay end to end with Node's WebSocket client
const relay = await startRelay({ port: 0, host: '127.0.0.1', quiet: true });
const RURL = 'ws://127.0.0.1:' + relay.port;
{
  const open = () => new Promise((res) => { const ws = new WebSocket(RURL); ws.binaryType = 'arraybuffer'; ws.got = []; ws.onmessage = (e) => ws.got.push(Buffer.from(e.data)); ws.onopen = () => res(ws); });
  const a = await open(), b = await open();
  b.send(relayFrame(1, 'room/x'));
  a.send(relayFrame(4, 'room/x', Buffer.from('bye-a')));
  await wait(50);
  a.send(relayFrame(3, 'room/x', Buffer.from('hello')));
  a.send(relayFrame(3, 'room/y', Buffer.from('nobody')));
  b.send(relayFrame(3, 'room/x', Buffer.from('not to self')));
  await until(() => b.got.length >= 1, 2000, 'relay publish');
  a.close();
  await until(() => b.got.length >= 2, 2000, 'will');
  const msg = (buf) => buf.subarray(3 + buf.readUInt16BE(1)).toString();
  assert.deepEqual(b.got.map(msg), ['hello', 'bye-a']);
  b.send(relayFrame(5)); await until(() => b.got.length >= 3, 2000, 'pong'); assert.equal(b.got[2][0], 6);
  b.close();
  ok('relay.mjs: subscribe, publish (not echoed to sender), will on disconnect, ping');
}

// ---------------------------------------------------------------- full rooms over the relay
async function room(query, n) {
  const nets = Array.from({ length: n }, () => loadNet('relay=' + RURL + '&rtc=0' + (query ? '&' + query : '')).NET);
  nets.forEach((N, i) => { N.name = 'P' + i; });
  const code = await nets[0].host({ name: 'test', max: 8 });
  for (const N of nets.slice(1)) await N.join(code);
  await until(() => nets.every((N) => N.peers.size === n), 5000, 'rosters');
  return { nets, code };
}
for (const sim of ['', 'netsim=150,5']) {
  const label = sim ? ' (150 ms, 5% loss)' : '';
  const { nets } = await room(sim, 4);
  ok('4 players join one room' + label);
  // reliable ordered: 300 numbered messages from the host and from a client (relayed by the host)
  const got = nets.map(() => []);
  nets.forEach((N, i) => N.on('msg:40', (from, r) => got[i].push(from + ':' + r.uv())));
  for (let k = 0; k < 300; k++) { nets[0].send(40, new Uint8Array([...encodeUv(k)]), { reliable: true }); nets[2].send(40, new Uint8Array([...encodeUv(k)]), { reliable: true }); }
  const ms = await until(() => got.every((g, i) => g.length === (i === 0 || i === 2 ? 300 : 600)), 20000, 'reliable delivery').catch((e) => { console.log(got.map((g) => g.length), JSON.stringify(nets.map((N) => N.debug().links)), nets.map((N) => [...N.links.values()].map((l) => [l.recvNext, l.sendSeq, l.ooo.size, [...l.ooo.keys()].slice(0, 5)]))); throw e; });
  for (const [i, g] of got.entries()) {
    for (const src of [nets[0].myId, nets[2].myId]) {
      if (nets[i].myId === src) continue;
      const seq = g.filter((s) => s.startsWith(src + ':')).map((s) => +s.split(':')[1]);
      assert.deepEqual(seq, Array.from({ length: 300 }, (_, k) => k), 'ordered stream from ' + src + ' at ' + i);
    }
  }
  ok('reliable ordered delivery, 300 messages each from host and a relayed client, in ' + ms + ' ms' + label);
  // a big message is fragmented and rebuilt
  const blob = new Uint8Array(100000).map((_, i) => (i * 13) & 255);
  let bigOk = false; nets[1].on('msg:41', (from, r) => { const b = r.raw(r.left()); bigOk = b.length === blob.length && b[99999] === blob[99999]; });
  nets[0].send(41, blob, { to: nets[1].myId, reliable: true });
  await until(() => bigOk, 15000, 'fragmented message');
  ok('100 KB reliable message fragmented and reassembled' + label);
  await wait(1600);
  const pings = nets.slice(1).map((N) => N.pingTo());
  console.log('       client pings to host (ms):', pings.join(', '));
  if (sim) assert.ok(pings.every((p) => p > 110 && p < 400), 'simulated latency shows in pings');
  // host migration: the host vanishes without saying goodbye (close the socket; the relay publishes its will)
  const oldHost = nets[0];
  const t0 = Date.now();
  oldHost.bus.close(); clearInterval(oldHost._pump); oldHost.active = false;
  const rest = nets.slice(1);
  await until(() => rest.every((N) => N.hostId && N.hostId !== oldHost.myId && N.status !== 'migrating') && rest.filter((N) => N.isHost).length === 1, 15000, 'new host');
  const newHost = rest.find((N) => N.isHost);
  await until(() => rest.every((N) => N.peers.size === 3 && !N.peers.has(oldHost.myId)), 10000, 'rosters after migration');
  ok('host migration to ' + newHost.name + ' (earliest joiner) in ' + (Date.now() - t0) + ' ms' + label);
  const after = rest.map(() => 0);
  rest.forEach((N, i) => N.on('msg:42', () => after[i]++));
  rest[2].send(42, new Uint8Array([1]), { reliable: true });
  newHost.send(42, new Uint8Array([2]), { reliable: true });
  await until(() => after.every((v, i) => v === (rest[i] === newHost || i === 2 ? 1 : 2)), 8000, 'messages after migration');
  ok('messages flow through the new host' + label);
  rest.forEach((N) => { N.leave(); N.bus.close(); clearInterval(N._pump); });
}
function encodeUv(v) { const o = []; while (v >= 128) { o.push((v % 128) | 128); v = Math.floor(v / 128); } o.push(v); return o; }

await relay.close();
console.log(passed + ' checks passed');
process.exit(0);
