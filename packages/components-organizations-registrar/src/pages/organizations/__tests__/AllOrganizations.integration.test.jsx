import { it } from 'node:test';
import { expect } from 'expect';
import * as matchers from '@testing-library/jest-dom/matchers';
import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { CustomRoutes } from 'react-admin';
import { Route } from 'react-router';
import AllOrganizations from '@/pages/organizations/AllOrganizations.jsx';
import {
  buildOrganization,
  createRegistrarAuth,
  mockRegistrarFetch,
  organizationListResponse,
  registrarApi,
  renderRegistrarApp,
  servicesRoute,
  superuserScope,
  userId,
} from '@/test/registrarAppTestHelpers.jsx';

expect.extend(matchers);

const relyingParty = {
  id: '#relying-party',
  type: 'VlcInspector_v1',
  serviceEndpoint: 'https://relying-party.example',
};
const nodeOperator = {
  id: '#node',
  type: 'VlcNodeOperator_v1',
  serviceEndpoint: 'https://node.example',
};
const walletProvider = { id: '#wallet', type: 'VlcWebWalletProvider_v1' };
const allApproved = buildOrganization('summit-academy', 'Summit Academy', {
  services: [relyingParty],
  activatedServiceIds: [relyingParty.id],
});
const partlyApproved = buildOrganization('banksia', 'Banksia College', {
  services: [relyingParty, nodeOperator, walletProvider],
  activatedServiceIds: [relyingParty.id],
});
const noneApproved = buildOrganization('figwood', 'Figwood Learning', {
  services: [nodeOperator],
  activatedServiceIds: [],
});
const noServices = buildOrganization('cedar', 'Cedar School', { activatedServiceIds: [] });
const interrupted = buildOrganization('juniper', 'Juniper Institute', {
  services: [walletProvider],
});
const filterOrganizations = [allApproved, partlyApproved, noneApproved, noServices, interrupted];

const summitTraining = buildOrganization('summit-training', 'Summit Training', {
  services: [nodeOperator],
  activatedServiceIds: [],
});
const pagedOrganizations = [
  ...Array.from({ length: 11 }, (_, index) => {
    const number = 11 - index;
    return buildOrganization(`pine-${number}`, `Pine Training ${number}`, {
      services: [nodeOperator],
      activatedServiceIds: [],
    });
  }),
  summitTraining,
];

const HomePage = () => <h1>Registrar home</h1>;

const renderOrganizations = (mock, organizations, { scope = superuserScope, routes } = {}) => {
  const groupId = organizations[0]?.id;
  const fetch = mockRegistrarFetch(mock, {
    [`GET /api/users/${userId}`]: () => Response.json({ id: userId, groupId }),
    'GET /api/organizations/full': () => organizationListResponse(organizations),
    ...routes,
  });
  const paths = renderRegistrarApp({
    auth: createRegistrarAuth(scope),
    initialPath: '/all-organizations',
    selectedOrganization: groupId,
    dashboard: HomePage,
    children: (
      <CustomRoutes>
        <Route path="/all-organizations" element={<AllOrganizations />} />
        <Route path="/organizations/create" element={<h1>Create organization</h1>} />
        {servicesRoute}
      </CustomRoutes>
    ),
  });

  return { fetch, paths };
};

const expectOrganizationsInOrder = (names) => {
  const table = within(screen.getByRole('table'));
  expect(table.getAllByRole('rowheader')).toEqual(
    names.map((name) => table.getByRole('rowheader', { name })),
  );
};

[
  ['Not approved 3', [partlyApproved, noneApproved, interrupted]],
  ['Can be deleted 3', [noneApproved, noServices, interrupted]],
  ['All 5', filterOrganizations],
].forEach(([label, expected], index) => {
  it(`shows the count and matching organizations for "${label}"`, async ({ mock }) => {
    renderOrganizations(mock, filterOrganizations);
    const user = userEvent.setup();
    const filter = await screen.findByRole('button', { name: label });

    if (index === 0) {
      expect(filter).toHaveAttribute('aria-pressed', 'true');
    } else {
      await user.click(filter);
    }

    expectOrganizationsInOrder(expected.map(({ profile }) => profile.name));
  });
});

it('shows the organization details and only the services that need approval', async ({ mock }) => {
  renderOrganizations(mock, [
    {
      ...partlyApproved,
      profile: { ...partlyApproved.profile, website: 'https://banksia.example/courses' },
    },
  ]);

  const row = within(await screen.findByRole('row', { name: /^Banksia College / }));
  expect(row.getByRole('rowheader', { name: 'Banksia College banksia.example' })).toBeVisible();
  expect(row.getAllByRole('cell').slice(0, 3)).toEqual(
    ['Australia', 'Node Operator Webwallet Provider', '1 of 3'].map((name) =>
      row.getByRole('cell', { name }),
    ),
  );
});

it('pages through organizations in API order, ten at a time', async ({ mock }) => {
  renderOrganizations(mock, pagedOrganizations);
  const user = userEvent.setup();
  const names = pagedOrganizations.map(({ profile }) => profile.name);

  const nextPage = await screen.findByRole('button', { name: 'Go to next page' });
  expectOrganizationsInOrder(names.slice(0, 10));
  await user.click(nextPage);
  expectOrganizationsInOrder(names.slice(10));
  expect(nextPage).toBeDisabled();
});

it('starts a case-insensitive name search on page one and keeps the active filter', async ({
  mock,
}) => {
  renderOrganizations(mock, [allApproved, ...pagedOrganizations]);
  const user = userEvent.setup();

  await user.click(await screen.findByRole('button', { name: 'Go to next page' }));
  const search = screen.getByRole('searchbox', { name: 'Search by organization name' });
  await user.type(search, 'sUmMiT');

  expectOrganizationsInOrder(['Summit Training']);

  await user.type(search, ' orchard');
  expect(screen.getByText('No organizations found.')).toBeVisible();
});

it('opens Services for the organization chosen with Review', async ({ mock }) => {
  const organizationPath = `/organizations/full/${noneApproved.id}`;
  const { fetch, paths } = renderOrganizations(mock, [allApproved, noneApproved], {
    routes: {
      [`GET /api/organizations/full/${allApproved.id}`]: () => Response.json(allApproved),
      [`GET /api${organizationPath}`]: () => Response.json(noneApproved),
    },
  });
  const user = userEvent.setup();

  await user.click(await screen.findByRole('button', { name: 'Review Figwood Learning' }));

  expect(await screen.findByText('Node Operator')).toBeVisible();
  expect(paths.at(-1)).toEqual('/services');
  expectRequest(fetch, organizationPath, '');
});

it('requests up to 1000 organizations from the registrar', async ({ mock }) => {
  const { fetch } = renderOrganizations(mock, [noneApproved]);
  expect(await screen.findByRole('table')).toBeVisible();
  expectRequest(fetch, '/organizations/full', '?page.size=1000');
});

it('offers to add an organization when the registry is empty', async ({ mock }) => {
  const { paths } = renderOrganizations(mock, []);
  const user = userEvent.setup();

  expect(await screen.findByText('There are no organizations yet.')).toBeVisible();
  expect(screen.queryByRole('group', { name: 'Filter organizations' })).not.toBeInTheDocument();
  expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Add organization' }));
  expect(await screen.findByRole('heading', { name: 'Create organization' })).toBeVisible();
  expect(paths.at(-1)).toEqual('/organizations/create');
});

it('returns a user without the superuser scope to the home page', async ({ mock }) => {
  const { paths } = renderOrganizations(mock, [noneApproved], { scope: 'read:organizations' });

  expect(await screen.findByRole('heading', { name: 'Registrar home' })).toBeVisible();
  expect(paths.at(-1)).toEqual('/');
});

const expectRequest = (fetch, path, search) => {
  const request = fetch.mock.calls.find(
    ({ arguments: [url] }) => new URL(url).pathname === `/api${path}`,
  );
  expect(request).toBeDefined();
  const [url, { method = 'GET', body }] = request.arguments;
  expect({ method, url: String(url), body }).toEqual({
    method: 'GET',
    url: `${registrarApi}${path}${search}`,
    body: undefined,
  });
};
