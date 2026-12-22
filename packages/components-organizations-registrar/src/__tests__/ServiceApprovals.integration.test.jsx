import { describe, it } from 'node:test';
import { expect } from 'expect';
import * as matchers from '@testing-library/jest-dom/matchers';
import { act, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { CustomRoutes } from 'react-admin';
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

const buildService = (id, type = 'VlcInspector_v1', serviceEndpoint = 'https://agent.example') => ({
  id,
  type,
  serviceEndpoint,
});

const agent = buildService('#agent-1', 'VlcCredentialAgentOperator_v1');
const inspector = buildService('#inspector', 'VlcInspector_v1', 'did:web:alder.example#agent-1');
const node = buildService('#node', 'VlcNodeOperator_v1');
const wallet = buildService('#wallet', 'VlcHolderAppProvider_v1');
const organization = buildOrganization('alder', 'Alder Academy', {
  didDoc: { id: 'did:web:alder.example', alsoKnownAs: ['did:web:alder-alias.example'] },
  services: [agent, inspector, node, wallet],
  activatedServiceIds: [node.id, wallet.id],
});
const fullPath = `/organizations/full/${organization.id}`;
const listPath = '/organizations/full?page.size=1000';
const approvalPath = (action) => `/organizations/${organization.id}/${action}-services`;
const approvedNote = 'In the Network Registry.';
const agentNote = 'Not in the Network Registry. Approving emails the organization’s admins.';
const dependentNote =
  'Not in the Network Registry. Approving emails the organization’s admins and its credential agent’s operator.';
const staleMessage = 'Someone else already disapproved this service. This is its latest status.';

const readRequests = (fetch) =>
  fetch.mock.calls.map(({ arguments: [url, { method = 'GET', body } = {}] }) => ({
    url: String(url),
    method,
    body: JSON.parse(body ?? 'null'),
  }));

const renderServices = (
  mock,
  {
    record = organization,
    loadOrganizations = (current) => [current],
    scope = superuserScope,
    change = () => Response.json({}),
    reload = () => Response.json(record),
  },
) => {
  const update = mock.fn(change);
  const fetch = mockRegistrarFetch(mock, {
    [`GET /api/users/${userId}`]: () => Response.json({ id: userId, groupId: record.id }),
    'GET /api/organizations/full': async () =>
      organizationListResponse(await loadOrganizations(record)),
    [`GET /api${fullPath}`]: () => (update.mock.callCount() ? reload() : Response.json(record)),
    [`POST /api${approvalPath('activate')}`]: update,
    [`POST /api${approvalPath('deactivate')}`]: update,
  });
  renderRegistrarApp({
    auth: createRegistrarAuth(scope),
    initialPath: '/services',
    selectedOrganization: record.id,
    children: <CustomRoutes>{servicesRoute}</CustomRoutes>,
  });

  return {
    user: userEvent.setup(),
    requests: () => readRequests(fetch),
  };
};

const button = (name) => screen.getByRole('button', { name });
const firstAction = async (user, name) =>
  user.click((await screen.findAllByRole('button', { name }))[0]);
const openConfirmation = async (user, name) => {
  await firstAction(user, name);
  return within(await screen.findByRole('dialog'));
};
const expectChips = (approvedIds) =>
  expect(screen.getAllByText(/^(NOT )?APPROVED$/).map((chip) => chip.textContent)).toEqual(
    organization.services.map(({ id }) => (approvedIds.includes(id) ? 'APPROVED' : 'NOT APPROVED')),
  );
const getWrites = (requests) => requests().filter(({ method }) => method !== 'GET');
const getOrganizationReads = (requests) =>
  requests().filter(({ method, url }) => method === 'GET' && url === `${registrarApi}${fullPath}`);

const approvedAfterOneApproval = [agent.id, node.id, wallet.id];
const approvedAfterOneDisapproval = [wallet.id];
const allServiceIds = [agent.id, inspector.id, node.id, wallet.id];

const approveAllDialog = {
  heading: 'Approve 2 services?',
  confirm: 'Approve 2 services',
  titles: ['Credential Agent Operator #agent-1', 'Relying Party #inspector'],
  copy: ['The organization’s admins get an email when you approve.'],
};
const disapproveDialog = {
  heading: 'Disapprove this service?',
  confirm: 'Disapprove',
  titles: ['Node Operator #node'],
  copy: [
    'It leaves the Network Registry and loses its network permissions.',
    'Nobody is emailed, so tell the organization yourself. You can approve it again later.',
  ],
};
const disapproveAllDialog = {
  heading: 'Disapprove 2 services?',
  confirm: 'Disapprove 2 services',
  titles: ['Node Operator #node', 'App Wallet Provider #wallet'],
  copy: [
    'Disapproved services leave the Network Registry and lose their network permissions.',
    'Nobody is emailed, so tell the organization yourself. You can approve again later.',
  ],
};

const confirmAfterCancelling = async (
  { user, requests },
  action,
  { heading, titles, copy, confirm },
) => {
  const dialog = await openConfirmation(user, action);
  expect(dialog.getByRole('heading', { name: heading })).toBeVisible();
  expect(dialog.getAllByRole('listitem').map((item) => item.textContent)).toEqual(titles);
  copy.forEach((line) => expect(dialog.getByText(line)).toBeVisible());
  await user.click(dialog.getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(getWrites(requests)).toEqual([]);

  const reopened = await openConfirmation(user, action);
  await user.click(reopened.getByRole('button', { name: confirm }));
};

describe('Services approval requests', () => {
  const cases = [
    ['Approve', 'activate', [agent.id], approvedAfterOneApproval, '1 service approved'],
    [
      'Approve all',
      'activate',
      [agent.id, inspector.id],
      allServiceIds,
      '2 services approved',
      approveAllDialog,
    ],
    [
      'Disapprove',
      'deactivate',
      [node.id],
      approvedAfterOneDisapproval,
      '1 service disapproved',
      disapproveDialog,
    ],
    [
      'Disapprove all',
      'deactivate',
      [node.id, wallet.id],
      [],
      '2 services disapproved',
      disapproveAllDialog,
    ],
  ];

  cases.forEach(([action, endpoint, serviceIds, approvedIds, toast, dialog]) => {
    it(`sends the selected IDs and shows the reloaded statuses for ${action}`, async ({ mock }) => {
      const app = renderServices(mock, {
        reload: () => Response.json({ ...organization, activatedServiceIds: approvedIds }),
      });
      const post = {
        url: `${registrarApi}${approvalPath(endpoint)}`,
        method: 'POST',
        body: { serviceIds },
      };

      if (dialog) {
        await confirmAfterCancelling(app, action, dialog);
      } else {
        await firstAction(app.user, action);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      }

      expect(await screen.findByText(toast, { exact: true })).toBeVisible();
      expect(getWrites(app.requests)).toEqual([post]);
      const requests = app.requests();
      const postIndex = requests.findIndex(({ method }) => method === 'POST');
      expect(requests.slice(postIndex + 1)).toContainEqual({
        url: `${registrarApi}${listPath}`,
        method: 'GET',
        body: null,
      });
      expectChips(approvedIds);
    });
  });
});

describe('Services approval in progress', () => {
  [
    ['Approve', 'Approving. This takes a few seconds.'],
    ['Disapprove', 'Disapproving. This takes a few seconds.'],
  ].forEach(([action, message]) => {
    it(`disables every service control during ${action}`, async ({ mock }) => {
      const { promise, resolve } = Promise.withResolvers();
      const { user, requests } = renderServices(mock, {
        change: () => promise,
      });
      await startSingleChange(user, action);

      try {
        await waitFor(() => expect(getWrites(requests)).toHaveLength(1));
        expect(screen.getByText(message)).toBeVisible();
        ['Approve', 'Disapprove', 'EDIT', 'DELETE'].forEach((name) => {
          screen
            .getAllByRole('button', { name })
            .forEach((control) => expect(control).toBeDisabled());
        });
        ['Approve all', 'Disapprove all', 'Add service +'].forEach((name) =>
          expect(button(name)).toBeDisabled(),
        );
      } finally {
        await act(() => resolve(Response.json({})));
      }

      await waitFor(() => expect(button('Add service +')).toBeEnabled());
    });
  });
});

const startSingleChange = async (user, action) => {
  if (action === 'Disapprove') {
    const dialog = await openConfirmation(user, action);
    await user.click(dialog.getByRole('button', { name: action }));
  } else {
    await firstAction(user, action);
  }
};

describe('Services approval errors', () => {
  [
    ['Approve', 'Couldn’t approve this service. Try again.'],
    ['Disapprove', 'Couldn’t disapprove this service. Try again.'],
  ].forEach(([action, error]) => {
    it(`shows the server status and error after a failed ${action}`, async ({ mock }) => {
      const approvedIds = [inspector.id, ...organization.activatedServiceIds];
      const { user } = renderServices(mock, {
        change: () => Response.json({ message: 'Unavailable' }, { status: 503 }),
        reload: () => Response.json({ ...organization, activatedServiceIds: approvedIds }),
      });

      await startSingleChange(user, action);

      expect(await screen.findByText(error)).toBeVisible();
      expectChips(approvedIds);
    });
  });

  it('reloads before showing that someone else already disapproved the service', async ({
    mock,
  }) => {
    const { promise, resolve } = Promise.withResolvers();
    const { user, requests } = renderServices(mock, {
      change: () => Response.json({ message: 'Bad Request' }, { status: 400 }),
      reload: () => promise,
    });
    const dialog = await openConfirmation(user, 'Disapprove');
    const initialReadCount = getOrganizationReads(requests).length;
    await user.click(dialog.getByRole('button', { name: 'Disapprove' }));

    try {
      await waitFor(() =>
        expect(getOrganizationReads(requests)).toHaveLength(initialReadCount + 1),
      );
      expect(screen.getByText('Disapproving. This takes a few seconds.')).toBeVisible();
      expect(screen.queryByText(staleMessage)).not.toBeInTheDocument();
    } finally {
      await act(() =>
        resolve(
          Response.json({ ...organization, activatedServiceIds: approvedAfterOneDisapproval }),
        ),
      );
    }

    expect(await screen.findByText(staleMessage)).toBeVisible();
    expectChips(approvedAfterOneDisapproval);
    expect(screen.getAllByRole('button', { name: 'Approve' })).toHaveLength(3);
  });
});

describe('Credential agent warnings', () => {
  const longerAgent = buildService('#agent-10', agent.type);
  const primaryReference = `${organization.didDoc.id}${agent.id}`;
  const aliasReference = `${organization.didDoc.alsoKnownAs[0]}${agent.id}`;
  const checking = 'Checking whether other organizations use this agent.';
  const singularWarning = '1 other organization uses this agent. Its services may stop working.';
  const pluralWarning = '2 other organizations use this agent. Their services may stop working.';
  const ownWarning = 'This organization’s other services use this agent and may stop working.';
  const referenceOrganization = (slug, endpoints) =>
    buildOrganization(slug, `${slug} Training`, {
      services: endpoints.map((endpoint, index) =>
        buildService(`#inspector-${index}`, undefined, endpoint),
      ),
    });
  const primaryUser = referenceOrganization('Beech', [primaryReference, primaryReference]);
  const aliasUser = referenceOrganization('Birch', [aliasReference]);
  const prefixUser = referenceOrganization('Cedar', [`${organization.didDoc.id}${longerAgent.id}`]);
  const ownApproved = [agent.id, inspector.id];

  it('waits for the organization list before allowing a credential agent disapproval', async ({
    mock,
  }) => {
    const { promise, resolve } = Promise.withResolvers();
    const record = { ...organization, activatedServiceIds: [agent.id] };
    const { user, requests } = renderServices(mock, { record, loadOrganizations: () => promise });

    try {
      const dialog = await openConfirmation(user, 'Disapprove');
      expect(dialog.getByText(checking)).toBeVisible();
      expect(dialog.getByRole('button', { name: 'Disapprove' })).toBeDisabled();
    } finally {
      await act(() => resolve([record, aliasUser]));
    }

    const dialog = within(screen.getByRole('dialog'));
    expect(await dialog.findByText(singularWarning)).toBeVisible();
    expect(dialog.queryByText(checking)).not.toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Disapprove' }));
    await waitFor(() =>
      expect(getWrites(requests)).toEqual([
        {
          url: `${registrarApi}${approvalPath('deactivate')}`,
          method: 'POST',
          body: { serviceIds: [agent.id] },
        },
      ]),
    );
  });

  it('disapproves a non-agent service while the organization list is pending', async ({ mock }) => {
    const { promise, resolve } = Promise.withResolvers();
    const { user, requests } = renderServices(mock, { loadOrganizations: () => promise });

    try {
      await startSingleChange(user, 'Disapprove');
      await waitFor(() => expect(getWrites(requests)).toHaveLength(1));
    } finally {
      await act(() => resolve([organization]));
    }
  });

  const cases = [
    ['two other organizations, one using an alias DID', [primaryUser, aliasUser], [pluralWarning]],
    ['one other organization', [aliasUser], [singularWarning]],
    ['no external references', [], []],
    ['a reference to #agent-10', [prefixUser], []],
    ['its own approved services outside the batch', [], [ownWarning], ownApproved],
    ['its own approved services in the batch', [], [], ownApproved, 'Disapprove all'],
  ];

  cases.forEach(
    ([
      name,
      otherOrganizations,
      warnings,
      activatedServiceIds = [agent.id],
      action = 'Disapprove',
    ]) => {
      it(`shows the expected warning for ${name}`, async ({ mock }) => {
        const { user } = renderServices(mock, {
          record: {
            ...organization,
            services: [agent, longerAgent, inspector],
            activatedServiceIds,
          },
          loadOrganizations: (current) => [current, ...otherOrganizations],
        });
        await screen.findByRole('button', { name: /Alder Academy/ });

        const dialog = await openConfirmation(user, action);

        expect(
          dialog.queryAllByText(/may stop working\.$/).map((text) => text.textContent),
        ).toEqual(warnings);
      });
    },
  );
});

it('shows a non-superuser the new chips without the approvals panel, notes, or actions', async ({
  mock,
}) => {
  renderServices(mock, { scope: 'read:organizations admin:organizations-read' });
  await screen.findByText(agent.id);

  expectChips(organization.activatedServiceIds);
  expect(screen.queryByRole('region', { name: 'Approvals' })).not.toBeInTheDocument();
  expect(screen.queryAllByText(/^(Not )?in the Network Registry\./i)).toEqual([]);
  expect(screen.queryAllByRole('button', { name: /^(Approve|Disapprove)( all)?$/ })).toEqual([]);
});

it('explains who is emailed for pending services and shows the approved service note', async ({
  mock,
}) => {
  renderServices(mock, {});
  const panel = within(await screen.findByRole('region', { name: 'Approvals' }));

  expect(panel.getByRole('heading', { name: '2 of 4 services approved' })).toBeVisible();
  expect(panel.getByText('Only superusers see these controls.')).toBeVisible();
  expect(screen.getAllByRole('status').map((note) => note.textContent)).toEqual([
    agentNote,
    dependentNote,
    approvedNote,
    approvedNote,
  ]);
});
