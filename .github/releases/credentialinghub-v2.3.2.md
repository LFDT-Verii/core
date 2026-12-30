## Changes

### [#1348](https://github.com/LFDT-Verii/core/pull/1348) Operators can look up tenants by DID

`GET /operator/tenants/get` takes a `did` query parameter, once or repeated (`?did=<did1>&did=<did2>`), in the same form as `tenantId`. Operators know an organization's DID when the registrar creates its tenant, but not the tenant ID, so until now they had to list every tenant and match on `did` themselves.

- When `did` and `tenantId` are both given, a tenant must match both.
- Results stay limited to the caller's CAO. A tenant under another CAO isn't returned for its DID.
- An unknown DID returns `{ "tenants": [] }` with status 200.

The package now depends on Platform 1.4.3. That release changed only the registrar's organization endpoints (#1339), which the Hub doesn't use.

## Backward incompatibilities

None.
