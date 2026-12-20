# Beta Check

Bouldering video analysis in the browser. Film an attempt, and the app tracks your pose to show what actually happened on the wall:

- **Foot slips**: a placed foot that drops fast.
- **Hand readjusts** (micro-beta): small shuffles on a hold before committing.
- **Hip drift**: hips sliding sideways off the base of your feet.
- **Pauses**: all four limbs still for 2 s or more (rest or hesitation).

Each finding is listed with a timestamp. Tap it to jump the video there. The overlay draws the skeleton, a 3-second hip trail, and a red dot on the limb that slipped or readjusted.

The video never leaves the device. Pose tracking (MediaPipe Pose Landmarker, lite model) runs in the browser on the phone or laptop.

## Run

```
npm install
npm run dev
```

Open http://localhost:5173. To try it on a phone on the same Wi-Fi, open the `Network:` URL Vite prints. Picking a video from a phone needs no HTTPS, but a future "record in app" feature will.

## Test and lint

```
npm test
npm run lint
```

`src/analyze.test.js` feeds synthetic poses into the analysis and checks each detector.

## Filming tips

- Camera still (tripod or propped on a bag), whole body in frame, facing the wall.
- 10 to 60 s clips. The app samples 10 frames per second.

## Layout

| File | Job |
| --- | --- |
| `src/pose.js` | Loads MediaPipe once, seeks through the video, returns landmarks in pixels |
| `src/analyze.js` | Pure functions: landmarks in, events and summary out |
| `src/overlay.js` | Draws skeleton, hip trail and event markers on a canvas |
| `src/App.jsx` | MUI page: pick video, analyze, list findings |

## Known shortcuts

- Thresholds in `analyze.js` `DEFAULTS` are first guesses. Tune them against real filmed attempts.
- MediaPipe wasm and model load from jsDelivr and Google storage. Vendor them into `public/` for offline use.
- Torso length is measured once per clip, so a moving or zooming camera skews results.
- Front-on video cannot see how close the hips are to the wall, only sideways drift.

## Next

- Installable PWA (manifest + service worker + vendored model) for use at the gym offline.
- Compare two attempts of the same problem side by side.
- Optional backend (Express + Postgres) to save sessions per project.
