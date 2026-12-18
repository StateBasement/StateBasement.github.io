// ===== 앱단: 게임 진입점 (초기화, 루프, 입력, 사격) =====
import { CFG, VERSION } from './config.js';
import { WEAPONS } from './weapons.js';
import { startCamera, coverTransform, focalPx } from './camera.js';
import { createPose, detect } from './pose.js';
import { hitTest, estimateDistance } from './hitzone.js';
import { solve } from './ballistics.js';
import { Tracker } from './tracker.js';
import { Renderer } from './render.js';
import { initAudio, sfx } from './sfx.js';

const PART_KO = { head: '머리', torso: '몸통', arm: '팔', leg: '다리' };
const $ = id => document.getElementById(id);
const lerp = (a, b, t) => a + (b - a) * t;

const video = $('cam');
const renderer = new Renderer($('fx'));
const tracker = new Tracker(CFG);

const st = {
  wi: 0,          // 현재 무기 번호
  ads: false,     // 조준 모드 여부
  adsT: 0,        // 조준 전환 진행도 0~1
  firing: false,  // 화면을 누르고 있는지
  aim: null,      // 견착 시 손가락 위치(화면 좌표)
  bloom: 0,       // 연사로 누적된 퍼짐(mrad)
  lastFire: 0,
  lastT: 0,
  kills: 0,
  over: false,
  debug: false,
};
let landmarker = null, lastVideoT = -1, imgs = [];

for (const el of document.querySelectorAll('.ver')) el.textContent = 'v' + VERSION;
try { const h = parseFloat(localStorage.getItem('hfov')); if (h > 20 && h < 120) CFG.hfovDeg = h; } catch {}
try { const hp = parseInt(localStorage.getItem('maxHp')); if (CFG.hpOptions.includes(hp)) CFG.maxHp = hp; } catch {}

const weapon = () => WEAPONS[st.wi];
const zoom = () => lerp(1, weapon().zoom, st.adsT);
const fPx = () => focalPx(video.videoWidth, video.videoHeight, CFG.hfovDeg);
const view = () => coverTransform(video.videoWidth, video.videoHeight, innerWidth, innerHeight, zoom());
const spreadMrad = () => lerp(weapon().spreadHip, weapon().spreadAds, st.adsT) + st.bloom;
const aimPoint = () => (st.adsT > 0.5 ? { x: innerWidth / 2, y: innerHeight / 2 } : st.aim);

function vibrate(ms) {
  try {
    if (window.AndroidBridge) window.AndroidBridge.vibrate(ms); // APK 에서는 네이티브 진동
    else navigator.vibrate?.(ms);
  } catch {}
}

function loadImages() {
  return Promise.all(WEAPONS.map(w => new Promise(res => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = w.img;
  })));
}

// ---------- 시작 ----------
$('startBtn').addEventListener('click', async () => {
  initAudio();
  try {
    await document.documentElement.requestFullscreen?.();
    await screen.orientation?.lock?.('landscape');
  } catch {}
  $('startBtn').disabled = true;
  try {
    $('status').textContent = '카메라 여는 중…';
    await startCamera(video);
    $('status').textContent = 'AI 모델 불러오는 중… (처음엔 10초쯤 걸려요)';
    [landmarker, imgs] = await Promise.all([createPose(), loadImages()]);
    $('start').hidden = true;
    $('hud').hidden = false;
    $('adsBtn').hidden = false;
    updateWeaponUI();
    requestAnimationFrame(loop);
  } catch (e) {
    $('status').textContent = '시작 실패: ' + (e.message || e);
    $('startBtn').disabled = false;
  }
});

// ---------- 메인 루프 ----------
function loop(now) {
  const dt = Math.min(0.1, (now - (st.lastT || now)) / 1000);
  st.lastT = now;

  // 조준 전환 애니메이션 + 화면 확대
  const target = st.ads ? 1 : 0;
  const step = dt / CFG.adsTime;
  st.adsT = st.adsT < target ? Math.min(target, st.adsT + step) : Math.max(target, st.adsT - step);
  video.style.transform = `scale(${zoom()})`;

  // 연사 퍼짐 회복
  st.bloom *= Math.exp(-dt / CFG.bloomDecay);

  if (video.currentTime !== lastVideoT) {
    lastVideoT = video.currentTime;
    try {
      const persons = detect(landmarker, video, now);
      tracker.update(persons, fPx(), now);
      diag.frames++;
      diag.people = persons.length;
      diag.vis = persons.rawVis?.length ? Math.max(...persons.rawVis) : 0;
      diag.targets = tracker.visible().length;
    } catch (e) {
      diag.err = e.message || String(e); // 한 번 실패해도 루프는 계속
    }
  }

  // 누르고 있으면 연사
  if (st.firing && !st.over && now - st.lastFire >= 60000 / weapon().rpm) fire(now);

  if (now - diag.t0 > 500) showDiag(now);
  const v = view();
  renderer.draw(now, tracker.visible(), v, st.debug, {
    weapon: weapon(),
    img: imgs[st.wi],
    ads: st.adsT,
    aim: st.aim,
    firing: st.firing,
    spreadPx: (spreadMrad() / 1000) * fPx() * v.s, // 각도 퍼짐 -> 화면 픽셀
  });
  requestAnimationFrame(loop);
}

// ---------- 진단 표시 ----------
const diag = { t0: 0, frames: 0, people: 0, vis: 0, targets: 0, err: '' };
function showDiag(now) {
  const fps = Math.round((diag.frames * 1000) / (now - diag.t0 || 1));
  $('diag').textContent =
    `인식 ${diag.people}명 · 타겟 ${diag.targets} · 신뢰도 ${diag.vis.toFixed(2)} · ${fps}fps` +
    ` · 영상 ${video.videoWidth}x${video.videoHeight}` + (diag.err ? ` · 오류: ${diag.err}` : '');
  diag.t0 = now; diag.frames = 0;
}

// ---------- 입력: 화면을 누르면 사격, 누르고 있으면 연사 ----------
const fxCanvas = $('fx');
fxCanvas.addEventListener('pointerdown', e => {
  if (st.over || !landmarker) return;
  st.firing = true;
  st.aim = { x: e.clientX, y: e.clientY };
  fxCanvas.setPointerCapture?.(e.pointerId);
  const now = performance.now();
  if (now - st.lastFire >= 60000 / weapon().rpm) fire(now);
});
fxCanvas.addEventListener('pointermove', e => { if (st.firing) st.aim = { x: e.clientX, y: e.clientY }; });
for (const ev of ['pointerup', 'pointercancel']) fxCanvas.addEventListener(ev, () => { st.firing = false; });

// 정규분포 난수 (Box-Muller)
function gauss() {
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// ---------- 사격 ----------
function fire(now) {
  st.lastFire = now;
  const w = weapon(), v = view(), f = fPx();
  const aimScr = aimPoint();
  if (!aimScr) return;

  // 탄 퍼짐: 반경(spread)의 약 90% 안에 들어가는 정규분포, 각도(rad) * 초점거리 = 픽셀
  const spread = spreadMrad() / 1000;
  const sigma = spread / 2.2;
  const clamp = x => Math.max(-spread * 1.5, Math.min(spread * 1.5, x));
  const aim = v.toVideo(aimScr);
  aim.x += clamp(gauss() * sigma) * f;
  aim.y += clamp(gauss() * sigma) * f;

  // 반동 누적 (조준 시 덜 쌓임)
  st.bloom = Math.min(CFG.bloomMax, st.bloom + w.recoil * lerp(1, 0.45, st.adsT));

  // 탄이 날아가는 동안 떨어지므로, 각 타겟 거리별로 실제 착탄점을 계산
  const bal = { v0: w.v0, k: w.k, g: CFG.g, minRatio: CFG.minRatio };
  let best = null;
  for (const t of tracker.visible()) {
    if (t.dead || !t.zones) continue;
    const d = t.dist ?? 3;
    const sol = solve(d, bal);
    const impact = { x: aim.x, y: aim.y + (sol.drop * f) / d }; // 낙차(m) -> 픽셀
    const part = hitTest(t.zones, impact);
    if (part && (!best || d < best.d)) best = { t, part, d, sol, impact }; // 가까운 사람이 가림
  }

  sfx.shot();
  vibrate(12);
  const muzzle = renderer.muzzle(w, st.adsT, now);

  if (!best) {
    renderer.addShot(now, muzzle, v.toScreen(aim), null);
    $('log').textContent = `${w.name} · 빗나감`;
    return;
  }

  const { t, part, d, sol, impact } = best;
  const dmg = Math.max(1, Math.round(CFG.damage[part] * w.dmg * sol.ratio));
  t.hp -= dmg;
  renderer.addShot(now, muzzle, v.toScreen(impact), { dmg, part });
  part === 'head' ? sfx.head() : sfx.hit();
  $('log').textContent =
    `${w.name} · ${PART_KO[part]} -${dmg} · ${d.toFixed(1)}m · 위력 ${Math.round(sol.ratio * 100)}%`;

  if (t.hp <= 0 && !t.dead) {
    t.dead = true; st.kills++;
    $('kills').textContent = st.kills;
    sfx.kill();
    vibrate(120);
    if (tracker.visible().every(x => x.dead)) victory();
  }
}

function victory() {
  st.over = true;
  st.firing = false;
  $('victory').hidden = false;
}

$('againBtn').addEventListener('click', () => {
  tracker.reset(); st.kills = 0; st.over = false;
  $('kills').textContent = '0';
  $('victory').hidden = true;
});

// ---------- 견착 / 조준 전환 ----------
$('adsBtn').addEventListener('click', () => {
  st.ads = !st.ads;
  $('adsBtn').classList.toggle('on', st.ads);
  $('adsBtn').textContent = st.ads ? '견착' : '조준';
  $('mode').textContent = st.ads ? '조준 사격' : '견착 사격';
});

// ---------- 무기 선택 ----------
function updateWeaponUI() {
  const w = weapon();
  $('wpnImg').src = w.img;
  $('wpnName').textContent = w.name;
}

$('picker').innerHTML = WEAPONS.map((w, i) =>
  `<button class="pick" data-i="${i}"><img src="${w.img}" alt=""><b>${w.name}</b><small>${w.cal} · ${w.rpm}rpm</small></button>`
).join('');

$('wpnBtn').addEventListener('click', () => { $('picker').hidden = !$('picker').hidden; });
$('picker').addEventListener('click', e => {
  const b = e.target.closest('.pick');
  if (!b) return;
  st.wi = +b.dataset.i;
  st.bloom = 0;
  updateWeaponUI();
  $('picker').hidden = true;
});

// ---------- 설정 ----------
$('setBtn').addEventListener('click', () => { $('settings').hidden = !$('settings').hidden; });
$('debug').addEventListener('change', e => { st.debug = e.target.checked; });

// 체력 선택: 바꾸면 새 라운드부터 적용
$('hpSel').innerHTML = CFG.hpOptions.map(v => `<option value="${v}">${v}</option>`).join('');
$('hpSel').value = String(CFG.maxHp);
$('hpSel').addEventListener('change', e => {
  CFG.maxHp = parseInt(e.target.value);
  try { localStorage.setItem('maxHp', String(CFG.maxHp)); } catch {}
  $('againBtn').click();
});

// 거리 보정: 화면에서 가장 크게 보이는 사람이 실제 X m 떨어져 있을 때 누름
$('calBtn').addEventListener('click', () => {
  const real = parseFloat($('calDist').value);
  const t = tracker.visible().filter(x => x.zones)
    .sort((a, b) => b.zones.shoulderPx - a.zones.shoulderPx)[0];
  if (!t || !(real > 0)) { $('calMsg').textContent = '사람이 화면에 보이고, 거리를 입력해야 해요.'; return; }
  const est = estimateDistance(t.zones, fPx(), CFG.body);
  if (!est) { $('calMsg').textContent = '어깨가 잘 보이게 서 주세요.'; return; }
  const fNew = (fPx() * real) / est;
  const longSide = Math.max(video.videoWidth, video.videoHeight);
  CFG.hfovDeg = (2 * Math.atan(longSide / 2 / fNew) * 180) / Math.PI;
  t.dist = real;
  try { localStorage.setItem('hfov', CFG.hfovDeg.toFixed(2)); } catch {}
  $('calMsg').textContent = `보정 완료: 화각 ${CFG.hfovDeg.toFixed(1)}°`;
});

$('resetBtn').addEventListener('click', () => $('againBtn').click());
