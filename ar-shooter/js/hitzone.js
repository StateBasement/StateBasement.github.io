// ===== 앱단: 부위 판정 =====
// MediaPipe 랜드마크 번호
const L = {
  nose: 0, eyeL: 2, eyeR: 5, earL: 7, earR: 8,
  shL: 11, shR: 12, elL: 13, elR: 14, wrL: 15, wrR: 16,
  hipL: 23, hipR: 24, knL: 25, knR: 26, anL: 27, anR: 28,
};

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function segDist(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function inPoly(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) &&
        p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

// 랜드마크 -> 판정 도형 (영상 픽셀 좌표)
export function buildZones(pts, visMin) {
  const ok = i => pts[i] && pts[i].v >= visMin;
  const zones = { head: null, torso: null, limbs: [], shoulderPx: 0, torsoPx: 0, center: null };

  // 몸 크기 기준: 어깨 너비
  let unit = 0;
  if (ok(L.shL) && ok(L.shR)) {
    unit = dist(pts[L.shL], pts[L.shR]);
    zones.shoulderPx = unit;
  } else if (ok(L.eyeL) && ok(L.eyeR)) {
    unit = dist(pts[L.eyeL], pts[L.eyeR]) * 4; // 눈 간격으로 대체 추정
  }
  if (!unit) return null;

  // 머리: 원
  const headIds = [L.nose, L.eyeL, L.eyeR, L.earL, L.earR].filter(ok);
  if (headIds.length) {
    const c = headIds.reduce((s, i) => ({ x: s.x + pts[i].x, y: s.y + pts[i].y }), { x: 0, y: 0 });
    c.x /= headIds.length; c.y /= headIds.length;
    const earW = ok(L.earL) && ok(L.earR) ? dist(pts[L.earL], pts[L.earR]) * 0.6 : 0;
    zones.head = { c, r: Math.max(earW, unit * 0.28) };
  }

  // 몸통: 어깨-골반 사각형 (골반이 안 보이면 아래로 추정)
  if (ok(L.shL) && ok(L.shR)) {
    const sl = pts[L.shL], sr = pts[L.shR];
    let hl, hr;
    if (ok(L.hipL) && ok(L.hipR)) {
      hl = pts[L.hipL]; hr = pts[L.hipR];
      zones.torsoPx = dist(mid(sl, sr), mid(hl, hr));
    } else {
      // 어깨선에 수직인 아래 방향으로 어깨너비 x 1.3
      let nx = -(sr.y - sl.y), ny = sr.x - sl.x;
      if (ny < 0) { nx = -nx; ny = -ny; }
      const n = Math.hypot(nx, ny) || 1, k = (unit * 1.3) / n;
      hl = { x: sl.x + nx * k, y: sl.y + ny * k };
      hr = { x: sr.x + nx * k, y: sr.y + ny * k };
    }
    const poly = [sl, sr, hr, hl];
    const cx = poly.reduce((s, p) => s + p.x, 0) / 4;
    const cy = poly.reduce((s, p) => s + p.y, 0) / 4;
    zones.torso = poly.map(p => ({ x: cx + (p.x - cx) * 1.12, y: cy + (p.y - cy) * 1.05 }));
    zones.center = { x: cx, y: cy };
  } else if (zones.head) {
    zones.center = zones.head.c;
  }

  // 팔/다리: 캡슐(선분 + 반지름)
  const limb = (a, b, r, part) => {
    if (ok(a) && ok(b)) zones.limbs.push({ a: pts[a], b: pts[b], r, part });
  };
  limb(L.shL, L.elL, unit * 0.11, 'arm'); limb(L.elL, L.wrL, unit * 0.10, 'arm');
  limb(L.shR, L.elR, unit * 0.11, 'arm'); limb(L.elR, L.wrR, unit * 0.10, 'arm');
  limb(L.hipL, L.knL, unit * 0.17, 'leg'); limb(L.knL, L.anL, unit * 0.13, 'leg');
  limb(L.hipR, L.knR, unit * 0.17, 'leg'); limb(L.knR, L.anR, unit * 0.13, 'leg');

  return zones.center ? zones : null;
}

// 판정 우선순위: 머리 > 팔(몸 앞에 있을 수 있음) > 몸통 > 다리
export function hitTest(z, p) {
  if (z.head && dist(p, z.head.c) <= z.head.r) return 'head';
  for (const l of z.limbs) if (l.part === 'arm' && segDist(p, l.a, l.b) <= l.r) return 'arm';
  if (z.torso && inPoly(p, z.torso)) return 'torso';
  for (const l of z.limbs) if (l.part === 'leg' && segDist(p, l.a, l.b) <= l.r) return 'leg';
  return null;
}

// 단안 카메라 거리 추정: 실제크기 x 초점거리 / 픽셀크기
// 몸을 돌리면 어깨가 좁아 보여 거리가 과대평가되므로 두 추정 중 작은 값 사용
export function estimateDistance(z, fPx, body) {
  const c = [];
  if (z.shoulderPx > 2) c.push((fPx * body.shoulderW) / z.shoulderPx);
  if (z.torsoPx > 2) c.push((fPx * body.torsoH) / z.torsoPx);
  if (!c.length) return null;
  return Math.min(60, Math.max(0.5, Math.min(...c)));
}
