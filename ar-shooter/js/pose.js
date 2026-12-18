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
  const persons = (res.landmarks || []).map(pts => {
    // 기기/버전에 따라 visibility 가 전부 0으로 오는 경우가 있음
    // -> 그럴 땐 '화면 안에 있으면 보임' 으로 대체
    const maxVis = Math.max(...pts.map(p => p.visibility || 0));
    const noVis = maxVis < 0.05;
    return pts.map(p => ({
      x: p.x * vw,
      y: p.y * vh,
      v: noVis ? (p.x > -0.02 && p.x < 1.02 && p.y > -0.02 && p.y < 1.02 ? 1 : 0) : p.visibility,
    }));
  });
  // 진단용: 원본 신뢰도 최대값
  persons.rawVis = (res.landmarks || []).map(pts => Math.max(...pts.map(p => p.visibility || 0)));
  return persons;
}
