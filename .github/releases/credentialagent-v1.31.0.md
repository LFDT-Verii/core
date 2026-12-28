## Changes

### [#1332](https://github.com/LFDT-Verii/core/pull/1332) Run on jose 6

The Credential Agent picks up `@verii/jwt` on jose 6 from Platform. jose 6 no longer signs a Mongo ObjectId as its hex string, so the agent converts the IDs it signs. Presentation requests carry `exchange_id` as a string, and access tokens issued on presentation submission carry the user ID as a string `sub`. Both tokens hold the same claims as before. The agent's tests no longer import jose ([#1329](https://github.com/LFDT-Verii/core/pull/1329)).

## Backward incompatibilities

- Tokens signed with Ed448 keys no longer verify, because jose 6 dropped Ed448.
- mockvendor's `/api/jwt/sign` returns 500 when the request `header` holds an `issuer`, `subject`, `jti` or `audience` that isn't a string.
