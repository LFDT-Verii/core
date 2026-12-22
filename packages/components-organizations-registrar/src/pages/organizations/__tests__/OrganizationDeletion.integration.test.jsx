import { describe, it } from 'node:test';
import { expect } from 'expect';
import * as matchers from '@testing-library/jest-dom/matchers';
import { screen, waitFor, waitForElementToBeRemoved, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { CustomRoutes, Resource } from 'react-admin';
import { Route } from 'react-router';
import Dashboard from '@/components/Dashboard.jsx';
import AllOrganizations from '@/pages/organizations/AllOrganizations.jsx';
import OrganizationShow from '@/pages/organizations/OrganizationShow.jsx';
import {
  buildOrganization,
  createRegistrarAuth,
  mockRegistrarFetch,
  registrarApi,
  renderRegistrarApp,
  superuserScope,
  userId,
} from '@/test/registrarAppTestHelpers.jsx';

expect.extend(matchers);

const websiteHost = 'wattle.example';
const firstService = { id: '#issuer-1', type: 'Issuer' };
const services = [
  firstService,
  { id: '#issuer-2', type: 'Issuer' },
  { id: '#issuer-3', type: 'Issuer' },
];
const organization = buildOrganization('wattle', 'Wattle Training');
const organizationName = organization.profile.name;
const profilePath = `/organizations/${encodeURIComponent(organization.id)}/show`;
const deletePath = `/organizations/${organization.id}`;
const detailPath = `/organizations/full/${organization.id}`;
const listPath = '/organizations/full';
const deleteLabel = 'Delete organization';
const allOrganizationsPath = '/all-organizations';

const renderProfile = (
  mock,
  {
    record = organization,
    scope = superuserScope,
    loadProfile = () => Response.json(record),
    loadList = () => Response.json({ result: [record] }),
    deleteOrganization,
  } = {},
) => {
  const fetch = mockRegistrarFetch(mock, {
    [`GET /api/users/${userId}`]: () => Response.json({ id: userId, groupId: record.id }),
    [`GET /api${listPath}`]: loadList,
    [`GET /api${detailPath}`]: loadProfile,
    [`DELETE /api${deletePath}`]: deleteOrganization,
  });
  const paths = renderRegistrarApp({
    auth: createRegistrarAuth(scope),
    initialPath: profilePath,
    selectedOrganization: record.id,
    children: (
      <>
        <Resource name="organizations" list={Dashboard} show={OrganizationShow} />
        <CustomRoutes>
          <Route path={allOrganizationsPath} element={<AllOrganizations />} />
        </CustomRoutes>
      </>
    ),
  });
  return { fetch, paths };
};

const findDeleteSection = async () =>
  within(await screen.findByRole('region', { name: deleteLabel }));

const openDeleteDialog = async (user) => {
  const section = await findDeleteSection();
  await user.click(section.getByRole('button', { name: deleteLabel }));
  return screen.findByRole('dialog');
};

const deleteRequests = (fetch) =>
  fetch.mock.calls.filter(({ arguments: [, options] }) => options.method === 'DELETE');

const requestsTo = (fetch, path, offset) =>
  fetch.mock.calls
    .slice(offset)
    .filter(({ arguments: [url] }) => new URL(url).pathname === `/api${path}`);

describe('Deleting an organization from its profile', () => {
  const cases = [
    ['no services', [], [], 'It has no services, so you can delete it.'],
    [
      'one unapproved service',
      [firstService],
      [],
      'Its service isn’t approved, so you can delete it.',
    ],
    [
      'several unapproved services',
      services,
      [],
      'None of its 3 services is approved, so you can delete it.',
    ],
    [
      'one approved service',
      services,
      [firstService.id],
      '1 service is still approved. Disapprove it first.',
    ],
    [
      'several approved services',
      services,
      ['#issuer-2', '#issuer-3'],
      '2 services are still approved. Disapprove them first.',
    ],
  ];

  cases.forEach(([description, profileServices, activatedServiceIds, copy]) => {
    it(`shows the delete options with ${description}`, async ({ mock }) => {
      renderProfile(mock, {
        record: { ...organization, services: profileServices, activatedServiceIds },
      });

      const section = await findDeleteSection();
      expect(section.getByRole('heading', { name: deleteLabel })).toBeVisible();
      expect(section.getByText(copy)).toBeVisible();
      const button = section.getByRole('button', { name: deleteLabel });
      const servicesLink = section.queryByRole('link', { name: 'Go to services' });
      if (activatedServiceIds.length) {
        expect(button).toBeDisabled();
        expect(servicesLink).toHaveAttribute('href', '/services');
      } else {
        expect(button).toBeEnabled();
        expect(servicesLink).not.toBeInTheDocument();
      }
    });
  });

  it('identifies the organization in the dialog and sends no deletion when cancelled', async ({
    mock,
  }) => {
    const { fetch } = renderProfile(mock, {
      record: {
        ...organization,
        profile: { ...organization.profile, website: `https://${websiteHost}/training` },
      },
    });
    const user = userEvent.setup();
    const dialog = await openDeleteDialog(user);
    const contents = within(dialog);

    expect(contents.getByText(`Delete ${organizationName}?`)).toBeVisible();
    expect(contents.getByText(websiteHost)).toBeVisible();
    expect(contents.getByText(organization.id)).toBeVisible();
    const closed = waitForElementToBeRemoved(dialog);
    await user.click(contents.getByRole('button', { name: 'Cancel' }));

    await closed;
    expect(deleteRequests(fetch)).toEqual([]);
    expect(screen.getByRole('heading', { name: 'Organization profile' })).toBeVisible();
  });

  it('deletes once, reloads the list and stays there when the app bar selects the surviving organization', async ({
    mock,
  }) => {
    const deletion = Promise.withResolvers();
    const survivor = buildOrganization('banksia', 'Banksia College');
    const deleteOrganization = mock.fn(() => deletion.promise);
    const { fetch, paths } = renderProfile(mock, {
      loadList: () =>
        Response.json({
          result: deleteOrganization.mock.callCount() ? [survivor] : [organization, survivor],
        }),
      deleteOrganization,
    });
    const user = userEvent.setup();
    expect(await screen.findByRole('button', { name: /Wattle Training/ })).toBeVisible();
    const dialog = within(await openDeleteDialog(user));
    const confirm = dialog.getByRole('button', { name: deleteLabel });
    const cancel = dialog.getByRole('button', { name: 'Cancel' });
    expect(deleteRequests(fetch)).toEqual([]);
    const requestCount = fetch.mock.calls.length;
    const pathCount = paths.length;

    await user.click(confirm);
    try {
      await waitFor(() => expect(deleteRequests(fetch)).toHaveLength(1));
      const [
        {
          arguments: [url, { method, body }],
        },
      ] = deleteRequests(fetch);
      expect({ url: String(url), method, body }).toEqual({
        url: `${registrarApi}${deletePath}`,
        method: 'DELETE',
        body: undefined,
      });
      expect(confirm).toBeDisabled();
      expect(cancel).toBeDisabled();
      expect(dialog.getByRole('progressbar')).toBeVisible();
    } finally {
      deletion.resolve(new Response(null, { status: 204 }));
    }

    expect(await screen.findByRole('heading', { name: 'All organizations' })).toBeVisible();
    expect(await screen.findByText(`${organizationName} deleted`)).toBeVisible();
    await waitFor(() =>
      expect(requestsTo(fetch, listPath, requestCount).length).toBeGreaterThan(0),
    );
    await user.click(screen.getByRole('button', { name: /^All \d+$/ }));
    expect(await screen.findByRole('rowheader', { name: survivor.profile.name })).toBeVisible();
    expect(screen.queryByRole('rowheader', { name: organizationName })).not.toBeInTheDocument();

    const appBar = within(screen.getByRole('banner'));
    await user.click(await appBar.findByRole('button', { name: /Banksia College/ }));
    expect(await screen.findByText(survivor.id)).toBeVisible();
    expect(screen.queryByText(organizationName)).not.toBeInTheDocument();
    expect(paths.slice(pathCount)).toEqual([allOrganizationsPath]);
  });

  it('stays on the profile and shows the reloaded approval state after a failed deletion', async ({
    mock,
  }) => {
    const record = { ...organization, services: [firstService] };
    const deleteOrganization = mock.fn(() =>
      Response.json({ message: 'The organization has approved services' }, { status: 400 }),
    );
    const { fetch, paths } = renderProfile(mock, {
      record,
      loadProfile: () =>
        Response.json(
          deleteOrganization.mock.callCount()
            ? { ...record, activatedServiceIds: [firstService.id] }
            : record,
        ),
      deleteOrganization,
    });
    const user = userEvent.setup();
    const dialog = await openDeleteDialog(user);
    const requestCount = fetch.mock.calls.length;
    await user.click(within(dialog).getByRole('button', { name: deleteLabel }));

    expect(await screen.findByText(`Couldn’t delete ${organizationName}`)).toBeVisible();
    expect(await screen.findByRole('heading', { name: 'Organization profile' })).toBeVisible();
    const section = await findDeleteSection();
    expect(section.getByText('1 service is still approved. Disapprove it first.')).toBeVisible();
    expect(section.getByRole('button', { name: deleteLabel })).toBeDisabled();
    expect(requestsTo(fetch, detailPath, requestCount)).toHaveLength(1);
    expect(paths).toEqual([profilePath]);
  });

  it('leaves no selection when the last organization is deleted', async ({ mock }) => {
    const deleteOrganization = mock.fn(() => new Response(null, { status: 204 }));
    const { paths } = renderProfile(mock, {
      loadList: () =>
        Response.json({ result: deleteOrganization.mock.callCount() ? [] : [organization] }),
      loadProfile: () =>
        deleteOrganization.mock.callCount()
          ? Response.json({ message: 'Organization not found' }, { status: 404 })
          : Response.json(organization),
      deleteOrganization,
    });
    const user = userEvent.setup();
    expect(await screen.findByRole('button', { name: /Wattle Training/ })).toBeVisible();
    const dialog = within(await openDeleteDialog(user));
    await user.click(dialog.getByRole('button', { name: deleteLabel }));

    expect(await screen.findByRole('heading', { name: 'All organizations' })).toBeVisible();
    const pathCount = paths.length;
    await user.click(screen.getByRole('menuitem', { name: 'Organization profile' }));

    expect(await screen.findByRole('heading', { name: 'All organizations' })).toBeVisible();
    expect(paths.slice(pathCount)).toEqual(['/organizations', allOrganizationsPath]);
  });

  it('hides the delete section from a user without the superuser scope', async ({ mock }) => {
    renderProfile(mock, { scope: 'read:organizations admin:organizations-read' });

    expect(await screen.findByRole('heading', { name: 'Organization profile' })).toBeVisible();
    expect(screen.queryByRole('region', { name: deleteLabel })).not.toBeInTheDocument();
  });
});
