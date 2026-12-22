# Development guide

## Current structure

For local OAuth and API setup, see [Hevy sign-in](hevy-login.md). The static interface uses browser-native HTML, CSS and JavaScript. It runs directly from disk. For reliable persistence across sessions, use a stable web origin. Browser policies for local files vary.

| File | Responsibility |
|---|---|
| public/index.html | Page structure, theme switch, map controls and details dialog |
| public/style.css | Full-screen grid, node states and dialog styling |
| public/skills.js | Ordered route data and status rules |
| public/history.js | Popup history and comparisons from the signed-in session |
| public/app.js | Shared map, SVG connectors, pointer gestures, selection and local persistence |
| public/routine.js and public/routine.css | Recommended Routine suggestions, overrides and layout |
| public/auth.js and public/motion.js | Sign-in controls and view transitions |
| server.cjs | Local HTTP server, static file allowlist, OAuth and API routes |
| history.cjs and exercise-images.cjs | Exercise matches, workout summaries and thumbnails |
| custom-exercise.cjs and custom-links.cjs | Custom exercises and per-account links |
| tests/skills.test.cjs | Domain and catalogue checks using Node's built-in test runner |

Load skills.js and history.js before app.js. No third-party scripts or build tools are required. Only public/ contains deployable static files. Keep credentials and server modules outside it.

## Data contract

Each pathway starts with nine entries with name, estimated difficulty (1–4) and description. Additional entries append a fourth field with the parent index. Keep the original indices stable for saved progress. SVG curves follow the parent indices. The layout table in app.js defines six radial paths using explicit anchor points. Each edge uses a quadratic curve. The image slots display verified Hevy thumbnails while connected. The server uses exercise-images.cjs to filter the catalogue by audited template ID. This map is for images only. Update tests and layout together when extending the graph.

The browser stores achieved indices under `skilltree:local:v1:<branch>`. Old demo records are ignored. If storage is blocked, changes last for the session. No server receives manual achievements. Migrate to stable skill IDs before changing the order or syncing progress.

An explicit choice in `skilltree:theme` takes priority. With no saved choice, `initialTheme` defaults to light. A future Hevy integration can supply a preferred theme if available.

## Next implementation milestones

1. Validate the paths and illustrations with users. Replace the shared example topology with stable IDs and branch-specific edges. Test for cycles, unknown IDs and disconnected nodes. Generate connectors from the same edges used by the status logic.
2. Add a goal selector and show unfinished milestones. Test with entirely fictional exercise records. Keep the distinction between evidence and confirmation visible.
3. Before deployment, verify the [API schema](https://developers.hevy.com/docs) and [developer terms](https://developers.hevy.com/terms). Review the local OAuth server, privacy notice and deletion flow. Keep credentials out of this static site and repository.
4. Map verified exercise template IDs to skills. Test duplicate workouts, edited sets, custom exercises and mixed units. Keep unsupported records unclassified. Review real-account handling before inviting testers.
5. Validate the hosted experience and follow the [release checklist](testing.md). Public deployment remains out of scope.





The progression chart shares four difficulty rows across columns using CSS subgrid. A depth-first traversal assigns sibling tracks from the same milestones as the map. SVG paths connect row centers and update when band heights change. Keep each milestone at or below the difficulty of its child and run the domain tests after editing the catalogue.

## Exercise history

The server owns a separate history allowlist in `history.cjs`. It matches 34 built-in templates by ID and metric. The 35th image match uses Superman reps to illustrate Arch body hold, which needs seconds. Shared poses do not supply history. Explicitly linked custom templates are matched by account and ID.

Opening a skill requests only verified matches for the skill and its direct suggested prerequisites. One Hevy request covers all available dates. The server returns the last three sessions and best working set for 90 days, one calendar year and all time. The popup defaults to 90D and remembers the selected period until reload. Prerequisites always use the all-time best, independent of this selector. Warm-ups are excluded. Ties on reps use the higher recorded load. Missing values stay unknown. Per-side targets show the logged value with an asterisk because Hevy does not identify each side. Optional automatic achievements use the verified all-time best for the same exercise. See the README for refresh and exclusion rules.

The server caches summaries per session for 60 seconds. Closing the popup cancels pending client requests. Only the encrypted daily result, template IDs, check times and thresholds are cached on disk for up to 48 hours. Workout events and individual sets stay out of persistent storage.
