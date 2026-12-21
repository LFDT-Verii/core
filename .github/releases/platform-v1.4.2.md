## Changes

### [#1312](https://github.com/LFDT-Verii/core/pull/1312) Servers start with @fastify/swagger-ui 6.1.5

`@fastify/swagger-ui` 6.1.5 removed `fastify.swaggerCSP`. On that release, `@verii/server-provider` 1.4.1 and earlier fail to start with `TypeError: Cannot read properties of undefined (reading 'script')`. 1.4.2 starts with every 6.x release and sends the same Content-Security-Policy.

### [#1312](https://github.com/LFDT-Verii/core/pull/1312) Security updates to dependencies

`@verii/endpoints-credential-types-registrar`, `@verii/endpoints-event-processing` and `@verii/endpoints-organizations-registrar` require `@fastify/swagger-ui` 6.1.5 (CVE-2026-133273). `@verii/error-aggregation` requires `@sentry/node` 11.11.0, whose bundler plugin moves to `glob` 14.

Update your lockfile to the patched versions below, and apply the `ethers>ws` override where you use `ethers`:

- `mongodb` 7.9.0 (CVE-2026-126837, CVE-2026-119179, CVE-2026-126835), used by `@verii/agentdb-cli` and the packages that take `mongodb` as a peer.
- `ws` 8.23.4 under `ethers` (GHSA-37g9-w4hg-h9qr, GHSA-rx28-c24h-x234, GHSA-w7p6-25gg-jppr, GHSA-8862-65x6-997w, GHSA-25qv-j4h4-x525), used by `@verii/base-contract-io`, `@verii/blockchain-functions`, `@verii/metadata-registration` and `@verii/contracts-deployment`. `ethers` pins `ws` exactly, even in 6.18.0. With pnpm, the override is `"ethers>ws": "8.23.4"`.
- `@fastify/static` 10.1.12 under `@fastify/swagger-ui` (CVE-2026-130811).
- `glob` 14.0.9 and `minimatch` 11.0.19 under `@fastify/static` and `@sentry/node` (CVE-2026-118773, CVE-2026-137196, CVE-2026-144291, CVE-2026-118764, CVE-2026-140006). Their ranges still accept affected releases.
- `cross-spawn` 7.1.2 under `argon2` (CVE-2026-137197, CVE-2026-137198, CVE-2026-137199), used by `@verii/crypto`.
- `semver` 7.8.6 under `jsonwebtoken` (CVE-2026-137201), used by `@verii/aws-clients`.
- `auth0` 4.37.2, the legacy client under `auth0` 7, which rejects dot-segment path parameters. `@verii/endpoints-organizations-registrar` uses it.

Apps that use `@verii/components-organizations-registrar` also need:

- `react-router` and `react-router-dom` 7.18.5 (CVE-2026-139995, CVE-2026-139996).
- `react-admin` 5.15.6 or later. 5.15.5 installs `decode-uri-component` 0.2.2 (CVE-2026-118664, CVE-2026-45822) through `query-string`, and no fix fits that range. Later releases don't use `query-string`.
- `dompurify` 3.5.0 under `react-admin` (CVE-2026-144292, CVE-2026-140391).

## Backward incompatibilities

- `mongodb` 7.8.0 and later ignore the experimental `timeoutMS` and `timeoutMode` options. A connection string that sets `timeoutMS` still connects, but operations no longer time out because of it. Set per-stage timeouts instead: `serverSelectionTimeoutMS`, `waitQueueTimeoutMS` or `socketTimeoutMS`.
