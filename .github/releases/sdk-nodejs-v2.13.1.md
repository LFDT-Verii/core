## Changes

### [#1312](https://github.com/LFDT-Verii/core/pull/1312) Adopt Platform 1.4.2's security updates

The Node.js wallet SDK now publishes against `@verii/vc-checks` 1.4.2 and `@verii/http-client` 1.4.2. Its own code is unchanged from 2.13.0. `@verii/http-client` 1.4.2 requires `undici` 7.30.4 (CVE-2026-141996 and eighteen more).

Update your lockfile to the patched versions below, and apply the `ethers>ws` override:

- `ws` 8.23.4 under `ethers` (GHSA-37g9-w4hg-h9qr, GHSA-rx28-c24h-x234, GHSA-w7p6-25gg-jppr, GHSA-8862-65x6-997w, GHSA-25qv-j4h4-x525). `@verii/vc-checks` installs `ethers` through `@verii/blockchain-functions`, and `ethers` pins `ws` exactly. With pnpm, the override is `"ethers>ws": "8.23.4"`.
- `fast-jwt` 6.3.8 under `undici-oidc-interceptor` (GHSA-x5p4-mc3j-gqf5), used by `@verii/http-client`.

### [#1320](https://github.com/LFDT-Verii/core/pull/1320) The SDK no longer installs `elliptic`

`@verii/vc-checks` 1.4.0 installed `elliptic` through `@verii/crypto`. Every `elliptic` release is affected by GHSA-848j-6mx2-7j84 (CVE-2025-14505), and no patched release exists. `@verii/crypto` 1.4.2 no longer depends on it.

## Backward incompatibilities

None.
