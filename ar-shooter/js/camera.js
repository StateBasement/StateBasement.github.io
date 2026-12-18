// ===== 드라이버단: 카메라 =====

export async function startCamera(video) {
  if (!window.isSecureContext) {
    throw new Error('카메라는 https 주소에서만 열 수 있어요.');
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: { ideal: 'environment' }, // 후면 카메라
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
  });
  video.srcObject = stream;
  await video.play();
  // 첫 프레임 크기가 잡힐 때까지 대기
  while (!video.videoWidth) await new Promise(r => setTimeout(r, 30));
  return stream;
}

// CSS object-fit: cover + 화면 중심 기준 확대(zoom) 와 똑같은 좌표 변환 (영상 픽셀 <-> 화면 픽셀)
export function coverTransform(vw, vh, sw, sh, zoom = 1) {
  const s = Math.max(sw / vw, sh / vh) * zoom;
  const ox = (sw - vw * s) / 2;
  const oy = (sh - vh * s) / 2;
  return {
    s,
    toScreen: p => ({ x: p.x * s + ox, y: p.y * s + oy }),
    toVideo: p => ({ x: (p.x - ox) / s, y: (p.y - oy) / s }),
  };
}

// 화각 -> 초점거리(영상 픽셀 단위)
export function focalPx(vw, vh, hfovDeg) {
  const half = (hfovDeg * Math.PI) / 360;
  return Math.max(vw, vh) / 2 / Math.tan(half);
}
