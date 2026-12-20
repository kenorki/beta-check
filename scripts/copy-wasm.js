// Copy the MediaPipe wasm from node_modules into public/, so the app serves it
// itself (works offline, version always matches the installed package).
import { cpSync, mkdirSync } from 'node:fs';

const from = 'node_modules/@mediapipe/tasks-vision/wasm';
const to = 'public/mediapipe';
mkdirSync(to, { recursive: true });
for (const file of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  cpSync(`${from}/${file}`, `${to}/${file}`);
}
