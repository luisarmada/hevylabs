# Deploy Skilltree on Cloudflare Workers and D1

The Node server still runs with `node server.cjs` from `hevy-skilltree`. It uses its own .env and encrypted local files. The Worker uses a separate database, origin, OAuth settings and secrets. Nothing uploads local accounts. Manual marks and routine choices stay in each browser origin, so localhost progress will not appear on the live site.

## 1. Test the build

The pinned Wrangler and Miniflare versions require Node.js 22.19 or newer. Local tests use simulated Hevy responses and a local D1 database. You can run them without signing in to Cloudflare or Hevy. Start in the repository root in PowerShell.

```powershell
Set-Location .\hevy-skilltree
node --version
node --test
Set-Location cloudflare
npm.cmd ci
npm.cmd run migrate
npm.cmd run verify
npm.cmd run dev
```

Open the URL Wrangler prints, usually http://localhost:8787. Press Ctrl+C to stop. The local Worker has linking disabled by default. The tests bundle the Worker, use temporary D1 databases and simulate Hevy, including a six-page exercise library and empty creation responses. They never need live credentials. The smoke test serves the hosted HTML locally. Use port 3000 for real local OAuth.

## 2. Publish with linking disabled

In [Workers & Pages](https://dash.cloudflare.com/), choose a workers.dev subdomain for your account. The Worker name is `skilltree`. Check that no existing Worker uses that name. If necessary, edit the name in wrangler.json and use that name in the URL below.

Run these from the cloudflare directory. Choose the correct Cloudflare account when prompted. Create the database once. The [EU jurisdiction](https://developers.cloudflare.com/d1/configuration/data-location/) must be selected when you create it. Worker processing can still occur globally.

```powershell
npx.cmd wrangler login
npx.cmd wrangler whoami
npx.cmd wrangler d1 create skilltree --jurisdiction=eu --no-update-config
```

Copy the returned database_id and substitute your subdomain. Use the exact HTTPS origin without a trailing slash. The configure command generates a gitignored wrangler.live.json without secrets. The release command applies pending remote migrations and deploys the Worker and static files.

```powershell
$db = 'PASTE-DATABASE-UUID'
$site = 'https://skilltree.YOUR-SUBDOMAIN.workers.dev'
npm.cmd run configure -- $db $site disabled
npm.cmd run release
```

Check the printed URL matches $site. Open the home page, /privacy and /api/session. Expect a working tree, a hosted privacy notice and both configured and connected set to false. Only the generated dist directory is uploaded as static content. Keep the account directory, .env, .dev.vars, marketing and local data outside dist.

## 3. Register the live redirect and credentials

In [Hevy Developers](https://developers.hevy.com/apps), register the exact live URL followed by `/oauth/callback`. Set the website to $site and the privacy URL to $site/privacy. Keep the localhost redirect registered. If only one callback is supported, arrange a separate development registration with Hevy. Request only `read-workout`, `modify-exercise` and `modify-routine`. Verify the actual consent screen.

In PowerShell, enter each value at its hidden prompt. Generate a unique random storage key with a password manager, at least 32 random bytes encoded as 64 hex characters. Keep a secure backup. Losing or changing this key makes existing accounts inaccessible and changes lookup IDs. Never paste the values into source, a chat or a command argument. Each [secret update](https://developers.cloudflare.com/workers/configuration/secrets/) deploys a version.

```powershell
npx.cmd wrangler secret put HEVY_CLIENT_ID -c wrangler.live.json
npx.cmd wrangler secret put HEVY_CLIENT_SECRET -c wrangler.live.json
npx.cmd wrangler secret put HEVY_STORAGE_KEY -c wrangler.live.json
```

## 4. Enable linking for an approved audience

Review the [Hevy terms](https://developers.hevy.com/terms), [Labs rules](https://www.hevyapp.com/labs/rules/) and [operator checklist](compliance.md). Confirm Hevy permits this hosting arrangement, name, processing and audience. Check the provider agreement, subprocessors, international transfers, consent and any health-data requirements. Review the rendered privacy notice and support contact. Keep request logging and third-party tracing off, including OAuth query strings. The enabled setting applies to every visitor. During limited testing restrict access through an approved test audience or access control before enabling. The Worker has no tester allowlist.

```powershell
npm.cmd run configure -- $db $site enabled
npm.cmd run release
```

Check /api/session reports configured true. Test consent refusal, callback, thumbnails, a real history comparison and the next visit. With a disposable workout, confirm creation and update in the same folder and check for duplicate notes. Disconnect in Manage data and confirm the second browser loses access. Revoke in Hevy separately. Created Hevy items remain. Verify scheduled runs in Workers & Pages after propagation.

For later releases run `npm.cmd run verify` then `npm.cmd run release` from cloudflare. The generated file retains your mode. To suspend linking, repeat step 2's configure and release commands with disabled. This stops connected use and background Hevy checks. It does not erase D1. Keep the secrets until deletion is complete.

## Operations and limits

- Worker sessions have a fixed 30-day lifetime. D1 stores encrypted tokens, consent, account data, exercise links, routine references, short-lived previews, thumbnail URLs and daily results. Rate counters, opaque lookup IDs and expiry times remain queryable. History responses are processed in memory. Account writes use a two-minute lease. A failed or interrupted export may leave created items in Hevy. Review again before retrying.
- Every ten minutes cleanup deletes expired rows. Up to three sessions last checked over a day ago are probed per run. Visible pages also probe after five minutes. Revocation detection may lag. Sign-out deletes the current session. Disconnect deletes all account sessions, previews, links and cached records via cascading foreign keys. An upstream request already in flight can finish.
- For an operator deletion, verify the requester and use Manage data when possible. The account identifier in an authenticated /api/session response is the opaque accounts.id. Verify it independently before deleting the matching accounts row. Never request cookies, tokens or passwords. Record erasures securely for the D1 recovery window. Before reopening any restored database, invalidate old sessions and flows, reapply erasures, purge expired data and verify the result. Review [D1 recovery](https://developers.cloudflare.com/d1/reference/time-travel/) and confirm retention meets the applicable obligations.
- Monitor aggregate Worker CPU/errors, D1 row reads and writes, scheduled failures and upstream throttling. The app reserves up to 200 calls per account and 900 overall over five minutes, counting the oldest overlapping minute. A Hevy 429 pauses calls for five minutes. These are internal guards. Each history lookup consumes a Worker request and updates both counters. Daily checks can reuse prior results. Large catalogues, missing thumbnails, extensive pagination or very long histories may still hit the 31-call guard or the [Worker CPU limit](https://developers.cloudflare.com/workers/platform/limits/). Watch [D1 quotas](https://developers.cloudflare.com/d1/platform/pricing/) as well. Measure on real traffic before increasing the audience.
