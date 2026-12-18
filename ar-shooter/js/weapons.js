// ===== 무기 데이터 =====
// 이미지: 총구가 오른쪽을 보도록 정리된 측면 사진 (화면에서는 좌우 반전해서 그림)
//   w, h   : 이미지 크기(px)
//   mx, my : 이미지 안의 총구 위치(px) — 섬광/탄 궤적 시작점
// len      : 견착 시 화면 폭 대비 총 길이
// rpm      : 분당 발사 속도 (누르고 있으면 연사)
// dmg      : 기본 데미지 배율
// v0, k    : 총구 속도(m/s), 항력 계수(1/m) — k 는 실내 거리에서 차이가 보이도록 게임용으로 키운 값
// spreadHip / spreadAds : 탄 퍼짐 반경(mrad, 1 mrad = 10m 에서 1cm)
// recoil   : 한 발마다 누적되는 퍼짐(mrad), 조준 시 절반 이하로 줄어듦
// zoom     : 조준 시 화면 확대 배율

export const WEAPONS = [
  { id: 'hk416', name: 'HK416', cal: '5.56mm', img: 'img/guns/hk416.webp', w: 692, h: 241, mx: 687, my: 90.5,
    len: 0.58, rpm: 750, dmg: 1.0, v0: 880, k: 0.008, spreadHip: 45, spreadAds: 4, recoil: 5, zoom: 1.6 },
  { id: 'k2', name: 'K2', cal: '5.56mm', img: 'img/guns/k2.webp', w: 915, h: 252, mx: 911, my: 68,
    len: 0.64, rpm: 700, dmg: 1.0, v0: 920, k: 0.008, spreadHip: 45, spreadAds: 5, recoil: 6, zoom: 1.5 },
  { id: 'scar-l', name: 'SCAR-L', cal: '5.56mm', img: 'img/guns/scar-l.webp', w: 963, h: 327, mx: 958, my: 112.5,
    len: 0.62, rpm: 625, dmg: 1.05, v0: 870, k: 0.008, spreadHip: 45, spreadAds: 4, recoil: 6, zoom: 1.6 },
  { id: 'ak47', name: 'AK-47', cal: '7.62mm', img: 'img/guns/ak47.webp', w: 889, h: 266, mx: 884, my: 53,
    len: 0.62, rpm: 600, dmg: 1.25, v0: 715, k: 0.010, spreadHip: 55, spreadAds: 8, recoil: 9, zoom: 1.5 },
  { id: 'ump45', name: 'UMP45', cal: '.45 ACP', img: 'img/guns/ump45.webp', w: 232, h: 112, mx: 227, my: 29.5,
    len: 0.46, rpm: 650, dmg: 0.95, v0: 290, k: 0.018, spreadHip: 32, spreadAds: 7, recoil: 4, zoom: 1.4 },
  { id: 'uzi-pro', name: 'UZI PRO', cal: '9mm', img: 'img/guns/uzi-pro.webp', w: 892, h: 703, mx: 887, my: 174.5,
    len: 0.27, rpm: 950, dmg: 0.75, v0: 380, k: 0.022, spreadHip: 38, spreadAds: 12, recoil: 6, zoom: 1.3 },
  { id: 'tommy', name: 'TOMMY GUN', cal: '.45 ACP', img: 'img/guns/tommy.webp', w: 607, h: 224, mx: 599, my: 73,
    len: 0.56, rpm: 700, dmg: 0.95, v0: 285, k: 0.020, spreadHip: 40, spreadAds: 10, recoil: 7, zoom: 1.4 },
];
