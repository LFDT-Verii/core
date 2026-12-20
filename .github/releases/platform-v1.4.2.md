## Changes

### [#1312](https://github.com/LFDT-Verii/core/pull/1312) Built and tested with patched dependencies

Platform 1.4.2 has no code changes. It is built and tested with the patched releases of the third-party packages below. Each one is inside the range Platform's packages already declare, so an app gets it when it updates its lockfile. An app that locks an older release should move to at least these:

- `mongodb` 7.9.0 (CVE-2026-126837, CVE-2026-119179, CVE-2026-126835), used by `@verii/agentdb-cli` and the packages that take `mongodb` as a peer.
- `ws` 8.23.4 under `ethers` (GHSA-37g9-w4hg-h9qr, GHSA-rx28-c24h-x234, GHSA-w7p6-25gg-jppr, GHSA-8862-65x6-997w, GHSA-25qv-j4h4-x525), used by `@verii/base-contract-io`, `@verii/blockchain-functions`, `@verii/metadata-registration` and `@verii/contracts-deployment`. `ethers` pins `ws` exactly, even in 6.18.0, so an app needs an override, such as pnpm's `"ethers>ws": "8.23.4"`.
- `@fastify/static` 10.1.12 under `@fastify/swagger-ui` (CVE-2026-130811). It brings `glob` 14.0.9 and `minimatch` 11.0.19, which fix five more CVEs. The endpoints packages and `@verii/server-provider` load it.
- `cross-spawn` 7.1.2 under `argon2` (CVE-2026-137197, CVE-2026-137198, CVE-2026-137199), used by `@verii/crypto`.
- `semver` 7.8.6 under `jsonwebtoken` (CVE-2026-137201), used by `@verii/aws-clients`.
- `auth0` 4.37.2, the legacy client under `auth0` 7, which rejects dot-segment path parameters. `@verii/endpoints-organizations-registrar` uses it.
- `react-router` and `react-router-dom` 7.18.5 (CVE-2026-139995, CVE-2026-139996), in apps that use `@verii/components-organizations-registrar`.

## Backward incompatibilities

- None in Platform's packages.
- `mongodb` 7.8.0 and later ignore the experimental `timeoutMS` and `timeoutMode` options. A connection string that sets `timeoutMS` still connects, but operations no longer time out because of it. Use `serverSelectionTimeoutMS`, `waitQueueTimeoutMS` or `socketTimeoutMS` instead.
