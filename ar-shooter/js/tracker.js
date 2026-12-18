// ===== 앱단: 프레임 간 사람 추적 + HP 관리 =====
import { buildZones, estimateDistance } from './hitzone.js';

export class Tracker {
  constructor(cfg) {
    this.cfg = cfg;
    this.targets = [];
    this.nextId = 1;
  }

  reset() { this.targets = []; }

  update(persons, fPx, now) {
    const { cfg } = this;
    const found = persons
      .map(p => buildZones(p, cfg.visMin))
      .filter(Boolean);

    const used = new Set();
    for (const z of found) {
      // 가장 가까운 기존 타겟과 매칭 (몸 크기 기준 허용 거리)
      const tol = (z.shoulderPx || 80) * 2.5;
      let best = null, bd = Infinity;
      for (const t of this.targets) {
        if (used.has(t)) continue;
        const d = Math.hypot(t.center.x - z.center.x, t.center.y - z.center.y);
        if (d < bd && d < tol) { bd = d; best = t; }
      }
      if (!best) {
        best = { id: this.nextId++, hp: cfg.maxHp, maxHp: cfg.maxHp, dead: false, dist: null };
        this.targets.push(best);
      }
      used.add(best);
      best.zones = z;
      best.center = z.center;
      best.lastSeen = now;
      const d = estimateDistance(z, fPx, cfg.body);
      if (d) best.dist = best.dist ? best.dist * 0.8 + d * 0.2 : d; // 지수평활
    }

    this.targets = this.targets.filter(t => now - t.lastSeen < cfg.lostMs);
    for (const t of this.targets) t.visible = used.has(t);
  }

  visible() { return this.targets.filter(t => t.visible); }
}
