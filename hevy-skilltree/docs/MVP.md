# Hevy Skilltree

**Goal** — Help someone who logs strength training in Hevy identify a skill to explore next and understand which recorded achievements support it.

The intended entry is a mobile-friendly web application in Niche Solution. The offline prototype also supports [local Hevy sign-in](hevy-login.md) with verified exercise history and prerequisite comparisons.

## Prototype available today

- Explore 122 exercises across vertical and horizontal pulling and pushing, core and legs. Search by exercise name to center the map. Pathway colors identify movement families. Signed-in users see verified Hevy thumbnails where available. Each circular image slot has a skill name and difficulty underneath. A green ring and check mark indicate completion. Pathway colors remain visible on the connectors. These editorial estimates use the supplied chart as inspiration and are independent of achievement status. See [Gravgear on progression charts](https://sg.thegravgear.com/blogs/calisthenics/bodyweight-fitness-progression).
- Start with no achievements and a light theme. Toggle dark mode from the top-left menu.
- Select a node to inspect its description and follow direct milestone links. Details and achievement controls open in a modal on all screens.
- Mark or undo an achievement. Progress and theme preferences are saved locally when browser storage is available.
- Achieved means recorded locally. Available means all direct milestones have been recorded. Locked means one or more are missing. A user can record any skill independently. Undoing a milestone never erases another recorded skill.

These example routes illustrate the interaction. They do not establish training prerequisites, evaluate form or predict readiness. Review the exercise content and paths with calisthenics practitioners before launch.

## Submission MVP

1. Keep the anonymous demo available. A visitor can explore without disclosing personal data.
2. Connect read-only Hevy history with consent. Show the date and evidence behind each match. Explain missing or unsupported history and provide refresh.
3. Let the user distinguish a logged exercise from a confirmed skill. Separate assisted movements, weighted variants, holds and repetitions. Never infer a muscle-up from pull-up volume.
4. Let the user choose one goal and see its unfinished milestones. Keep manual confirmations separate from imported evidence and explain how to undo each change.
5. Support narrow screens, keyboard navigation and understandable status text. Handle empty history, permission loss and failed updates without losing manual progress.

## Acceptance scenario

A user with pull-ups in their history opens Pull and selects Muscle-up. They can see the pull-up evidence, inspect remaining milestones and choose the goal. The muscle-up stays unconfirmed until explicitly recorded. A later refresh cannot create duplicate achievements. Someone with no matching workouts can still explore the entire map.

## Out of scope

Workout logging, automated coaching, readiness scores, leaderboards, payments and native mobile apps. Keep the first release focused on exploring and recording skills.





## Chart coverage

The [Bodyweight Fitness Progressions chart](https://www.calisthenics-101.co.uk/wp-content/uploads/2020/05/Bodyweight-Fitness-Progressions-Version-5.4.pdf) informed the six pathways. Search includes 125 related variations. These open the corresponding exercise and share its progress. Grip, leverage, load, assistance, ring and angle variations generally share a node. Rare combined transitions and ambiguous shorthand were omitted. The map is a curated interpretation. Paths and difficulty are illustrative.

Muscle-up sits between Chest-to-bar pull-up and Straight bar dip. The orange dip connector becomes solid when the dip is recorded. It remains a supporting skill. The blue pull path controls availability and neither path awards the muscle-up.


## Progression chart

The view selector also offers six text columns ordered by estimated difficulty. Each vertical segment records one exercise independently. Green marks an achievement. Gray means unrecorded. Counts include every checked row, including skills beyond gaps. The chart and trees share local progress. Variations still belong to their main skill.

## Simplified skill tree

Select Simple above the zoom controls in Skill tree to see a compact radial tree with 60 exercises and 19 default milestone markers. It keeps each selected goal and its full chain of prerequisites, including both sides of the muscle-up. Search and the center counter cover only the visible subset. Achievements persist locally across views. Categories contains the six top-down trees.
