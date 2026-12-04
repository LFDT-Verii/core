## Changes

### [#1299](https://github.com/LFDT-Verii/core/pull/1299) Signatories can approve from apps on another react-router version

`@verii/components-organizations-registrar` uses the app's `react-admin` and `react-router`, and no longer depends on `ra-core` or `react-router-dom`. It pinned `react-router` and `react-router-dom` 7.18.4, so an app on another `react-router` version got a second copy. The signatory approval page then showed "Something went wrong" before it sent the signatory's response, and the invitation resend page used the same copy.

### [#1300](https://github.com/LFDT-Verii/core/pull/1300) Signatory reminders continue after the invitation is deleted

The organizations Registrar's signatory reminders find the organization's invitation even after the inviter deletes it, and still name the inviter. Before, every reminder for that organization failed with `invitations <id> not found`, so its signatory got no new approval link.

## Backward incompatibilities

- `@verii/components-organizations-registrar` lists `react-admin` (`^5.15.5`) and `react-router` (`^7.18.4`) as peer dependencies, so the app installs them. It no longer installs `ra-core` or `react-router-dom` for the app.
