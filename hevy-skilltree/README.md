# Hevy Skilltree

Explore 122 calisthenics exercises across six movement categories, track the skills you’ve achieved and build a routine from your progress. This independent [Hevy Labs](https://www.hevyapp.com/labs/) project works offline, with optional Hevy integration for exercise history and routine updates.

[![Hevy Skilltree demo showing the path from pull-ups to a muscle-up and a training routine](marketing/videos/preview.gif)](marketing/videos/spotlight-16x9.mp4)

**Watch the 24-second demo** · [Widescreen](marketing/videos/spotlight-16x9.mp4) · [Vertical](marketing/videos/spotlight-9x16.mp4)

## From a skill to a routine

**Explore the tree.** Switch between the full tree and a simpler 60-exercise view, follow a single category from top to bottom, or compare all six categories in the [progression chart](marketing/submission/light/10-Progression-chart.png).

**Choose a goal.** Open an exercise to see a form cue, a short video demonstration and suggested prerequisites. For example, the muscle-up connects the pull-up and dip branches. With Hevy linked, you can compare your all-time best sets against each target.

| Skill tree | Muscle-up prerequisites |
| --- | --- |
| [![Exercise paths and achieved skills](marketing/submission/light/37-Tree-with-legend.png)](marketing/submission/light/37-Tree-with-legend.png) | [![Muscle-up targets compared with best sets](marketing/submission/light/09-Prerequisites.png)](marketing/submission/light/09-Prerequisites.png) |

**Build your routine.** The builder adapts the [r/bodyweightfitness Recommended Routine](https://www.reddit.com/r/bodyweightfitness/wiki/kb/recommended_routine/) to your current skills. Substitute individual exercises or select **Rebuild** to review harder variations. Your routine stays the same until you accept changes.

**Save to Hevy.** Review any custom exercises before saving. The export includes a warm-up, three supersets, a core triplet, rep ranges and rest timers. After rebuilding, choose **Update in Hevy** to keep the same routine.

| Routine builder | Review progressions |
| --- | --- |
| [![Routine with paired exercises and a core triplet](marketing/submission/light/05-Routine.png)](marketing/submission/light/05-Routine.png) | [![Review suggested replacements before applying them](marketing/submission/light/11-Rebuild.png)](marketing/submission/light/11-Rebuild.png) |

[View the light and dark galleries](marketing/README.md) · Screenshots and videos use sample progress and training history.

## Run locally

From the repository root, run these commands with Node.js 22.13 or newer. No package installation is required.

```sh
cd hevy-skilltree
node server.cjs
```

Open [localhost:3000](http://localhost:3000). To link Hevy, follow the [OAuth setup guide](docs/hevy-login.md). For offline use, open `public/index.html` directly in your browser.

Manual progress, stars and routine choices stay in your browser. With Hevy linked, Skilltree can check your working sets daily and mark achievements using your thresholds. See the [user guide](docs/usage.md) for account controls, custom exercises and data deletion.

## Cloudflare deployment

[Deploy with Workers and D1](docs/cloudflare.md) for hosted testing. The guide covers the free tier, OAuth setup, privacy checks and release commands. Linking starts disabled.

## Development

Run `node --test` from `hevy-skilltree/`. The tests use simulated Hevy responses.

[Scope](docs/MVP.md) · [Architecture](docs/development.md) · [Testing](docs/testing.md) · [Privacy](public/privacy.html) · [Operator checklist](docs/compliance.md)
