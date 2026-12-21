## Changes

### [#1312](https://github.com/LFDT-Verii/core/pull/1312) Security updates to dependencies

`@verii/endpoints-credential-types-registrar`, `@verii/endpoints-event-processing` and `@verii/endpoints-organizations-registrar` require `@fastify/swagger-ui` 6.1.5 (CVE-2026-133273). `@verii/error-aggregation` requires `@sentry/node` 11.11.0, whose bundler plugin uses patched `glob` and `minimatch`.

Update your lockfile to the patched versions below, and apply the `ethers>ws` override where you use `ethers`:

- `mongodb` 7.9.0 (CVE-2026-126837, CVE-2026-119179, CVE-2026-126835), used by `@verii/agentdb-cli` and the packages that take `mongodb` as a peer.
- `ws` 8.23.4 under `ethers` (GHSA-37g9-w4hg-h9qr, GHSA-rx28-c24h-x234, GHSA-w7p6-25gg-jppr, GHSA-8862-65x6-997w, GHSA-25qv-j4h4-x525), used by `@verii/base-contract-io`, `@verii/blockchain-functions`, `@verii/metadata-registration` and `@verii/contracts-deployment`. `ethers` pins `ws` exactly, even in 6.18.0. With pnpm, the override is `"ethers>ws": "8.23.4"`.
- `@fastify/static` 10.1.12 under `@fastify/swagger-ui` (CVE-2026-130811).
- `cross-spawn` 7.1.2 under `argon2` (CVE-2026-137197, CVE-2026-137198, CVE-2026-137199), used by `@verii/crypto`.
- `semver` 7.8.6 under `jsonwebtoken` (CVE-2026-137201), used by `@verii/aws-clients`.
- `auth0` 4.37.2, the legacy client under `auth0` 7, which rejects dot-segment path parameters. `@verii/endpoints-organizations-registrar` uses it.
- `react-router` and `react-router-dom` 7.18.5 (CVE-2026-139995, CVE-2026-139996), in apps that use `@verii/components-organizations-registrar`.

Those apps should also run `react-admin` 5.15.6 or later. 5.15.5 installs `decode-uri-component` 0.2.2 (CVE-2026-118664, CVE-2026-45822) through `query-string`, and no fix fits that range. Later releases don't use `query-string`.

## Backward incompatibilities

- `mongodb` 7.8.0 and later ignore the experimental `timeoutMS` and `timeoutMode` options. A connection string that sets `timeoutMS` still connects, but operations no longer time out because of it. Set per-stage timeouts instead: `serverSelectionTimeoutMS`, `waitQueueTimeoutMS` or `socketTimeoutMS`.
