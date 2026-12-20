# Labelled clips

Pose data from real attempts, used to tune the thresholds in `src/analyze.js`.
Videos never go in git, only these JSON files.

## Add one

1. `npm run dev`, pick a video, Analyze.
2. Click **Export landmarks** (shown in dev only).
3. Rename the file so its first word is what must be detected, then save it here:

| Prefix | Test passes when |
| --- | --- |
| `slip-` | at least one foot slip |
| `readjust-` | at least one hand readjust |
| `drift-` | at least one hip drift |
| `pause-` | at least one pause |
| `bentarm-` | at least one bent-arm hold |
| `clean-` | no slips and no readjusts |

Example: `slip-left-foot-0m04s.json`.
