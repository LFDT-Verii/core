## Changes

### [#1312](https://github.com/LFDT-Verii/core/pull/1312) The Hub uses mongodb 7.9.0

`@verii/server-credentialing-hub` depends on `mongodb` 7.9.0 instead of 7.7.0. 7.7.0 has three vulnerabilities:

- CVE-2026-126837 (critical): SRV validation can redirect database traffic outside the expected domain.
- CVE-2026-119179 (high): a timed-out operation can return another operation's reply.
- CVE-2026-126835: OIDC authentication can leak tokens. The Hub doesn't use it.

The Hub pins `mongodb` exactly, so before this release an app that installed it needed an override to get the fix.

It also requires `@fastify/swagger-ui` 6.1.5 (CVE-2026-133273) and moves to Platform 1.4.2, which is built and tested with patched `ws`, `@fastify/static`, `@sentry/node`, `glob`, `minimatch`, `semver` and `cross-spawn`. There are no code, configuration or migration changes.

## Backward incompatibilities

- `mongodb` 7.8.0 and later ignore the experimental `timeoutMS` and `timeoutMode` options. A `MONGO_URI` that sets `timeoutMS` still connects, but operations no longer time out because of it. Use `serverSelectionTimeoutMS`, `waitQueueTimeoutMS` or `socketTimeoutMS` instead.
