# Local Hevy sign-in

Use Node.js 22.13 or newer. This is a local development server. No npm install, personal API key, database or webhook is needed.

## Register the app

1. Sign in at [Hevy Developers](https://developers.hevy.com/) with the account that will manage the integration. Create an OAuth app for Hevy Skilltree. Describe it as an independent calisthenics skill tracker.
2. Register exactly `http://localhost:3000/oauth/callback` as the redirect URI. The app home is `http://localhost:3000`. If the portal requires HTTPS, see below.
3. For this build select only `read-workout`, `modify-exercise` and `modify-routine`. Exercise modification includes reading exercises and access to pinned notes. Skilltree reads and adds missing pinned demo notes for linked custom exercises on confirmation or manual sync. Routine management covers routines and folders. Reconnect after permission changes. Registration determines the permissions displayed by Hevy. See [authentication and scopes](https://developers.hevy.com/authentication).
4. Review the [developer terms](https://developers.hevy.com/terms) and save the app. Copy its client ID and secret into the local file described below. Keep the secret out of screenshots, chats and version control.

## Configure and run

From the hevy-skilltree directory, open or create `.env` next to `server.cjs`. The .gitignore rule covers this file. Never put it inside the static client directory.

```dotenv
HEVY_CLIENT_ID=replace_with_client_id
HEVY_CLIENT_SECRET=replace_with_client_secret
```

Save and run the following in PowerShell.

```powershell
Set-Location C:\Users\Luis\Documents\GitHub\hevylabs\hevy-skilltree
node server.cjs
```

Leave the terminal running. Restart with Ctrl+C and the same command after changing credentials. Existing process environment variables override file values.

## Verify

1. Open [localhost](http://localhost:3000) in a browser. Use the same hostname throughout. Opening index.html directly still runs the offline prototype.
2. Open the top-left menu and select **Link Hevy**. Only enter credentials on Hevy's own site. Grant access. After returning, the menu should show your username. The server reads the exercise catalogue and supplies images only for the [35 audited matches](exercise-images.md). Thumbnail URLs are cached in memory per session for 30 minutes. A dumbbell indicates unavailable artwork. Similar poses can share artwork only.
3. Look for verified thumbnails and check the last sync time under **Auto-mark achieved**. Select **Recheck now** to run another check before the next day.
4. Refresh, then sign out. Manual achievements and themes remain local to this browser origin and are shared by accounts using it. They do not migrate from a file URL. Open a verified skill to check your last three sessions. Reopen after a minute to refresh. Automatic checks default to on after sign-in. Turn off Auto-mark achieved to use only manual progress. This setting is hidden when signed out.

## Troubleshooting and deployment limits

- **Redirect mismatch** — Check the exact protocol, hostname, port and path, with no trailing slash. Retry from the menu in the same browser with cookies enabled. Sign-in attempts expire after ten minutes.
- **HTTPS only** — If local HTTP registration is rejected, use a trusted development HTTPS proxy forwarding to 127.0.0.1:3000 with the original Host header. Set `HEVY_ORIGIN=https://your-development-host` without a path or trailing slash in .env. Register that origin plus `/oauth/callback` and start the flow at that HTTPS origin. Keep callback query strings out of proxy logs.
- **Token exchange failed** — Check the client credentials belong to this OAuth app and restart the server. A personal API key will not work here.
- **Permission denied** — Check the registered scopes above. Decline unexpected scopes. Routine saves and custom exercise creation require confirmation.
- **Custom exercise links** — Keep `.skilltree-links/` on persistent storage next to `server.cjs`. The server stores exercise names, template IDs, the routine ID, saved exercise selections and substitutions in a separate encrypted file per account until disconnect or 30 days after the latest login. File names use a hash of the Hevy user ID, falling back to the username if the ID is unavailable. Switching browsers on the same server keeps the links. Browser progress reset leaves them intact. The catalogue check skips missing templates and incompatible tracking types. If catalogue access fails, reload once access is restored.
- **Session lifetime** — The server saves rotating OAuth tokens in the encrypted account file and a random session identifier in an HttpOnly SameSite=Lax cookie. Each login lasts up to 30 days. Restart the same single server with the same credentials and storage key. The first API request checks authorisation before returning cached data. Sign-out clears this session and its tokens. Sessions created by the previous in-memory build need one fresh login. See [disconnection and retention](compliance.md) for deletion and provider revocation.
- **Before public release** — Use HTTPS, review production session storage, data deletion and privacy, and complete Hevy's integration review. [Hevy's overview](https://developers.hevy.com/) describes the initial ten-account testing limit.

Run `node --test tests/auto.test.cjs tests/auth.test.cjs tests/history.test.cjs tests/images.test.cjs tests/skills.test.cjs tests/routine.test.cjs` to test with simulated provider responses and no credentials.
