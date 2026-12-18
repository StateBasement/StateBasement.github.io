// ===== 드라이버단: MediaPipe 포즈 인식 래퍼 =====
import {
  FilesetResolver,
  PoseLandmarker,
} from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/vision_bundle.mjs';

const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm';
const MODEL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

export async function createPose() {
  const fs = await FilesetResolver.forVisionTasks(WASM);
  const opts = delegate => ({
    baseOptions: { modelAssetPath: MODEL, delegate },
    runningMode: 'VIDEO',
    numPoses: 3,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  try {
    return await PoseLandmarker.createFromOptions(fs, opts('GPU'));
  } catch (e) {
    console.warn('GPU 실패, CPU로 전환', e);
    return await PoseLandmarker.createFromOptions(fs, opts('CPU'));
  }
}

// 결과를 영상 픽셀 좌표 배열로 변환: persons[i][j] = {x, y, v}
export function detect(lm, video, ts) {
  const res = lm.detectForVideo(video, ts);
  const vw = video.videoWidth, vh = video.videoHeight;
  return (res.landmarks || []).map(pts =>
    pts.map(p => ({ x: p.x * vw, y: p.y * vh, v: p.visibility ?? 1 }))
  );
}
