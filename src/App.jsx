import { useEffect, useRef, useState } from 'react';
import {
  Alert, AppBar, Box, Button, Chip, Container, LinearProgress, List, ListItemButton,
  ListItemText, Stack, Toolbar, Typography,
} from '@mui/material';
import { analyze } from './analyze.js';
import { drawOverlay } from './overlay.js';

const FPS = 10; // samples per second; 10 catches a foot slip and keeps phone scans quick

const LIMB_NAMES = { lWrist: 'Left hand', rWrist: 'Right hand', lFoot: 'Left foot', rFoot: 'Right foot' };

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = (seconds % 60).toFixed(1).padStart(4, '0');
  return `${m}:${s}`;
}

function explain(e) {
  const size = e.size.toFixed(2);
  if (e.type === 'slip') return [`${LIMB_NAMES[e.limb]} slipped`, `Dropped ${size} torso lengths. Check foot placement and weighting.`];
  if (e.type === 'readjust') return [`${LIMB_NAMES[e.limb]} readjusted`, `Shuffled ${size} torso lengths on the hold. Possible micro-beta to fix.`];
  if (e.type === 'bentarm') return [`${LIMB_NAMES[e.limb].replace('hand', 'arm')} bent ${e.size.toFixed(1)}s`, 'Held a hold with a bent elbow. Try hanging straight-armed to save forearms.'];
  if (e.type === 'drift') return [`Hips drifted ${e.side}`, `Up to ${size} torso lengths off your feet. Weight is off your base.`];
  return ['Paused', `Still for ${size}s. Rest, or hesitation before a move?`];
}

export default function App() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [videoUrl, setVideoUrl] = useState(null);
  const [videoName, setVideoName] = useState('');
  const [status, setStatus] = useState('idle'); // idle | scanning | done | error
  const [progress, setProgress] = useState(0);
  const [frames, setFrames] = useState([]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => () => videoUrl && URL.revokeObjectURL(videoUrl), [videoUrl]);

  // Redraw the overlay every animation frame so it follows play, pause and scrubbing.
  useEffect(() => {
    if (!result?.events) return undefined;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    let id;
    const loop = () => {
      drawOverlay(ctx, frames, result.events, FPS, video.currentTime);
      id = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(id);
  }, [frames, result]);

  function pickVideo(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setVideoUrl(URL.createObjectURL(file));
    setVideoName(file.name.replace(/\.[^.]+$/, ''));
    setStatus('idle');
    setFrames([]);
    setResult(null);
    setError(null);
  }

  async function runAnalysis() {
    const video = videoRef.current;
    setStatus('scanning');
    setProgress(0);
    setError(null);
    try {
      // Load MediaPipe only when needed: it is the heaviest part of the app.
      const { scanVideo } = await import('./pose.js');
      const scanned = await scanVideo(video, { fps: FPS, onProgress: setProgress });
      const analysis = analyze(scanned);
      if (analysis.error) throw new Error(analysis.error);
      setFrames(scanned);
      setResult(analysis);
      setStatus('done');
    } catch (err) {
      setStatus('error');
      setError(err.message || 'Analysis failed.');
    }
  }

  function jumpTo(t) {
    videoRef.current.currentTime = Math.max(0, t - 1);
  }

  // Dev-only: save pose data as a labelled test fixture (see test/fixtures/README.md).
  function exportLandmarks() {
    const round = (n, d) => Math.round(n * 10 ** d) / 10 ** d;
    const data = frames.map(({ t, lm }) => ({
      t: round(t, 2),
      lm: lm && lm.map((p) => ({ x: round(p.x, 1), y: round(p.y, 1), visibility: round(p.visibility, 2) })),
    }));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    link.download = `${videoName}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  const summary = result?.summary;

  return (
    <>
      <AppBar position="sticky" color="default" elevation={0}>
        <Toolbar>
          <Typography variant="h6" component="h1">Beta Check</Typography>
        </Toolbar>
      </AppBar>

      <Container maxWidth="md" sx={{ py: 2, pb: 'calc(16px + env(safe-area-inset-bottom))' }}>
        <Stack spacing={2}>
          <Typography color="text.secondary">
            Film one attempt with the whole body in frame and the camera still. Video stays on this device.
          </Typography>

          <Stack direction="row" spacing={1}>
            <Button variant={videoUrl ? 'outlined' : 'contained'} component="label" size="large" disabled={status === 'scanning'}>
              {videoUrl ? 'Change video' : 'Choose video'}
              <input hidden type="file" accept="video/*" onChange={pickVideo} />
            </Button>
            {videoUrl && status !== 'done' && (
              <Button variant="contained" size="large" onClick={runAnalysis} disabled={status === 'scanning'}>
                Analyze
              </Button>
            )}
            {import.meta.env.DEV && status === 'done' && (
              <Button size="large" onClick={exportLandmarks}>Export landmarks</Button>
            )}
          </Stack>

          {status === 'scanning' && (
            <Box>
              <LinearProgress variant={progress ? 'determinate' : 'indeterminate'} value={progress * 100} />
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {progress ? `Tracking pose… ${Math.round(progress * 100)}%` : 'Loading pose model…'}
              </Typography>
            </Box>
          )}

          {error && <Alert severity="error">{error}</Alert>}

          {videoUrl && (
            <Box sx={{ position: 'relative', width: 'fit-content', maxWidth: '100%', alignSelf: 'center' }}>
              <video
                ref={videoRef}
                src={videoUrl}
                controls={status !== 'scanning'}
                playsInline
                muted
                preload="auto"
                style={{ display: 'block', maxWidth: '100%', maxHeight: '70vh' }}
              />
              <canvas
                ref={canvasRef}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
              />
            </Box>
          )}

          {summary && (
            <>
              <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                <Chip label={`Foot slips: ${summary.slips}`} color={summary.slips ? 'error' : 'default'} />
                <Chip label={`Hand readjusts: ${summary.readjusts}`} color={summary.readjusts ? 'warning' : 'default'} />
                <Chip label={`Pauses: ${summary.pauses}`} />
                <Chip
                  label={`Bent arms: L ${Math.round(summary.bentShare.lWrist * 100)}% · R ${Math.round(summary.bentShare.rWrist * 100)}%`}
                  color={summary.bentArms ? 'warning' : 'default'}
                />
                <Chip label={`Max hip drift: ${summary.maxDrift.toFixed(2)}`} />
                <Chip label={`Time drifting: ${Math.round(summary.driftShare * 100)}%`} />
              </Stack>

              {result.events.length === 0 ? (
                <Alert severity="success">Clean attempt: nothing flagged.</Alert>
              ) : (
                <List dense disablePadding>
                  {result.events.map((e) => {
                    const [title, detail] = explain(e);
                    return (
                      <ListItemButton key={`${e.type}-${e.limb ?? ''}-${e.t}`} onClick={() => jumpTo(e.t)}>
                        <ListItemText primary={`${formatTime(e.t)}  ${title}`} secondary={detail} />
                      </ListItemButton>
                    );
                  })}
                </List>
              )}
            </>
          )}
        </Stack>
      </Container>
    </>
  );
}
