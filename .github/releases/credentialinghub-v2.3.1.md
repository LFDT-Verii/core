## Changes

### [#1312](https://github.com/LFDT-Verii/core/pull/1312) The Hub starts with @fastify/swagger-ui 6.1.5 and uses patched dependencies

Hub 2.3.0 fails to start when its install resolves `@fastify/swagger-ui` 6.1.5. 2.3.1 starts with it, through Platform 1.4.2's server fix.

`@verii/server-credentialing-hub` depends on `mongodb` 7.9.1 instead of 7.7.0 (CVE-2026-126837, CVE-2026-119179, CVE-2026-126835, CVE-2026-129930, CVE-2026-129929). It requires `fastify` 5.12.10, `@fastify/swagger-ui` 6.1.5 and `@fastify/cors` 11.4.0. See the [Platform 1.4.2 notes](https://github.com/LFDT-Verii/core/releases/tag/platform-v1.4.2) for their CVEs and the other patched dependencies. There are no configuration or migration changes.

## Backward incompatibilities

- `mongodb` 7.8.0 and later ignore the experimental `timeoutMS` and `timeoutMode` options. A `MONGO_URI` that sets `timeoutMS` still connects, but nothing limits an operation's or a cursor's total time any more. Set per-stage timeouts instead (`serverSelectionTimeoutMS`, `waitQueueTimeoutMS`, `socketTimeoutMS`), and `maxTimeMS` on operations whose server execution time must be bounded.
