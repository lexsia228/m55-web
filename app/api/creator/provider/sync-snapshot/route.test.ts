import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

const ROUTE = join(dirname(fileURLToPath(import.meta.url)), 'route.ts');

describe('creator provider sync-snapshot route contract', () => {
  it('requires POST JSON idempotency key and uses syncCreatorProviderSnapshotForSessionV1', () => {
    const src = readFileSync(ROUTE, 'utf8');
    assert.match(src, /export async function POST/);
    assert.match(src, /syncCreatorProviderSnapshotForSessionV1/);
    assert.match(src, /parseClientIdempotencyKey/);
    assert.match(src, /request\.headers\.get\('origin'\)/);
    assert.match(src, /content-type/);
    assert.match(src, /application\/json/);
    assert.match(src, /PRIVATE_JSON_RESPONSE_HEADERS/);
    assert.doesNotMatch(src, /refreshProvider/);
  });
});