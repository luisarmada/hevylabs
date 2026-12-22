# Local privacy and release checklist

This guide describes the local build. Review the [developer terms](https://developers.hevy.com/terms), [OAuth scopes](https://developers.hevy.com/authentication), [rate limits](https://developers.hevy.com/rate-limits) and [Labs rules](https://www.hevyapp.com/labs/rules/) before release.

## Connection and access

- Check [OAuth apps](https://developers.hevy.com/apps) for exactly `read-workout`, `modify-exercise` and `modify-routine`. Hevy determines permissions at registration. The login URL cannot narrow them. If the registration has broader scopes, decline and ask Hevy to change them before testing with others.
- Test both Link Hevy buttons, Cancel, provider denial, account switching and the Privacy link. A local notice acknowledgement precedes OAuth. Neither component by itself establishes a valid legal basis for processing health data.
- Custom exercise notes are checked for missing cues and demo links during confirmed saves and manual sync. No body measurements, external analytics, cross-user comparisons, AI processing or workout writes are used. Review every new data use, permission or provider with Hevy before activation.

## Deletion and revocation

- Sign out ends a single session. Manage data → Disconnect & delete invalidates all current sessions for the account in this process, cancels their requests, deletes custom links and daily results, and removes the current browser's auto-mark preferences. Manual records and Hevy originals remain.
- Revoke the authorisation in Hevy under Settings → Apps and AI plugins. Hevy controls the grant. This build has no provider-side revocation API. While a linked page is visible it checks the local session every minute and probes Hevy at most once per five minutes per session. A rejected refresh grant or repeated unauthorised response triggers account cleanup. Temporary network failures and throttling do not establish revocation.
- A stopped server or inactive client cannot detect remote revocation. Encrypted links expire 30 days after the latest login. Each session has a fixed 30-day deadline and its credentials are deleted on sign-out. Daily results expire after 48 hours, with same-day reuse and an event check on the next day. The server sweeps on startup and hourly while running. A restored session must pass an online authorisation check before serving cached results.
- For an authenticated erasure request, verify identity, clear the corresponding account file in the private link directory and invalidate sessions and daily results. Stop the server before deleting the account file so a running session cannot recreate it. File names use SHA-256 of the JSON array ["id", user_id] or the username fallback ["username", username]. Verify the exact account before deleting anything. Document completion without keeping raw account records. Cover all processors, restored backups and deployment replicas before public use.
- On termination or loss of approval, stop processing, disable credentials and erase connected records including provider copies. Do not include local account files in backups or submissions.

## Security and deployment

- Keep the local server on loopback. Protect .env and .skilltree-links with OS access controls. Account files including tokens, links and daily results use AES-256-GCM with per-account keys derived from HEVY_STORAGE_KEY or, locally, the OAuth secret. Set a separate high-entropy key via a secrets manager before hosting. Plan key migration before rotation. Lost keys require relinking.
- This single-process server limits outbound API calls to 900 per five minutes, 200 per session and 20 login starts per remote address per five minutes. An upstream 429 pauses API calls for five minutes. Before scaling, use shared session storage, deletion and rate limits across replicas. Check proxy address handling.
- For public hosting, terminate TLS at a trusted reverse proxy, preserve Host and set HEVY_ORIGIN. Redirect HTTP to HTTPS and test secure cookies. Exclude callback URLs, query strings, credentials, account identifiers and payloads from logs. Monitor aggregate failures and deletion errors. Restrict incident logs and define an expiry.
- On a possible security incident, contain access, rotate exposed credentials and notify Hevy promptly at pavel@hevyapp.com. Include known facts, scope, containment and a contact. Update Hevy as facts change and assess legal notifications.
- Before hosting, document provider and region, written processing safeguards, backups, transfers, rights requests and applicable legal bases. Update the public notice and linking dialog. If health data is involved, review Article 9 and determine whether separate demonstrable explicit consent is needed before collecting it.
- Confirm rights to all artwork including API images, verify branding, complete integration review and obtain approval before public access. Stay within the permitted ten-account test limit. No submission or hosting is included in the local build.
