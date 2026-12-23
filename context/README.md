# HevyLabs project context

Start with [the handoff](HANDOFF.md). This snapshot from 23 December 2026 accompanies commit 92c2e84. Check later commits for changes. It summarizes past conversations and does not import chat history.

## Continue on another PC

Clone the repository and open its root in Codex. Ask Codex to read context/HANDOFF.md, check the current code and review [development](../hevy-skilltree/docs/development.md) and [testing](../hevy-skilltree/docs/testing.md) before making changes.

The active product is [Hevy Skilltree](../hevy-skilltree/README.md). Review [Cloudflare](../hevy-skilltree/docs/cloudflare.md) and [compliance](../hevy-skilltree/docs/compliance.md) before launch. The [launch copy](Posts.md) is a draft. The separate Loop concept has a [product brief](loop/product.md) and [implementation plan](loop/implementation-plan.md).

## Restore the migration package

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
