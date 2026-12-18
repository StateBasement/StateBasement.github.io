// ===== 앱단: 화면 그리기 (오버레이, 총, 조준선, 이펙트) =====
const PART_KO = { head: '머리', torso: '몸통', arm: '팔', leg: '다리' };
const lerp = (a, b, t) => a + (b - a) * t;
const DEG = Math.PI / 180;

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.fx = [];     // 섬광, 궤적, 데미지 숫자
    this.marks = [];  // 탄착 자국 (탄착군 확인용)
    this.kickAt = -1e9;
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.W = innerWidth; this.H = innerHeight;
    this.cv.width = this.W * dpr; this.cv.height = this.H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // 총 자세 계산. ads: 0 = 견착, 1 = 조준
  // 개머리판 끝(rear)을 화면 우하단 밖에 두고, 총구가 왼쪽 위를 향하도록 기울임
  gunPose(w, ads, now) {
    const { W, H } = this;
    const rec = Math.max(0, 1 - (now - this.kickAt) / 110); // 반동 0~1
    const L = w.len * W * lerp(1, 1.12, ads);
    const th = (lerp(15, 6, ads) + rec * 2.5) * DEG;
    const c = Math.cos(th), s = Math.sin(th);
    const back = rec * L * 0.035;
    const rx = W * lerp(1.06, 1.04, ads) + back * c;
    const ry = H * lerp(1.02, 1.32, ads) + back * s;
    return { x: rx - L * c, y: ry - L * s, th, L };
  }

  muzzle(w, ads, now) {
    const p = this.gunPose(w, ads, now);
    return { x: p.x, y: p.y };
  }

  addShot(now, from, to, result) {
    this.kickAt = now;
    this.fx.push({ type: 'tracer', from, to, t0: now });
    this.fx.push({ type: 'flash', p: from, t0: now });
    this.fx.push(result ? { type: 'hit', p: to, t0: now, ...result } : { type: 'miss', p: to, t0: now });
    this.marks.push({ p: to, t0: now, hit: !!result, head: result?.part === 'head' });
    if (this.marks.length > 80) this.marks.shift();
  }

  // o = { weapon, img, ads, spreadPx, firing }
  draw(now, targets, view, debug, o) {
    const c = this.ctx;
    c.clearRect(0, 0, this.W, this.H);
    for (const t of targets) this.drawTarget(t, view, debug);
    this.drawMarks(now);
    this.drawFx(now);
    this.drawReticle(o);
    this.drawGun(now, o);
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
    p.y = Math.max(78, p.y); // 상단 HUD에 가리지 않게
    const frac = Math.max(0, t.hp) / (t.maxHp || 100);
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(p.x - w / 2, p.y - 8, w, 10);
    c.fillStyle = frac > 0.5 ? '#3ddc84' : frac > 0.25 ? '#ffb020' : '#ff3b30';
    c.fillRect(p.x - w / 2 + 1, p.y - 7, (w - 2) * frac, 8);
    c.font = '600 13px system-ui, sans-serif'; c.textAlign = 'center';
    c.fillStyle = '#fff';
    c.fillText(t.dead ? 'ELIMINATED' : `${Math.max(0, Math.ceil(t.hp))} · ${t.dist ? t.dist.toFixed(1) : '?'} m`, p.x, p.y - 14);
  }

  // 탄착 자국: 2.5초 동안 남아서 탄착군이 얼마나 모였는지 보여줌
  drawMarks(now) {
    const c = this.ctx;
    this.marks = this.marks.filter(m => now - m.t0 < 2500);
    for (const m of this.marks) {
      const a = 1 - (now - m.t0) / 2500;
      c.beginPath(); c.arc(m.p.x, m.p.y, 3.5, 0, Math.PI * 2);
      if (m.hit) { c.fillStyle = m.head ? `rgba(255,40,70,${a})` : `rgba(255,200,40,${a})`; c.fill(); }
      else { c.fillStyle = `rgba(0,0,0,${a * 0.6})`; c.fill(); c.strokeStyle = `rgba(255,255,255,${a})`; c.lineWidth = 1.2; c.stroke(); }
    }
  }

  drawFx(now) {
    const c = this.ctx;
    this.fx = this.fx.filter(f => now - f.t0 < (f.type === 'hit' ? 900 : f.type === 'flash' ? 70 : 160));
    for (const f of this.fx) {
      const e = now - f.t0;
      if (f.type === 'tracer') {
        const a = 1 - e / 160;
        c.strokeStyle = `rgba(255,220,140,${a})`; c.lineWidth = 2; c.lineCap = 'round';
        c.beginPath(); c.moveTo(f.from.x, f.from.y); c.lineTo(f.to.x, f.to.y); c.stroke();
      } else if (f.type === 'flash') {
        const r = 34 * (1 - e / 70) + 8;
        const g = c.createRadialGradient(f.p.x, f.p.y, 0, f.p.x, f.p.y, r);
        g.addColorStop(0, 'rgba(255,255,230,1)'); g.addColorStop(0.35, 'rgba(255,190,60,.85)'); g.addColorStop(1, 'rgba(255,120,0,0)');
        c.fillStyle = g; c.beginPath(); c.arc(f.p.x, f.p.y, r, 0, Math.PI * 2); c.fill();
      } else if (f.type === 'miss') {
        c.strokeStyle = `rgba(255,255,255,${1 - e / 160})`; c.lineWidth = 1.5;
        c.beginPath(); c.arc(f.p.x, f.p.y, 5 + e / 25, 0, Math.PI * 2); c.stroke();
      } else if (f.type === 'hit') {
        const a = 1 - e / 900, head = f.part === 'head';
        const s = 10;
        c.strokeStyle = head ? `rgba(255,60,80,${a})` : `rgba(255,255,255,${a})`; c.lineWidth = 3;
        c.beginPath();
        c.moveTo(f.p.x - s, f.p.y - s); c.lineTo(f.p.x - 4, f.p.y - 4);
        c.moveTo(f.p.x + s, f.p.y - s); c.lineTo(f.p.x + 4, f.p.y - 4);
        c.moveTo(f.p.x - s, f.p.y + s); c.lineTo(f.p.x - 4, f.p.y + 4);
        c.moveTo(f.p.x + s, f.p.y + s); c.lineTo(f.p.x + 4, f.p.y + 4);
        c.stroke();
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

  // 조준선(항상 화면 중앙): 견착은 퍼짐 원 + 십자, 조준은 레드닷 + 비네트
  drawReticle(o) {
    const c = this.ctx, { W, H } = this;
    const r = Math.max(4, o.spreadPx);
    if (o.ads > 0.01) {
      const cx = W / 2, cy = H / 2;
      const g = c.createRadialGradient(cx, cy, H * 0.32, cx, cy, Math.max(W, H) * 0.62);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${0.7 * o.ads})`);
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.globalAlpha = o.ads;
      c.strokeStyle = 'rgba(255,60,60,.55)'; c.lineWidth = 1.5;
      c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#ff2a2a';
      c.beginPath(); c.arc(cx, cy, 2.6, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 1;
    }
    if (o.ads < 0.99) {
      const x = W / 2, y = H / 2;
      c.globalAlpha = 1 - o.ads;
      c.strokeStyle = o.firing ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.6)'; c.lineWidth = 1.5;
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
      c.beginPath();
      c.moveTo(x - r - 10, y); c.lineTo(x - r - 2, y);
      c.moveTo(x + r + 2, y); c.lineTo(x + r + 10, y);
      c.moveTo(x, y - r - 10); c.lineTo(x, y - r - 2);
      c.moveTo(x, y + r + 2); c.lineTo(x, y + r + 10);
      c.stroke();
      c.fillStyle = 'rgba(255,255,255,.9)';
      c.fillRect(x - 1, y - 1, 2, 2);
      c.globalAlpha = 1;
    }
  }

  // 총 이미지: 총구를 원점에 두고, 좌우 반전 후 기울여서 그림
  drawGun(now, o) {
    const { weapon: w, img } = o;
    if (!img) return;
    const c = this.ctx, p = this.gunPose(w, o.ads, now);
    const sc = p.L / w.mx;
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.th);
    c.scale(-sc, sc);
    c.drawImage(img, -w.mx, -w.my);
    c.restore();
  }
}
