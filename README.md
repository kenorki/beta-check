# Beta Check

Bouldering video analysis in the browser. Film an attempt, and the app tracks your pose to show what actually happened on the wall:

- **Foot slips**: a placed foot that drops fast.
- **Hand readjusts** (micro-beta): small shuffles on a hold before committing.
- **Hip drift**: hips sliding sideways off the base of your feet.
- **Pauses**: all four limbs still for 2 s or more (rest or hesitation).
- **Bent arms**: share of hold time each elbow was under 150°, plus an event for any bent hold of 3 s or more.

Live: https://kenorki.github.io/beta-check/ (deployed by GitHub Actions on every push to `main` that passes lint and tests). On a phone, use **Add to Home Screen** to install it. After the first load it works offline.

Each finding is listed with a timestamp. Tap it to jump the video there. The overlay draws the skeleton, a 3-second hip trail, and a red dot on the limb that slipped or readjusted.

The video never leaves the device. Pose tracking (MediaPipe Pose Landmarker, lite model) runs in the browser on the phone or laptop. The model and wasm are served by the app itself and precached by a service worker.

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

`src/analyze.test.js` feeds synthetic poses into the analysis and checks each detector. `test/fixtures.test.js` runs the analysis on pose data exported from real attempts. See [test/fixtures/README.md](test/fixtures/README.md) for how to add one.

## Filming tips

- Camera still (tripod or propped on a bag), whole body in frame, facing the wall.
- 10 to 60 s clips, 2 minutes at most. The app samples 10 frames per second.

## Layout

| File | Job |
| --- | --- |
| `src/pose.js` | Loads MediaPipe once, seeks through the video, returns landmarks in pixels |
| `src/analyze.js` | Pure functions: landmarks in, events and summary out |
| `src/overlay.js` | Draws skeleton, hip trail and event markers on a canvas |
| `src/App.jsx` | MUI page: pick video, analyze, list findings, dev-only landmark export |
| `scripts/copy-wasm.js` | Copies MediaPipe wasm into `public/` before dev and build |
| `public/models/` | Pose model, committed so the app works offline |
| `.github/workflows/deploy.yml` | Lint, test, build, deploy to Pages |

## Known shortcuts

- Thresholds in `analyze.js` `DEFAULTS` are first guesses. Tune them against real filmed attempts.
- Torso length is measured once per clip, so a moving or zooming camera skews results.
- Front-on video cannot see how close the hips are to the wall, only sideways drift.

## Next

- Film labelled attempts and tune `DEFAULTS` until the fixtures pass.
- Compare two attempts of the same problem side by side.
- Optional backend (Express + Postgres) to save sessions per project.
