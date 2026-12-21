## Changes

### [#1319](https://github.com/LFDT-Verii/core/pull/1319) OpenID4VCI and OpenID4VP use `@openid4vc` 0.11

The Hub moves `@openid4vc/oauth2`, `@openid4vc/openid4vci` and `@openid4vc/openid4vp` from 0.8.2 to 0.11.0. That fixes these advisories:
- GHSA-3wc7-mrxg-5vg3 (high): self-signed client attestations, key attestations, pre-registered requests and signed issuer metadata are accepted.
- GHSA-67fr-c99v-354v: DPoP proofs, client attestation proofs of possession and JWT proofs never expire by default.
- GHSA-2m5m-vq44-29fm, GHSA-rqr4-7q63-5v5c and GHSA-8rhj-qrw2-h7rv.

`GET /r/:tenantId/oauth/jwks.json` now serves the tenant's exchanges key. The authorization server metadata already advertised it as `jwks_uri`, but nothing served it. Access tokens carry the key's JWK thumbprint as their `kid`, and the metadata's `issuer` as their `iss`. Tokens issued by 2.3.0 stay valid. There are no configuration or migration changes.

### [#1318](https://github.com/LFDT-Verii/core/pull/1318) The image runs on Node 24.24.0

The Docker image moves from Node 24.22.2 to 24.24.0 (CVE-2026-143941, CVE-2026-143942, CVE-2026-143943, CVE-2026-143948), pinned by digest. The new base image includes Debian's fixes for glibc (CVE-2026-136270), pam (CVE-2025-6020) and shadow (CVE-2026-150246). The runtime image no longer contains npm or npx, which the Hub doesn't run and whose bundled packages carried most of the image's CVEs.

### [#1312](https://github.com/LFDT-Verii/core/pull/1312) The Hub starts with @fastify/swagger-ui 6.1.5 and uses patched dependencies

Hub 2.3.0 fails to start when its install resolves `@fastify/swagger-ui` 6.1.5. 2.3.1 starts with it, through Platform 1.4.2's server fix.

`@verii/server-credentialing-hub` depends on `mongodb` 7.9.1 instead of 7.7.0 (CVE-2026-126837, CVE-2026-119179, CVE-2026-126835, CVE-2026-129930, CVE-2026-129929). It requires `fastify` 5.12.10, `@fastify/swagger-ui` 6.1.5 and `@fastify/cors` 11.4.0. See the [Platform 1.4.2 notes](https://github.com/LFDT-Verii/core/releases/tag/platform-v1.4.2) for their CVEs and the other patched dependencies.

## Backward incompatibilities

- The OpenID4VCI credential endpoint rejects a `jwt` proof with `invalid_proof` once its `iat` is more than 330 seconds old: `@openid4vc` 0.11's 300-second limit plus its 30-second clock skew. 2.3.0 accepted any proof with a valid `c_nonce`. Two `invalid_proof` responses also carry a new `error_description`; the error codes don't change.
- The Docker image no longer contains `npm` or `npx`. Anything that runs them inside the container needs its own image.
- `mongodb` 7.8.0 and later ignore the experimental `timeoutMS` and `timeoutMode` options. A `MONGO_URI` that sets `timeoutMS` still connects, but nothing limits an operation's or a cursor's total time any more. Set per-stage timeouts instead (`serverSelectionTimeoutMS`, `waitQueueTimeoutMS`, `socketTimeoutMS`), and `maxTimeMS` on operations whose server execution time must be bounded.
