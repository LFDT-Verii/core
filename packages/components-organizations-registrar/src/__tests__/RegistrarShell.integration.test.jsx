import { describe, it } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { expect } from 'expect';
import * as matchers from '@testing-library/jest-dom/matchers';
import { act, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { CustomRoutes, Resource } from 'react-admin';
import { Route, useParams } from 'react-router';
import Dashboard from '@/components/Dashboard.jsx';
import AllOrganizations from '@/pages/organizations/AllOrganizations.jsx';
import { AuthContext } from '@/utils/auth/AuthContext.js';
import {
  buildOrganization,
  createRegistrarAuth,
  mockRegistrarFetch,
  renderRegistrarApp,
  superuserScope,
  userId,
} from '@/test/registrarAppTestHelpers.jsx';

expect.extend(matchers);

const firstOrganization = buildOrganization('wattle', 'Wattle Training');
const savedOrganization = buildOrganization('banksia', 'Banksia College');
const createHeading = 'Create organization';
const allHeading = 'All organizations';
const profileHeading = (id) => `Organization profile for ${id}`;
const profilePath = (id) => `/organizations/${encodeURIComponent(id)}/show`;

const CreateOrganizationPage = () => <h1>{createHeading}</h1>;
const OrganizationProfilePage = () => {
  const { id } = useParams();
  return <h1>{profileHeading(id)}</h1>;
};

const renderShell = (
  mock,
  {
    scope,
    groupId,
    organizations = [],
    listResponse = () => Response.json({ result: organizations }),
    dashboard,
    ...options
  } = {},
) => {
  mockRegistrarFetch(mock, {
    [`GET /api/users/${userId}`]: () => Response.json({ id: userId, groupId }),
    'GET /api/organizations/full': listResponse,
  });

  return renderRegistrarApp({
    ...options,
    auth: createRegistrarAuth(scope),
    dashboard,
    children: (
      <>
        <Resource
          name="organizations"
          list={dashboard ?? Dashboard}
          show={OrganizationProfilePage}
          create={CreateOrganizationPage}
        />
        <CustomRoutes>
          <Route path="/all-organizations" element={<AllOrganizations />} />
        </CustomRoutes>
      </>
    ),
  });
};

const expectDestination = async (paths, path, heading) => {
  expect(await screen.findByRole('heading', { name: heading })).toBeVisible();
  expect(paths.at(-1)).toEqual(path);
};

const expectEnabledLogo = async () =>
  waitFor(() =>
    expect(screen.getByRole('link', { name: 'Velocity' })).toHaveAttribute('href', '/'),
  );

describe('Registrar app entry', () => {
  const cases = [
    [
      'superuser without a group or selection',
      { scope: superuserScope },
      '/all-organizations',
      allHeading,
    ],
    [
      'superuser with a group and a selection',
      {
        scope: superuserScope,
        groupId: savedOrganization.id,
        selectedOrganization: savedOrganization.id,
        initialPath: '/organizations',
        organizations: [firstOrganization, savedOrganization],
      },
      profilePath(savedOrganization.id),
      profileHeading(savedOrganization.id),
    ],
    ['other user without a group', {}, '/organizations/create', createHeading],
    [
      'other user with a group',
      { groupId: firstOrganization.id, organizations: [firstOrganization] },
      profilePath(firstOrganization.id),
      profileHeading(firstOrganization.id),
    ],
  ];

  cases.forEach(([name, options, path, heading]) => {
    it(`opens the expected page for: ${name}`, async ({ mock }) => {
      const paths = renderShell(mock, options);

      await expectDestination(paths, path, heading);
      if (path !== '/organizations/create') {
        await expectEnabledLogo();
        expect(paths).not.toContain('/organizations/create');
        expect(paths.at(-1)).toEqual(path);
      }
      if (options.selectedOrganization) {
        const user = userEvent.setup();
        await user.click(await screen.findByRole('button', { name: /Banksia College/ }));
        expect(await screen.findByText(savedOrganization.id)).toBeVisible();
      }
    });
  });

  it('opens All organizations when the app bar selects an organization before the dashboard token arrives', async ({
    mock,
  }) => {
    const { promise, resolve } = Promise.withResolvers();
    const auth = { ...createRegistrarAuth(superuserScope), getAccessToken: () => promise };
    const DashboardWithSlowToken = () => (
      <AuthContext.Provider value={auth}>
        <Dashboard />
      </AuthContext.Provider>
    );
    const paths = renderShell(mock, {
      scope: superuserScope,
      initialPath: '/organizations',
      organizations: [firstOrganization],
      dashboard: DashboardWithSlowToken,
    });

    expect(await screen.findByRole('button', { name: /Wattle Training/ })).toBeVisible();
    await act(async () => resolve(await createRegistrarAuth(superuserScope).getAccessToken()));

    await expectDestination(paths, '/all-organizations', allHeading);
    expect(paths).not.toContain(profilePath(firstOrganization.id));
  });

  it('stays on All organizations when the organization list fails to load', async ({ mock }) => {
    const { promise, resolve } = Promise.withResolvers();
    const paths = renderShell(mock, {
      scope: superuserScope,
      initialPath: '/all-organizations',
      listResponse: async () => {
        await promise;
        return Response.json({ message: 'List unavailable' }, { status: 503 });
      },
    });

    await expectEnabledLogo();
    await act(() => resolve());

    const error = 'The organizations couldn’t be loaded. Reload the page to try again.';
    expect(await screen.findByText(error)).toBeVisible();
    // The app bar can react to the error after the page first renders it.
    await act(() => setTimeout(75));
    expect(paths).toEqual(['/all-organizations']);
    expect(screen.getByText(error)).toBeVisible();
  });
});

describe('Registrar navigation menu', () => {
  [
    [superuserScope, '/all-organizations'],
    ['admin:organizations-read other-admin:organizations', null],
  ].forEach(([scope, href]) => {
    it(`shows only the permitted links for the scope "${scope}"`, async ({ mock }) => {
      renderShell(mock, {
        scope,
        groupId: firstOrganization.id,
        selectedOrganization: firstOrganization.id,
        organizations: [firstOrganization],
        initialPath: profilePath(firstOrganization.id),
      });

      await screen.findByRole('button', { name: /Wattle Training/ });
      expect(screen.getByRole('menuitem', { name: 'Organization profile' })).toBeVisible();
      const link = screen.queryByRole('menuitem', { name: 'All organizations' });
      expect(link?.getAttribute('href') ?? null).toEqual(href);
    });
  });
});
