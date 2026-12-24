# HevyLabs handoff | 24 December 2026

[**Public Skilltree**](https://skilltree.luisarmada.workers.dev/) opens without a password. Visitors can explore the tree, track progress and build routines locally. **Hevy sign-in is disabled on the public site.** The separate private site supports real Hevy accounts behind a password.

## Pick up here

1. Open [luisarmada/hevylabs](https://github.com/luisarmada/hevylabs) at the repository root. Run `git status -sb` and `git log -5 --oneline`. A Git commit or a push by itself does not identify the active public version.
2. Read [public releases](cloudflare-public.md) and [private testing](cloudflare-testing.md). Reuse the two existing Workers and their separate EU D1 databases. Keep public Hevy linking disabled pending approval.
3. The next step is a small round of [Discord testing](Posts.md) on the private site. Use the [tester access notes](cloudflare-testing.md#invite-a-tester). Confirm remaining capacity before invitations. Review [testing](../hevy-skilltree/docs/testing.md) and [compliance](../hevy-skilltree/docs/compliance.md) before wider access. The Discord post and request about the proposed custom domain are drafts.

## Deployment checkpoint

Both sites were verified with [`0838991`](https://github.com/luisarmada/hevylabs/commit/08389910de933e4e9d96336f4e4f87298a0ab5cb). The sync update passed 69 app tests, 7 Worker tests and smoke checks. The menu now shows **Syncing…**, **Resync now**, **Resyncing…** and the last sync time. The non-interactive **Syncing data…** badge shows below the closed menu during account sync. It was checked with a simulated login on desktop and mobile. Real account feedback is still useful.

| Site | Last verified release | How it updates |
| --- | --- | --- |
| Public | `skilltree` version `2ba529a1-176c-44cb-8dfd-10110fe98cd7` | [Manual Wrangler release](cloudflare-public.md) from a tested checkout |
| Private | `skilltree-test` version `6962887a-621f-46a0-921c-7567e6de8992` | [GitHub Actions run 51471280655](https://github.com/luisarmada/hevylabs/actions/runs/51471280655) |

A push to `main` that touches `hevy-skilltree/**` triggers the private workflow. Only Skilltree build inputs and tests are checked out. Context-only pushes deploy neither site. Check the [latest run](https://github.com/luisarmada/hevylabs/actions/workflows/skilltree-test.yml) and Cloudflare’s active versions for newer releases.

## Keep in mind

- Preserve offline use and the [local Node server](../hevy-skilltree/docs/development.md). Local [Hevy sign-in](../hevy-skilltree/docs/hevy-login.md), browser storage and hosted sessions are separate. Keep credentials, account links, Wrangler state and personal data out of Git and chat.
- [Launch materials](../hevy-skilltree/marketing/README.md) and [draft posts](Posts.md) still need review. Check the audience, Hevy permissions, rules, privacy and placeholders before publishing. The [Loop concept](loop/product.md) remains a separate proposal.
- The [migration archive](README.md#restore-the-migration-package) preserves the older planning and media snapshot from `92c2e84`. Use the current checkout for code and deployment instructions. The original capture tooling stayed on the old PC. These notes summarize the Marketing Plan, Hevy Labs competition research, localhost work and private testing.
