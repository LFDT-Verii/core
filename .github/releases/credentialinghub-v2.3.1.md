## Changes

### [#1312](https://github.com/LFDT-Verii/core/pull/1312) The Hub uses mongodb 7.9.0 and @fastify/swagger-ui 6.1.5

`@verii/server-credentialing-hub` depends on `mongodb` 7.9.0 instead of 7.7.0 (CVE-2026-126837, CVE-2026-119179, CVE-2026-126835), and requires `@fastify/swagger-ui` 6.1.5 (CVE-2026-133273). Hub 2.3.0 fails to start when its install resolves `@fastify/swagger-ui` 6.1.5. 2.3.1 starts with it, through Platform 1.4.2's server fix. See the [Platform 1.4.2 notes](https://github.com/LFDT-Verii/core/releases/tag/platform-v1.4.2) for the other patched dependencies. There are no configuration or migration changes.

## Backward incompatibilities

- `mongodb` 7.8.0 and later ignore the experimental `timeoutMS` and `timeoutMode` options. A `MONGO_URI` that sets `timeoutMS` still connects, but operations no longer time out because of it. Set per-stage timeouts instead: `serverSelectionTimeoutMS`, `waitQueueTimeoutMS` or `socketTimeoutMS`.
