## Changes

### [#1312](https://github.com/LFDT-Verii/core/pull/1312) Security updates to dependencies

Platform 1.4.2 has no code changes. It moves two dependencies to security releases and is built and tested with patched releases of other third-party packages.

New minimum versions:

- `@fastify/swagger-ui` `^6.1.5` (CVE-2026-133273), in `@verii/endpoints-credential-types-registrar`, `@verii/endpoints-event-processing` and `@verii/endpoints-organizations-registrar`.
- `@sentry/node` `^11.11.0`, in `@verii/error-aggregation`. Its bundler plugin moves from `glob` 13 and `minimatch` 10 to `glob` 14.0.9 and `minimatch` 11.0.19, which fix five CVEs.

The other packages fit the ranges Platform's packages already declare, so an app gets them when it updates its lockfile. An app that locks an older release should move to at least these:

- `mongodb` 7.9.0 (CVE-2026-126837, CVE-2026-119179, CVE-2026-126835), used by `@verii/agentdb-cli` and the packages that take `mongodb` as a peer.
- `ws` 8.23.4 under `ethers` (GHSA-37g9-w4hg-h9qr, GHSA-rx28-c24h-x234, GHSA-w7p6-25gg-jppr, GHSA-8862-65x6-997w, GHSA-25qv-j4h4-x525), used by `@verii/base-contract-io`, `@verii/blockchain-functions`, `@verii/metadata-registration` and `@verii/contracts-deployment`. `ethers` pins `ws` exactly, even in 6.18.0, so an app needs an override, such as pnpm's `"ethers>ws": "8.23.4"`.
- `@fastify/static` 10.1.12 under `@fastify/swagger-ui` (CVE-2026-130811).
- `cross-spawn` 7.1.2 under `argon2` (CVE-2026-137197, CVE-2026-137198, CVE-2026-137199), used by `@verii/crypto`.
- `semver` 7.8.6 under `jsonwebtoken` (CVE-2026-137201), used by `@verii/aws-clients`.
- `auth0` 4.37.2, the legacy client under `auth0` 7, which rejects dot-segment path parameters. `@verii/endpoints-organizations-registrar` uses it.
- `react-router` and `react-router-dom` 7.18.5 (CVE-2026-139995, CVE-2026-139996), in apps that use `@verii/components-organizations-registrar`.

## Backward incompatibilities

- An app that pins `@sentry/node` below 11.11.0 or `@fastify/swagger-ui` below 6.1.5 has to update them to install these packages. Both are minor or patch releases.
- `mongodb` 7.8.0 and later ignore the experimental `timeoutMS` and `timeoutMode` options. A connection string that sets `timeoutMS` still connects, but operations no longer time out because of it. Use `serverSelectionTimeoutMS`, `waitQueueTimeoutMS` or `socketTimeoutMS` instead.
