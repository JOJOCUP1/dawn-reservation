import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { createInventory } from './service.mjs';

const samples = [];
for (let run = 1; run <= 3; run++) {
  const inventory = createInventory({ stock: { WIDGET: 100, CABLE: 100 }, beforeCommit: () => delay(15) });
  const start = performance.now();
  const durations = [];
  const results = await Promise.all(Array.from({ length: 40 }, async (_, index) => {
    const began = performance.now();
    const result = await inventory.reserve({ key: `run${run}:request${index}`, sku: index % 2 ? 'WIDGET' : 'CABLE', quantity: 1 });
    durations.push(performance.now() - began);
    return result;
  }));
  durations.sort((a, b) => a - b);
  samples.push({ run, elapsedMs: Math.round(performance.now() - start), p95Ms: Math.round(durations[Math.ceil(durations.length * 0.95) - 1]), created: results.filter(r => r.status === 201).length, stock: inventory.snapshot().stock });
}
console.log(JSON.stringify({ workload: '40 concurrent requests, two SKUs, 15 ms adapter latency, three runs', samples }, null, 2));
