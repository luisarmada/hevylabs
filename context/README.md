# HevyLabs project context

Start with [HANDOFF.md](HANDOFF.md) for the current project state and [private Cloudflare testing](cloudflare-testing.md) for the hosted site, automatic deployment and recovery. This folder contains working notes and an older migration archive. Changes confined to `context/` skip the Skilltree deployment workflow.

## Continue on another PC

Clone [luisarmada/hevylabs](https://github.com/luisarmada/hevylabs) and open its root in Codex. Ask Codex to read the handoff, check the current branch and working tree, and compare the [last successful deployment](https://github.com/luisarmada/hevylabs/actions/workflows/skilltree-test.yml) with the code. Use the existing Worker and EU D1 database. The archive is optional for development.

- **Skilltree** — [Overview](../hevy-skilltree/README.md), [development](../hevy-skilltree/docs/development.md), [testing](../hevy-skilltree/docs/testing.md) and [local Hevy login](../hevy-skilltree/docs/hevy-login.md).
- **Private testing** — [Operations guide](cloudflare-testing.md) and [GitHub Actions workflow](../.github/workflows/skilltree-test.yml). The [general Cloudflare guide](../hevy-skilltree/docs/cloudflare.md) covers a separate manual deployment.
- **Launch planning** — [Compliance](../hevy-skilltree/docs/compliance.md), [current media and launch plan](../hevy-skilltree/marketing/README.md) and [draft copy](Posts.md).
- **Loop** — [Product brief](loop/product.md) and [implementation plan](loop/implementation-plan.md) for a separate proposed utility.

## Restore the migration package

The three archive parts preserve the 23 December 2026 snapshot associated with `92c2e84`. For current deployment instructions, use the Markdown files in this checkout.

From the repository root on Windows, run this in PowerShell.

```powershell
.\context\Restore.ps1
```

The script joins the three ZIP parts in order, verifies SHA-256 and extracts into HevyLabs-20261223 under Documents. It stops if the destination already exists. Open Skilltree launch/Start here.html there for media previews and the posting schedule. The package also includes marketing assets, screenshots, icon reviews and planning files.

On other systems, concatenate the parts in numeric order and unzip the result.

```sh
cat context/HevyLabs-context-20261223.zip.00[123] > HevyLabs-context-20261223.zip
unzip HevyLabs-context-20261223.zip -d HevyLabs-20261223
```

The package excludes credentials, local account links, browser data and capture tooling. Configure credentials privately using [the login guide](../hevy-skilltree/docs/hevy-login.md).
