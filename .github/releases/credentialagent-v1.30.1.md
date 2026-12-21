## Changes

### [#1312](https://github.com/LFDT-Verii/core/pull/1312) The agent and mock vendor start with @fastify/swagger-ui 6.1.5 and use patched dependencies

Credential agent and mock vendor 1.30.0 fail to start when their install resolves `@fastify/swagger-ui` 6.1.5, because they pin `@verii/server-provider` 1.4.0. 1.30.1 moves to Platform 1.4.2, which starts with it.

`@verii/server-credentialagent` and `@verii/server-mockvendor` require `fastify` 5.12.10, `@fastify/swagger-ui` 6.1.5 and `mongodb` 7.9.1, and the agent requires `@fastify/cors` 11.4.0. See the [Platform 1.4.2 notes](https://github.com/LFDT-Verii/core/releases/tag/platform-v1.4.2) for their CVEs and the other patched dependencies. There are no configuration or migration changes.

## Backward incompatibilities

- `mongodb` 7.8.0 and later ignore the experimental `timeoutMS` and `timeoutMode` options. A `MONGO_URI` that sets `timeoutMS` still connects, but nothing limits an operation's or a cursor's total time any more. Set per-stage timeouts instead (`serverSelectionTimeoutMS`, `waitQueueTimeoutMS`, `socketTimeoutMS`), and `maxTimeMS` on operations whose server execution time must be bounded.
