import { render } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { Admin, memoryStore, TestMemoryRouter } from 'react-admin';
import { Route } from 'react-router';
import Dashboard from '@/components/Dashboard.jsx';
import MainLayout from '@/layouts/MainLayout.jsx';
import ServicesList from '@/pages/services/ServicesList.jsx';
import theme from '@/theme/theme.js';
import { AuthContext } from '@/utils/auth/AuthContext.js';
import { buildToken } from '@/utils/auth/__tests__/TestAuthProvider.jsx';
import remoteDataProvider from '@/utils/remoteDataProvider.js';

export const registrarApi = 'https://registrar.example/api';
export const superuserScope = 'read:organizations admin:organizations';
export const userId = 'auth0|registrar-test';

export const buildOrganization = (slug, name, fields = {}) => ({
  id: `did:web:${slug}.example`,
  profile: { name, location: { countryCode: 'AU' } },
  services: [],
  ...fields,
});

export const createRegistrarAuth = (scope = 'read:organizations') => ({
  isLoading: false,
  isAuthenticated: true,
  user: { sub: userId },
  getAccessToken: async () => buildToken({ scope }),
});

export const createRegistrarDataProvider = (auth = createRegistrarAuth()) =>
  remoteDataProvider({ registrarApi }, auth);

export const organizationListResponse = (organizations) => Response.json({ result: organizations });

export const mockRegistrarFetch = (mock, routes = {}) =>
  mock.method(globalThis, 'fetch', async (url, { method = 'GET' } = {}) => {
    const endpoint = new URL(url);
    const handler = routes[`${method} ${endpoint.pathname}`];
    if (handler) {
      return handler();
    }
    if (method === 'GET' && endpoint.pathname === '/reference/countries') {
      return Response.json([{ code: 'AU', name: 'Australia' }]);
    }
    throw new Error(`Unexpected request: ${method} ${url}`);
  });

const UnusedServiceForm = () => null;

export const servicesRoute = (
  <Route
    path="/services"
    element={<ServicesList EditComponent={UnusedServiceForm} CreateComponent={UnusedServiceForm} />}
  />
);

export const renderRegistrarApp = ({
  auth = createRegistrarAuth(),
  initialPath = '/',
  selectedOrganization = '',
  dashboard = Dashboard,
  children,
}) => {
  const paths = [];
  const store = memoryStore({ selectedOrganization });
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { gcTime: 0, retry: false, refetchOnWindowFocus: false },
      mutations: { gcTime: 0, retry: false },
    },
  });

  render(
    <TestMemoryRouter
      initialEntries={[initialPath]}
      locationCallback={({ pathname }) => paths.push(pathname)}
    >
      <AuthContext.Provider value={auth}>
        <Admin
          dataProvider={createRegistrarDataProvider(auth)}
          dashboard={dashboard}
          layout={MainLayout}
          queryClient={queryClient}
          store={store}
          theme={theme}
          disableTelemetry
        >
          {children}
        </Admin>
      </AuthContext.Provider>
    </TestMemoryRouter>,
  );

  return paths;
};
