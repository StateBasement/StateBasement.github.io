// ===== 앱단: 탄도 물리 =====
// 공기저항이 속도의 제곱에 비례한다고 보면  dv/dt = -c v^2
// 시간 대신 거리로 바꾸면  dv/dx = -c v  ->  v(x) = v0 * e^(-k x)
// 비행시간  t(x) = (e^(k x) - 1) / (k v0)
// 낙차      drop = 1/2 g t^2
// 데미지는 운동에너지(v^2)에 비례 -> ratio = e^(-2 k x)

export function flightTime(d, b) {
  return b.k > 0 ? (Math.exp(b.k * d) - 1) / (b.k * b.v0) : d / b.v0;
}

export function solve(d, b) {
  const v = b.v0 * Math.exp(-b.k * d);
  const t = flightTime(d, b);
  const drop = 0.5 * b.g * t * t;
  const ratio = Math.max(b.minRatio, Math.exp(-2 * b.k * d));
  return { v, t, drop, ratio };
}
