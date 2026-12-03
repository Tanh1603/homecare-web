# Web CI

GitHub Actions runs `.github/workflows/ci.yml` on every pull request, push and manual dispatch. The Ubuntu runner uses Node 24 and pnpm 12.10.1 (matching `packageManager`), installs the frozen lockfile, runs ESLint, Next type generation, TypeScript, the complete `pnpm test` script and the production build.

`NEXT_BUILD_STANDALONE=true` enables the existing standalone build mode. Static assets and `public/` are copied into that output before packaging. Download `web-standalone-ci-<commit>` under **Actions → Web CI → run → Artifacts**. Extract its tarball and run `node server.js` to inspect the packaged server. Artifacts are retained for 14 days.

The workflow uses explicit dummy public Supabase/API configuration, with no repository secrets. Its output verifies compilation and packaging; authentication and API features require a real test environment. `NEXT_PUBLIC_*` values are embedded at build time: rebuild with the intended environment before deployment, rather than changing these values only when starting this CI artifact. Never put a service-role key in public build variables.

The production build uses Next's font loader and needs outbound access to Google Fonts. Playwright journeys that need live users/backend are not included in this secret-free CI job. Add an isolated test environment before enabling those E2E checks.

For branch protection, require `Lint, test and standalone build` after the first run. Live deployment and branch protection setup are deferred.

Local equivalents, from this repository on Windows:

```powershell
pnpm.cmd install --frozen-lockfile
pnpm.cmd lint
pnpm.cmd exec next typegen
pnpm.cmd exec tsc --noEmit
pnpm.cmd test
pnpm.cmd build
```
