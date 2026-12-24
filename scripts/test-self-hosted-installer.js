#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { buildConfig } = require('./prepare-self-hosted-config.js');

const root = path.resolve(__dirname, '..');
const template = fs.readFileSync(path.join(root, 'wrangler.wolf-staging.toml'), 'utf8');
const production = fs.readFileSync(path.join(root, 'wrangler.toml'), 'utf8');
const workflow = fs.readFileSync(path.join(root, '.github/workflows/deploy-wolf-self-hosted.yml'), 'utf8');
const docs = fs.readFileSync(path.join(root, 'docs/WOLF-SELF-HOSTED-DEPLOYMENT.md'), 'utf8');

const accountId = 'c928add6dbc281ff05f06c9ba7703aef';
const databaseId = '12345678-1234-1234-1234-123456789abc';
const generated = buildConfig(template, accountId, databaseId);

assert.match(generated, /^name = "master-yousef-wolf-selfhosted"$/m);
assert.match(generated, /^main = "wolf-self-hosted-worker.js"$/m);
assert.match(generated, new RegExp('^account_id = "' + accountId + '"$', 'm'));
assert.match(generated, /^database_name = "master-yousef-wolf"$/m);
assert.match(generated, /^WORKER_NAME = "master-yousef-wolf-selfhosted"$/m);
assert.match(generated, new RegExp('^database_id = "' + databaseId + '"$', 'm'));
assert.match(generated, /^binding = "DB"$/m);
assert.match(generated, /^migrations_dir = "migrations\/wolf"$/m);
assert.match(generated, /workers_dev = true/);
assert.match(template, /master-yousef-wolf-staging/);
assert.match(production, /main = "panel-silence-worker.js"/);
assert.match(production, /binding = "KV"/);
assert.match(workflow, /secrets\.CLOUDFLARE_API_TOKEN/);
assert.match(workflow, /environment: production/);
assert.match(workflow, /inputs\.cloudflare_account_id/);
assert.match(workflow, /node scripts\/prepare-self-hosted-config\.js/);
assert.match(workflow, /wrangler deploy --config wrangler\.self-hosted\.deploy\.toml/);
assert.match(workflow, /rm -f wrangler\.self-hosted\.deploy\.toml/);
assert.match(workflow, /node scripts\/cf-self-hosted-api\.js verify-token/);
assert.match(workflow, /node scripts\/cf-self-hosted-api\.js check-access/);
assert.match(workflow, /d1 migrations apply master-yousef-wolf --remote --force/);
assert.match(workflow, /sqlite_master/);
assert.match(workflow, /\/api\/session/);
assert.match(workflow, /\/sw\.js/);
assert.match(workflow, /master-yousef-wolf-selfhosted/);
assert.match(template, /^account_id = "c928add6dbc281ff05f06c9ba7703aef"$/m);
assert.doesNotMatch(template, /90b167a62cd32cbadc577515649e328d/);
assert.doesNotMatch(production, /90b167a62cd32cbadc577515649e328d/);

// The API helper must reject the old wrong account ID and must never print the token.
const helper = fs.readFileSync(path.join(root, 'scripts/cf-self-hosted-api.js'), 'utf8');
assert.match(helper, /90b167a62cd32cbadc577515649e328d/);
assert.match(helper, /HTTP \$\{status\}/);
assert.match(helper, /Account \/ D1 \/ Read/);
assert.match(helper, /Workers Scripts \/ Edit/);
assert.doesNotMatch(helper, /console\.(log|error)\([^)]*TOKEN/);
assert.match(docs, /does not import.*KV users/i);

assert.throws(() => buildConfig(template, 'bad-account', databaseId), /CLOUDFLARE_ACCOUNT_ID/);
assert.throws(() => buildConfig(template, accountId, 'bad-db'), /D1 database ID/);

const passwordMigration = fs.readFileSync(path.join(root, 'migrations/wolf/0002_admin_password.sql'), 'utf8');
const expectedHash = crypto.createHash('sha256').update('ADMIN_tanel9990').digest('hex');
assert.match(passwordMigration, new RegExp(expectedHash), 'Permanent admin password hash must match the documented password.');
assert.match(passwordMigration, /INSERT OR REPLACE INTO settings/);
assert.doesNotMatch(passwordMigration, /ADMIN_tanel9990/);
const theme = fs.readFileSync(path.join(root, 'branding/wolf-self-hosted-theme.js'), 'utf8');
assert.match(theme, /WOLF_THEME_CSS/);
const brandedWorker = fs.readFileSync(path.join(root, 'wolf-self-hosted-worker.js'), 'utf8');
assert.match(brandedWorker, /WOLF_THEME_CSS/);
assert.match(brandedWorker, /wolf-self-hosted-theme/);
assert.match(brandedWorker, /wolf-branded-worker\.js/);

console.log('PASS: self-hosted config generation, account isolation, D1 binding, deployment workflow, permanent admin password and WOLF theme.');
