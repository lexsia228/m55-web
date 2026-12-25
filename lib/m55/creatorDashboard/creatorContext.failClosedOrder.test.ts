import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const serverOnlyPath = require.resolve('server-only');
require.cache[serverOnlyPath] = {
  id: serverOnlyPath,
  filename: serverOnlyPath,
  loaded: true,
  exports: {},
} as NodeModule;

const { resolveCreatorContextFromSession } = await import('./creatorContext.ts');

function inconsistentEnv(): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'development',
    M55_R8_ISOLATED_DATABASE_URL: 'postgresql://127.0.0.1:54322/postgres',
  } as NodeJS.ProcessEnv;
}

describe('resolveCreatorContextFromSession — FAIL_CLOSED before DB', () => {
  it('production function: inconsistent authority → PORTAL_UNAVAILABLE with zero DB calls', async () => {
    let dbCalls = 0;
    const result = await resolveCreatorContextFromSession({
      env: inconsistentEnv(),
      authFn: async () => ({ userId: 'user_test_1' }),
      getSupabaseAdminFn: () => {
        dbCalls += 1;
        throw new Error('DB must not be reached under FAIL_CLOSED_INCONSISTENT');
      },
    });
    assert.deepEqual(result, { ok: false, error: 'PORTAL_UNAVAILABLE' });
    assert.equal(dbCalls, 0);
  });

  it('production function: unauthorized short-circuits before authority DB access', async () => {
    let dbCalls = 0;
    let authCalls = 0;
    const result = await resolveCreatorContextFromSession({
      env: inconsistentEnv(),
      authFn: async () => {
        authCalls += 1;
        return { userId: null };
      },
      getSupabaseAdminFn: () => {
        dbCalls += 1;
        throw new Error('DB must not be reached when unauthorized');
      },
    });
    assert.deepEqual(result, { ok: false, error: 'UNAUTHORIZED' });
    assert.equal(authCalls, 1);
    assert.equal(dbCalls, 0);
  });
});
