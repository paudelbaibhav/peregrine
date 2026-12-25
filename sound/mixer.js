// All the sounds together: what you hear outside (behind the car) and inside (in the driver's seat), the echo off the
// houses and the rock, the volume and a limiter so it never crackles. Runs in the browser's audio thread (worklet.js)
// and, the very same code, in Node for the tests and for writing a sound file of a drive (tools/sound/render_drive.mjs).
import { Pole, Svf, Delay, Glide, Turns, Rnd, clamp, mix, smooth } from './kit.js';
import { Engine } from './engine.js';
import { Ground } from './ground.js';
import { Hits } from './crash.js';
import { Nature } from './nature.js';
import { Life } from './life.js';
import { Controls } from './controls.js';
import { Tape } from './tape.js';
import { CoDriver } from './codriver.js';

const BLOCK = 32;
const LIFT = 2.6, PRESENCE = 1.4, CAP = 0.62, HITCAP = 0.95;      // the engine's own bus (render)
// how loud each part is, outside (chase camera, behind the car) and inside (the cabin takes the highs and the world away)
export const MIX = {
  out: { exhaust: 0.42, intake: 0.32, mech: 0.38, turbo: 0.24, tyres: 0.17, low: 0.18, skid: 0.40, wind: 0.09, water: 0.32, body: 0.42, hits: 1.5, world: 0.44 },
  in: { exhaust: 0.27, intake: 0.52, mech: 0.55, turbo: 0.15, tyres: 0.14, low: 0.22, skid: 0.22, wind: 0.08, water: 0.20, body: 0.36, hits: 1.35, world: 0.15 },
};
export const DEFAULT_STATE = {
  rpm: 800, load: 0, shaft: 0, reverse: 0, inside: 0, volume: 1, on: 1,
  ground: { v: 0, surface: 0, slide: [0, 0], slideV: 0, press: 1, water: 0, scrape: 0, scrapeV: 0, scrapeOn: 'wall', bump: 0, abs: 0, gust: 0 },
  world: { place: 'city', wind: 2, trees: 0, high: 0, stream: 0, fall: 0, flag: 0, plane: 0, pass: 0, passRate: 1, passV: 0, beep: 0, pans: {}, temple: 0, templePan: 0, speed: 0, planeRate: 1 },
  controls: { horn: 0, wipe: 0, wet: 0, window: 0, open: 0, pump: 0 },
  life: { pans: {}, wind: 0, gust: 0 },                          // the market, the farms, the jungle ... (life.js, around.js)
  echo: { left: 0, right: 0, wallL: 6, wallR: 6, room: 0, valley: 0 },     // how hard the thing beside the road is (0..1), how far (m), how closed in the place is
};

export class SoundCore {
  constructor(sr, spec = {}) {
    this.sr = sr; this.engine = new Engine(sr, spec); this.ground = new Ground(sr); this.hits = new Hits(sr); this.turns = new Turns(new Rnd(29 + (spec.seed || 0))); this.nature = new Nature(sr, 41 + (spec.seed || 0), this.turns); this.life = new Life(sr, 67 + (spec.seed || 0), this.turns); this.cab = new Controls(sr);
    this.s = JSON.parse(JSON.stringify(DEFAULT_STATE)); this.M = { ...MIX.out }; this.D = {};
    for (const k in this.M) this.D[k] = 0;
    this.inside = new Glide(0, 0.08); this.vol = new Glide(1, 0.05);
    // the cabin: steel, glass and carpet let the lows through and hum along
    this.cabE = new Pole(sr, 520); this.cabE2 = new Pole(sr, 1100); this.cabM = new Pole(sr, 1500); this.cabT = new Pole(sr, 620); this.cabW = [new Pole(sr, 800), new Pole(sr, 800)];
    // (soft: the rush of gas in the exhaust is a hiss once the engine is lifted)
    this.boom = new Svf(sr, 88, 2.4); this.pres = new Svf(sr, 950, 0.45); this.dull = new Pole(sr, 1500); this.dcB = new Pole(sr, 18); this.soft = [new Pole(sr, 3000), new Pole(sr, 3000)]; this.duck = new Glide(1, 0.8); this.airLp = new Pole(sr, 700); this.cabHorn = new Pole(sr, 2100); this.cabH = [new Pole(sr, 2400), new Pole(sr, 2400)];
    this.eL = new Delay(sr * 0.25); this.elp = [new Pole(sr, 3200), new Pole(sr, 3200)]; this.eg = [new Glide(0, 0.15), new Glide(0, 0.15)]; this.ed = [new Glide(sr * 0.03, 0.2), new Glide(sr * 0.03, 0.2)];
    this.room = [1103, 1361, 1693, 1987, 2309, 2711, 3109, 3547].map((d) => ({ d: Math.round(d * sr / 44100), D: new Delay(sr * 0.1), lp: new Pole(sr, 3000), y: 0 }));
    // (scattered first: walls are never flat, so the street doesn't ring)
    this.fuzz = [142, 379, 277, 521].map((d) => ({ d, D: new Delay(700) })); this.rg = new Glide(0, 0.3); this.roomHp = new Pole(sr, 260);
    // across a valley the far side answers, late and dull
    this.val = new Delay(sr * 1.3); this.vg = new Glide(0, 0.6); this.vlp = [new Pole(sr, 750), new Pole(sr, 620)]; this.vhp = [new Pole(sr, 130), new Pole(sr, 130)];
    this.hitF = [0, 1].map(() => ({ lp: new Pole(sr, 1700), boom: new Svf(sr, 135, 1.1) }));
    this.tapes = []; this.voice = new CoDriver(sr); this.road = null;
    this.lim = 1; this.k = BLOCK; this.quiet = { engine: 1, road: 1 };      // (quiet: only for listening to the world by itself, tools/sound)
  }
  // a crash from the seat: it comes through the car you sit in, so deep and close, the cabin booming with it; only the small bits outside go dull
  cabX(c, x) { const F = this.hitF[c]; return F.lp.lp(x) * 0.95 + F.boom.bp(x) * 0.75 + x * 0.42; }
  // what the game sends, once a frame
  set(p) {
    const s = this.s;
    for (const k in p) if (k === 'ground' || k === 'world' || k === 'echo') Object.assign(s[k], p[k]); else if (k === 'life') s.life = p.life; else if (k === 'controls') s.controls = p.controls; else if (k !== 'events') s[k] = p[k];
    for (const e of p.events || []) this.event(e);
  }
  event(e) {
    if (e.type === 'start') this.engine.start();
    else if (e.type === 'stop') this.engine.stop();
    else if (e.type === 'running') { this.engine.state = 2; this.engine.rpm = this.s.rpm; }
    else if (e.type === 'hit') { this.hits.add(e.kind, e.power, e.pan, e); }
    else if (e.type === 'broke') this.hits.broke(e.what, e);
    else if (e.type === 'tape' && e.slot === 'crash') this.hits.takes.load(e.as, e.data[0], e.data[1], e.rate);
    else if (e.type === 'tape' && e.slot === 'codriver') this.voice.load(e.as, e.data[0], e.rate);
    else if (e.type === 'tape') this.tapes.push(new Tape(this.sr, e));
    else if (e.type === 'say') this.voice.say(e.words);
    else if (e.type === 'hush') this.voice.hush();
    else if (e.type === 'splash') this.ground.splash(e.power);
    else if (e.type === 'thump') this.ground.kick(e.power);
    else if (e.type === 'bird') { if (this.turns.ask(e.who)) this.nature.bird(e.who, e.far, e.pan); }
    else if (e.type === 'flap') this.nature.flap(e.near, e.pan, e.kind);
    else if (e.type === 'fruit') this.life.fruit(e.v, e.pan, e.far, e.car);
    else if (e.type === 'leaves') this.life.leaves(e.n, e.pan);
    else if (e.type === 'pass') this.life.pass(e.g, e.pan, e.w);
    else if (e.type === 'cabin') { if (this.s.inside) this.cab.event(e); }
    else if (e.type === 'shift') this.clunk = { t: 0, a: e.power ?? 1 };
  }
  block(n) {
    const s = this.s, sr = this.sr; this.hits.steam = s.steam || 0;
    this.turns.block(n / sr, s.world.speed || 0); this.engine.block(n, s); this.ground.block(n, s.ground); this.nature.block(n, s.world); this.life.block(n, s.life); this.cab.block(n, s.controls);
    this.inside.to = s.inside * (1 - 0.42 * (s.controls.open || 0));       // (a window down lets the world, the tyres and the exhaust in)
    this.inside.block(n, sr); this.vol.to = s.volume * s.on; this.vol.block(n, sr);
    const i = this.inside.v; this.voice.block(n, i); if (s.away || this.road) this.roadBlock(n, s.away);
    for (const k in this.M) this.D[k] = mix(MIX.out[k], MIX.in[k], i);
    for (let c = 0; c < 2; c++) {
      const hard = c ? s.echo.right : s.echo.left, d = c ? s.echo.wallR : s.echo.wallL;
      this.eg[c].to = hard * 0.42 / (1 + d / 14) * (1 - 0.75 * i); this.eg[c].block(n, sr);
      this.ed[c].to = clamp(2 * d / 343, 0.004, 0.22) * sr; this.ed[c].block(n, sr);
    }
    // recordings, where there are any: each follows the place or the ground it was made of, and the made bed steps back
    for (const t of this.tapes) {
      const w = s.world, g = this.ground, k = t.slot;
      t.level.to = k === 'river' ? w.stream : k === 'fall' ? w.fall : k === 'asphalt' ? g.now.roll * 1.4 : k === 'gravel' ? g.w[3] * Math.min(1.2, g.v / 18) : w.place === k ? 0.5 * (1 - 0.6 * this.nature.g.calm) : 0;
      t.level.block(n, sr);
    }
    this.vg.to = s.echo.valley * (1 - 0.8 * i); this.vg.block(n, sr);
    this.duck.to = 1 / (1 + ((s.world.speed || 0) / 15) ** 1.6); this.duck.block(n, sr);      // the faster the car, the less of the world is left
    this.rg.to = s.echo.room * (1 - 0.7 * i); this.rg.block(n, sr);
  }
  // the replay, heard from the roadside (away: { d: m from the camera to the car, soft, pan }): the car's own sound comes late by its way through the air, so it is
  // higher coming and lower going all by itself; weaker and duller far off. While driving there is none of this (road: null) and not one sample is different
  roadBlock(n, away) {
    const sr = this.sr; if (!away) { this.road = null; return; } const F = (this.road ||= { D: new Delay(sr * 0.4), late: new Glide(away.d / 343 * sr, 0.05), g: new Glide(0, 0.05), pan: new Glide(away.pan || 0, 0.05), lp: new Pole(sr, 9000), cut: 0 });
    const far = clamp(away.d, 1, 130); if (Math.abs(far / 343 * sr - F.late.to) > sr * 0.02) F.cut = 1;      // (another camera: silent for a blink, not a howl)
    F.late.to = far / 343 * sr; if (F.cut && F.g.v < 0.02) { F.late.v = F.late.to; F.cut = 0; } F.g.tau = F.cut ? 0.004 : 0.02; F.g.to = F.cut ? 0 : Math.min(1.1, Math.pow(7 / Math.max(far, 5), 0.75)) * (away.soft ?? 1);
    F.pan.to = clamp(away.pan || 0, -0.8, 0.8); F.lp.set(16000 / (1 + far / 22)); F.late.block(n, sr); F.g.block(n, sr); F.pan.block(n, sr);
  }
  render(L, R, n = L.length) {
    const E = this.engine, G = this.ground, H = this.hits, N = this.nature, F = this.life, C = this.cab, D = this.D, Q = this.quiet;
    for (let j = 0; j < n; j++) {
      if (this.k >= BLOCK) { this.block(BLOCK); this.k = 0; }
      this.k++;
      E.sample(); G.sample(); H.sample(); N.sample(); F.sample(); C.sample();
      let tl = 0, tr = 0, gl = 0, gr = 0;                          // recordings: of the world, and of the car on the ground
      for (const t of this.tapes) { t.sample(); if (t.slot === 'asphalt' || t.slot === 'gravel') { gl += t.left; gr += t.right; } else { tl += t.left; tr += t.right; } }
      const i = this.inside.next(), o = 1 - i;
      // the car's own voice
      let ex = this.soft[1].lp(this.soft[0].lp(E.exhaust)), inn = E.intake, me = E.mech, tu = E.turbo;
      if (i > 0.01) {
        const e2 = this.cabE2.lp(this.cabE.lp(ex)); ex = o * ex + i * (e2 * 0.95 + this.boom.bp(ex) * 0.55);
        inn = o * inn + i * this.cabM.lp(inn); me = o * me + i * this.cabH[0].lp(me); tu = o * tu + i * this.cabH[1].lp(tu);
      }
      const e1st = (ex * D.exhaust + inn * D.intake + me * D.mech + tu * D.turbo) * Q.engine;
      // the car leads: lifted, most of all the part of its voice a laptop's small speakers can play, and rounded off at the top so it never shouts
      const e2nd = (e1st + this.pres.bp(e1st) * PRESENCE) * LIFT / CAP, eng = this.dcB.hp(CAP * e2nd / Math.sqrt(1 + e2nd * e2nd));
      let ty = this.dull.lp(G.tyres); if (i > 0.01) ty = o * ty + i * this.cabT.lp(ty) * 1.2;
      let sh = 0;
      if (this.clunk) {   // the gear lever: two small knocks, heard inside
        const c = this.clunk; c.t += 1 / this.sr; c.m ||= new Svf(this.sr, 1350, 3); c.l ||= new Svf(this.sr, 260, 2.5);
        const a = (c.t < 0.012 ? 1 : 0) + (c.t > 0.085 && c.t < 0.10 ? 1.5 : 0), nz = N.r.next() * a * c.a;
        sh = (c.m.bp(nz) * 0.35 + c.l.bp(nz) * 0.7) * (0.12 + 0.5 * i); if (c.t > 0.2) this.clunk = null;
      }
      const road = (ty * D.tyres + G.low * D.low + G.skid * D.skid + G.body * D.body) * Q.road + G.water * D.water;
      // (the horn sits behind the grille: from the seat the engine room and the glass are in between)
      const horn = C.hornOut * (1.15 * o + 0.72 * i), hornI = i > 0.01 && C.hornOut ? this.cabHorn.lp(horn) : 0;
      const hush = 1 - 0.85 * Math.min(1, H.shock * 1.3), hx = (i > 0.01 ? o * H.left + i * this.cabX(0, H.left) : H.left) * D.hits / HITCAP, hy = (i > 0.01 ? o * H.right + i * this.cabX(1, H.right) : H.right) * D.hits / HITCAP, hitL = HITCAP * hx / Math.sqrt(1 + hx * hx), hitR = HITCAP * hy / Math.sqrt(1 + hy * hy);      // (a hard hit: the rest steps back, and what it leaves comes after it)
      const car = (eng + road) * hush + sh + (i > 0.01 ? o * horn + i * hornI : horn), seat = i, near = C.outside * 0.12 * o;
      // the houses, or the rock face, throw it back: each side after its own way there and back
      this.eL.push(eng + C.hornOut + G.skid * 0.3 + (hitL + hitR) * 0.8);
      const e0 = this.elp[0].lp(this.eL.read(this.ed[0].next())) * this.eg[0].next(), e1 = this.elp[1].lp(this.eL.read(this.ed[1].next())) * this.eg[1].next();
      const x0 = (eng + C.hornOut * 1.5 + G.skid * 0.4) * 0.7 + (hitL + hitR) * 0.8; this.val.push(x0); const vg = this.vg.next(); let v0 = 0, v1 = 0;
      if (vg > 0.001) { v0 = this.vhp[0].hp(this.vlp[0].lp(this.val.read(0.71 * this.sr))) * vg; v1 = this.vhp[1].hp(this.vlp[1].lp(this.val.read(1.13 * this.sr))) * vg * 0.8; }
      // and a street or a wood keeps a little of it in the air
      const rg = this.rg.next(); let rl = 0, rr = 0;
      if (rg > 0.002) {
        let x = this.roomHp.hp(car - ty * D.tyres * Q.road + (hitL + hitR) * 1.8) * 0.22; const a = this.room; let s = 0;
        for (const f of this.fuzz) { const z = f.D.read(f.d), v = x - 0.62 * z; f.D.push(v); x = z + 0.62 * v; }
        for (let k = 0; k < 8; k++) s += a[k].y;
        s *= 0.25;
        for (let k = 0; k < 8; k++) { const v = a[k], out = v.D.read(v.d); v.D.push((k & 1 ? -x : x) + 0.70 * (v.y - s)); v.y = v.lp.lp(out); }
        rl = (a[0].y - a[2].y + a[4].y - a[6].y) * rg; rr = (a[1].y - a[3].y + a[5].y - a[7].y) * rg;
      }
      let wl = N.left + F.left + tl, wr = N.right + F.right + tr; if (i > 0.01) { wl = o * wl + i * this.cabW[0].lp(wl) * 1.4; wr = o * wr + i * this.cabW[1].lp(wr) * 1.4; }
      const vol = this.vol.next(), wd = D.world * this.duck.next(), air = this.airLp.lp(G.wind) * D.wind * Q.road;
      let l = car + air * (1 + 0.12 * N.gust) + e0 + rl + v0 + v1 * 0.4 + C.left * seat + near + hitL + wl * wd + gl * D.tyres;
      let r = car + air * (1 - 0.12 * N.gust) + e1 + rr + v1 + v0 * 0.4 + C.right * seat + near + hitR + wr * wd + gr * D.tyres;
      if (this.road) {
        const F = this.road, wl2 = near + wl * wd, wr2 = near + wr * wd; F.D.push((l + r) * 0.5 - (wl2 + wr2) * 0.5 - air); const y = F.lp.lp(F.D.read(F.late.next())) * F.g.next(), q = F.pan.next();
        l = wl2 + y * (1 - Math.max(0, q)); r = wr2 + y * (1 + Math.min(0, q));
      }
      const cd = this.voice.sample(eng, hush); if (cd) { l += cd; r += cd; }      // (the co-driver, in the middle; the car leads: codriver.js)
      l *= vol; r *= vol;
      // the limiter: anything too loud is turned down at once and let back up over a quarter of a second
      const top = Math.max(Math.abs(l), Math.abs(r)) * this.lim, over = top > 0.89 ? 0.89 / top : 1;
      this.lim = over < 1 ? this.lim * Math.max(over, 0.985) : Math.min(1, this.lim + 4 / this.sr);
      l *= this.lim; r *= this.lim;
      L[j] = l > 0.9 || l < -0.9 ? Math.sign(l) * (0.9 + 0.08 * Math.tanh((Math.abs(l) - 0.9) / 0.08)) : l;
      R[j] = r > 0.9 || r < -0.9 ? Math.sign(r) * (0.9 + 0.08 * Math.tanh((Math.abs(r) - 0.9) / 0.08)) : r;
    }
  }
}
