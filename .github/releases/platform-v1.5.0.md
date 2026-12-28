## Changes

### [#1332](https://github.com/LFDT-Verii/core/pull/1332) Move `@verii/jwt` to jose 6

`@verii/jwt` now depends on jose 6.3.1, and it is the only Verii package that imports jose. `@verii/did-doc` computes JWK thumbprints through it and no longer depends on jose ([#1329](https://github.com/LFDT-Verii/core/pull/1329)). jose 6 dropped secp256k1, so `@verii/jwt` signs and verifies ES256K with `node:crypto` and keeps jose for every other algorithm ([#1330](https://github.com/LFDT-Verii/core/pull/1330)). ES256K tokens signed by earlier releases still verify, high-S signatures included, and expiry, issuer and audience failures keep jose's error classes and codes. Verification drops private JWK members before it imports a key, `isMatchingKeyPair` signs and verifies through `jwtSign` and `jwtVerify`, and `@verii/jwt` ignores a JWK's `ext` and `key_ops`, as jose 5 did.

### [#1320](https://github.com/LFDT-Verii/core/pull/1320) Remove `elliptic` from `@verii/crypto`

Every `elliptic` release is affected by GHSA-848j-6mx2-7j84 (CVE-2025-14505), and none is patched. `@verii/crypto` used it only in `signPayload` and `verifyPayload`, and nothing verified the proofs they made. Both are removed, along with `@verii/did-doc` `generateProof` and the proofs `verifgen` added to its test DID documents. `verifgen verify`, which failed on every run, is removed too. Platform 1.4.2 carries the same change.

### [#1322](https://github.com/LFDT-Verii/core/pull/1322) Generate random numbers with `crypto.randomInt`

`@verii/crypto` `generateRandomNumber` uses Node's `crypto.randomInt` instead of `random-number-csprng`, which also takes `bluebird` and `create-error` out of the install. It still resolves a number with the requested count of digits, from 1 to 14.

### [#1324](https://github.com/LFDT-Verii/core/pull/1324) Range auth0 and stop installing a second auth0 SDK

`@verii/endpoints-organizations-registrar` depends on `auth0` `~7.11.0` instead of exactly 7.6.0. It's a tilde because auth0 ships breaking changes in minor releases. auth0 7 pulls in `auth0@4` and jose 4 through `auth0-legacy`, which only the unused `auth0/legacy` export loads. The Verii workspace now overrides `auth0>auth0-legacy` to nothing and `auth0>jose` to `^6.3.1` ([#1332](https://github.com/LFDT-Verii/core/pull/1332)). The registrar removes tabs and newlines from the Auth0 domain before it hands the domain to `ManagementClient`, which validates it at startup since 7.11.0.

## Backward incompatibilities

- `@verii/jwt` needs Node 20.19+ or 22.12+. jose 6 ships only as ESM, and `@verii/jwt` loads it with `require`, which relies on `require(esm)`.
- Payloads passed to `@verii/jwt` `jwtSign` and `jwtSignSymmetric` must be plain JSON. jose 6 structured-clones the payload, so an ObjectId, Buffer, Decimal128 or other class instance signs as its internal fields, without an error, where jose 5 signed its JSON form. A function in the payload throws `DataCloneError`. Convert such values first, for example with `toString()`. This applies to everything that signs through `@verii/jwt`, such as `@verii/db-kms` `signJwt` and `generateDocJwt`.
- The `issuer`, `subject` and `jti` signing options must be strings, and `audience` a string or an array of strings. Any other value, an ObjectId included, throws `TypeError`.
- Signing or verifying with an empty HMAC secret throws `DataError: Zero-length key is not supported`.
- Ed448 keys no longer sign or verify, because jose 6 dropped Ed448.
- `jwtSign` no longer accepts a pre-built jose `SignJWT` as its payload. It signs an object with a `sign` method as ordinary claims.
- ES256K signing and verification reject a `crit` header. jose 5 accepted `crit: ['b64']` with `b64: true`.
- A token with no `alg` header fails with a `TypeError` instead of jose's `JWSInvalid`.
- `@verii/crypto` no longer exports `signPayload` or `verifyPayload`, and `@verii/did-doc` no longer exports `generateProof`. `verifgen` DID documents have no `proof`, `verifgen did` no longer takes `--controller-persona`, and `verifgen verify` is gone.
- `@verii/crypto` `generateRandomNumber` rejects a length that isn't an integer from 1 to 14 with a `RangeError`. That includes numeric strings such as `'6'`.
- pnpm applies overrides only inside the project that declares them. A project that installs `@verii/endpoints-organizations-registrar` needs both of these, or its package manager's equivalent, to keep `auth0@4`, jose 4 and jose 5 out of its install:

  ```yaml
  overrides:
    "auth0>auth0-legacy": "-"
    "auth0>jose": "^6.3.1"
  ```

  It can drop an `auth0>uuid: 14.0.3` override. [#1333](https://github.com/LFDT-Verii/core/issues/1333) tracks removing these overrides once auth0 ships the upstream fixes.
- The organizations registrar needs `OAUTH0_DOMAIN` even under `NODE_ENV=test`. auth0 7.11.0 checks the domain at startup, and a missing value stops it with `ManagementClient: invalid domain undefined`.
