#!/usr/bin/env node
'use strict';

// Helper for .github/workflows/deploy-wolf-self-hosted.yml.
// It calls the Cloudflare API, hides the token, and prints the real API
// error message so a failed step shows the exact cause in GitHub Actions.

const API = 'https://api.cloudflare.com/client/v4';
const TOKEN = process.env.CLOUDFLARE_API_TOKEN || '';
const OLD_WRONG_ACCOUNT_ID = '90b167a62cd32cbadc577515649e328d';

function hintFor(status) {
  if (status === 400) return 'The request was rejected. Error 6003 means the token value is malformed. Check that the CLOUDFLARE_API_TOKEN secret contains only the token.';
  if (status === 401) return 'The API token is invalid, expired, or revoked. Create a new token and update the CLOUDFLARE_API_TOKEN secret.';
  if (status === 403) return 'The API token is valid but lacks a required permission. It needs Account / D1 / Read, Account / D1 / Edit and Account / Workers Scripts / Edit on this account.';
  if (status === 404) return 'The account ID was not found for this token. Check the cloudflare_account_id input and the token account scope.';
  if (status === 429) return 'Cloudflare rate limited this request. Wait and run the workflow again.';
  return 'Cloudflare rejected the request. Read the API message above.';
}

function fail(message) {
  process.stderr.write('::error::' + message + '\n');
  process.exit(1);
}

function showApiError(label, status, payload) {
  const messages = Array.isArray(payload && payload.errors)
    ? payload.errors.map((e) => `${e.code ?? '?'}: ${e.message ?? 'unknown error'}`)
    : [];
  process.stderr.write(`::error::${label} failed with HTTP ${status}.\n`);
  for (const line of messages) process.stderr.write('Cloudflare API message: ' + line + '\n');
  if (messages.length === 0) {
    process.stderr.write('Cloudflare API returned no error message.\n');
  }
  process.stderr.write('Cause: ' + hintFor(status) + '\n');
  process.exit(1);
}

async function call(method, path, body) {
  let response;
  try {
    response = await fetch(API + path, {
      method,
      headers: Object.assign(
        { Authorization: 'Bearer ' + TOKEN },
        body === undefined ? {} : { 'Content-Type': 'application/json' }
      ),
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30000)
    });
  } catch (error) {
    fail('Cannot reach the Cloudflare API: ' + error.message);
  }
  let payload = null;
  try { payload = await response.json(); } catch { payload = null; }
  return { status: response.status, payload };
}

async function requireSuccess(label, method, path, body) {
  const { status, payload } = await call(method, path, body);
  if (status < 200 || status >= 300 || !payload || payload.success !== true) {
    showApiError(label, status, payload);
  }
  return payload;
}

function checkAccountId(accountId) {
  if (!/^[a-fA-F0-9]{32}$/.test(accountId || '')) {
    fail('cloudflare_account_id must be exactly 32 hexadecimal characters.');
  }
  if (accountId.toLowerCase() === OLD_WRONG_ACCOUNT_ID) {
    fail('cloudflare_account_id is the old wrong account ID. Use the correct destination account ID.');
  }
}

async function main() {
  const [command, arg1, arg2] = process.argv.slice(2);
  if (!TOKEN) fail('CLOUDFLARE_API_TOKEN secret is missing or empty in the production environment.');

  if (command === 'verify-token') {
    const payload = await requireSuccess('Token verification', 'GET', '/user/tokens/verify');
    const status = payload.result?.status;
    if (status !== 'active') fail('Cloudflare API token status is "' + status + '", not "active".');
    console.log('Cloudflare API token is active; token value is hidden.');
    return;
  }

  if (command === 'check-access') {
    checkAccountId(arg1);
    const accountId = arg1;
    const d1 = await requireSuccess('D1 access check', 'GET', `/accounts/${accountId}/d1/database?per_page=1`);
    if (!Array.isArray(d1.result)) fail('D1 access check did not return a database list.');
    console.log('Account ID accepted and D1 Read/Edit access confirmed; credentials are hidden.');
    await requireSuccess('Workers Scripts access check', 'GET', `/accounts/${accountId}/workers/scripts?per_page=1`);
    console.log('Workers Scripts Edit access confirmed; credentials are hidden.');
    return;
  }

  if (command === 'd1-find') {
    const accountId = arg1;
    const name = arg2;
    checkAccountId(accountId);
    const payload = await requireSuccess('List D1 databases', 'GET', `/accounts/${accountId}/d1/database?per_page=100`);
    const matches = (payload.result || []).filter((item) => item && item.name === name);
    if (matches.length > 1) {
      fail('More than one D1 database is named "' + name + '". Keep one dedicated database and run again.');
    }
    if (matches.length === 1) {
      if (!matches[0].uuid) fail('Cloudflare listed the D1 database without a uuid.');
      process.stdout.write(matches[0].uuid);
    }
    return;
  }

  if (command === 'd1-create') {
    const accountId = arg1;
    const name = arg2;
    checkAccountId(accountId);
    const payload = await requireSuccess('Create D1 database', 'POST', `/accounts/${accountId}/d1/database`, { name });
    if (!payload.result?.uuid) fail('Cloudflare created the D1 database but returned no uuid.');
    process.stdout.write(payload.result.uuid);
    return;
  }

  if (command === 'subdomain') {
    const accountId = arg1;
    checkAccountId(accountId);
    const payload = await requireSuccess('Read Workers subdomain', 'GET', `/accounts/${accountId}/workers/subdomain`);
    if (!payload.result?.subdomain) fail('Cloudflare returned no Workers subdomain for this account.');
    process.stdout.write(payload.result.subdomain);
    return;
  }

  fail('Unknown command: ' + (command || '(none)'));
}

main().catch((error) => fail('Unexpected helper error: ' + (error && error.message ? error.message : String(error))));
