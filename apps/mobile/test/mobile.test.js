import test from 'node:test';
import assert from 'node:assert/strict';
import { computeGoalProgress, createMobileApiClient } from '../src/lib/api.js';

test('computeGoalProgress computes averaged edits, chars, and files percentages', () => {
  const res = computeGoalProgress(
    { editEventCount: 15, qualifyingChars: 250, filesModifiedEst: 1 },
    { goalMinEdits: 30, goalMinChars: 250, goalMinFiles: 1 }
  );
  assert.equal(res.editsPct, 50);
  assert.equal(res.charsPct, 100);
  assert.equal(res.filesPct, 100);
  assert.equal(res.pct, 83);
});

test('createMobileApiClient attaches Bearer token and handles 204 responses', async () => {
  const calls = [];
  const fakeFetch = async (url, opts) => {
    calls.push({ url, opts });
    return { status: 204, ok: true };
  };

  const client = createMobileApiClient({
    baseUrl: 'http://localhost:8080/',
    getToken: async () => 'dp_sess_abc',
    fetchFn: fakeFetch
  });

  const out = await client.registerPushDevice('ExponentPushToken[123]', 'ios');
  assert.equal(out, null);
  assert.equal(calls[0].url, 'http://localhost:8080/v1/devices/push-token');
  assert.equal(calls[0].opts.headers.Authorization, 'Bearer dp_sess_abc');
});
