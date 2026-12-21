## Changes

### [#1332](https://github.com/LFDT-Verii/core/pull/1332) Run on jose 6

The Credentialing Hub picks up `@verii/jwt` on jose 6 from Platform. Presentation requests carry `exchange_id` as a string, the same value jose 5 produced from the ObjectId. Tenant JWKs with `ext` or a string `key_ops` keep working, because `@verii/jwt` drops both before it imports a key. The Hub's tests no longer import jose ([#1329](https://github.com/LFDT-Verii/core/pull/1329)).

## Backward incompatibilities

- A holder proof signed with an Ed448 key, for example from a `did:jwk`, now fails with `400 proof_verify_failed`, because jose 6 dropped Ed448.
