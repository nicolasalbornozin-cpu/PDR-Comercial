const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const code = ts.transpileModule(readFileSync('supabase/functions/password-reset-request/index.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const receipt = '40ea408b-e1b1-4e82-b59b-8cf8a42e43c6';
const rut = '123456785';
const deviceProof = 'a'.repeat(64);
const oldApproval = '2025-12-28T15:00:00.000Z';

function fixture({ allowed = true, approved = true } = {}) {
  const rows = {
    profiles: [{ id: 'person', rut, active: true, employment_status: 'active' }],
    password_recovery_devices: [{ user_id: 'person', proof_hash: deviceProof, expired: true }],
    password_reset_requests: [{
      id: 'request', user_id: 'person', notice_id: receipt, device_proof_hash: deviceProof,
      status: approved ? 'resolved' : 'pending', approved_at: approved ? oldApproval : null, consumed_at: null,
    }],
  };
  const changes = [];
  let handler;
  const admin = {
    auth: { admin: { generateLink: async ({ email, type }) => {
      assert.deepEqual([email, type], [rut + '@pdr.internal', 'recovery']);
      return { data: { user: { id: 'person' }, properties: { hashed_token: 'synthetic-recovery-token' } } };
    } } },
    from(table) {
      const predicates = [];
      let update;
      let remove = false;
      function execute() {
        const matched = rows[table].filter(row => predicates.every(predicate => predicate(row)));
        if (update) matched.forEach(row => Object.assign(row, update));
        if (remove) rows[table] = rows[table].filter(row => !matched.includes(row));
        return { data: matched[0] ?? null };
      }
      return {
        eq(key, value) { predicates.push(row => row[key] === value); return this; },
        not(key, operator, value) {
          assert.equal(operator, 'is');
          predicates.push(row => row[key] !== value);
          return this;
        },
        is(key, value) { return this.eq(key, value); },
        select() { return this; },
        update(value) { update = value; return this; },
        delete() { remove = true; return this; },
        maybeSingle: async () => execute(),
        then(resolve) { resolve(execute()); },
      };
    },
  };
  const recovery = {
    rpc: async () => ({ data: allowed }),
    auth: {
      verifyOtp: async ({ type, token_hash }) => {
        assert.deepEqual([type, token_hash], ['recovery', 'synthetic-recovery-token']);
        return { data: { user: { id: 'person' }, session: {} } };
      },
      updateUser: async ({ password }) => { changes.push(password); return {}; },
      signOut: async ({ scope }) => { changes.push(scope); },
    },
  };
  vm.runInNewContext(code, {
    exports: {}, Response, TextEncoder,
    Deno: { env: { get: key => key }, serve: fn => { handler = fn; } },
    require: name => {
      if (name.startsWith('npm:@supabase/')) return { createClient: (_, key) => key === 'SUPABASE_SERVICE_ROLE_KEY' ? admin : recovery };
      if (name.endsWith('/cors.ts')) return { corsHeaders: {}, jsonResponse: (body, status = 200) => new Response(JSON.stringify(body), { status }) };
      if (name.endsWith('/rut.ts')) return { internalEmail: id => id + '@pdr.internal', normalizeRut: value => value, isValidRut: value => value === rut };
      if (name.endsWith('/recovery-device.ts')) return {
        assistedApprovalCutoff: () => '2026-12-28T14:30:00.000Z',
        proofHash: async value => typeof value === 'string' ? value : null,
        isRecoveryDevice: async (_, userId, hash, { alreadyApproved = false } = {}) =>
          rows.password_recovery_devices.some(row => row.user_id === userId && row.proof_hash === hash && (alreadyApproved || !row.expired)),
      };
      if (name.includes('edge-runtime')) return {};
      throw Error('Unexpected import ' + name);
    },
  });
  async function call(body) {
    const response = await handler(new Request('https://example.invalid', { method: 'POST', body: JSON.stringify(body) }));
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    return { status: response.status, data: await response.json() };
  }
  return { call, changes, rows };
}

async function test() {
  const reset = { action: 'recover', rut, receipt, deviceProof, password: 'NuevaClave12' };
  const setup = fixture();
  const assisted = fixture();
  assisted.rows.password_reset_requests[0].device_proof_hash = null;
  assert.equal((await assisted.call({ action: 'status', receipt })).data.approved, false);
  assert.equal((await setup.call({ action: 'status', receipt })).data.approved, false);
  assert.equal((await setup.call({ action: 'status', receipt, deviceProof })).data.automatic, true);
  assert.equal((await setup.call({ ...reset, deviceProof: undefined })).status, 409);
  assert.equal((await setup.call({ ...reset, deviceProof: 'b'.repeat(64) })).status, 409);
  assert.equal((await setup.call({ ...reset, rut: 'other' })).status, 409);
  assert.equal((await setup.call({ ...reset, password: 'débil' })).status, 400);
  assert.equal((await fixture({ approved: false }).call(reset)).status, 409);
  const suspended = fixture({ allowed: false });
  assert.equal((await suspended.call(reset)).status, 409);
  assert.deepEqual(suspended.changes, ['local']);
  assert.equal(suspended.rows.password_reset_requests[0].consumed_at, null);
  const outcomes = await Promise.all([setup.call(reset), setup.call(reset)]);
  assert.deepEqual(outcomes.map(result => result.status).sort(), [200, 409]);
  assert.deepEqual(setup.changes, [reset.password, 'global']);
  assert.equal(setup.rows.password_recovery_devices.length, 0);
  assert.equal((await setup.call({ action: 'status', receipt, deviceProof })).data.approved, false);
  console.log('PASS: una aprobación antigua funciona una sola vez con su dispositivo y RUT, incluso después de expirar la inscripción del dispositivo.');
}

test().catch(error => { console.error(error); process.exitCode = 1; });
