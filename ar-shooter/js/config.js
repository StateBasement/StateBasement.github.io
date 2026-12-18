// ===== 튜닝 상수 (게임 밸런스는 여기와 weapons.js 만 고치면 됨) =====
export const VERSION = '0.2.0';

export const CFG = {
  // 카메라: 긴 변 기준 수평 화각(도). 폰마다 다르므로 '거리 보정'으로 갱신됨
  hfovDeg: 66,

  // 사람 평균 신체 치수(m) — 거리 추정에 사용
  body: {
    shoulderW: 0.38, // 어깨 너비
    torsoH: 0.50,    // 어깨 중심 ~ 골반 중심
  },

  // 부위별 기본 데미지 (근거리, 무기 배율 1.0 기준)
  damage: { head: 100, torso: 34, arm: 15, leg: 20 },
  maxHp: 100,

  // 탄도 공통값 (무기별 v0, k 는 weapons.js)
  g: 9.81,         // 중력 가속도
  minRatio: 0.2,   // 아무리 멀어도 최소 20% 데미지

  // 견착 <-> 조준 전환
  adsTime: 0.18,   // 전환 시간(초)
  bloomMax: 60,    // 연사 퍼짐 최대 누적(mrad)
  bloomDecay: 0.25, // 연사 퍼짐 회복 시정수(초)

  visMin: 0.5,     // 랜드마크 신뢰도 하한
  lostMs: 2500,    // 이 시간 이상 안 보이면 타겟 삭제
};
