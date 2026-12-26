// Puts the camera watch's files into public/proctor: the WebAssembly runtime from the installed
// @mediapipe/tasks-vision package and the two models from Google's public model store.
// Run once after `npm install` and before `vite build`:  npm run proctor:assets
import { copyFileSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const wasm = join(root, 'public/proctor/wasm'), models = join(root, 'public/proctor/models');
mkdirSync(wasm, { recursive: true });
mkdirSync(models, { recursive: true });
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  copyFileSync(join(root, 'node_modules/@mediapipe/tasks-vision/wasm', f), join(wasm, f));
}
const wanted = {
  'efficientdet_lite0.tflite': 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite',
  'blaze_face_short_range.tflite': 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
};
for (const [name, url] of Object.entries(wanted)) {
  const to = join(models, name);
  if (existsSync(to) && statSync(to).size > 100_000) continue;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`could not fetch ${name}: ${res.status}`);
  writeFileSync(to, Buffer.from(await res.arrayBuffer()));
}
console.log('camera watch files are in public/proctor');
