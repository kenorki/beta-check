# Interview guide

## Feature: in-browser climbing video analysis

**What it does.** The user picks a video. The app steps through it at 10 frames per second, runs a pose model on each frame, and turns the 33 body landmarks into four kinds of feedback: foot slips, hand readjusts, hip drift and pauses.

**Why in the browser, not on a server.**
- Privacy: the video never uploads.
- Cost: no GPU server, no upload bandwidth, no storage. Static hosting is enough.
- Works on a phone at the gym. Like running the agent on the edge node instead of shipping logs to a central box.

**Why seek frame by frame instead of playing the video.** Playback drops frames when the device is busy (like UDP: late packets are lost). Seeking waits for each frame (like TCP), so a slow phone gets the same samples as a fast laptop, only slower.

**Why divide every distance by torso length.** Pixel distances depend on how far the camera is from the wall. Torso length is a built-in ruler, like normalizing gain before comparing two signals. Median torso across the clip, so a few bad frames do not move it.

**How each detector works.**
- A limb is "placed" when its speed is under 0.6 torso lengths per second. Between two placed states is a move.
- Foot slip: the move goes down at least 0.15 torso in at most 0.4 s. A foot moving up or sideways is a normal step.
- Hand readjust: a hand move between 0.05 and 0.25 torso. Smaller is tracking noise, bigger is a real reach.
- Hip drift: sideways distance from hip midpoint to feet midpoint, over 0.5 torso. In climbing terms, your weight hangs off your base like a bad anchor angle.
- Pause: all four limbs placed for 2 s or more.
- Bent arm: while a hand is placed, the elbow angle (shoulder, elbow, wrist) is under 150°. The app reports the bent share of hold time per arm, plus an event for 3 s or more of continuous bending. Straight arms hang on the skeleton; bent arms burn forearms.

**Why `analyze.js` is pure.** No DOM, no MediaPipe. Tests feed it synthetic skeletons and check events. Same idea as testing a config generator without deploying it.

**Why MediaPipe loads lazily.** `import('./pose.js')` runs only on Analyze, so the first page load stays small (the pose chunk and the wasm come later).

**GPU then CPU.** The landmarker tries the GPU delegate and falls back to CPU, like a failover backend.

**Monotonic timestamps.** MediaPipe VIDEO mode rejects timestamps that go backward. A module-level clock only counts up, even across several videos.

## Feature: offline PWA

**What it does.** The app can be installed from the browser and works with no signal at the gym.

**How.** `vite-plugin-pwa` generates a manifest and a Workbox service worker. The worker precaches every built file, including the ~14 MB wasm and the ~6 MB model, on the first visit. It works like a local package mirror: after the first sync, nothing needs the internet.

**Why self-host the wasm and model.** A CDN would be a second origin to cache and a runtime dependency. The wasm is copied from `node_modules` before every dev and build run, so its version always matches the JS package. The model is not on npm, so it is committed.

**Updates.** `registerType: 'autoUpdate'`: a new version downloads in the background and takes over on the next open, with no prompt. Fine for a small app with no saved state to lose.

**Likely questions.**
- *Why raise `maximumFileSizeToCacheInBytes`?* Workbox skips files over 2 MB by default, which would leave the wasm and model uncached.
- *Why is `base` `/beta-check/` only for build and preview?* GitHub Pages serves a project site under the repo name. Dev stays at `/`.

## Feature: CI and deploy

One workflow runs on every push to `main`: `npm ci`, lint, test, build, then deploy to Pages. If lint or tests fail, nothing deploys, the same way a failing healthcheck stops a rollout. `concurrency` keeps one deploy at a time.

## Feature: labelled clip fixtures

In dev, **Export landmarks** saves a clip's pose data as JSON. The filename's first word is the expected result (`slip-`, `clean-`...). `test/fixtures.test.js` runs the analysis on each file. Videos never go in git, only numbers. These are regression tests for the thresholds: tune a value, and the tests show which real clips broke.

## Likely questions

- *How accurate is it?* Thresholds are first guesses and need tuning on real footage. The tests prove the logic, not the thresholds.
- *What breaks it?* A moving camera, a partly hidden body, two people in frame, very dark gyms.
- *Why no backend?* Nothing needs saving yet. A backend comes when users want history or comparisons.
- *Why a 2-minute cap?* An attempt rarely runs past a minute. Longer clips usually mean the filming never stopped, and they cost minutes of phone scanning.
- *Why 10 fps?* A slip takes about 0.2 to 0.4 s, so 10 fps catches it with 2 to 4 samples, and a 1-minute clip is 600 model runs.
