# Public Skilltree releases

[Open Skilltree](https://skilltree.luisarmada.workers.dev/) · [Privacy](https://skilltree.luisarmada.workers.dev/privacy) · [Private testing](cloudflare-testing.md)

The public site runs on the **skilltree** Worker. It opens without a password and offers browser-local progress and routine building. **Hevy linking is disabled** pending approval. The Link Hevy dialog explains that linking is unavailable. Account sync and writes to Hevy can be tested on the private site.

| Setting | Public site | Private test site |
| --- | --- | --- |
| Worker and EU D1 database | `skilltree` | `skilltree-test` |
| Entry point | `worker.mjs` | `private.mjs` with HTTP Basic authentication |
| Generated config | `wrangler.live.json` | `wrangler.test.json` |
| Hevy | `HEVY_ENABLED=false`, no secrets | Enabled with private Worker secrets |
| Release | Manual Wrangler deployment | [Actions](../.github/workflows/skilltree-test.yml) on matching pushes to main or a manual run |

Both configurations are ignored by Git. The public Worker serves the assets from `cloudflare/dist/` and handles API and OAuth routes. The [build](../hevy-skilltree/cloudflare/build.mjs) includes only the intended static files. Preview URLs and observability are off. A cleanup trigger runs every ten minutes.

## Release a tested commit

Start in the repository root with PowerShell, Node 24 and npm. Choose the commit that passed [the test workflow](https://github.com/luisarmada/hevylabs/actions/workflows/skilltree-test.yml). Check for uncommitted code and verify the diff if later commits only changed context. Run one block at a time and stop on any error. The commands use the pinned Wrangler in this project.

```powershell
git status -sb
$sha = git rev-parse HEAD
Set-Location .\hevy-skilltree
node --test
Set-Location .\cloudflare
npm.cmd ci --no-audit --no-fund
npm.cmd run verify
npx.cmd --no-install wrangler whoami
```

Sign in with `npx.cmd --no-install wrangler login` if needed. Confirm the account owns the `luisarmada` workers.dev subdomain and that you can deploy Workers and access D1. The Actions token stays in GitHub.

### Resolve the existing database

Use the exact name and EU jurisdiction. The base `wrangler.json` contains a placeholder ID. Running `d1 info skilltree` against that file can fail. This lookup uses the account inventory and works on a fresh checkout. Do not create another database or copy the test config.

```powershell
$site = 'https://skilltree.luisarmada.workers.dev'
$databases = npx.cmd --no-install wrangler d1 list --json | Out-String | ConvertFrom-Json
$db = @($databases | Where-Object { $_.name -ceq 'skilltree' })
if ($LASTEXITCODE -ne 0 -or $db.Count -ne 1 -or !$db[0].uuid -or $db[0].jurisdiction -ne 'eu') {
    throw 'Check the Cloudflare account and the existing EU skilltree database'
}
node configure.mjs $db[0].uuid $site disabled
if ($LASTEXITCODE -ne 0) { throw 'Unable to configure the public site' }
$cfg = 'wrangler.live.json'
$c = Get-Content -Raw $cfg | ConvertFrom-Json
if ($c.name -ne 'skilltree' -or $c.main -ne 'worker.mjs' -or
    $c.vars.HEVY_ORIGIN -ne $site -or $c.vars.HEVY_ENABLED -ne 'false' -or
    $c.d1_databases[0].database_id -ne $db[0].uuid) { throw 'Wrong release target' }
npx.cmd --no-install wrangler deploy -c $cfg --dry-run
npx.cmd --no-install wrangler d1 migrations list DB --remote -c $cfg
```

### Publish manually

Confirm the dry run lists `DB (skilltree)`, the public origin and disabled linking. Review any pending SQL for compatibility with the currently deployed Worker. The next block changes the public site. Apply migrations first, then deploy and record the version ID.

```powershell
npx.cmd --no-install wrangler d1 migrations apply DB --remote -c $cfg
if ($LASTEXITCODE -ne 0) { throw 'Migration failed' }
npx.cmd --no-install wrangler deploy -c $cfg --strict --message "Public Skilltree $sha (Hevy linking disabled)"
```

### Verify both sites

- Confirm the active public deployment message matches the release SHA in Cloudflare. Open the homepage, a skill, the routine builder and the privacy page in a fresh browser. No password prompt should appear.
- Run `Invoke-RestMethod "$site/api/session"`. Both `connected` and `configured` should be false. The public Worker should have no secrets. Unauthenticated requests to the private site should still receive HTTP 401.
- If a release fails, check which version is serving and which migrations ran. Restore a compatible previous Worker version in Cloudflare if necessary. A [Worker rollback](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) leaves D1 changes in place.

## Enabling Hevy later

Treat this as a separate release decision. Confirm [Hevy approval](https://developers.hevy.com/terms), audience, permissions, privacy and the exact public callback `https://skilltree.luisarmada.workers.dev/oauth/callback`. Preserve access for private testing. Follow the [Hevy configuration steps](../hevy-skilltree/docs/cloudflare.md) with dedicated public secrets and a new storage key. Update this guide before the next release because the commands above explicitly disable linking.
