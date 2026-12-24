# Private Cloudflare testing

Use this guide for the existing `skilltree-test` deployment. Start with the [handoff](HANDOFF.md) for the last verified run. For the password-free site, use [public releases](cloudflare-public.md). The [workflow](../.github/workflows/skilltree-test.yml) defines what runs on GitHub.

## Open the site

On the original Windows PC, open `%LOCALAPPDATA%\HevyLabs\skilltree-test\Open Skilltree.lnk`. Choose **Copy password and open Skilltree**. Keep the helper open while signing in. The adjacent `Private test.md` has the browser login instructions. Use GitHub Actions for subsequent deployments.

On another PC, get the site address from the existing Worker’s `HEVY_ORIGIN` and obtain access privately from the owner. The Windows helper and credentials stay outside the repository and migration archive. Keep the address, credentials, OAuth codes, cookies and account data out of public logs and commits.

The browser password prompt and Hevy OAuth are separate. After passing the prompt, open Skilltree and use **Link Hevy** if needed. The existing Hevy app uses the exact HTTPS origin followed by `/oauth/callback`. Preserve its registration and the localhost development setup. Browser progress is specific to each origin.

## Invite a tester

- Check the [Hevy Developer Portal](https://developers.hevy.com/apps) for existing connections and the current allowance. [Hevy Labs](https://www.hevyapp.com/labs/rules/) allows up to ten accounts initially. Count existing connections, including the owner's account. Invite a few people at a time and keep a waitlist. Check availability again before reusing a slot.
- Share the [Discord draft and sample screenshots](Posts.md) in an appropriate channel. Send the private URL and site username individually to confirmed testers. The site username is `tester`. Share only the test-site password via a private channel, preferably an expiring secure link. Use the local helper above to copy it. The password is shared across testers. Rotate it after testing and keep the local helper in sync.
- Each tester signs in to their own Hevy account through **Link Hevy**. Never request their login, tokens or workout screenshots. The site password grants access to the test page only. Do not send anyone the launcher, local key files, OAuth credentials or an authenticated browser session.
- Ask for one familiar exercise comparison and one **Resync now**. No routine or exercise writes are needed. Testers can use **Manage data → Disconnect & delete** and revoke the integration separately in Hevy.

## What is configured

| Component | Current setup |
| --- | --- |
| Worker | `skilltree-test` on workers.dev. Preview URLs and Worker observability are disabled. Scheduled cleanup runs every ten minutes. |
| Private entry point | [private.mjs](../hevy-skilltree/cloudflare/private.mjs) runs before every asset and application route. It checks the configured HTTPS origin and HTTP Basic credentials, then passes requests to the app or the `ASSETS` binding. |
| Storage | `DB` points to the existing EU-jurisdiction D1 database named `skilltree-test`. Keep this binding and the storage key together to preserve existing records. |
| Worker variables | `HEVY_ENABLED=true` and `HEVY_ORIGIN` set to the private HTTPS origin without a trailing slash. |
| Worker secrets | `TEST_PASSWORD`, `HEVY_CLIENT_ID`, `HEVY_CLIENT_SECRET` and `HEVY_STORAGE_KEY` remain in Cloudflare. Changing the storage key breaks access to existing encrypted records. |
| GitHub Actions | The repository secret `SKILLTREE_CLOUDFLARE_API_TOKEN` supplies `CLOUDFLARE_API_TOKEN` only to the deployment step. Scope it to the single Cloudflare account with **Workers Scripts Edit** and **D1 Edit**. A local Wrangler login is independent of CI. |

## Which pushes deploy

| Change pushed to `main` | Result |
| --- | --- |
| Any file under `hevy-skilltree/`, including docs or marketing | Starts the workflow. The build uses the restricted checkout below. |
| Only `context/`, root files, workflow YAML or another project | Skips automatic deployment. |
| Skilltree and another project together | Runs once with only the selected Skilltree files in the working tree. |

Local edits and commits stay local until pushed. Other branches and pull requests do not deploy. To retry without another code change, open [Deploy private Skilltree test](https://github.com/luisarmada/hevylabs/actions/workflows/skilltree-test.yml), choose **Run workflow** and select `main`. The job verifies the repository and branch. Only one deployment runs at a time.

## What the runner does

1. Checks out only these paths relative to `hevy-skilltree/` — `*.cjs`, `cloudflare/`, `public/`, `tests/` and `docs/exercise-images.md`. It fails if another top-level project, a symlink or the marketing directory is present. GitHub reads the workflow from `.github/workflows/` separately.
2. Runs Node 24 tests, installs the locked Worker dependencies and runs `npm run verify`. [build.mjs](../hevy-skilltree/cloudflare/build.mjs) copies an explicit list of static files into `cloudflare/dist/`. Wrangler publishes the Worker bundle and this asset directory. The tests, context archive and marketing media stay out of the deployment.
3. [prepare-private.mjs](../hevy-skilltree/cloudflare/prepare-private.mjs) reads the existing Worker settings, checks the secret names, origin, enabled flag and EU database, then generates the ignored `cloudflare/wrangler.test.json`. It never creates a Worker or database.
4. Runs a private Wrangler dry run, applies pending remote D1 migrations and deploys with `--strict`. The Worker version message is `Skilltree <GitHub commit SHA>`. Review migration compatibility before pushing because migrations run before the Worker changes.
5. [check-private.mjs](../hevy-skilltree/cloudflare/check-private.mjs) checks `/`, `/auth.js`, `/api/session`, `/auth/login` and `/oauth/callback` without credentials. Each must return HTTP 401 with a Basic challenge and `Cache-Control: no-store`.

## Verify or troubleshoot

Run the same local checks from the repository root in PowerShell with Node 24. They use simulated Hevy responses and local storage. No Cloudflare login or live secrets are needed.

```powershell
Set-Location .\hevy-skilltree
node --test
Set-Location .\cloudflare
npm.cmd ci --no-audit --no-fund
npm.cmd run verify
```

- **No run appeared.** Compare the pushed branch and changed paths with the table above. For a workflow-only change, use the manual trigger on `main`.
- **Tests failed.** Fix the failing check before retrying. When adding an input, check the sparse checkout and asset list. Node discovers files named `*-test.mjs` as tests, so keep that suffix for test files.
- **Target verification failed.** Check the GitHub secret name, account scope, Worker bindings and D1 jurisdiction. Use the project’s pinned Wrangler for local diagnostics. Avoid `npm run release` and `wrangler.live.json` for this site. They target the separate configuration in the [general deployment guide](../hevy-skilltree/docs/cloudflare.md).
- **Deployment or live checks failed.** Inspect the last successful step, active Cloudflare version and D1 migration state. A failed post-deploy check can leave a new version serving traffic. If anonymous access succeeds, restrict access immediately and restore the last known private version after checking schema compatibility. A Worker rollback leaves D1 migrations in place.
- **Confirm success.** Match the active Worker version message to the last successful deployment SHA. Check the password prompt in a fresh browser and the app in the existing signed-in browser. A fresh browser can report `configured: true` and `connected: false` after the password prompt until the user completes Hevy OAuth.
