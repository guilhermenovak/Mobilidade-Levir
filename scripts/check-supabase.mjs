import { readConfig } from '../apps/api/config.mjs';

const config = readConfig({ ...process.env, APP_BACKEND: 'supabase' });
const headers = { apikey: config.supabasePublishableKey, 'Content-Type': 'application/json' };
async function request(path, options = {}) {
  const response = await fetch(`${config.supabaseUrl}${path}`, {
    ...options,
    headers,
    signal: AbortSignal.timeout(15000),
  });
  return { status: response.status, data: await response.json() };
}
const auth = await request('/auth/v1/settings');
const database = await request('/rest/v1/rpc/get_state', { method: 'POST', body: '{}' });
const protectedRpc = [401, 403].includes(database.status) && database.data.code === '42501';
const tables = await Promise.all(['users', 'vehicles', 'rentals', 'rides', 'wallet_transactions'].map(async name => {
  const result = await request(`/rest/v1/${name}?select=id&limit=0`);
  return { name, status: result.status, code: result.data.code, protected: [401,403].includes(result.status) && result.data.code === '42501' };
}));
console.log(JSON.stringify({
  projectUrl: config.supabaseUrl,
  auth: { status: auth.status, emailEnabled: auth.data.external?.email, phoneEnabled: auth.data.external?.phone },
  database: { status: database.status, code: database.data.code, message: database.data.message, protectedRpc },
  tables,
}, null, 2));
if (auth.status !== 200) process.exitCode = 1;
else if (database.data.code === 'PGRST202') process.exitCode = 2;
else if (!protectedRpc || tables.some(table => !table.protected)) process.exitCode = 3;
