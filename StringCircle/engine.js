/*
 * ÚLTIMO FIO — motor de simulação + renderização (1080x1920, 30fps)
 * Roda no navegador (render) e no Node (busca de seeds).
 *
 * Regras:
 *  - Cada país começa preso à parede da arena (hexágono) por N fios.
 *  - Bateu na parede -> ganha +1 fio ancorado ali.
 *  - Encostou no fio de outro país -> CORTA. Sempre: qualquer fio que a bola toca é cortado.
 *  - 0 fios = eliminado. O último vivo vence.
 * Identidade visual própria: arena hexagonal de vidro, fundo aurora que muda
 * de cor com o líder, fios de luz com âncoras brilhantes, esferas com brilho,
 * ranking ao vivo que reordena sozinho.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SC = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = 1080, H = 1920, FPS = 30;
  const CX = 540, CY = 840, RP = 450; // centro e raio (vértice) do hexágono
  const TAU = Math.PI * 2;

  // ---------------------------------------------------------------- bandeiras
  const tri = (a, b, c, vertical = true) => (ctx, r) => {
    const cols = [a, b, c];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = cols[i];
      if (vertical) ctx.fillRect(-r + (2 * r / 3) * i, -r, 2 * r / 3 + 1, 2 * r);
      else ctx.fillRect(-r, -r + (2 * r / 3) * i, 2 * r, 2 * r / 3 + 1);
    }
  };
  const FLAGS = {
    brasil(ctx, r) {
      ctx.fillStyle = '#009c3b'; ctx.fillRect(-r, -r, 2 * r, 2 * r);
      ctx.fillStyle = '#ffdf00'; ctx.beginPath();
      ctx.moveTo(0, -r * 0.72); ctx.lineTo(r * 0.95, 0); ctx.lineTo(0, r * 0.72); ctx.lineTo(-r * 0.95, 0); ctx.fill();
      ctx.fillStyle = '#002776'; ctx.beginPath(); ctx.arc(0, 0, r * 0.4, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = r * 0.07; ctx.beginPath(); ctx.arc(0, r * 0.35, r * 0.5, -2.3, -0.85); ctx.stroke();
    },
    argentina(ctx, r) {
      tri('#74acdf', '#ffffff', '#74acdf', false)(ctx, r);
      ctx.fillStyle = '#f6b40e'; ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, TAU); ctx.fill();
    },
    portugal(ctx, r) {
      ctx.fillStyle = '#da291c'; ctx.fillRect(-r, -r, 2 * r, 2 * r);
      ctx.fillStyle = '#046a38'; ctx.fillRect(-r, -r, r * 0.8, 2 * r);
      ctx.fillStyle = '#ffe900'; ctx.beginPath(); ctx.arc(-r * 0.2, 0, r * 0.36, 0, TAU); ctx.fill();
      ctx.fillStyle = '#da291c'; ctx.beginPath(); ctx.arc(-r * 0.2, 0, r * 0.2, 0, TAU); ctx.fill();
    },
    japao(ctx, r) {
      ctx.fillStyle = '#fff'; ctx.fillRect(-r, -r, 2 * r, 2 * r);
      ctx.fillStyle = '#bc002d'; ctx.beginPath(); ctx.arc(0, 0, r * 0.45, 0, TAU); ctx.fill();
    },
    franca: tri('#0055a4', '#ffffff', '#ef4135'),
    italia: tri('#009246', '#ffffff', '#ce2b37'),
    alemanha: tri('#000000', '#dd0000', '#ffce00', false),
    espanha(ctx, r) {
      ctx.fillStyle = '#aa151b'; ctx.fillRect(-r, -r, 2 * r, 2 * r);
      ctx.fillStyle = '#f1bf00'; ctx.fillRect(-r, -r / 2, 2 * r, r);
    },
    mexico(ctx, r) {
      tri('#006847', '#ffffff', '#ce1126')(ctx, r);
      ctx.fillStyle = '#8c5a2b'; ctx.beginPath(); ctx.arc(0, 0, r * 0.18, 0, TAU); ctx.fill();
    },
    eua(ctx, r) {
      for (let i = 0; i < 7; i++) { ctx.fillStyle = i % 2 ? '#fff' : '#b22234'; ctx.fillRect(-r, -r + i * (2 * r / 7), 2 * r, 2 * r / 7 + 1); }
      ctx.fillStyle = '#3c3b6e'; ctx.fillRect(-r, -r, r * 1.05, r);
      ctx.fillStyle = '#fff';
      for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) { ctx.beginPath(); ctx.arc(-r * 0.78 + x * r * 0.3, -r * 0.75 + y * r * 0.25, r * 0.06, 0, TAU); ctx.fill(); }
    },
    inglaterra(ctx, r) {
      ctx.fillStyle = '#fff'; ctx.fillRect(-r, -r, 2 * r, 2 * r);
      ctx.fillStyle = '#ce1124'; ctx.fillRect(-r, -r * 0.18, 2 * r, r * 0.36); ctx.fillRect(-r * 0.18, -r, r * 0.36, 2 * r);
    },
    ucrania(ctx, r) { ctx.fillStyle = '#0057b7'; ctx.fillRect(-r, -r, 2 * r, r); ctx.fillStyle = '#ffd700'; ctx.fillRect(-r, 0, 2 * r, r); },
    colombia(ctx, r) { ctx.fillStyle = '#fcd116'; ctx.fillRect(-r, -r, 2 * r, r); ctx.fillStyle = '#003893'; ctx.fillRect(-r, 0, 2 * r, r / 2); ctx.fillStyle = '#ce1126'; ctx.fillRect(-r, r / 2, 2 * r, r / 2); },
    uruguai(ctx, r) {
      for (let i = 0; i < 9; i++) { ctx.fillStyle = i % 2 ? '#0038a8' : '#fff'; ctx.fillRect(-r, -r + i * (2 * r / 9), 2 * r, 2 * r / 9 + 1); }
      ctx.fillStyle = '#fff'; ctx.fillRect(-r, -r, r, r); ctx.fillStyle = '#fcd116'; ctx.beginPath(); ctx.arc(-r / 2, -r / 2, r * 0.25, 0, TAU); ctx.fill();
    },
  };

  const DEFAULT_TEAMS = [
    { name: 'BRASIL', flag: 'brasil', color: '#3ddc84' },
    { name: 'ARGENTINA', flag: 'argentina', color: '#5ec8ff' },
    { name: 'PORTUGAL', flag: 'portugal', color: '#ff5d73' },
    { name: 'JAPÃO', flag: 'japao', color: '#ffb3d1' },
    { name: 'FRANÇA', flag: 'franca', color: '#8f88ff' },
    { name: 'EUA', flag: 'eua', color: '#ffb347' },
  ];

  // ---------------------------------------------------------------- utilidades
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  const rgba = (h, a) => { const [r, g, b] = hexRgb(h); return `rgba(${r},${g},${b},${a})`; };
  function mix(a, b, k) { const A = hexRgb(a), B = hexRgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join(''); }

  // ---------------------------------------------------------------- arena (polígono convexo)
  function makeArena(sides) {
    const verts = [];
    for (let k = 0; k < sides; k++) {
      const a = -Math.PI / 2 + (k / sides) * TAU;
      verts.push({ x: CX + Math.cos(a) * RP, y: CY + Math.sin(a) * RP });
    }
    const edges = verts.map((a, k) => {
      const b = verts[(k + 1) % sides];
      let nx = b.y - a.y, ny = -(b.x - a.x); const l = Math.hypot(nx, ny); nx /= l; ny /= l;
      if ((a.x - CX) * nx + (a.y - CY) * ny < 0) { nx = -nx; ny = -ny; }
      return { a, b, nx, ny, d: a.x * nx + a.y * ny };
    });
    const apothem = RP * Math.cos(Math.PI / sides);
    // ponto onde um raio que sai de (ox,oy) na direção (dx,dy) toca a parede
    function ray(ox, oy, dx, dy) {
      let best = Infinity;
      for (const e of edges) {
        const nd = e.nx * dx + e.ny * dy;
        if (nd <= 1e-9) continue;
        const t = (e.d - (e.nx * ox + e.ny * oy)) / nd;
        if (t > 0 && t < best) best = t;
      }
      return { x: ox + dx * best, y: oy + dy * best };
    }
    return { verts, edges, apothem, ray };
  }

  // ---------------------------------------------------------------- jogo
  class Game {
    constructor(opts = {}) {
      this.o = Object.assign({
        seed: 1,
        teams: DEFAULT_TEAMS,
        sides: 6,             // 6 = hexágono (8 = octógono...)
        strings: 20,          // fios iniciais por país
        maxStrings: 60,
        wallGain: 3,          // fios ganhos por batida na parede
        startR: 0.6,          // posição inicial (fração do apótema)
        aim: 1.6,             // variação da direção inicial
        ballR: 20,
        ring: 56,             // raio do anel de onde os fios saem (dentro dele não há fio)
        speed: 420,           // px/s
        pressure: 0.015,      // +1,5% de velocidade por segundo depois de 15s
        title: 'ÚLTIMO FIO',
        subtitle: '6 países  ·  1 sobrevivente',
        hook: 'QUAL PAÍS SOBREVIVE?',
        hookSub: 'Comenta seu palpite antes do fim',
        handle: '@animacao.2d',
        cta: 'Segue pra ver a próxima rodada',
        endHold: 3.4,
        countdown: 2.6,       // segundos parados no início (gancho + 3,2,1)
        maxTime: 75,
      }, opts);
      const o = this.o;
      this.arena = makeArena(o.sides);
      this.rng = mulberry32(o.seed * 9973 + 17);
      this.fxr = mulberry32(o.seed * 31 + 5);
      this.t = 0; this.simT = 0; this.frame = 0;
      this.timeScale = 1; this.slowUntil = -1;
      this.events = []; this.particles = []; this.ghosts = []; this.rings = []; this.confetti = [];
      this.banner = null; this.bannerQ = [];
      this.shake = 0; this.flash = 0; this.zoom = 1; this.zoomTarget = 1; this.focus = { x: CX, y: CY };
      this.leader = -1; this.lastLeadChange = 0; this.tint = '#6a5cff';
      this.duel = false; this.winner = -1; this.winT = -1; this.done = false;
      this.alive = o.teams.length;

      const n = o.teams.length, rot = this.rng() * TAU, ap = this.arena.apothem;
      this.balls = o.teams.map((tm, i) => {
        const a = rot + (i / n) * TAU;
        const b = {
          i, tm, color: tm.color, r: o.ballR,
          x: CX + Math.cos(a) * ap * o.startR, y: CY + Math.sin(a) * ap * o.startR,
          vx: 0, vy: 0, strings: [], alive: true, hit: 0, lost: 0, gain: 0, low: false,
          rowY: 0, rowInit: false,
        };
        const va = a + Math.PI + (this.rng() - 0.5) * o.aim; // sai em direção ao centro
        b.vx = Math.cos(va) * o.speed; b.vy = Math.sin(va) * o.speed;
        return b;
      });
      // fios iniciais em estrela, desviando das outras bolas (nenhum fio nasce embaixo de ninguém)
      this.balls.forEach((b) => {
        const M = o.strings * 6;
        for (let k = 0; k < M && b.strings.length < o.strings; k++) {
          const idx = (k % 6) * o.strings + Math.floor(k / 6); // preenche intercalado: distribuição uniforme
          const ra = (idx / M) * TAU + b.i * 0.37;
          const an = this.arena.ray(b.x, b.y, Math.cos(ra), Math.sin(ra));
          const sx = b.x + Math.cos(ra) * o.ring, sy = b.y + Math.sin(ra) * o.ring;
          const blocked = this.balls.some((c) => c !== b && segDist(c.x, c.y, sx, sy, an.x, an.y) < c.r + 8);
          if (!blocked) b.strings.push(an);
        }
      });
      this.ev('start');
    }

    ev(type, data = {}) { this.events.push(Object.assign({ t: +this.t.toFixed(4), type }, data)); }
    say(text, color, dur = 1.7, sticky = false) {
      const m = { text, color, dur, sticky, t0: -1 };
      if (this.banner && !this.banner.sticky && this.t - this.banner.t0 < this.banner.dur) this.bannerQ.push(m);
      else { m.t0 = this.t; this.banner = m; }
    }
    speedNow() { return this.o.speed * (1 + Math.max(0, this.simT - 15) * this.o.pressure); }

    stepFrame() {
      const dtReal = 1 / FPS;
      const target = this.t < this.slowUntil ? 0.25 : 1;
      this.timeScale += (target - this.timeScale) * (target < this.timeScale ? 0.5 : 0.12);
      if (this.winner >= 0) this.timeScale = Math.min(this.timeScale, this.t - this.winT < 1.2 ? 0.3 : 0.6);
      if (this.t < this.o.countdown) {
        const c0 = Math.ceil(this.o.countdown - this.t), c1 = Math.ceil(this.o.countdown - this.t - dtReal);
        if (c1 !== c0) this.ev(c1 <= 0 ? 'go' : 'tick', { n: c1 });
        this.fx(dtReal); this.t += dtReal; this.frame++; return;
      }
      const simDt = dtReal * this.timeScale;
      const sub = Math.max(2, Math.ceil(simDt / (1 / 360)));
      for (let s = 0; s < sub; s++) this.physics(simDt / sub);
      this.simT += simDt;
      this.fx(dtReal);
      this.t += dtReal; this.frame++;
      if (this.winner >= 0 && this.t - this.winT > 1.6 + this.o.endHold) this.done = true;
      if (this.t > this.o.maxTime) this.done = true;
    }

    physics(dt) {
      const B = this.balls, sp = this.speedNow(), A = this.arena;
      const prev = B.map((b) => ({ x: b.x, y: b.y }));
      for (const b of B) {
        if (!b.alive) continue;
        b.x += b.vx * dt; b.y += b.vy * dt;
        for (const e of A.edges) {
          const dist = e.d - (e.nx * b.x + e.ny * b.y); // distância até a parede (positivo = dentro)
          if (dist < b.r) {
            const dot = b.vx * e.nx + b.vy * e.ny;
            b.x -= e.nx * (b.r - dist); b.y -= e.ny * (b.r - dist);
            if (dot > 0) {
              b.vx -= 2 * dot * e.nx; b.vy -= 2 * dot * e.ny;
              const j = (this.rng() - 0.5) * 0.22, c = Math.cos(j), s = Math.sin(j);
              [b.vx, b.vy] = [b.vx * c - b.vy * s, b.vx * s + b.vy * c];
              // ponto de contato na parede (limitado ao segmento)
              const ex = e.b.x - e.a.x, ey = e.b.y - e.a.y;
              const u = clamp(((b.x - e.a.x) * ex + (b.y - e.a.y) * ey) / (ex * ex + ey * ey), 0.01, 0.99);
              const p = { x: e.a.x + ex * u, y: e.a.y + ey * u };
              const el = Math.hypot(ex, ey), wg = this.o.wallGain;
              // vários fios por batida: espalhados ao longo da parede (cada um visível e cortável separado)
              if (this.winner < 0) for (let g = 0; g < wg && b.strings.length < this.o.maxStrings; g++) {
                const uu = clamp(u + ((g - (wg - 1) / 2) * 30) / el, 0.01, 0.99);
                b.strings.push({ x: e.a.x + ex * uu, y: e.a.y + ey * uu });
              }
              b.hit = 1; b.gain = 1;
              this.ev('wall', { b: b.i, n: b.strings.length });
              this.spark(p.x, p.y, b.color, 5, 150);
            }
          }
        }
      }
      // colisão bola-bola
      for (let i = 0; i < B.length; i++) for (let k = i + 1; k < B.length; k++) {
        const a = B[i], c = B[k];
        if (!a.alive || !c.alive) continue;
        const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy), m = a.r + c.r;
        if (d < m && d > 0) {
          const nx = dx / d, ny = dy / d, rel = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny;
          if (rel > 0) { a.vx -= rel * nx; a.vy -= rel * ny; c.vx += rel * nx; c.vy += rel * ny; this.ev('bump', { a: i, c: k }); }
          const push = (m - d) / 2; a.x -= nx * push; a.y -= ny * push; c.x += nx * push; c.y += ny * push;
        }
      }
      for (const b of B) {
        if (!b.alive) continue;
        const v = Math.hypot(b.vx, b.vy) || 1; b.vx *= sp / v; b.vy *= sp / v;
      }
      // cortes: QUALQUER fio que encostar no corpo visível da bola é cortado.
      // Teste por varredura (posição anterior -> atual) para não "pular" fios.
      for (const cut of B) {
        if (!cut.alive) continue;
        const p0 = prev[cut.i], hitR = cut.r + 3;
        for (const own of B) {
          if (own === cut || !own.alive) continue;
          let removed = 0;
          for (let s = own.strings.length - 1; s >= 0; s--) {
            const an = own.strings[s];
            // fio = segmento da borda da bola dona até a âncora
            const ex = an.x - own.x, ey = an.y - own.y, L = Math.hypot(ex, ey);
            if (L < this.o.ring + 1) continue;
            const ux = ex / L, uy = ey / L;
            const sx = own.x + ux * this.o.ring, sy = own.y + uy * this.o.ring; // fio começa no anel
            if (segDist(cut.x, cut.y, sx, sy, an.x, an.y) < hitR || segSeg(p0.x, p0.y, cut.x, cut.y, sx, sy, an.x, an.y)) {
              const q = closest(cut.x, cut.y, sx, sy, an.x, an.y);
              own.strings.splice(s, 1); removed++;
              this.ghosts.push({ x1: q.x, y1: q.y, x2: an.x, y2: an.y, ox: own.x, oy: own.y, c: own.color, life: 1 });
              this.spark(q.x, q.y, own.color, 2, 180);
            }
          }
          if (removed) {
            own.lost = 1;
            this.ev('cut', { by: cut.i, of: own.i, k: removed, left: own.strings.length });
            if (own.strings.length === 0) this.eliminate(own, cut);
            else if (own.strings.length <= 2 && !own.low && this.alive <= 3) {
              own.low = true; this.say(`${own.tm.name} POR UM FIO!`, own.color, 1.4); this.ev('low', { b: own.i });
            }
            if (own.strings.length > 4) own.low = false;
          }
        }
      }
      this.checkLeader();
    }

    eliminate(b, by) {
      b.alive = false; this.alive--;
      this.ev('elim', { b: b.i, by: by.i, alive: this.alive });
      for (let k = 0; k < 60; k++) this.spark(b.x, b.y, k % 3 ? b.color : '#ffffff', 1, 120 + this.fxr() * 480, 1.4);
      this.rings.push({ x: b.x, y: b.y, c: b.color, life: 1 });
      this.shake = 18; this.flash = 0.45; this.zoomTarget = 1.1; this.focus = { x: b.x, y: b.y };
      this.slowUntil = this.t + 0.75;
      const left = this.balls.filter((x) => x.alive);
      if (left.length === 1) {
        this.winner = left[0].i; this.winT = this.t; this.slowUntil = this.t + 1.4;
        this.banner = null; this.bannerQ = [];
        this.ev('win', { b: left[0].i, left: left[0].strings.length });
        for (let k = 0; k < 140; k++) this.confetti.push({
          x: this.fxr() * W, y: -40 - this.fxr() * 900, vx: (this.fxr() - 0.5) * 80, vy: 260 + this.fxr() * 260,
          rot: this.fxr() * TAU, vr: (this.fxr() - 0.5) * 8, w: 10 + this.fxr() * 12, h: 6 + this.fxr() * 6,
          c: [left[0].color, '#ffffff', mix(left[0].color, '#ffffff', 0.5)][k % 3],
        });
      } else if (left.length === 2) {
        this.say(`${b.tm.name} ELIMINADO`, b.color, 1.3);
        this.say(`DUELO FINAL · ${left[0].tm.name} x ${left[1].tm.name}`, '#ffffff', 99, true);
        this.duel = true; this.ev('duel', { a: left[0].i, c: left[1].i });
      } else this.say(`${b.tm.name} ELIMINADO`, b.color, 1.6);
    }

    checkLeader() {
      const alive = this.balls.filter((b) => b.alive);
      if (alive.length < 2) return;
      let best = alive[0];
      for (const b of alive) if (b.strings.length > best.strings.length) best = b;
      if (best.i !== this.leader) {
        const prev = this.leader; this.leader = best.i;
        if (prev >= 0 && this.simT > 4 && this.t - this.lastLeadChange > 2.5 && best.strings.length > 3) {
          this.lastLeadChange = this.t;
          this.ev('lead', { b: best.i });
          this.say(`VIRADA! ${best.tm.name} NA LIDERANÇA`, best.color, 1.4);
        }
      }
    }

    spark(x, y, c, n, sp, life = 0.6) {
      for (let k = 0; k < n; k++) {
        const a = this.fxr() * TAU, v = sp * (0.3 + this.fxr());
        this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c, life, max: life, s: 1.5 + this.fxr() * 2.5 });
      }
    }

    order() { return this.balls.slice().sort((a, b) => (b.alive - a.alive) || (b.strings.length - a.strings.length) || (a.i - b.i)); }

    fx(dt) {
      this.order().forEach((b, rank) => { if (!b.rowInit) { b.rowY = rank; b.rowInit = true; } b.rowY += (rank - b.rowY) * 0.25; });
      for (const p of this.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.93; p.vy *= 0.93; p.life -= dt; }
      this.particles = this.particles.filter((p) => p.life > 0);
      for (const g of this.ghosts) g.life -= dt * 2.4;
      this.ghosts = this.ghosts.filter((g) => g.life > 0);
      for (const r of this.rings) r.life -= dt * 1.3;
      this.rings = this.rings.filter((r) => r.life > 0);
      for (const c of this.confetti) { c.x += c.vx * dt + Math.sin(c.rot) * 0.6; c.y += c.vy * dt; c.rot += c.vr * dt; }
      for (const b of this.balls) { b.hit *= 0.85; b.lost *= 0.9; b.gain *= 0.9; }
      this.shake *= 0.86; this.flash *= 0.86;
      if (this.zoomTarget > 1 && this.t > this.slowUntil - 0.3) this.zoomTarget = 1;
      this.zoom += (this.zoomTarget - this.zoom) * 0.12;
      const lc = this.winner >= 0 ? this.balls[this.winner].color : this.leader >= 0 ? this.balls[this.leader].color : '#6a5cff';
      this.tint = mix(this.tint, lc, 0.03);
      if (this.banner && !this.banner.sticky && this.t - this.banner.t0 > this.banner.dur) {
        this.banner = null;
        if (this.bannerQ.length) { const m = this.bannerQ.shift(); m.t0 = this.t; this.banner = m; }
        else if (this.duel && this.winner < 0) {
          const l = this.balls.filter((b) => b.alive);
          this.banner = { text: `DUELO FINAL · ${l[0].tm.name} x ${l[1].tm.name}`, color: '#ffffff', dur: 99, sticky: true, t0: this.t };
        }
      }
      if (this.banner && this.banner.sticky && this.bannerQ.length) { const m = this.bannerQ.shift(); m.t0 = this.t; this.banner = m; }
    }

    // ------------------------------------------------------------ desenho
    draw(ctx) {
      ctx.save();
      this.drawBackground(ctx);
      const sx = (this.fxr() - 0.5) * this.shake, sy = (this.fxr() - 0.5) * this.shake;
      ctx.save();
      const fx = CX + (this.focus.x - CX) * 0.35, fy = CY + (this.focus.y - CY) * 0.35;
      ctx.translate(fx + sx, fy + sy); ctx.scale(this.zoom, this.zoom); ctx.translate(-fx, -fy);
      this.drawArena(ctx);
      ctx.restore();
      this.drawHeader(ctx);
      this.drawRanking(ctx);
      this.drawHandle(ctx);
      if (this.winner >= 0) this.drawWin(ctx);
      if (this.t < 2.8) this.drawHook(ctx);
      this.drawCountdown(ctx);
      if (this.flash > 0.01) { ctx.fillStyle = `rgba(255,255,255,${this.flash * 0.3})`; ctx.fillRect(0, 0, W, H); }
      ctx.restore();
    }

    drawBackground(ctx) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0d0a24'); g.addColorStop(0.5, '#120d2e'); g.addColorStop(1, '#06121c');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // aurora: manchas suaves que derivam devagar; a principal assume a cor do líder
      const t = this.t;
      const blobs = [
        [CX + Math.sin(t * 0.3) * 260, 520 + Math.cos(t * 0.21) * 120, 620, this.tint, 0.32],
        [CX - 300 + Math.cos(t * 0.17) * 160, 1250 + Math.sin(t * 0.25) * 140, 560, '#2bd6c4', 0.16],
        [CX + 320 + Math.sin(t * 0.2) * 140, 1180 + Math.cos(t * 0.3) * 160, 520, '#b05cff', 0.18],
      ];
      ctx.globalCompositeOperation = 'lighter';
      for (const [x, y, r, c, a] of blobs) {
        const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, rgba(c, a)); rg.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = rg; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
      ctx.globalCompositeOperation = 'source-over';
      // poeira estelar fixa
      const sr = mulberry32(99);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      for (let k = 0; k < 70; k++) {
        const x = sr() * W, y = sr() * H, tw = 0.4 + 0.6 * Math.abs(Math.sin(t * (0.5 + sr()) + k));
        ctx.globalAlpha = 0.25 * tw; ctx.beginPath(); ctx.arc(x, y, 0.8 + sr() * 1.4, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    hexPath(ctx, scale = 1) {
      const V = this.arena.verts;
      ctx.beginPath();
      V.forEach((v, k) => { const x = CX + (v.x - CX) * scale, y = CY + (v.y - CY) * scale; k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.closePath();
    }

    drawArena(ctx) {
      // halo e vidro
      ctx.save();
      ctx.shadowColor = rgba(this.tint, 0.55); ctx.shadowBlur = 70;
      this.hexPath(ctx); ctx.fillStyle = 'rgba(8,6,22,0.88)'; ctx.fill();
      ctx.restore();
      ctx.save(); this.hexPath(ctx); ctx.clip();
      const gg = ctx.createLinearGradient(CX - RP, CY - RP, CX + RP, CY + RP);
      gg.addColorStop(0, 'rgba(255,255,255,0.06)'); gg.addColorStop(0.5, 'rgba(255,255,255,0.0)'); gg.addColorStop(1, 'rgba(255,255,255,0.04)');
      ctx.fillStyle = gg; ctx.fillRect(CX - RP, CY - RP, 2 * RP, 2 * RP);
      // padrão de pontos
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      for (let y = CY - RP, row = 0; y < CY + RP; y += 36, row++) for (let x = CX - RP + (row % 2 ? 18 : 0); x < CX + RP; x += 36) ctx.fillRect(x, y, 2, 2);

      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      // fios: brilho suave + núcleo, mais forte perto da bola
      const grow = ease(this.t / 1.4), R0 = this.o.ring;
      for (const b of this.balls) {
        if (!b.alive) continue;
        const segs = [];
        for (const a of b.strings) {
          const ex = a.x - b.x, ey = a.y - b.y, L = Math.hypot(ex, ey);
          if (L <= R0) continue;
          const sx = b.x + ex / L * R0, sy = b.y + ey / L * R0;
          segs.push([sx, sy, sx + (a.x - sx) * grow, sy + (a.y - sy) * grow]);
        }
        ctx.strokeStyle = b.color; ctx.globalAlpha = 0.1; ctx.lineWidth = 8;
        ctx.beginPath(); for (const q of segs) { ctx.moveTo(q[0], q[1]); ctx.lineTo(q[2], q[3]); } ctx.stroke();
        ctx.globalAlpha = 1; ctx.lineWidth = 2;
        for (const q of segs) {
          const lg = ctx.createLinearGradient(q[0], q[1], q[2], q[3]);
          lg.addColorStop(0, rgba(mix(b.color, '#ffffff', 0.4), 0.95)); lg.addColorStop(1, rgba(b.color, 0.5));
          ctx.strokeStyle = lg; ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(q[2], q[3]); ctx.stroke();
        }
        // anel de onde os fios saem
        ctx.globalAlpha = 0.35; ctx.strokeStyle = b.color; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(b.x, b.y, R0, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 0.06; ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(b.x, b.y, R0, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      }
      // pedaços cortados recolhendo (um para a parede, outro para a bola)
      for (const gh of this.ghosts) {
        const k = ease(1 - gh.life);
        ctx.globalAlpha = gh.life * 0.9; ctx.strokeStyle = gh.c; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(gh.x1 + (gh.x2 - gh.x1) * k, gh.y1 + (gh.y2 - gh.y1) * k); ctx.lineTo(gh.x2, gh.y2); ctx.stroke();
      }
      for (const p of this.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = p.c;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      for (const r of this.rings) {
        const k = ease(1 - r.life);
        ctx.strokeStyle = r.c; ctx.globalAlpha = r.life; ctx.lineWidth = 5 * r.life + 1;
        ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(k);
        ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, rr = 20 + k * 190; i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      // âncoras (pontos de luz na parede)
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const b of this.balls) {
        if (!b.alive) continue;
        ctx.fillStyle = b.color;
        if (this.t < 1.4) continue;
        for (const a of b.strings) { ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(a.x, a.y, 3, 0, TAU); ctx.fill(); ctx.globalAlpha = 0.2; ctx.beginPath(); ctx.arc(a.x, a.y, 8, 0, TAU); ctx.fill(); }
      }
      ctx.restore();

      // moldura em degradê
      ctx.save();
      const fg = ctx.createLinearGradient(CX - RP, CY - RP, CX + RP, CY + RP);
      fg.addColorStop(0, '#7af0ff'); fg.addColorStop(0.5, mix(this.tint, '#ffffff', 0.25)); fg.addColorStop(1, '#c77dff');
      ctx.shadowColor = rgba(this.tint, 0.9); ctx.shadowBlur = 22;
      ctx.strokeStyle = fg; ctx.lineWidth = 5; ctx.lineJoin = 'round'; this.hexPath(ctx); ctx.stroke();
      ctx.shadowBlur = 0; ctx.globalAlpha = 0.25; ctx.lineWidth = 2; this.hexPath(ctx, 1.045); ctx.stroke();
      ctx.globalAlpha = 1;
      for (const v of this.arena.verts) { ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(v.x, v.y, 6, 0, TAU); ctx.fill(); }
      ctx.restore();

      // bolas (esferas com brilho)
      for (const b of this.balls) {
        if (!b.alive) continue;
        const rr = b.r * (1 + b.hit * 0.14);
        ctx.save();
        ctx.shadowColor = b.lost > 0.3 ? '#ff4060' : b.color; ctx.shadowBlur = 34;
        ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(b.x, b.y, rr + 4, 0, TAU); ctx.fill();
        ctx.restore();
        ctx.save(); ctx.translate(b.x, b.y);
        ctx.beginPath(); ctx.arc(0, 0, rr, 0, TAU); ctx.clip();
        FLAGS[b.tm.flag](ctx, rr);
        const sh = ctx.createRadialGradient(-rr * 0.35, -rr * 0.45, 1, 0, 0, rr * 1.1);
        sh.addColorStop(0, 'rgba(255,255,255,0.55)'); sh.addColorStop(0.35, 'rgba(255,255,255,0.05)'); sh.addColorStop(1, 'rgba(0,0,0,0.45)');
        ctx.fillStyle = sh; ctx.fillRect(-rr, -rr, 2 * rr, 2 * rr);
        ctx.restore();
        if (b.i === this.leader && this.alive > 1) this.crown(ctx, b.x, b.y - rr - 16, 1);
        if (b.gain > 0.25) { ctx.globalAlpha = b.gain; ctx.fillStyle = '#fff'; ctx.font = '800 24px Inter'; ctx.textAlign = 'center'; ctx.fillText('+' + this.o.wallGain, b.x + 30, b.y - 22 - (1 - b.gain) * 30); ctx.globalAlpha = 1; }
      }
    }

    crown(ctx, x, y, s) {
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
      ctx.shadowColor = '#ffd36b'; ctx.shadowBlur = 14;
      const g = ctx.createLinearGradient(0, -12, 0, 6); g.addColorStop(0, '#fff3c4'); g.addColorStop(1, '#ffb52e');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(-14, 6); ctx.lineTo(-16, -8); ctx.lineTo(-7, -1); ctx.lineTo(0, -12); ctx.lineTo(7, -1); ctx.lineTo(16, -8); ctx.lineTo(14, 6); ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    glass(ctx, x, y, w, h, r, border = 'rgba(255,255,255,0.16)', fill = 'rgba(255,255,255,0.07)') {
      roundRect(ctx, x, y, w, h, r);
      ctx.fillStyle = fill; ctx.fill();
      ctx.strokeStyle = border; ctx.lineWidth = 1.5; ctx.stroke();
    }

    drawHeader(ctx) {
      const o = this.o;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.save();
      const tg = ctx.createLinearGradient(CX - 260, 0, CX + 260, 0);
      tg.addColorStop(0, '#7af0ff'); tg.addColorStop(0.5, '#ffffff'); tg.addColorStop(1, '#d9a6ff');
      ctx.font = '900 92px Inter'; ctx.fillStyle = tg; ctx.shadowColor = rgba(this.tint, 0.8); ctx.shadowBlur = 30;
      ctx.fillText(o.title, CX, 150);
      ctx.restore();
      ctx.font = '500 30px Inter'; ctx.fillStyle = 'rgba(230,226,255,0.7)';
      ctx.fillText(o.subtitle, CX, 222);

      const bn = this.banner;
      if (bn && this.t >= 2.7 && this.winner < 0) {
        const age = this.t - bn.t0, a = Math.min(1, age * 6), pop = 1 + (1 - ease(age * 4)) * 0.2;
        ctx.save(); ctx.globalAlpha = a; ctx.translate(CX, 300); ctx.scale(pop, pop);
        ctx.font = '800 30px Inter'; const w = ctx.measureText(bn.text).width + 80;
        this.glass(ctx, -w / 2, -30, w, 60, 30, rgba(bn.color, 0.9), 'rgba(15,10,40,0.75)');
        ctx.fillStyle = bn.color; ctx.beginPath(); ctx.arc(-w / 2 + 28, 0, 7, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(bn.text, 10, 2);
        ctx.restore();
      }
    }

    drawHook(ctx) {
      const t = this.t, a = t < 2.3 ? 1 : 1 - (t - 2.3) / 0.5;
      ctx.save(); ctx.globalAlpha = Math.max(0, a);
      const pop = 1 + (1 - ease(t * 3)) * 0.35;
      ctx.translate(CX, 296); ctx.scale(pop, pop);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 56px Inter';
      const w = ctx.measureText(this.o.hook).width + 90;
      const hg = ctx.createLinearGradient(-w / 2, 0, w / 2, 0); hg.addColorStop(0, '#ffcf5c'); hg.addColorStop(1, '#ff7eb6');
      roundRect(ctx, -w / 2, -48, w, 96, 48); ctx.fillStyle = hg; ctx.shadowColor = 'rgba(255,140,160,0.7)'; ctx.shadowBlur = 40; ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#1a0f2e'; ctx.fillText(this.o.hook, 0, 3);
      ctx.font = '600 28px Inter'; ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = Math.max(0, a) * (0.65 + 0.35 * Math.sin(t * 8));
      ctx.fillText(this.o.hookSub + ' ↓', 0, 72);
      ctx.restore();
    }

    drawCountdown(ctx) {
      const cd = this.o.countdown, t = this.t;
      if (t > cd + 0.7) return;
      ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      let txt, age;
      if (t < cd) { const n = Math.ceil(cd - t); txt = n > 3 ? '' : String(n); age = (cd - t) % 1; age = 1 - age; }
      else { txt = 'VALENDO!'; age = (t - cd) / 0.7; }
      if (txt) {
        const k = ease(age * 2.5), fade = t < cd ? 1 - Math.max(0, age - 0.7) / 0.3 : 1 - age;
        ctx.globalAlpha = Math.max(0, fade);
        ctx.translate(CX, CY); ctx.scale(1.6 - 0.6 * k, 1.6 - 0.6 * k);
        ctx.font = txt.length > 1 ? '900 110px Inter' : '900 220px Inter';
        ctx.shadowColor = rgba(this.tint, 1); ctx.shadowBlur = 50; ctx.fillStyle = '#ffffff';
        ctx.fillText(txt, 0, 0);
      }
      ctx.restore();
    }

    drawRanking(ctx) {
      // ranking ao vivo: reordena por número de fios
      const order = this.order();
      const x0 = 110, w = W - 220, rowH = 54, y0 = 1345;
      const panelH = rowH * order.length + 28;
      this.glass(ctx, x0 - 24, y0 - 18, w + 48, panelH, 28, 'rgba(255,255,255,0.12)', 'rgba(14,10,36,0.55)');
      const maxN = Math.max(this.o.strings, ...this.balls.map((b) => b.strings.length));
      order.forEach((b, rank) => {
        const y = y0 + b.rowY * rowH + rowH / 2 - 4;
        ctx.save();
        ctx.globalAlpha = b.alive ? 1 : 0.35;
        ctx.translate(b.lost * 5 * (this.fxr() - 0.5), 0);
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left'; ctx.font = '800 24px Inter';
        ctx.fillStyle = rank === 0 && b.alive ? '#ffd36b' : 'rgba(255,255,255,0.5)';
        ctx.fillText(b.alive ? `${rank + 1}` : '–', x0, y);
        ctx.save(); ctx.translate(x0 + 52, y); ctx.beginPath(); ctx.arc(0, 0, 16, 0, TAU); ctx.clip(); FLAGS[b.tm.flag](ctx, 16); ctx.restore();
        ctx.font = '700 25px Inter'; ctx.fillStyle = '#f1eefe';
        ctx.fillText(b.tm.name, x0 + 82, y);
        const bx = x0 + 290, bw = w - 290 - 90;
        roundRect(ctx, bx, y - 6, bw, 12, 6); ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fill();
        if (b.alive) {
          const fw = Math.max(12, bw * Math.min(1, b.strings.length / maxN));
          const bg = ctx.createLinearGradient(bx, 0, bx + fw, 0); bg.addColorStop(0, rgba(b.color, 0.5)); bg.addColorStop(1, b.color);
          roundRect(ctx, bx, y - 6, fw, 12, 6); ctx.fillStyle = bg; ctx.shadowColor = b.color; ctx.shadowBlur = 12; ctx.fill(); ctx.shadowBlur = 0;
        }
        ctx.textAlign = 'right'; ctx.font = '800 28px Inter';
        ctx.fillStyle = b.alive ? (b.lost > 0.3 ? '#ff6b81' : '#ffffff') : 'rgba(255,255,255,0.6)';
        ctx.fillText(b.alive ? String(b.strings.length) : 'FORA', x0 + w, y);
        ctx.restore();
      });
    }

    drawHandle(ctx) {
      ctx.font = '600 28px Inter'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillText(this.o.handle, CX, 1720);
    }

    drawWin(ctx) {
      const b = this.balls[this.winner], age = this.t - this.winT;
      if (age < 0.5) return;
      const k = ease((age - 0.5) * 2.2);
      ctx.save();
      ctx.fillStyle = `rgba(8,5,24,${0.6 * k})`; ctx.fillRect(0, 0, W, H);
      ctx.restore();
      // confete
      for (const c of this.confetti) {
        ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot); ctx.fillStyle = c.c; ctx.globalAlpha = 0.9;
        const hh = c.h * Math.abs(Math.cos(c.rot * 1.7)) + 1;
        ctx.fillRect(-c.w / 2, -hh / 2, c.w, hh); ctx.restore();
      }
      ctx.save();
      ctx.globalAlpha = k;
      ctx.translate(CX, 800); ctx.scale(0.75 + 0.25 * k, 0.75 + 0.25 * k);
      const halo = ctx.createRadialGradient(0, -110, 0, 0, -110, 420);
      halo.addColorStop(0, rgba(b.color, 0.55)); halo.addColorStop(1, rgba(b.color, 0));
      ctx.fillStyle = halo; ctx.fillRect(-500, -560, 1000, 900);
      ctx.save(); ctx.translate(0, -110); ctx.rotate(age * 0.3);
      ctx.strokeStyle = rgba(b.color, 0.8); ctx.lineWidth = 3;
      ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, rr = 165; i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.stroke();
      ctx.restore();
      ctx.save(); ctx.translate(0, -110); ctx.beginPath(); ctx.arc(0, 0, 120, 0, TAU); ctx.clip(); FLAGS[b.tm.flag](ctx, 120);
      const sh = ctx.createRadialGradient(-40, -50, 2, 0, 0, 130); sh.addColorStop(0, 'rgba(255,255,255,0.5)'); sh.addColorStop(0.4, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.35)');
      ctx.fillStyle = sh; ctx.fillRect(-120, -120, 240, 240); ctx.restore();
      this.crown(ctx, 0, -280, 3.2);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '600 34px Inter'; ctx.fillStyle = mix(b.color, '#ffffff', 0.4);
      ctx.fillText('CAMPEÃO', 0, 70);
      ctx.font = '900 104px Inter'; ctx.fillStyle = '#ffffff';
      ctx.save(); ctx.shadowColor = b.color; ctx.shadowBlur = 40; ctx.fillText(b.tm.name, 0, 150); ctx.restore();
      const n = b.strings.length;
      ctx.font = '500 32px Inter'; ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillText(`venceu com ${n} ${n === 1 ? 'fio restante' : 'fios restantes'}`, 0, 220);
      if (age > 1.6) {
        const a2 = ease((age - 1.6) * 2.5); ctx.globalAlpha = a2;
        ctx.font = '800 36px Inter';
        const txt = 'VOCÊ ACERTOU? COMENTA AÍ', w = ctx.measureText(txt).width + 80;
        const hg = ctx.createLinearGradient(-w / 2, 0, w / 2, 0); hg.addColorStop(0, '#ffcf5c'); hg.addColorStop(1, '#ff7eb6');
        roundRect(ctx, -w / 2, 290, w, 78, 39); ctx.fillStyle = hg; ctx.fill();
        ctx.fillStyle = '#1a0f2e'; ctx.fillText(txt, 0, 331);
        ctx.font = '600 30px Inter'; ctx.fillStyle = '#ffffff'; ctx.globalAlpha = a2 * (0.65 + 0.35 * Math.sin(age * 6));
        ctx.fillText(this.o.cta, 0, 420);
      }
      ctx.restore();
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function closest(px, py, ax, ay, bx, by) {
    const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey;
    const u = l2 ? clamp(((px - ax) * ex + (py - ay) * ey) / l2, 0, 1) : 0;
    return { x: ax + ex * u, y: ay + ey * u };
  }
  function segDist(px, py, ax, ay, bx, by) { const q = closest(px, py, ax, ay, bx, by); return Math.hypot(px - q.x, py - q.y); }
  function segSeg(ax, ay, bx, by, cx, cy, dx, dy) {
    const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
    if (Math.abs(d) < 1e-9) return false;
    const u = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d;
    const v = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
    return u >= 0 && u <= 1 && v >= 0 && v <= 1;
  }

  function simulate(opts) { const g = new Game(opts); while (!g.done) g.stepFrame(); return g; }

  // nota de "drama": quanto maior, mais prende
  function dramaScore(g) {
    const ev = g.events, win = ev.find((e) => e.type === 'win');
    if (!win) return { score: -1e9 };
    const dur = g.t;
    const leads = ev.filter((e) => e.type === 'lead').length;
    const elims = ev.filter((e) => e.type === 'elim').map((e) => e.t);
    const duelT = ev.find((e) => e.type === 'duel')?.t ?? win.t;
    const duelLen = win.t - duelT;
    const lows = ev.filter((e) => e.type === 'low').length;
    let gaps = 0; for (let i = 1; i < elims.length; i++) gaps += Math.min(elims[i] - elims[i - 1], 9);
    let s = 0;
    s -= Math.abs(dur - 45) * 3;
    s -= elims[0] < 2.8 ? 40 : 0;
    s -= elims[0] > 9 ? (elims[0] - 9) * 6 : 0;
    s += Math.min(leads, 8) * 6;
    s += Math.min(duelLen, 18) * 2.5 - Math.max(0, duelLen - 22) * 4;
    s += win.left === 1 ? 25 : win.left <= 3 ? 12 : 0;
    s += Math.min(lows, 4) * 5;
    s += gaps * 1.2;
    return { score: +s.toFixed(1), dur: +dur.toFixed(1), leads, duelLen: +duelLen.toFixed(1), left: win.left, winner: g.o.teams[win.b].name, firstElim: +elims[0].toFixed(1) };
  }

  return { W, H, FPS, Game, simulate, dramaScore, DEFAULT_TEAMS, FLAGS };
});
