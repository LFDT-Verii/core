import { it } from 'node:test';
import { expect } from 'expect';
import * as matchers from '@testing-library/jest-dom/matchers';
import { screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { CustomRoutes } from 'react-admin';
import { Route } from 'react-router';
import ServicesList from '@/pages/services/ServicesList.jsx';
import {
  buildOrganization,
  createRegistrarDataProvider,
  mockRegistrarFetch,
  registrarApi,
  renderRegistrarApp,
  userId,
} from '@/test/registrarAppTestHelpers.jsx';

expect.extend(matchers);

const serviceId = '#issuer-1';
const organization = buildOrganization('wattle', 'Wattle Training', {
  services: [{ id: serviceId, type: 'Issuer', serviceEndpoint: 'https://issuer.example' }],
});
const deleteServicePath = `/organizations/${organization.id}/services/issuer-1`;
const UnusedServiceForm = () => null;

it('deletes the selected service after confirmation', async ({ mock }) => {
  const deleteService = mock.fn(() => new Response(null, { status: 204 }));
  const fetch = mockRegistrarFetch(mock, {
    [`GET /api/users/${userId}`]: () => Response.json({ id: userId, groupId: organization.id }),
    'GET /api/organizations/full': () => Response.json({ result: [organization] }),
    [`GET /api/organizations/full/${organization.id}`]: () =>
      Response.json(
        deleteService.mock.callCount() ? { ...organization, services: [] } : organization,
      ),
    [`DELETE /api${deleteServicePath}`]: deleteService,
  });
  renderRegistrarApp({
    initialPath: '/services',
    selectedOrganization: organization.id,
    children: (
      <CustomRoutes>
        <Route
          path="/services"
          element={
            <ServicesList EditComponent={UnusedServiceForm} CreateComponent={UnusedServiceForm} />
          }
        />
      </CustomRoutes>
    ),
  });
  const user = userEvent.setup();

  await user.click(await screen.findByRole('button', { name: 'DELETE' }));
  const dialog = within(await screen.findByRole('dialog'));
  expect(dialog.getByText(`Are you sure you want to delete ${serviceId} service?`)).toBeVisible();
  const deleteRequests = () =>
    fetch.mock.calls
      .map(({ arguments: [url, options] }) => ({
        url: String(url),
        method: options.method,
        body: options.body,
      }))
      .filter(({ method }) => method === 'DELETE');
  expect(deleteRequests()).toEqual([]);

  await user.click(dialog.getByRole('button', { name: 'Delete' }));

  await waitFor(() =>
    expect(deleteRequests()).toEqual([
      { url: `${registrarApi}${deleteServicePath}`, method: 'DELETE', body: undefined },
    ]),
  );
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText(serviceId)).not.toBeInTheDocument();
  });
});

it('returns the requested record id when the provider receives an empty delete response', async ({
  mock,
}) => {
  mockRegistrarFetch(mock, {
    [`DELETE /api${deleteServicePath}`]: () => new Response(null, { status: 204 }),
  });

  const result = await createRegistrarDataProvider().delete('services', {
    id: serviceId,
    previousData: { organizationId: organization.id },
  });

  expect(result).toEqual({ data: { id: serviceId } });
});
