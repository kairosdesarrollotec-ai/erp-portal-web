import { authenticatedFetch } from './auth-fetch';
import createClient from 'openapi-fetch';
import type { paths } from './search.generated';

export const searchApiClient = createClient<paths>({
  baseUrl: import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000',
  fetch: authenticatedFetch,
});
