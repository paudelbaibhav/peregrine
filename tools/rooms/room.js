// The room for driving together, for Cloudflare (a Worker with one Durable Object for each room): what serve.py's /room does on your own computer. It passes each player's news on to the others in the same room, gives them
// all the same clock, and does nothing else: nothing is stored, nothing is written down, and it knows no names. The free plan is enough for about 27 hours of driving a day, all players added together (FRIENDS_NOTES.md).
// NOT online: that is a step of its own, with the owner's yes. Tried in Cloudflare's own runtime on this computer: npx wrangler dev here, then ROOM_AT=localhost:8787 node test/friends.mjs serve
import { DurableObject } from 'cloudflare:workers';
const MOST = 8, BIG = 400, FULL = 4003, RATE = 60, BURST = 180, CODE = /^[a-hjkmnp-z2-9]{8}$/;
export class Room extends DurableObject {
  others(ws) { return this.ctx.getWebSockets().filter((w) => w !== ws && w.readyState === 1 && w.deserializeAttachment()); }
  async fetch() {
    const [a, b] = Object.values(new WebSocketPair()), here = this.others(b), used = here.map((w) => w.deserializeAttachment().n);
    if (used.length >= MOST) { b.accept(); b.close(FULL, 'full'); return new Response(null, { status: 101, webSocket: a }); }
    let n = 0; this.ctx.acceptWebSocket(b); while (used.includes(n)) n++; b.serializeAttachment({ n, left: BURST, last: Date.now() }); b.send(JSON.stringify({ you: n, here: used })); for (const w of here) w.send(JSON.stringify({ came: n })); return new Response(null, { status: 101, webSocket: a });
  }
  webSocketMessage(ws, m) {
    const me = ws.deserializeAttachment(), now = Date.now(); if (!me) return; if ((m.length ?? m.byteLength) > BIG) return ws.close(1009, 'too long');
    me.left = Math.min(BURST, me.left + (now - me.last) / 1000 * RATE) - 1; me.last = now; ws.serializeAttachment(me); if (me.left < 0) { if (me.left < -BURST) ws.close(1008, 'too many'); return; }
    if (typeof m === 'string') { if (m[0] === 't') return ws.send(`${m}|${now}`); m = `${me.n}|${m}`; } else { const u = new Uint8Array(m.byteLength + 1); u[0] = me.n; u.set(new Uint8Array(m), 1); m = u; }
    for (const w of this.others(ws)) try { w.send(m); } catch { /* just gone */ }
  }
  gone(ws) { const me = ws.deserializeAttachment(); if (!me) return; ws.serializeAttachment(null); for (const w of this.others(ws)) try { w.send(JSON.stringify({ left: me.n })); } catch { /* just gone */ } }
  webSocketClose(ws) { this.gone(ws); try { ws.close(); } catch { /* closed */ } }
  webSocketError(ws) { this.gone(ws); }
}
export default {
  async fetch(req, env) {
    const u = new URL(req.url), code = u.searchParams.get('code') || '', from = req.headers.get('Origin') || '';
    if (u.pathname !== '/room' || !CODE.test(code) || req.headers.get('Upgrade') !== 'websocket') return new Response('Nothing here', { status: 404 });
    if (env.GAME && from !== env.GAME) return new Response('Not from here', { status: 403 });      // (GAME: the game's own address, so that no other page fills the rooms)
    return env.ROOM.get(env.ROOM.idFromName(code)).fetch(req);
  },
};
