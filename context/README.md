# HevyLabs project context

Start with [HANDOFF.md](HANDOFF.md) for the current project state and the two deployment guides below. This folder contains working notes and an older migration archive. Changes confined to `context/` skip the Skilltree deployment workflow.

## Continue on another PC

Clone [luisarmada/hevylabs](https://github.com/luisarmada/hevylabs) and open its root in Codex. Ask Codex to read the handoff, check the current branch and working tree, and compare the [private workflow runs](https://github.com/luisarmada/hevylabs/actions/workflows/skilltree-test.yml) and active public Worker version with the code. Each Worker has its own EU D1 database. The archive is optional for development.

- **Skilltree** — [Overview](../hevy-skilltree/README.md), [development](../hevy-skilltree/docs/development.md), [testing](../hevy-skilltree/docs/testing.md) and [local Hevy login](../hevy-skilltree/docs/hevy-login.md).
- **Public site** — [Open Skilltree](https://skilltree.luisarmada.workers.dev/) or follow the [manual release guide](cloudflare-public.md). No password is required. Hevy linking is disabled.
- **Private testing** — [Tester access and operations](cloudflare-testing.md) and [automatic GitHub Actions deployment](../.github/workflows/skilltree-test.yml). Hevy linking is enabled.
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
