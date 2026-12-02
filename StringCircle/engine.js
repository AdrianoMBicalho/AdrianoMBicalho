/*
 * BATALHA DAS CORDAS — motor de simulação + renderização (1080x1920, 30fps)
 * Funciona no navegador (preview/render) e no Node (busca de seeds).
 *
 * Mecânica (engenharia reversa do vídeo de referência):
 *  - Cada bola (país) começa presa à borda da arena por N cordas em leque.
 *  - Ao bater na parede a bola GANHA uma corda ancorada no ponto do impacto.
 *  - Quando uma bola atravessa a corda de outra, CORTA essa corda.
 *  - 0 cordas = eliminado (explosão). O último vivo vence.
 * Retenção (o que foi adicionado):
 *  - Gancho nos primeiros 2,5s ("QUAL PAÍS SOBREVIVE?") que puxa comentário.
 *  - Câmera lenta + zoom + tremor em cada eliminação.
 *  - Avisos de VIRADA, ÚLTIMA CORDA, DUELO FINAL (picos de tensão).
 *  - Pressão crescente: velocidade sobe com o tempo -> o fim nunca arrasta.
 *  - Coroa no líder, placar pulsando ao perder cordas, tela final com CTA.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SC = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = 1080, H = 1920, FPS = 30;
  const CX = 540, CY = 885, R = 435;
  const TAU = Math.PI * 2;

  // ---------------------------------------------------------------- países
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
    { name: 'BRASIL', flag: 'brasil', color: '#ffd60a' },
    { name: 'ARGENTINA', flag: 'argentina', color: '#3fc8ff' },
    { name: 'PORTUGAL', flag: 'portugal', color: '#22e38a' },
    { name: 'JAPÃO', flag: 'japao', color: '#ff4d8d' },
    { name: 'FRANÇA', flag: 'franca', color: '#8b7bff' },
    { name: 'EUA', flag: 'eua', color: '#ff8a1f' },
  ];

  // ---------------------------------------------------------------- RNG
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

  // ---------------------------------------------------------------- jogo
  class Game {
    constructor(opts = {}) {
      this.o = Object.assign({
        seed: 1,
        teams: DEFAULT_TEAMS,
        strings: 34,          // cordas iniciais por país
        maxStrings: 60,
        ballR: 27,
        speed: 620,           // px/s
        pressure: 0.012,      // +1,2% de velocidade por segundo depois de 12s
        title: 'BATALHA DAS CORDAS',
        subtitle: '6 PAÍSES • SÓ UM SOBREVIVE',
        hook: 'QUAL PAÍS SOBREVIVE?',
        hookSub: 'COMENTA SEU PALPITE ANTES DO FIM',
        handle: '@seuperfil',
        cta: 'SEGUE PRA VER A PRÓXIMA RODADA',
        endHold: 3.2,         // segundos de tela final
        maxTime: 75,
        safeZone: 70,         // px perto da bola onde a corda não pode ser cortada
        grace: 1.2,           // segundos iniciais sem cortes
        cutCooldown: 0.3,     // após cortar, a mesma bola só corta o mesmo rival de novo depois disso (ritmo)
      }, opts);
      const o = this.o;
      this.rng = mulberry32(o.seed * 9973 + 17);
      this.fxr = mulberry32(o.seed * 31 + 5);
      this.t = 0;        // tempo real do vídeo (s)
      this.simT = 0;     // tempo da simulação
      this.frame = 0;
      this.timeScale = 1;
      this.slowUntil = -1;
      this.events = [];
      this.particles = [];
      this.ghosts = [];
      this.rings = [];
      this.banner = null; this.bannerQ = [];
      this.shake = 0; this.flash = 0; this.zoom = 1; this.zoomTarget = 1; this.focus = { x: CX, y: CY };
      this.leader = -1; this.lastLeadChange = 0;
      this.duel = false; this.winner = -1; this.winT = -1; this.done = false;
      this.alive = o.teams.length;
      this.cd = {};

      const n = o.teams.length;
      const rot = this.rng() * TAU;
      this.balls = o.teams.map((tm, i) => {
        const a = rot + (i / n) * TAU;
        const b = {
          i, tm, color: tm.color, r: o.ballR,
          x: CX + Math.cos(a) * R * 0.5, y: CY + Math.sin(a) * R * 0.5,
          vx: 0, vy: 0, strings: [], alive: true, hit: 0, lost: 0, gain: 0, low: false,
        };
        const spread = 0.62;
        for (let k = 0; k < o.strings; k++) b.strings.push(a + (k / (o.strings - 1) - 0.5) * spread);
        const va = a + Math.PI + (this.rng() - 0.5) * 1.6;
        b.vx = Math.cos(va) * o.speed; b.vy = Math.sin(va) * o.speed;
        return b;
      });
      this.ev('start');
      this.say(o.hook, '#ffffff', 2.4, true);
    }

    ev(type, data = {}) { this.events.push(Object.assign({ t: +this.t.toFixed(4), type }, data)); }
    say(text, color, dur = 1.7, big = false, sticky = false) {
      const m = { text, color, dur, big, sticky, t0: -1 };
      if (this.banner && !this.banner.sticky && this.banner.t0 >= 0 && this.t - this.banner.t0 < 0.4 && !big) this.bannerQ.push(m);
      else if (this.banner && !this.banner.sticky && this.banner.t0 >= 0 && this.t - this.banner.t0 < this.banner.dur) this.bannerQ.push(m);
      else { m.t0 = this.t; this.banner = m; }
    }

    speedNow() { return this.o.speed * (1 + Math.max(0, this.simT - 12) * this.o.pressure); }

    // avança 1 frame de vídeo
    stepFrame() {
      const dtReal = 1 / FPS;
      // câmera lenta controlada por eventos
      const target = this.t < this.slowUntil ? 0.22 : 1;
      this.timeScale += (target - this.timeScale) * (target < this.timeScale ? 0.5 : 0.12);
      if (this.winner >= 0) this.timeScale = Math.min(this.timeScale, this.t - this.winT < 1.2 ? 0.3 : 0.6);

      const simDt = dtReal * this.timeScale;
      const sub = Math.max(2, Math.ceil(simDt / (1 / 300)));
      for (let s = 0; s < sub; s++) this.physics(simDt / sub);
      this.simT += simDt;

      this.fx(dtReal);
      this.t += dtReal; this.frame++;
      if (this.winner >= 0 && this.t - this.winT > 1.6 + this.o.endHold) this.done = true;
      if (this.t > this.o.maxTime) this.done = true;
    }

    physics(dt) {
      const B = this.balls, sp = this.speedNow();
      for (const b of B) {
        if (!b.alive) continue;
        b.x += b.vx * dt; b.y += b.vy * dt;
        const dx = b.x - CX, dy = b.y - CY, d = Math.hypot(dx, dy);
        if (d > R - b.r) {
          const nx = dx / d, ny = dy / d, dot = b.vx * nx + b.vy * ny;
          if (dot > 0) {
            b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny;
            // leve desvio aleatório para evitar trajetórias periódicas
            const j = (this.rng() - 0.5) * 0.22, c = Math.cos(j), s = Math.sin(j);
            [b.vx, b.vy] = [b.vx * c - b.vy * s, b.vx * s + b.vy * c];
            const ang = Math.atan2(ny, nx);
            if (b.strings.length < this.o.maxStrings && this.winner < 0) { b.strings.push(ang); b.gain = 1; }
            b.hit = 1;
            this.ev('wall', { b: b.i, n: b.strings.length });
            this.spark(CX + nx * R, CY + ny * R, b.color, 5, 160);
          }
          b.x = CX + nx * (R - b.r); b.y = CY + ny * (R - b.r);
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
      // velocidade constante (energia não some)
      for (const b of B) {
        if (!b.alive) continue;
        const v = Math.hypot(b.vx, b.vy) || 1; b.vx *= sp / v; b.vy *= sp / v;
      }
      // cortes
      if (this.simT < this.o.grace) { this.checkLeader(); return; }
      for (const cut of B) {
        if (!cut.alive) continue;
        for (const own of B) {
          if (own === cut || !own.alive) continue;
          const key = cut.i * 64 + own.i;
          if (this.cd[key] > this.simT) continue;
          let removed = 0;
          for (let s = own.strings.length - 1; s >= 0; s--) {
            const a = own.strings[s], ax = CX + Math.cos(a) * R, ay = CY + Math.sin(a) * R;
            const ex = ax - own.x, ey = ay - own.y, L2 = ex * ex + ey * ey;
            let u = ((cut.x - own.x) * ex + (cut.y - own.y) * ey) / L2;
            if (u <= 0 || u >= 1) continue;
            if (u * Math.sqrt(L2) < this.o.safeZone) continue; // perto do corpo do dono não conta (evita massacre instantâneo)
            const px = own.x + ex * u, py = own.y + ey * u;
            if (Math.hypot(cut.x - px, cut.y - py) < cut.r) {
              own.strings.splice(s, 1); removed++;
              this.ghosts.push({ x1: px, y1: py, x2: ax, y2: ay, c: own.color, life: 1 });
              this.spark(px, py, own.color, 2, 220);
            }
          }
          if (removed) {
            this.cd[key] = this.simT + this.o.cutCooldown;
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
      for (let k = 0; k < 70; k++) this.spark(b.x, b.y, k % 3 ? b.color : '#ffffff', 1, 120 + this.fxr() * 520, 1.4);
      this.rings.push({ x: b.x, y: b.y, c: b.color, life: 1 });
      this.shake = 26; this.flash = 0.55; this.zoomTarget = 1.12; this.focus = { x: b.x, y: b.y };
      this.slowUntil = this.t + 0.75;
      const left = this.balls.filter((x) => x.alive);
      if (left.length === 1) {
        this.winner = left[0].i; this.winT = this.t; this.slowUntil = this.t + 1.4;
        this.banner = null; this.bannerQ = [];
        this.ev('win', { b: left[0].i, left: left[0].strings.length });
      } else if (left.length === 2) {
        this.say(`${b.tm.name} ELIMINADO`, b.color, 1.3);
        this.say(`DUELO FINAL • ${left[0].tm.name} x ${left[1].tm.name}`, '#ffffff', 99, false, true);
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
          if (!this.duel || this.alive === 2) this.say(`VIRADA! ${best.tm.name} NA LIDERANÇA`, best.color, 1.4);
        }
      }
    }

    spark(x, y, c, n, sp, life = 0.6) {
      for (let k = 0; k < n; k++) {
        const a = this.fxr() * TAU, v = sp * (0.3 + this.fxr());
        this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c, life, max: life, s: 1.5 + this.fxr() * 3 });
      }
    }

    fx(dt) {
      for (const p of this.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.93; p.vy *= 0.93; p.life -= dt; }
      this.particles = this.particles.filter((p) => p.life > 0);
      for (const g of this.ghosts) g.life -= dt * 2.6;
      this.ghosts = this.ghosts.filter((g) => g.life > 0);
      for (const r of this.rings) r.life -= dt * 1.4;
      this.rings = this.rings.filter((r) => r.life > 0);
      for (const b of this.balls) { b.hit *= 0.85; b.lost *= 0.9; b.gain *= 0.88; }
      this.shake *= 0.86; this.flash *= 0.86;
      if (this.t > this.slowUntil) this.zoomTarget = this.winner >= 0 ? 1.0 : 1;
      this.zoom += (this.zoomTarget - this.zoom) * 0.12;
      if (this.zoomTarget > 1 && this.t > this.slowUntil - 0.3) this.zoomTarget = 1;
      if (this.banner && !this.banner.sticky && this.t - this.banner.t0 > this.banner.dur) {
        this.banner = null;
        if (this.bannerQ.length) { const m = this.bannerQ.shift(); m.t0 = this.t; this.banner = m; }
        else if (this.duel && this.winner < 0) {
          const l = this.balls.filter((b) => b.alive);
          this.banner = { text: `DUELO FINAL • ${l[0].tm.name} x ${l[1].tm.name}`, color: '#ffffff', dur: 99, sticky: true, t0: this.t };
        }
      }
      if (this.banner && this.banner.sticky && this.bannerQ.length) { const m = this.bannerQ.shift(); m.t0 = this.t; this.banner = m; }
    }

    // ------------------------------------------------------------ render
    draw(ctx) {
      const o = this.o;
      ctx.save();
      // fundo
      const g = ctx.createRadialGradient(CX, CY, 100, CX, CY, 1300);
      g.addColorStop(0, '#111a24'); g.addColorStop(1, '#04070b');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      // câmera (zoom + tremor)
      const sx = (this.fxr() - 0.5) * this.shake, sy = (this.fxr() - 0.5) * this.shake;
      ctx.save();
      const fx = CX + (this.focus.x - CX) * 0.35, fy = CY + (this.focus.y - CY) * 0.35;
      ctx.translate(fx + sx, fy + sy); ctx.scale(this.zoom, this.zoom); ctx.translate(-fx, -fy);
      this.drawArena(ctx);
      ctx.restore();

      this.drawHeader(ctx);
      this.drawBoard(ctx);
      this.drawHandle(ctx);
      if (this.winner >= 0) this.drawWin(ctx);
      if (this.t < 2.6) this.drawHook(ctx);

      if (this.flash > 0.01) { ctx.fillStyle = `rgba(255,255,255,${this.flash * 0.35})`; ctx.fillRect(0, 0, W, H); }
      ctx.restore();
    }

    drawArena(ctx) {
      // brilho externo
      ctx.save();
      ctx.shadowColor = 'rgba(200,230,255,0.55)'; ctx.shadowBlur = 40;
      ctx.fillStyle = '#05070a'; ctx.beginPath(); ctx.arc(CX, CY, R, 0, TAU); ctx.fill();
      ctx.restore();
      // grade interna
      ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 2;
      for (const k of [0.25, 0.5, 0.75]) { ctx.beginPath(); ctx.arc(CX, CY, R * k, 0, TAU); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(CX - 12, CY); ctx.lineTo(CX + 12, CY); ctx.moveTo(CX, CY - 12); ctx.lineTo(CX, CY + 12); ctx.stroke();
      // anel externo + ticks
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(CX, CY, R + 26, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 3;
      for (let k = 0; k < 12; k++) {
        const a = -Math.PI / 2 + k * TAU / 12, l = k % 3 === 0 ? 22 : 10;
        ctx.beginPath(); ctx.moveTo(CX + Math.cos(a) * (R + 26), CY + Math.sin(a) * (R + 26));
        ctx.lineTo(CX + Math.cos(a) * (R + 26 + l), CY + Math.sin(a) * (R + 26 + l)); ctx.stroke();
      }

      ctx.save();
      ctx.beginPath(); ctx.arc(CX, CY, R, 0, TAU); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      // cordas
      for (const b of this.balls) {
        if (!b.alive) continue;
        for (const pass of [[7, 0.10], [2.2, 0.85]]) {
          ctx.strokeStyle = b.color; ctx.globalAlpha = pass[1]; ctx.lineWidth = pass[0];
          ctx.beginPath();
          for (const a of b.strings) { ctx.moveTo(b.x, b.y); ctx.lineTo(CX + Math.cos(a) * R, CY + Math.sin(a) * R); }
          ctx.stroke();
        }
      }
      // pedaços cortados
      for (const gh of this.ghosts) {
        ctx.globalAlpha = gh.life * 0.8; ctx.strokeStyle = gh.c; ctx.lineWidth = 2;
        const k = 1 - gh.life;
        ctx.beginPath(); ctx.moveTo(gh.x1 + (gh.x2 - gh.x1) * k * 0.6, gh.y1 + (gh.y2 - gh.y1) * k * 0.6); ctx.lineTo(gh.x2, gh.y2); ctx.stroke();
      }
      // partículas
      for (const p of this.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = p.c;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      // ondas de choque
      for (const r of this.rings) {
        const k = 1 - r.life;
        ctx.strokeStyle = r.c; ctx.globalAlpha = r.life; ctx.lineWidth = 6 * r.life + 1;
        ctx.beginPath(); ctx.arc(r.x, r.y, 20 + ease(k) * 200, 0, TAU); ctx.stroke();
        ctx.beginPath(); ctx.arc(r.x, r.y, 10 + ease(k) * 120, 0, TAU); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      // aro branco
      ctx.save();
      ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 24;
      ctx.strokeStyle = '#f4f8ff'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(CX, CY, R, 0, TAU); ctx.stroke();
      ctx.restore();

      // bolas
      for (const b of this.balls) {
        if (!b.alive) continue;
        const rr = b.r * (1 + b.hit * 0.15);
        ctx.save();
        ctx.shadowColor = b.lost > 0.3 ? '#ff2a2a' : b.color; ctx.shadowBlur = 30;
        ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(b.x, b.y, rr + 4, 0, TAU); ctx.fill();
        ctx.restore();
        ctx.save(); ctx.translate(b.x, b.y);
        ctx.beginPath(); ctx.arc(0, 0, rr, 0, TAU); ctx.clip();
        FLAGS[b.tm.flag](ctx, rr);
        ctx.restore();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(b.x, b.y, rr + 1, 0, TAU); ctx.stroke();
        if (b.i === this.leader && this.alive > 1) this.crown(ctx, b.x, b.y - rr - 16, b.color);
        if (b.gain > 0.2) { ctx.globalAlpha = b.gain; ctx.fillStyle = b.color; ctx.font = '800 26px Inter'; ctx.textAlign = 'center'; ctx.fillText('+1', b.x + 32, b.y - 26 - (1 - b.gain) * 30); ctx.globalAlpha = 1; }
      }
    }

    crown(ctx, x, y, c) {
      ctx.save(); ctx.translate(x, y);
      ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 14;
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.moveTo(-14, 6); ctx.lineTo(-16, -8); ctx.lineTo(-7, -1); ctx.lineTo(0, -12); ctx.lineTo(7, -1); ctx.lineTo(16, -8); ctx.lineTo(14, 6); ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    pill(ctx, x, y, w, h, stroke, fill, lw = 2) {
      const r = h / 2;
      ctx.beginPath(); ctx.moveTo(x - w / 2 + r, y - h / 2); ctx.arcTo(x + w / 2, y - h / 2, x + w / 2, y + h / 2, r);
      ctx.arcTo(x + w / 2, y + h / 2, x - w / 2, y + h / 2, r); ctx.arcTo(x - w / 2, y + h / 2, x - w / 2, y - h / 2, r);
      ctx.arcTo(x - w / 2, y - h / 2, x + w / 2, y - h / 2, r); ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
    }

    drawHeader(ctx) {
      const o = this.o;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f2f6fb'; ctx.font = '600 66px Inter';
      ctx.letterSpacing = '8px';
      ctx.save(); ctx.shadowColor = 'rgba(255,255,255,0.35)'; ctx.shadowBlur = 18; ctx.fillText(o.title, CX, 190); ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(CX - 230, 238); ctx.lineTo(CX + 230, 238); ctx.stroke();
      ctx.font = '500 22px Inter'; ctx.letterSpacing = '6px'; ctx.fillStyle = 'rgba(220,230,240,0.6)';
      ctx.fillText(o.subtitle, CX, 266);
      ctx.letterSpacing = '0px';
      // contador de vivos
      ctx.font = '700 22px Inter'; ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillText(`VIVOS ${this.alive}/${this.balls.length}`, CX, 1398);

      // banner de evento
      const bn = this.banner;
      if (bn && this.t >= 2.4 && this.winner < 0) {
        const age = this.t - bn.t0, a = Math.min(1, age * 6), pop = 1 + (1 - ease(age * 4)) * 0.25;
        ctx.save(); ctx.globalAlpha = a; ctx.translate(CX, 322); ctx.scale(pop, pop);
        ctx.font = '800 28px Inter'; const w = ctx.measureText(bn.text).width + 64;
        this.pill(ctx, 0, 0, w, 52, bn.color, 'rgba(5,8,12,0.85)', 3);
        ctx.fillStyle = '#fff'; ctx.fillText(bn.text, 0, 2);
        ctx.restore();
      }
    }

    drawHook(ctx) {
      const t = this.t, a = t < 2.1 ? 1 : 1 - (t - 2.1) / 0.5;
      ctx.save(); ctx.globalAlpha = Math.max(0, a);
      const pop = 1 + (1 - ease(t * 3)) * 0.4;
      ctx.translate(CX, 330); ctx.scale(pop, pop);
      ctx.font = '900 54px Inter'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(this.o.hook).width + 70;
      this.pill(ctx, 0, 0, w, 86, '#ffd23f', 'rgba(10,10,10,0.9)', 4);
      ctx.fillStyle = '#ffd23f'; ctx.fillText(this.o.hook, 0, 3);
      ctx.font = '700 27px Inter'; ctx.fillStyle = '#ffffff';
      const blink = 0.6 + 0.4 * Math.sin(t * 10);
      ctx.globalAlpha = Math.max(0, a) * blink;
      ctx.fillText(this.o.hookSub + '  ▼', 0, 72);
      ctx.restore();
    }

    drawBoard(ctx) {
      const n = this.balls.length, cols = 3, cw = 316, ch = 74, gx = 20, gy = 18;
      const x0 = CX - (cols * cw + (cols - 1) * gx) / 2, y0 = 1428;
      this.balls.forEach((b, idx) => {
        const cx = x0 + (idx % cols) * (cw + gx), cy = y0 + Math.floor(idx / cols) * (ch + gy);
        ctx.save();
        if (!b.alive) ctx.globalAlpha = 0.3;
        const isW = this.winner === b.i;
        const sh = b.lost * 6;
        ctx.translate((this.fxr() - 0.5) * sh, 0);
        ctx.fillStyle = b.lost > 0.2 ? `rgba(255,40,40,${b.lost * 0.18})` : 'rgba(12,18,26,0.9)';
        ctx.strokeStyle = isW ? '#ffffff' : b.color; ctx.lineWidth = isW ? 4 : 2;
        roundRect(ctx, cx, cy, cw, ch, 14); ctx.fill(); ctx.globalAlpha *= b.alive ? 0.7 : 1; ctx.stroke(); ctx.globalAlpha = b.alive ? 1 : 0.3;
        // bandeira
        ctx.save(); ctx.translate(cx + 32, cy + 28); ctx.beginPath(); ctx.arc(0, 0, 15, 0, TAU); ctx.clip(); FLAGS[b.tm.flag](ctx, 15); ctx.restore();
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.font = '700 21px Inter'; ctx.fillStyle = '#e8eef5'; ctx.fillText(b.tm.name, cx + 56, cy + 28);
        ctx.textAlign = 'right'; ctx.font = '800 30px Inter'; ctx.fillStyle = b.alive ? b.color : '#8a96a3';
        ctx.fillText(b.alive ? String(b.strings.length) : 'FORA', cx + cw - 16, cy + 28);
        // barra
        const frac = Math.min(1, b.strings.length / this.o.strings);
        ctx.fillStyle = 'rgba(255,255,255,0.08)'; roundRect(ctx, cx + 18, cy + 52, cw - 36, 8, 4); ctx.fill();
        if (b.alive) { ctx.fillStyle = b.color; roundRect(ctx, cx + 18, cy + 52, Math.max(8, (cw - 36) * frac), 8, 4); ctx.fill(); }
        ctx.restore();
      });
    }

    drawHandle(ctx) {
      ctx.font = '600 28px Inter'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(this.o.handle).width + 60;
      this.pill(ctx, CX, 1640, w, 58, 'rgba(255,255,255,0.3)', 'rgba(10,14,20,0.8)', 2);
      ctx.fillStyle = '#ffffff'; ctx.fillText(this.o.handle, CX, 1642);
    }

    drawWin(ctx) {
      const b = this.balls[this.winner], age = this.t - this.winT;
      if (age < 0.5) return;
      const k = ease((age - 0.5) * 2.2);
      ctx.save();
      ctx.fillStyle = `rgba(0,0,0,${0.55 * k})`; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = k;
      ctx.translate(CX, 860); ctx.scale(0.7 + 0.3 * k, 0.7 + 0.3 * k);
      // raios
      ctx.save(); ctx.rotate(age * 0.4); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 16; i++) { ctx.rotate(TAU / 16); ctx.fillStyle = b.color; ctx.globalAlpha = 0.08 * k; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-40, -700); ctx.lineTo(40, -700); ctx.fill(); }
      ctx.restore(); ctx.globalAlpha = k;
      ctx.save(); ctx.shadowColor = b.color; ctx.shadowBlur = 60; ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(0, -120, 132, 0, TAU); ctx.fill(); ctx.restore();
      ctx.save(); ctx.translate(0, -120); ctx.beginPath(); ctx.arc(0, 0, 124, 0, TAU); ctx.clip(); FLAGS[b.tm.flag](ctx, 124); ctx.restore();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(0, -120, 126, 0, TAU); ctx.stroke();
      this.crown(ctx, 0, -290, b.color); ctx.save(); ctx.translate(0, -290); ctx.scale(3, 3); this.crown(ctx, 0, 0, b.color); ctx.restore();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 96px Inter'; ctx.fillStyle = '#ffffff';
      ctx.save(); ctx.shadowColor = b.color; ctx.shadowBlur = 30; ctx.fillText(`${b.tm.name} VENCEU!`, 0, 110); ctx.restore();
      const n = b.strings.length;
      ctx.font = '700 34px Inter'; ctx.fillStyle = b.color; ctx.letterSpacing = '4px';
      ctx.fillText(`CAMPEÃO • ${n} ${n === 1 ? 'CORDA RESTANTE' : 'CORDAS RESTANTES'}`, 0, 190);
      ctx.letterSpacing = '0px';
      if (age > 1.6) {
        const a2 = ease((age - 1.6) * 2.5); ctx.globalAlpha = a2;
        ctx.font = '800 34px Inter';
        const txt = 'VOCÊ ACERTOU? COMENTA AÍ', w = ctx.measureText(txt).width + 70;
        this.pill(ctx, 0, 300, w, 74, '#ffd23f', 'rgba(10,10,10,0.9)', 4);
        ctx.fillStyle = '#ffd23f'; ctx.fillText(txt, 0, 302);
        ctx.font = '700 28px Inter'; ctx.fillStyle = '#ffffff'; ctx.globalAlpha = a2 * (0.6 + 0.4 * Math.sin(age * 8));
        ctx.fillText(this.o.cta, 0, 390);
      }
      ctx.restore();
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  // roda a partida inteira sem desenhar (para busca de seeds)
  function simulate(opts) {
    const g = new Game(opts);
    while (!g.done) g.stepFrame();
    return g;
  }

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
    // espaçamento das eliminações (evita 3 mortes juntas e depois 30s de nada)
    let gaps = 0; for (let i = 1; i < elims.length; i++) gaps += Math.min(elims[i] - elims[i - 1], 9);
    let s = 0;
    s -= Math.abs(dur - 45) * 3;                 // alvo ~45s
    s -= elims[0] < 2.5 ? 40 : 0;                // 1ª morte antes do gancho sair = ruim
    s -= elims[0] > 9 ? (elims[0] - 9) * 6 : 0;  // 1ª morte tem que vir cedo
    s += Math.min(leads, 8) * 6;                 // viradas
    s += Math.min(duelLen, 18) * 2.5 - Math.max(0, duelLen - 22) * 4; // duelo final longo mas não arrastado
    s += win.left === 1 ? 25 : win.left <= 3 ? 12 : 0; // vitória apertada
    s += Math.min(lows, 4) * 5;
    s += gaps * 1.2;
    return { score: +s.toFixed(1), dur: +dur.toFixed(1), leads, duelLen: +duelLen.toFixed(1), left: win.left, winner: g.o.teams[win.b].name, firstElim: +elims[0].toFixed(1) };
  }

  return { W, H, FPS, Game, simulate, dramaScore, DEFAULT_TEAMS, FLAGS };
});
