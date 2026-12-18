// ===== 앱단: 화면 그리기 (오버레이, 총, 이펙트) =====
const PART_KO = { head: '머리', torso: '몸통', arm: '팔', leg: '다리' };

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.fx = [];
    this.recoilAt = -1e9;
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.W = innerWidth; this.H = innerHeight;
    this.cv.width = this.W * dpr; this.cv.height = this.H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // 총 위치/크기/각도 (화면 우하단)
  gunPose(now) {
    const k = Math.min(this.W, this.H) / 420;
    const rec = Math.max(0, 1 - (now - this.recoilAt) / 120); // 반동 0~1
    return { x: this.W * 0.8, y: this.H - 30 * k + rec * 22 * k, a: -0.38 - rec * 0.08, k };
  }

  muzzle(now) {
    // 로컬 (0, -178) 을 회전/스케일/이동한 화면 좌표
    const g = this.gunPose(now), ly = -178 * g.k;
    return { x: g.x - Math.sin(g.a) * ly, y: g.y + Math.cos(g.a) * ly };
  }

  addShot(now, from, to, result) {
    this.recoilAt = now;
    this.fx.push({ type: 'tracer', from, to, t0: now });
    this.fx.push({ type: 'flash', p: from, t0: now });
    if (result) this.fx.push({ type: 'hit', p: to, t0: now, ...result });
    else this.fx.push({ type: 'miss', p: to, t0: now });
  }

  draw(now, targets, view, debug) {
    const c = this.ctx;
    c.clearRect(0, 0, this.W, this.H);
    for (const t of targets) this.drawTarget(t, view, debug);
    this.drawFx(now);
    this.drawGun(now);
  }

  drawTarget(t, view, debug) {
    const c = this.ctx, z = t.zones;
    if (!z) return;
    const S = p => view.toScreen(p);

    if (debug) {
      c.lineWidth = 2;
      if (z.head) {
        const h = S(z.head.c);
        c.strokeStyle = '#ff3b5c';
        c.beginPath(); c.arc(h.x, h.y, z.head.r * view.s, 0, Math.PI * 2); c.stroke();
      }
      if (z.torso) {
        c.strokeStyle = '#ffd23f';
        c.beginPath();
        z.torso.forEach((p, i) => { const q = S(p); i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y); });
        c.closePath(); c.stroke();
      }
      for (const l of z.limbs) {
        const a = S(l.a), b = S(l.b);
        c.strokeStyle = l.part === 'arm' ? 'rgba(80,200,255,.7)' : 'rgba(120,255,140,.7)';
        c.lineWidth = l.r * 2 * view.s; c.lineCap = 'round';
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      }
    }

    // HP바 + 거리
    const top = z.head ? { x: z.head.c.x, y: z.head.c.y - z.head.r * 1.6 } : z.center;
    const p = S(top), w = 90;
    p.y = Math.max(70, p.y); // 상단 HUD에 가리지 않게
    const frac = Math.max(0, t.hp) / 100;
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(p.x - w / 2, p.y - 8, w, 10);
    c.fillStyle = frac > 0.5 ? '#3ddc84' : frac > 0.25 ? '#ffb020' : '#ff3b30';
    c.fillRect(p.x - w / 2 + 1, p.y - 7, (w - 2) * frac, 8);
    c.font = '600 13px system-ui, sans-serif'; c.textAlign = 'center';
    c.fillStyle = '#fff';
    c.fillText(t.dead ? 'ELIMINATED' : `${t.dist ? t.dist.toFixed(1) : '?'} m`, p.x, p.y - 14);
  }

  drawFx(now) {
    const c = this.ctx;
    this.fx = this.fx.filter(f => now - f.t0 < (f.type === 'hit' ? 900 : 250));
    for (const f of this.fx) {
      const e = (now - f.t0);
      if (f.type === 'tracer') {
        const a = 1 - e / 250;
        c.strokeStyle = `rgba(120,230,255,${a})`; c.lineWidth = 3; c.lineCap = 'round';
        c.beginPath(); c.moveTo(f.from.x, f.from.y); c.lineTo(f.to.x, f.to.y); c.stroke();
      } else if (f.type === 'flash') {
        const r = 26 * (1 - e / 250);
        const g = c.createRadialGradient(f.p.x, f.p.y, 0, f.p.x, f.p.y, r + 1);
        g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(90,210,255,0)');
        c.fillStyle = g; c.beginPath(); c.arc(f.p.x, f.p.y, r + 1, 0, Math.PI * 2); c.fill();
      } else if (f.type === 'miss') {
        c.strokeStyle = `rgba(255,255,255,${1 - e / 250})`; c.lineWidth = 2;
        c.beginPath(); c.arc(f.p.x, f.p.y, 6 + e / 20, 0, Math.PI * 2); c.stroke();
      } else if (f.type === 'hit') {
        const a = 1 - e / 900, head = f.part === 'head';
        // 히트마커 X
        const s = 10;
        c.strokeStyle = head ? `rgba(255,60,80,${a})` : `rgba(255,255,255,${a})`; c.lineWidth = 3;
        c.beginPath();
        c.moveTo(f.p.x - s, f.p.y - s); c.lineTo(f.p.x - 4, f.p.y - 4);
        c.moveTo(f.p.x + s, f.p.y - s); c.lineTo(f.p.x + 4, f.p.y - 4);
        c.moveTo(f.p.x - s, f.p.y + s); c.lineTo(f.p.x - 4, f.p.y + 4);
        c.moveTo(f.p.x + s, f.p.y + s); c.lineTo(f.p.x + 4, f.p.y + 4);
        c.stroke();
        // 떠오르는 데미지 숫자
        c.textAlign = 'center';
        c.font = `800 ${head ? 30 : 22}px system-ui, sans-serif`;
        c.fillStyle = head ? `rgba(255,70,90,${a})` : `rgba(255,230,90,${a})`;
        c.fillText(`-${f.dmg}`, f.p.x + 30, f.p.y - 20 - e / 18);
        c.font = '600 13px system-ui, sans-serif';
        c.fillStyle = `rgba(255,255,255,${a})`;
        c.fillText(head ? 'HEADSHOT' : PART_KO[f.part], f.p.x + 30, f.p.y - 2 - e / 18);
      }
    }
  }

  drawGun(now) {
    const c = this.ctx, g = this.gunPose(now), k = g.k;
    c.save();
    c.translate(g.x, g.y); c.rotate(g.a); c.scale(k, k);
    const rr = (x, y, w, h, r, fill) => {
      c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
    };
    // 손잡이
    rr(-22, 40, 44, 110, 14, '#2a2f3a');
    // 몸체
    const body = c.createLinearGradient(-40, 0, 40, 0);
    body.addColorStop(0, '#d8f4ff'); body.addColorStop(0.5, '#7fd6ff'); body.addColorStop(1, '#2a8fd6');
    rr(-34, -70, 68, 130, 18, body);
    // 물탱크
    const tank = c.createLinearGradient(-60, 0, -30, 0);
    tank.addColorStop(0, '#00e0ff'); tank.addColorStop(1, '#0077c8');
    rr(-62, -50, 30, 90, 12, tank);
    c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(-56, -40, 6, 70);
    // 총열
    rr(-12, -170, 24, 110, 8, '#c9d3df');
    rr(-16, -178, 32, 18, 6, '#1d222b');
    // 디테일 라인
    c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(-34, -20); c.lineTo(34, -20); c.stroke();
    c.restore();
  }
}
