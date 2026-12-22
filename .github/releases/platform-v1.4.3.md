## Changes

### [#1339](https://github.com/LFDT-Verii/core/pull/1339) Deleting an organization removes its Auth0 clients and monitors

`DELETE /organizations/{did}` in the organizations Registrar (`@verii/endpoints-organizations-registrar`) now removes the organization's Auth0 clients, their grants and its Better Uptime monitors. Before, they all stayed behind after the organization was deleted. A registration that fails after its Auth0 clients were stored now removes them too.

If a client or monitor can't be removed, the Registrar logs the error, reports it to Sentry and carries on, and the response is still 204. A client that couldn't be removed stays in the deleted organization's `authClients`, so it can be found and removed by hand.

Organizations deleted before this release keep their clients and monitors until you remove them by hand.

### [#1339](https://github.com/LFDT-Verii/core/pull/1339) Removing a monitor no longer affects organizations with a longer DID

The Registrar now finds a service's monitors by the organization's DID and the service ID together. Before, deleting a service of `did:web:acme.com` could also remove the monitor of a service with the same ID that belonged to `did:web:acme.com.au`.

## Backward incompatibilities

None.
