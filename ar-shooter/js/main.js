// ===== 앱단: 게임 진입점 (초기화, 루프, 입력) =====
import { CFG } from './config.js';
import { startCamera, coverTransform, focalPx } from './camera.js';
import { createPose, detect } from './pose.js';
import { hitTest, estimateDistance } from './hitzone.js';
import { solve } from './ballistics.js';
import { Tracker } from './tracker.js';
import { Renderer } from './render.js';
import { initAudio, sfx } from './sfx.js';

const PART_KO = { head: '머리', torso: '몸통', arm: '팔', leg: '다리' };

const $ = id => document.getElementById(id);
const video = $('cam');
const renderer = new Renderer($('fx'));
const tracker = new Tracker(CFG);

let landmarker = null, lastVideoT = -1, lastFire = 0, kills = 0, debug = false, over = false;

try { const h = parseFloat(localStorage.getItem('hfov')); if (h > 20 && h < 120) CFG.hfovDeg = h; } catch {}

const fPx = () => focalPx(video.videoWidth, video.videoHeight, CFG.hfovDeg);
const view = () => coverTransform(video.videoWidth, video.videoHeight, innerWidth, innerHeight);

// ---------- 시작 ----------
$('startBtn').addEventListener('click', async () => {
  initAudio();
  document.documentElement.requestFullscreen?.().catch(() => {});
  $('startBtn').disabled = true;
  try {
    $('status').textContent = '카메라 여는 중…';
    await startCamera(video);
    $('status').textContent = 'AI 모델 불러오는 중… (처음엔 10초쯤 걸려요)';
    landmarker = await createPose();
    $('start').hidden = true;
    $('hud').hidden = false;
    requestAnimationFrame(loop);
  } catch (e) {
    $('status').textContent = '시작 실패: ' + (e.message || e);
    $('startBtn').disabled = false;
  }
});

// ---------- 메인 루프 ----------
function loop(now) {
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
  if (now - diag.t0 > 500) showDiag(now);
  renderer.draw(now, tracker.visible(), view(), debug);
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

// ---------- 사격 ----------
$('fx').addEventListener('pointerdown', e => {
  if (over || !landmarker) return;
  const now = performance.now();
  if (now - lastFire < CFG.fireIntervalMs) return;
  lastFire = now;
  fire({ x: e.clientX, y: e.clientY }, now);
});

function fire(screenPt, now) {
  const v = view(), f = fPx();
  const aim = v.toVideo(screenPt);

  // 탄이 날아가는 동안 떨어지므로, 각 타겟 거리별로 실제 착탄점을 계산
  let best = null;
  for (const t of tracker.visible()) {
    if (t.dead || !t.zones) continue;
    const d = t.dist ?? 3;
    const sol = solve(d, CFG.ballistics);
    const impact = { x: aim.x, y: aim.y + (sol.drop * f) / d }; // 낙차(m) -> 픽셀
    const part = hitTest(t.zones, impact);
    if (part && (!best || d < best.d)) best = { t, part, d, sol, impact }; // 가까운 사람이 가림
  }

  sfx.shot();
  navigator.vibrate?.(15);
  const muzzle = renderer.muzzle(now);

  if (!best) {
    const sol = solve(5, CFG.ballistics);
    const miss = { x: aim.x, y: aim.y + (sol.drop * f) / 5 };
    renderer.addShot(now, muzzle, v.toScreen(miss), null);
    $('log').textContent = '빗나감';
    return;
  }

  const { t, part, d, sol, impact } = best;
  const dmg = Math.max(1, Math.round(CFG.damage[part] * sol.ratio));
  t.hp -= dmg;
  renderer.addShot(now, muzzle, v.toScreen(impact), { dmg, part });
  part === 'head' ? sfx.head() : sfx.hit();
  $('log').textContent =
    `${PART_KO[part]} -${dmg}  |  ${d.toFixed(1)}m  위력 ${Math.round(sol.ratio * 100)}%  낙차 ${(sol.drop * 100).toFixed(0)}cm`;

  if (t.hp <= 0 && !t.dead) {
    t.dead = true; kills++;
    $('kills').textContent = kills;
    sfx.kill();
    navigator.vibrate?.([40, 40, 80]);
    if (tracker.visible().every(x => x.dead)) victory();
  }
}

function victory() {
  over = true;
  $('victory').hidden = false;
}

$('againBtn').addEventListener('click', () => {
  tracker.reset(); kills = 0; over = false;
  $('kills').textContent = '0';
  $('victory').hidden = true;
});

// ---------- 설정 ----------
$('setBtn').addEventListener('click', () => { $('settings').hidden = !$('settings').hidden; });
$('debug').addEventListener('change', e => { debug = e.target.checked; });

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
