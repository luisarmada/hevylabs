# Loop

**Pick up your training where you left off.**

Product brief · 21 December 2026 · Proposed Hevy Labs Utility entry

Loop is a working name. It describes the repeating order of a plan and fits on a phone home screen. **Next** emphasizes today's decision. **Cadence** emphasizes scheduling. Check name availability and possible confusion with existing products before branding or buying a domain.

## Who it's for

A lifter already has routines they like in Hevy. They aim for three sessions a week, rotate four routines and sometimes train at a second gym. When life interrupts, they have to piece together which session comes next, which replacements worked last time and what weight they meant to try.

Loop remembers those decisions. Hevy remains where they lift and log. The reason to open Loop is the minute before a workout, and optionally the minute after it.

## What makes it useful

The order of a program and the days available to train are independent. A four-session rotation can run across a three-day week. A missed Wednesday moves the session to Friday. A visit to a smaller gym changes today's exercises while keeping the same place in the rotation.

Hevy already offers equipment-aware program generation and replacements in [Trainer](https://www.hevyapp.com/features/workout-plan-generator/). Its [calendar](https://help.hevyapp.com/hc/en-us/articles/45794539069591-How-to-Use-the-Workout-Calendar-in-Hevy) describes completed training. Loop focuses on the routines a lifter already chose, a flexible sequence and personal alternatives remembered by location.

## One week in Loop

1. Sunday, Alex connects Hevy and orders Upper A → Lower A → Upper B → Lower B. Alex chooses Mon, Wed and Fri, starting with Upper A.
2. Monday, Alex logs Upper A in Hevy. Loop recognizes it. Wednesday now shows Lower A.
3. Wednesday passes without a workout. Friday still shows Lower A. There is no doubled session or broken streak.
4. On Friday Alex chooses Home. The leg press is unavailable. Alex picks a previously used goblet squat, keeps three sets, enters 24 kg and checks “Remember at Home.” Loop shows exactly what changed.
5. Alex saves a separate “Loop · Today” routine in Hevy and logs the workout there. The original Lower A remains intact. If there's no routine slot, Alex follows the same preview and replaces the exercise manually in Hevy.
6. Alex records “Try 26 kg next time” for the goblet squat. Monday shows Upper B. The target resurfaces the next time the goblet squat appears at Home. It never changes the leg press load.

## MVP boundary

| Priority | Capability | Definition of done |
|---|---|---|
| Required | Connect and import | OAuth, clear permissions, select from existing routines, refresh on demand. No separate password. |
| Required | One active rotation | Choose one or more routines, reorder, choose the starting point and preferred weekdays. Allow repeated routines. Show the next four dates. |
| Required | Today | Show the next routine, date, gym, exercises and last matched session. Train early, defer, skip once or correct an accidental advance. |
| Required | Completion | Recognize a saved workout when evidence is reliable. Ask about uncertain matches. Provide manual confirmation and undo. |
| Required | Gym profiles | Default gym assumes the original routine works. Add named locations and flag specific exercises unavailable. Remember one preferred alternative per original exercise per gym. |
| Required | Adaptation | Search Hevy exercises, replace or explicitly omit for today, show a before/after preview and retain a usable manual path. |
| Required | Hevy handoff | Use unchanged source routines directly. For changes, offer an explicitly confirmed save to one reusable companion routine if supported. Never edit a source routine. |
| Required | User targets | One optional next load and short note per gym and performed exercise. Show last logged set with date when available. Let the user apply, change or clear the target. |
| Required | Progress | Show current position, recent completions and forecast dates. Distinguish a forecast from a commitment. |
| Required | Trust | Handle missing data, offline reads, stale previews, disconnect and deletion. Clearly show the last successful refresh. |
| Stretch | Duration estimate | Median elapsed time from up to five recent matched sessions, at least three comparable examples. Show sample size. Hide when unreliable. |
| Stretch | Faster gym setup | Bulk select missing equipment and confirm resulting flags. Keep per-exercise overrides. |

**First cut if time slips** — drop both stretch features, then narrow targets to a visible reminder, then make matching confirmation-only. Preserve the complete missed-day → gym swap → Hevy → next-session experience.

**Later** — fixed calendar blocks, multiple simultaneous plans, automated progression, deloads, injury logic, sharing, native apps, widgets, GPS, AI recommendations and payments. No second workout logger, live set tracker or social feed.

## Screens and interaction

Use a mobile-first web app with three destinations, **Today**, **Plan** and **Gyms**. Account controls live behind the profile icon. Show a single prominent next action. Use a warm neutral background, near-black text, one accent and text labels alongside status icons. Respect reduced motion, large text and keyboard focus.

### First visit

Offer “Connect Hevy” and “Try a sample plan.” Explain which data Loop reads, when it can write and how to disconnect. The sample uses fictional data and cannot write to Hevy. After connecting, choose routines in tap order, adjust the order, set weekdays and confirm the next session. Defer gym setup until it matters. With zero routines, explain how to create one in Hevy and offer refresh and sample mode.

### Today

~~~
Friday 8 Jan                           Home ▾

Lower A                             2 of 4
Next up · Upper B on Monday

3 × 8     Romanian deadlift
3 × 10    Leg press → Goblet squat  24 kg
3 × 12    Calf raise

            [ Review 1 change ]

Train another day    Skip once    More
~~~

Tap an exercise to see its original prescription, last comparable set, target and replacement controls. Keep a visible route to resolving an unmatched workout. After a successful save, show the exact routine title and how to find it in Hevy. Use a deep link only if verified on the target device. Saving a routine never completes a session.

### Plan

Show the ordered list and upcoming dates together. Reorder via drag or accessible up/down buttons. Keep the current occurrence selected through edits. Removing it requires choosing its successor. Show a short activity log with the reason for each change and an undo action for the latest transition.

### Gyms and preview

Start with “Usual gym.” To create Home, name it and mark missing exercises from the current plan. Offer alternatives from the user's own history first, then searchable exercise templates. Describe matches as choices. Never imply identical training effect. A temporary occupied machine is a one-off swap unless the user explicitly remembers it.

Compare sets, reps, units, notes and substitutions before saving. A move to a different exercise clears the old weight. If the set types are incompatible, require a fresh prescription or use manual guidance. Never silently drop an exercise, superset or unsupported field.

## Product rules to test

| Situation | Expected result |
|---|---|
| User misses a day or a whole week | Same routine waits on the next available date. No backlog. |
| User trains on a rest day | A confirmed completion advances once. Future dates start after the actual local training day. |
| User chooses “Train another day” | Choose a new date for this occurrence only. The rotation is unchanged. |
| User chooses “Skip once” | Advance without recording a workout. Offer undo. |
| User logs cardio or another routine | No automatic movement. Allow explicit linking to the current session. |
| A workout arrives twice | One completion. A late save cannot consume another occurrence. |
| A logged workout is edited or deleted | Flag affected history for review. Never silently rewrite later decisions. |
| A routine disappears | Keep the position and offer relink, skip or remove. |
| Free account has no spare routine slot | Show manual changes. Never ask users to delete an existing routine. |
| User edits the companion routine in Hevy | Block overwrite and show the conflict. Keep manual mode available. |
| No recent history | Show the original prescription, with no fabricated load or duration. |
| Target appears again | Display it until cleared or confirmed achieved. Never auto-increase it. |

## How to decide whether it's good enough

Run five observed mobile tests with consenting lifters, including a free account at its routine limit and someone who trains in two locations. Use synthetic cases if a particular edge case cannot be recruited. Record observations without collecting workout data for cross-user analytics.

- At least four of five testers can reach their first scheduled session unaided within two minutes of authorization.
- At least four of five can identify the correct next session after a missed day and prepare a remembered gym swap in under 30 seconds.
- Every tester can explain which routine will change before saving. No original routine is overwritten.
- At least three testers use it for a second workout and can describe what work it saved them. Treat this as directional feedback.

## Competition story

**Pitch** — Loop turns the Hevy routines you already use into a flexible rotation. Miss a day and your place is saved. Switch gyms and your preferred alternatives are ready. Review the changes, then train in Hevy.

**Three screenshots** — the next session after a missed day, the same session adapted for Home, and the saved workout advancing the rotation with a personal target recorded.

**12-second trailer** — 0–3 s missed Wednesday, 3–6 s Friday still says Lower A, 6–9 s select Home and review the swap, 9–12 s show the prepared routine in Hevy. Use fictional or expressly authorized data.
