## Changes

### [#1323](https://github.com/LFDT-Verii/core/pull/1323) Drop jose

The Node.js wallet SDK no longer depends on `jose`. `VCLDidJwk.Utils.generateDidJwk` returns the same string for the same key as before.

## Backward incompatibilities

- `VCLDidJwk.Utils.generateKidFromDidJwk` is now `async` and returns `Promise<string>`, so callers must `await` it. It used to return `"[object Promise]#0"` instead of a `kid`, and now returns `did:jwk:<base64url of the canonical public JWK>#0`.
