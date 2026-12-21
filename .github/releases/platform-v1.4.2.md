## Changes

### [#1312](https://github.com/LFDT-Verii/core/pull/1312) Servers start with @fastify/swagger-ui 6.1.5

`@fastify/swagger-ui` 6.1.5 removed `fastify.swaggerCSP`. On that release, `@verii/server-provider` 1.4.1 and earlier fail to start with `TypeError: Cannot read properties of undefined (reading 'script')`. 1.4.2 starts with every 6.x release and sends the same Content-Security-Policy.

### [#1319](https://github.com/LFDT-Verii/core/pull/1319) The KMS signs raw bytes

`@verii/db-kms` adds `kms.signBytes(data, keyId, alg)`, which signs bytes with a stored key and returns the signature in JWS form, for `ES256`, `ES256K` and `RS256`. It rejects other algorithms, and an algorithm that doesn't match the key. `@verii/jwt` exports `algFromJwk(jwk)`, which gives a JWK's JWS algorithm. The Credentialing Hub needs both for `@openid4vc` 0.11, whose signing callbacks sign the JWS signing input.

### [#1312](https://github.com/LFDT-Verii/core/pull/1312) Security updates to dependencies

New minimum versions:

- `fastify` 5.12.10 (CVE-2026-133326, CVE-2026-135218 and CVE-2026-154395, and three more) and `@fastify/swagger-ui` 6.1.5 (CVE-2026-133273), in `@verii/endpoints-credential-types-registrar`, `@verii/endpoints-event-processing` and `@verii/endpoints-organizations-registrar`.
- `@fastify/multipart` 10.1.9 (CVE-2026-124289, CVE-2026-117531), in `@verii/endpoints-credential-types-registrar`.
- `undici` 7.30.4 (CVE-2026-141996 and eighteen more), in `@verii/http-client`.
- `@fastify/cors` 11.4.0 (CVE-2026-120215), in `@verii/fastify-plugins`.
- `qs` 6.16.2 (CVE-2026-110910), in `@verii/rest-queries`, which now takes a range instead of an exact version.
- `mongodb` 7.9.1 (CVE-2026-126837, CVE-2026-119179, CVE-2026-126835, CVE-2026-129930, CVE-2026-129929), in `@verii/agentdb-cli`. The packages that take `mongodb` as a peer accept it too.
- `@sentry/node` 11.11.0, in `@verii/error-aggregation`. Its bundler plugin moves to `glob` 14.

Update your lockfile to the patched versions below, and apply the `ethers>ws` override where you use `ethers`:

- `ws` 8.23.4 under `ethers` (GHSA-37g9-w4hg-h9qr, GHSA-rx28-c24h-x234, GHSA-w7p6-25gg-jppr, GHSA-8862-65x6-997w, GHSA-25qv-j4h4-x525), used by `@verii/base-contract-io`, `@verii/blockchain-functions`, `@verii/metadata-registration` and `@verii/contracts-deployment`, and by apps on the wallet SDK through `@verii/vc-checks`. `ethers` pins `ws` exactly, even in 6.18.0. With pnpm, the override is `"ethers>ws": "8.23.4"`.
- `@fastify/static` 10.1.12 (CVE-2026-130811), `glob` 14.0.9 and `minimatch` 11.0.19 (CVE-2026-118773, CVE-2026-137196, CVE-2026-144291, CVE-2026-118764, CVE-2026-140006) under `@fastify/swagger-ui` and `@sentry/node`. Their ranges still accept affected releases.
- `@fastify/busboy` 3.2.7 under `@fastify/multipart` (CVE-2026-135275, CVE-2026-124724, CVE-2026-128835, and two more).
- `@fastify/proxy-addr` 5.1.3 under `fastify` (CVE-2026-121192).
- `fast-jwt` 6.3.8 under `@fastify/jwt` and `undici-oidc-interceptor` (GHSA-x5p4-mc3j-gqf5), used by `@verii/auth` and `@verii/http-client`.
- `cross-spawn` 7.1.2 under `argon2` (CVE-2026-137197, CVE-2026-137198, CVE-2026-137199), used by `@verii/crypto`.
- `semver` 7.8.6 under `jsonwebtoken` (CVE-2026-137201) and `form-data` 4.0.7 under `axios` (CVE-2026-145492), used by `@verii/aws-clients`.
- `auth0` 4.37.2, the legacy client under `auth0` 7, which rejects dot-segment path parameters. `@verii/endpoints-organizations-registrar` uses it.

Apps that use `@verii/components-organizations-registrar` also need:

- `react-router` and `react-router-dom` 7.18.5 (CVE-2026-139995, CVE-2026-139996).
- `react-admin` 5.15.6 or later, and the same release of every `ra-*` package the app depends on directly, such as `ra-core`. `ra-core` 5.15.5 installs `decode-uri-component` 0.2.2 (CVE-2026-118664, CVE-2026-45822) through `query-string`, and no fix fits that range. Check that `query-string` is gone from the lockfile.
- `dompurify` 3.5.0 under `react-admin` (CVE-2026-144292, CVE-2026-140391).

### [#1320](https://github.com/LFDT-Verii/core/pull/1320) `@verii/crypto` no longer depends on `elliptic`

Every `elliptic` release is affected by GHSA-848j-6mx2-7j84 (CVE-2025-14505), and no patched release exists. `@verii/crypto` used it only in `signPayload` and `verifyPayload`, which signed the proofs `verifgen` added to its test DID documents. Nothing verified those proofs, so 1.4.2 removes both functions, `@verii/did-doc`'s `generateProof`, and the proofs. It also removes `verifgen verify`, which failed on every run.

## Backward incompatibilities

- `mongodb` 7.8.0 and later ignore the experimental `timeoutMS` and `timeoutMode` options. A connection string that sets `timeoutMS` still connects, but nothing limits an operation's or a cursor's total time any more. Set per-stage timeouts instead (`serverSelectionTimeoutMS`, `waitQueueTimeoutMS`, `socketTimeoutMS`), and `maxTimeMS` on operations whose server execution time must be bounded.
- `@verii/crypto` no longer exports `signPayload` or `verifyPayload`, and `@verii/did-doc` no longer exports `generateProof`. Nothing in Verii called them outside `verifgen`.
- `verifgen` DID documents no longer have a `proof`, `verifgen did` no longer takes `--controller-persona`, and `verifgen verify` is gone.
