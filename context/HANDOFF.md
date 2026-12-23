# HevyLabs handoff | 23 December 2026

**Skilltree is live for private testing.** Hevy OAuth sign-in worked on the hosted site. The password gate, EU database and automatic deployments are in place. Keep the test site private. Public launch, invitations and posting remain separate decisions.

## Pick up here

1. Open [luisarmada/hevylabs](https://github.com/luisarmada/hevylabs) at the repository root. Run `git status -sb` and `git log -5 --oneline`. Check the [latest workflow run](https://github.com/luisarmada/hevylabs/actions/workflows/skilltree-test.yml) before assuming which commit is live.
2. Read the [private Cloudflare guide](cloudflare-testing.md) for access, deployment scope, verification and recovery. Reuse the existing `skilltree-test` Worker and D1 database. The general [Cloudflare guide](../hevy-skilltree/docs/cloudflare.md) describes a separate manual release path.
3. Resume testing [Hevy Skilltree](../hevy-skilltree/README.md) in the signed-in browser. Check returning sessions, exercise thumbnails and a real history comparison. Confirm the intended test routine before making changes in Hevy. Review [testing](../hevy-skilltree/docs/testing.md) and [compliance](../hevy-skilltree/docs/compliance.md) before expanding access.

## Deployment checkpoint

- [`25085fd`](https://github.com/luisarmada/hevylabs/commit/25085fd675bb497e961ad042fe28deda3a46dbe7) added the private deployment workflow. [`7a76b88`](https://github.com/luisarmada/hevylabs/commit/7a76b88ece09835566873a993a8b0a5e9b718057) fixed a random match in a storage test. The [first successful run](https://github.com/luisarmada/hevylabs/actions/runs/51464418669) preserved the existing Hevy session.
- The [latest run checked](https://github.com/luisarmada/hevylabs/actions/runs/51465253165) deployed `3d2f0f9`. All 67 app tests, 7 Worker tests, local smoke checks and live password checks passed. No D1 migrations were pending.
- Git commits and pushes are explicit. Once a push reaches `main` with changes under `hevy-skilltree/**`, GitHub Actions tests and deploys automatically. A change only under `context/` skips deployment. The build excludes other projects and marketing media.

## Keep in mind

- Preserve offline use and the [local Node server](../hevy-skilltree/docs/development.md). Local [Hevy sign-in](../hevy-skilltree/docs/hevy-login.md), browser storage and hosted sessions are separate. Keep credentials, account links, Wrangler state and personal data out of Git and chat.
- [Launch materials](../hevy-skilltree/marketing/README.md) and [draft posts](Posts.md) still need review. Check the audience, Hevy permissions, rules, privacy and placeholders before publishing. The [Loop concept](loop/product.md) remains a separate proposal.
- The [migration archive](README.md#restore-the-migration-package) preserves the older planning and media snapshot from `92c2e84`. Use the current checkout for code and deployment instructions. The original capture tooling stayed on the old PC. These notes summarize the Marketing Plan, Hevy Labs competition research, localhost work and private testing.
