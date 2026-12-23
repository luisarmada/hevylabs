# Testing and release

## Automated checks

From `hevy-skilltree/`, run `node --test` for the local server, catalogue and browser logic. For changes to shared server modules, also run the [local Worker checks](cloudflare.md#1-test-the-build). Both suites use simulated Hevy responses.

The custom exercise tests cover an exercise that changes tracking type and a replacement that keeps its name but has a different ID. A replacement requires explicit linking. The old ID must receive no new notes, and the replacement must earn its own automatic achievement.

## Local walkthrough

Open public/index.html. Use a fresh browser profile with the system set to dark mode.

| Action | Expected result |
|---|---|
| Open Skill tree in Full mode | Light mode, 0 of 122 achieved across all branches. Tap Pull-up to inspect it. Muscle-up is locked |
| Confirm Pull-up and Chest-to-bar pull-up | 4 of 122 achieved. Dead hang and Scapular pull-up show Inferred. Muscle-up is available |
| Turn off Auto-mark easier exercises in the top-left menu | 2 of 122 achieved. The two manual marks remain |
| Confirm Muscle-up, then undo Pull-up | Muscle-up remains achieved |
| Follow a suggested prerequisite in the detail panel | Selection and description change together |
| Open the top-left menu and enable Dark mode | The canvas, controls, chart and dialogs use dark colours |
| Reload with storage enabled | Dark mode and achievements persist |
| Disable Dark mode and reload | Light mode persists and achievements stay unchanged |
| Navigate with Tab, Enter and Space | Focus stays visible and controls work without a pointer |
| Check at 390 px and desktop widths | Pan from a node without opening it. Tap for a dialog. Check pinch, wheel, Fit all and reset view. No horizontal page scroll |

Search for Nordic curl and verify its dialog shows Elite with a full difficulty bar. Confirming the exercise must leave its difficulty unchanged.

Run `node --test tests/skills.test.cjs` after data changes. Before publishing, also check Safari on iPhone, Android Chrome, enlarged text and storage disabled. Desktop emulation cannot establish physical device compatibility.

## Future competition release

- [ ] Complete the real account workflow and privacy review. Test with permission and keep within the permitted ten-account testing limit before approval.
- [ ] Verify independent judge access, empty history and disconnect. Apply for required integration review before public distribution.
- [ ] Provide a working hosted link, repository and project path, three screenshots and judge instructions. Check for credentials and private data.
- [ ] Capture the tree overview, evidence behind a selected skill and the next goal. Tag the tested revision before submitting.
- [ ] Check the [rules](https://www.hevyapp.com/labs/rules/) and [submission portal](https://developers.hevy.com/labs). Submit the finished project by January 16, 2027 at 23:59 PST. Changes after submission are excluded from judged awards.



Open Muscle-up. Check for 10–15 pull-ups, 5–8 chest-to-bar pull-ups and 10–15 straight bar dips. Follow the Straight bar dip link. Mark the dip, follow the link back and verify its checkmark. The link does not change availability or award the other exercise.


## Progression chart

Start with empty local progress and turn off **Auto-mark easier exercises**. Open Progression chart. Check Muscle-up while Chest-to-bar pull-up is empty. Only that segment should turn green. Verify 1/15 for Vertical pull and 1/122 overall. Switch to the tree and back, open Muscle-up by name and undo it in the dialog. Verify the totals return to 0/15 and 0/122. Check horizontal scrolling on mobile and that headers stay visible when scrolling down.

At narrow and wide viewport sizes, check that each difficulty starts at the same height in all six columns. Hover or keyboard-focus a row and follow the highlighted path back to the starting skill. Verify an unrecorded milestone stays unchecked when a later exercise is recorded.

## Motion

Open the map and check the brief center-out reveal. Switch categories and select a node. Check that the selected skill stays visible beside the dialog (above it on phones), including when following milestones. Close with Escape or the backdrop and verify previous pan and zoom return. Interrupt the return by panning. Repeat with reduced motion enabled. Chart details remain centered.
