# Hevy Skilltree

A calisthenics skill tree, progression chart and routine builder with optional Hevy integration.

## Run locally

Use Node.js 22.13 or newer. Run these commands from the `hevylabs` repository root. No package installation is required.

```powershell
Set-Location .\hevy-skilltree
node server.cjs
```

Open [localhost:3000](http://localhost:3000). To connect your account, follow the [OAuth setup guide](docs/hevy-login.md). The server reads `.env` from this project directory.

For offline use, open [public/index.html](public/index.html) directly. For a static deployment, publish only `public/`. Hevy sign-in requires the server.

## Explore

Use **Full** or **Simple** above the zoom controls to switch between 122 and 60 exercises. Choose a category to see its tree from top to bottom. Search within the current tree or chart. Select an exercise to review prerequisites and track achievements. Both views share your progress.

## Development

Run `node --test` from `hevy-skilltree/` for the full test suite. Tests use simulated Hevy responses.

- [MVP and scope](docs/MVP.md)
- [Architecture and implementation order](docs/development.md)
- [Testing and release checklist](docs/testing.md)

### Routine builder

Choose **Routine builder** from Views for a local adaptation of the [r/bodyweightfitness Recommended Routine](https://www.reddit.com/r/bodyweightfitness/wiki/kb/recommended_routine/). Alternate the exercises in each block for three rounds before moving on. Schedule a rest day between sessions. Expand **Warm-up** to see preparation based on the selected exercises.

On first opening the builder, each slot starts with the hardest matching achievement or its starter variation. The workout stays fixed across reloads and progress updates. Open a row to mark the skill achieved or preview a replacement with **Substitute exercise**. Confirm with **Replace** to change that row, or select **Rebuild** to review progressions. Rebuild follows the skill prerequisites and lets you choose between available branches. Custom rows and switches to a different path require explicit opt-in. Variation menus exclude lower difficulty levels and earlier prerequisites. Select **Use in routine** in a skill popup to train any node directly. Older plans use a related tree exercise for retired builder-only variations. Their ticks do not grant a new skill. Only selected changes are applied.

The **?** guide covers schedule, rest and progression targets. All working exercises share the tree’s achievement state. Warm-up drills stay in the Warm Up note. Ticking a movement does not establish readiness for three full sets. Plans, custom picks and manual ticks stay in this browser across logins. Rebuilding stays local. When linked, open **Save to Hevy** to review verified substitutes and confirm custom exercises. Every export starts with Hevy’s built-in Warm Up exercise. Its five-minute set includes a routine note listing the drills and targets for the final exercise selections. Created exercises remain in Hevy if saving fails. Pairs and the core triplet use supersets, 90s and 60s rests, rep ranges and 10s starting holds. Use **Save to Hevy** again after rebuilding to replace the saved exercises and notes. New and unfiled exports use the Hevy Skilltree folder. Other existing folders stay intact. Verified built-ins, including substitutes, get a form cue and YouTube demo pinned only within the exported routine. Custom exercises get an exercise-wide pinned form cue and demo on creation, linking or routine save. Use **Sync demo notes** in the account menu to backfill linked custom exercises without rebuilding. After the ID expires, check any same-title routine before approving replacement.

### Custom exercises

When signed in, open a skill without a verified history match and select **+ Create in Hevy**. This immediately saves the exercise under the skill name with a description and YouTube demo. This requires `modify-exercise`. No workout is created.

If a single custom exercise already has the same name and tracking type, select **Link** to use it for history and comparisons. Conflicting names block creation. Skilltree saves each confirmed link on the local server in the Git-ignored `.skilltree-links/` directory. Links survive sign-out and server restarts until 30 days after the latest login or until disconnect. On sign-in, Skilltree checks the saved template ID and tracking type against your Hevy catalogue before restoring history and comparisons. Links made before this feature need to be confirmed once more.

### Milestones and auto-marking

In each exercise popup, **Milestone** toggles its star and **Achieved** toggles its completion. Both controls are independent. The supplied stars are editable defaults.

While signed in, **Auto-mark achieved** defaults to on and uses your best verified working set for each exercise. The top-left menu remembers an explicit opt-out for your account. Set reps and seconds separately for each difficulty. Changes apply when you leave the field. The tree checks once per local calendar day when visible. Select **Recheck now** for an extra check. Changing a threshold may also require fresh results. Hevy results can be cached for a minute. No workouts are changed.

**Auto-mark easier exercises** defaults on both offline and with Hevy. This browser remembers the offline switch and exclusions separately from each account. It marks earlier skills along each achieved exercise’s paths, including both paths into Muscle-up. Manual and verified achievements both count. The popup labels these earlier marks **Inferred**. Switching it off removes inferred marks immediately.

An **Auto** label identifies an automatic achievement. Uncheck it in the popup or chart to exclude that exercise from future checks. Use **Clear manual exclusions** to reconsider excluded skills. Disabling automatic checks or signing out removes automatic marks from view and keeps manual marks. Settings and exclusions are saved per Hevy username in this browser. Manual progress and stars stay local to the browser.

### Local data

Manual achievements, milestone stars, theme and auto-mark preferences use browser localStorage. The HTTP-only cookie identifies your session. The encrypted local account file keeps each login for up to 30 days. Daily check results last up to 48 hours. Same-day reloads reuse matching results. On the next day, a recent snapshot and workout events let Skilltree check only changed exercises. Edits, deletions, incomplete event pages and missing snapshots trigger a full scan. **Recheck now** always checks all linked exercises. Raw workouts and sets are not saved locally.

**Reset data** appears when signed out or when auto-marking is off. After confirmation it clears this browser’s manual achievements, restores default stars and clears exclusions for the currently signed-in account, if any. It preserves your theme, thresholds, auto-mark preference, sign-in and Hevy records.

### Privacy

Read the [local privacy notice](public/privacy.html) and [operator checklist](docs/compliance.md). Sign out ends one session. **Manage data → Disconnect & delete** clears connected records and sessions on this server. Remove the grant separately in Hevy under **Settings → Apps and AI plugins**.
