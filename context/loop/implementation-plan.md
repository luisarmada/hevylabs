# Loop implementation plan

Planning only · 21 December 2026 · Read the [product brief](product.md) first.

## Release objective

One person can connect a real Hevy account, rotate their existing routines across flexible dates, prepare a session for another gym, log in Hevy and see the correct next session. Target submission 15 January 2027. Dates assume one developer working most days and an accessible OAuth registration. Integration review timing is unknown.

## 1. Resolve the risks before building the UI

Use an authorized test account and disposable routines for write tests. Keep redacted fixtures and a short capability matrix. Never test writes on a judge's or unsuspecting tester's real plan.

| Question | Experiment | Decision if unsupported |
|---|---|---|
| Can the app identify which routine a workout used? | Log from an original and a copied routine. Compare saved workout IDs, routine references, timestamps and exercise IDs. Repeat with renamed routines and manual swaps. | Require a one-tap confirmation. Never match by title alone. |
| Can a routine survive a round trip? | Compare create, read, update and read again for set types, rep ranges, rests, notes, supersets, custom and timed exercises. Check what appears in the Hevy app. | Allow writes only for verified shapes. Explain unsupported fields in the manual preview. |
| Can a full free account use it? | Test a free account with four routines. Record the actual API response without assuming the status code. | Make manual preview and completion confirmation first-class. Never rotate through new copies. |
| What links work on mobile? | Open the prepared routine on iOS and Android from a browser. | Display title, copy button and navigation instructions. |
| Can completion events be trusted? | Inspect documented webhook authentication, retries, event payload and token lifecycle. Test duplicate delivery and a disconnected account. | Use foreground refresh and authenticated reads. Never advance on a webhook payload alone. |
| What does review require? | Verify the portal's current permissions, privacy, callback, test-account and review instructions. Ask how judges connect if review is pending. | Start review as soon as a real workflow is ready. Escalate access issues to Hevy early. Sample mode cannot replace real access. |

**Go/no-go decision** — by Dec 23, choose confirmed or automatic advancement and the exact set of writable routine formats. If safe writing proves impractical, drop write permissions, validate the read-only value with two testers and revise the pitch before continuing.

## 2. System design

Use Next.js with TypeScript, a mobile-first responsive interface, Supabase Postgres, Vercel hosting, Vitest for domain logic and Playwright for end-to-end tests. Start with a web app. Avoid offline storage of private workout data. No AI provider or separate queue service is needed initially. Confirm provider agreements and data region before processing real users' data.

| Component | Responsibilities |
|---|---|
| Browser | Show the plan, gym controls, proposed changes and explicit confirmation. Use an opaque session cookie. Never expose provider tokens. |
| Server | OAuth exchange and refresh, session ownership, validated mutations, Hevy client, permission checks and conflict detection. |
| Domain logic | Pure functions for date projection, plan transitions, gym substitutions, unit conversion and workout matching. No network calls. |
| Postgres | Store app preferences, stable references, minimal completion records and write receipts. Enforce owner isolation and uniqueness. |
| Sync | User-triggered refresh and refresh on returning to Today. Add a webhook only after the foreground path is reliable. |

### Hevy contract

Use the [OAuth guide](https://developers.hevy.com/authentication), [API reference](https://developers.hevy.com/docs), [rate limits](https://developers.hevy.com/rate-limits) and [developer terms](https://developers.hevy.com/terms) as the implementation authority. Confirm exact request schemas in the first milestone.

| Permission | Calls | Purpose |
|---|---|---|
| read-workout | GET /v1/workouts, /v1/workouts/{workoutId}, /v1/workouts/events, /v1/exercise_history/{exerciseTemplateId} | Check completed training, reconcile edits and display a recent comparable set. |
| modify-routine | GET /v1/routines and /v1/routines/{routineId}, POST /v1/routines, PUT /v1/routines/{routineId} | Read source routines and maintain one expressly authorized companion routine. Use read-routine instead if writes are dropped. |
| read-exercise | GET /v1/exercise_templates and /v1/exercise_templates/{exerciseTemplateId} | Resolve names, exercise types, equipment and selectable alternatives. |

Ask for units manually during setup to avoid an extra profile permission. Store targets inside Loop. Do not request body measurements, workout modification or exercise modification. Pinning targets in Hevy would require a later permission and review decision.

### Minimal persistence

Every user-owned record carries an owner ID directly or through an enforced foreign key. Reject cross-owner IDs even when the caller knows the correct external identifier. Keep tokens separate from application tables and inaccessible from browser clients.

| Record | Important fields and invariants |
|---|---|
| Account and connection | Unique Hevy user ID, time zone, display unit, consent version, encrypted tokens, expiry, connection state, last sync cursor. |
| Plan and steps | One active plan per account, weekday set, start date, current step ID, occurrence number, override date, revision. Each ordered step has a stable ID and source routine ID. Repeated routines are valid. |
| Gym and preference | Name, default flag, original template ID, availability, optional replacement template ID. Unique per gym and original. Reject circular/self replacements. Apply only one level. |
| Target | Gym, performed template ID, normalized load, original unit, optional note and status. Unique active target per gym and exercise. |
| Session preparation | Unique occurrence ID, step, gym, source revision or content fingerprint, proposed changes, expected Hevy routine ID, preparation time, state. Expire stale drafts. |
| Companion routine | At most one per owner. Store returned Hevy ID and last verified content fingerprint. Never infer ownership from a matching title. |
| Transition log | Occurrence, prior and resulting position, reason, optional workout ID, timestamp, reversal link. Prevent more than one active assignment per workout. Preserve dismissal decisions after undo. |
| Write receipt | Unique request ID, owner, expected revision, status, remote ID if known. Store no raw credentials or complete workout payloads. |

Fetch routine content when needed. Keep private previews transient where practical. Avoid copying full workout history. Cache templates in a user-isolated context because custom exercises may be private.

## 3. Behavior and failure handling

### Rotation and dates

1. Start from the user's chosen occurrence. Determine today in the saved IANA time zone. Store training dates as local calendar dates and event times as UTC instants.
2. Project the first selected weekday on or after the later of today and the eligible start date. A valid one-off date override wins. Project the next three dates strictly after the preceding date, wrapping the step list independently.
3. Defer changes only the date. Skip moves one step and keeps the current date available. Complete moves one step and starts forecasting after the recorded local training date. Allow an explicit extra session today. No background job advances the plan at midnight.
4. Serialize transitions per plan. Require the expected revision and occurrence. Return a refreshed view on conflict. Undo reverses the latest transition and marks that workout as ignored until deliberately relinked.
5. Test late-night workouts, Sunday wraparound, daylight-saving changes, an expired override, repeated steps, changing weekdays, reorder and two devices confirming simultaneously.

### Matching

- At activation, establish a baseline so prior history cannot advance a new plan. Query recent saves on return and allow explicit refresh. Process pages and preserve a cursor only after successful reconciliation.
- For automatic completion require a verified routine reference, a unique eligible occurrence, a workout started after that occurrence became active and no prior assignment. For the reused companion routine also require the corresponding preparation and timing to agree. Ask when there are multiple candidates or ambiguous timestamps.
- A signed or otherwise verified webhook can trigger a server-side fetch with that user's token. Recheck ownership and eligibility. Deduplicate events. If delivery is delayed or unavailable, foreground sync still works. Reconcile updates and deletions separately.
- Manual confirmation presents date, workout title and exercises. Permit “Completed elsewhere” without fabricating a Hevy workout. Corrections must never cascade silently.

### Preparing and saving

1. Read the source by ID. Expand today's gym preferences once. Sort alternatives by personal preference and relevant history. Let the user search manually. Never silently substitute only because two exercises share equipment or a muscle group.
2. Resolve every flagged exercise. For compatible formats, preserve supported sets, rep ranges, rest and grouping. Discard source loads when the exercise changes. Convert user-entered lb/kg only at the boundary. Keep “last logged” distinct from “target.”
3. Render a diff. Require explicit approval of the exact payload. After edits, rebuild it. Never save because of a gym switch, a webhook or merely opening a page.
4. If unchanged, direct the user to the original. Otherwise re-read the source and companion before writing. Compare against the preview. Block stale content, missing ownership, an ID also selected as a source, or a manually edited companion. Explain that reusing Today replaces its previous contents. A remote edit between check and write remains possible without conditional updates.
5. Lock per user and record the request before sending. Create only when no companion exists. Update only the stored companion ID. Verify by reading back. If the response is lost, reconcile before retrying. Never blindly replay a create. On uncertain identity, stop and provide manual steps.
6. Preserve the preview after recoverable failures. Respect server retry instructions on rate limits, back off on transient reads and require reconnection after a failed credential refresh. Never show “Saved” until verified. Offline, show an already-open preview as stale and disable writes.

### Privacy and operations

- Explain purposes, recipients, requested permissions, retention and deletion before connection. Publish privacy and support pages. Review provider safeguards and applicable consent requirements. Avoid third-party session replay and cross-user workout analytics.
- Validate OAuth state and redirect targets. Use secure HTTP-only cookies, CSRF defenses, server-side encrypted token storage and serialized refresh. Keep development and production secrets separate. Redact headers, query strings and workout data from logs.
- Provide disconnect and deletion. Invalidate sessions, stop pending work, revoke where supported and purge connection-derived data without undue delay. Handle provider-side revocation, including inactive accounts, using a verified mechanism or periodic authorization check. Document backup expiry and deletion after restoration. Explain that a previously saved Hevy routine remains under the user's control.
- Track only operational errors and request outcomes without exercise contents. Provide a write-disable switch. Test rollback to preview-only mode and recovery from expired tokens before public launch.

## 4. Delivery order

| Dates | Work | Exit test |
|---|---|---|
| Dec 21–23 | Confirm working name, map screens, set up disposable fixtures, OAuth callback and capability experiments. | A test user can connect. Document actual API behavior and safe fallbacks. |
| Dec 24–27 | Build ownership boundaries, plan editor, weekday projection, Today and manual completion. | A three-day schedule rotates four routines correctly after a missed day and undo. |
| Dec 28–30 | Build gym profiles, remembered alternatives, editable preview and target reminders. | Switching gyms shows the right swaps and independent loads. Switching back leaves the source intact. |
| Dec 31–Jan 3 | Implement confirmed companion saves, conflict checks, completion sync and manual fallback. Add privacy, disconnect and support pages. | Demonstrate the whole loop with a real account. Apply for required integration review as soon as review-ready. |
| Jan 4–7 | Run five usability tests within the initial ten-account allowance. Test a full free account, missing routines and two devices. | Resolve every data-loss, account-isolation and duplicate-write issue before expanding access. |
| Jan 8–11 | Address review feedback, improve onboarding, add sample mode and test mobile browsers. Launch publicly only after approval. | A stranger completes a first session without developer help. |
| Jan 12–14 | Freeze features, regression test, capture screenshots, record trailer and prepare repo and judging instructions. | Clean-browser walkthrough succeeds with a separate real account. |
| Jan 15 | Tag the tested release, verify production links and complete the official submission. | Record confirmation and submitted release. Keep Jan 16 as contingency. |

## 5. Release checklist

- [ ] Unit tests cover rotation, date projection, conversion, replacement compatibility, undo and idempotency.
- [ ] Contract tests use sanitized Hevy responses, including pagination, missing fields, custom exercises, rate limits, revoked access and ambiguous writes.
- [ ] End-to-end tests cover sample mode, empty account, ordinary workout, alternate gym, no routine slots, stale data, double tap, delayed webhook, account isolation and deletion.
- [ ] Verify iPhone Safari and Android Chrome, keyboard navigation, small screens, large text and slow networks. Document any untested platform.
- [ ] No open issue can overwrite an original, expose another user's data, duplicate a routine on retry or unexpectedly advance a plan.
- [ ] Verify review status and real judge access. Keep test capacity available while waiting. Never promise access beyond the approved limit.
- [ ] Provide live URL, repository access, three screenshots, privacy information, support contact and a short test script. Exclude secrets and user records.
- [ ] Enter Utility once via the [official intake form](https://form.typeform.com/to/CEbSAyiA). The [rules](https://www.hevyapp.com/labs/rules/) set the deadline at 23:59 PST on Jan 16, 2027. Later improvements do not count toward judged awards.

### Suggested judge walkthrough

Connect Hevy, select two existing routines and choose the first session. Move it to a later day. Confirm the routine stays the same. Add Home, mark one exercise unavailable, select a replacement and inspect the preview. Saving is optional and clearly labeled. Use the fictional sample to see a completed workout advance the plan without logging a fake workout to a real account.
