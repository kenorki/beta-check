import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';

// shortcut: wasm and model load from public CDNs, vendor them into /public for offline (PWA) use.
// Keep the wasm version equal to the installed @mediapipe/tasks-vision version.
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

const MAX_SECONDS = 120; // a boulder attempt rarely runs past a minute; keeps phone scans short

let landmarkerPromise = null;

async function createLandmarker() {
  const files = await FilesetResolver.forVisionTasks(WASM_URL);
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
  });
  try {
    return await PoseLandmarker.createFromOptions(files, options('GPU'));
  } catch {
    // Some phones have no usable WebGL; the CPU path is slower but works.
    return PoseLandmarker.createFromOptions(files, options('CPU'));
  }
}

// One landmarker per page, created on first use (like a lazy singleton service).
function getLandmarker() {
  landmarkerPromise ??= createLandmarker().catch((err) => {
    landmarkerPromise = null; // let the user retry after a network blip
    throw err;
  });
  return landmarkerPromise;
}

// VIDEO mode needs timestamps that only go up, across every video scanned on this page.
let clockMs = 0;

function seek(video, t) {
  return new Promise((resolve) => {
    video.addEventListener('seeked', resolve, { once: true });
    video.currentTime = t;
  });
}

// Step through the video by seeking (not playing), so every sample is used
// even on a slow phone. Returns [{ t, lm }] with landmarks in video pixels.
export async function scanVideo(video, { fps, onProgress }) {
  // WebM files from a browser recorder report Infinity until the end is seeked once.
  if (!Number.isFinite(video.duration)) await seek(video, 1e9);
  if (!Number.isFinite(video.duration)) throw new Error('Cannot read this video length. Try an MP4 or MOV file.');
  if (video.duration > MAX_SECONDS) throw new Error('Trim to under 2 min in your gallery app.');
  const landmarker = await getLandmarker();
  const step = 1 / fps;
  const frames = [];
  for (let t = 0; t < video.duration; t += step) {
    await seek(video, t);
    clockMs += step * 1000;
    const result = landmarker.detectForVideo(video, clockMs);
    const lm = result.landmarks[0]?.map((p) => ({
      x: p.x * video.videoWidth,
      y: p.y * video.videoHeight,
      visibility: p.visibility,
    }));
    frames.push({ t, lm: lm ?? null });
    onProgress(t / video.duration);
  }
  await seek(video, 0);
  return frames;
}
