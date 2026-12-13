import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { createInventory } from './service.mjs';

function heldAdapter() {
  let release;
  let entered;
  const gate = new Promise(resolve => { release = resolve; });
  const firstEntry = new Promise(resolve => { entered = resolve; });
  return { release, firstEntry, adapter: async () => { entered(); await gate; } };
}

async function concurrent(inventory, gate, requests) {
  const work = requests.map(request => inventory.reserve(request));
  await gate.firstEntry;
  await nextTurn();
  gate.release();
  return Promise.all(work);
}

test('sequential creation and replay preserve reservation identity', async () => {
  const inventory = createInventory();
  const request = { key: 'one', sku: 'WIDGET', quantity: 2 };
  const first = await inventory.reserve(request);
  const replay = await inventory.reserve(request);
  assert.equal(first.status, 201);
  assert.equal(replay.status, 200);
  assert.equal(replay.reservation.id, first.reservation.id);
  assert.equal(inventory.snapshot().stock.WIDGET, 3);
});

test('concurrent different keys cannot oversell one SKU', async () => {
  const gate = heldAdapter();
  const inventory = createInventory({ beforeCommit: gate.adapter });
  const results = await concurrent(inventory, gate, [
    { key: 'first', sku: 'WIDGET', quantity: 4 },
    { key: 'second', sku: 'WIDGET', quantity: 4 },
  ]);
  assert.deepEqual(results.map(r => r.status).sort(), [201, 409]);
  assert.equal(inventory.snapshot().stock.WIDGET, 1);
  assert.equal(inventory.snapshot().reservations.length, 1);
});

test('concurrent identical retries create only one reservation', async () => {
  const gate = heldAdapter();
  const inventory = createInventory({ beforeCommit: gate.adapter });
  const request = { key: 'retry', sku: 'WIDGET', quantity: 2 };
  const results = await concurrent(inventory, gate, [request, request]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 201]);
  assert.equal(results[0].reservation.id, results[1].reservation.id);
  assert.equal(inventory.snapshot().stock.WIDGET, 3);
  assert.equal(inventory.snapshot().reservations.length, 1);
});

test('one key cannot create reservations for two different SKUs', async () => {
  const gate = heldAdapter();
  const inventory = createInventory({ beforeCommit: gate.adapter });
  const results = await concurrent(inventory, gate, [
    { key: 'shared', sku: 'WIDGET', quantity: 2 },
    { key: 'shared', sku: 'CABLE', quantity: 2 },
  ]);
  assert.deepEqual(results.map(r => r.status).sort(), [201, 409]);
  assert.equal(results.find(r => r.status === 409).error, 'key_conflict');
  assert.equal(inventory.snapshot().reservations.length, 1);
  assert.equal(Object.values(inventory.snapshot().stock).reduce((a, b) => a + b), 8);
});

test('waiting on one SKU does not block an independent SKU', async () => {
  const gate = heldAdapter();
  const inventory = createInventory({ beforeCommit: request => request.sku === 'WIDGET' ? gate.adapter() : Promise.resolve() });
  const slow = inventory.reserve({ key: 'slow', sku: 'WIDGET', quantity: 1 });
  await gate.firstEntry;
  let fastResult;
  const fast = inventory.reserve({ key: 'fast', sku: 'CABLE', quantity: 1 }).then(result => { fastResult = result; });
  try {
    await nextTurn();
    assert.equal(fastResult?.status, 201, 'CABLE must finish before the WIDGET adapter is released');
  } finally { gate.release(); await Promise.all([slow, fast]); }
});

test('a failed adapter leaves no stock mutation or blocked future attempt', async () => {
  let fail = true;
  const inventory = createInventory({ beforeCommit: async () => { if (fail) throw new Error('adapter unavailable'); } });
  const request = { key: 'recover', sku: 'WIDGET', quantity: 2 };
  await assert.rejects(inventory.reserve(request), /adapter unavailable/);
  assert.equal(inventory.snapshot().stock.WIDGET, 5);
  fail = false;
  const result = await inventory.reserve(request);
  assert.equal(result.status, 201);
  assert.equal(inventory.snapshot().stock.WIDGET, 3);
});

test('invalid input and insufficient stock do not mutate state', async () => {
  const inventory = createInventory();
  assert.equal((await inventory.reserve({ key: 'bad', sku: 'WIDGET', quantity: -1 })).status, 400);
  assert.equal((await inventory.reserve({ key: 'big', sku: 'WIDGET', quantity: 6 })).status, 409);
  assert.equal(inventory.snapshot().stock.WIDGET, 5);
});
