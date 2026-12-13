# Reservation concurrency investigation

This project was prepared with AI assistance for this task. All records are fictional. It is a small working API with a concurrency defect, not a client repository or a completed solution.

An ordinary request works, but concurrent requests can reserve more stock than exists or create two reservations for the same key. Your task is to reproduce those failures, trace the state changes, compare fixes, and change the service without hiding the failures in the tests.

## Start on your Mac

Use Node.js 20 or newer and an editor with a JavaScript debugger, such as WebStorm. No packages or cloud services are required.

1. Open this folder in the editor.
2. Run `node --test race.test.mjs` in its terminal. Three tests are expected to fail in the supplied version.
3. Read `BRIEF.md`, then inspect `service.mjs` and the deterministic concurrency harness in `race.test.mjs`.
4. Run `node benchmark.mjs` to collect baseline timings. Timing alone does not establish correctness.
5. To inspect HTTP behavior, run `node server.mjs` and visit `http://127.0.0.1:3210/health`. The service listens only on the local computer. Stop it with Ctrl+C.

The tests create a fresh inventory for each case. They hold the simulated adapter behind a manual gate, then release it after both calls have had an opportunity to run. This makes the failing interleaving reproducible without guessing a sleep duration.

## Working approach

Keep a copy of the original folder. Use the debugger to inspect when stock and key values are checked, when execution yields, and when the state changes. Compare a simple lock around the whole service with a narrower design. Explain which requests have to share a lock and which should remain independent. Check what happens when the adapter fails.

Keep the public response contract and all existing test expectations. You may add tests to cover a failure you discover. Run the complete suite after the fix, then compare benchmark results under the same workload. Record actual observations rather than predicting a successful result.

## Expected outputs

1. A folder containing the repaired source and any added regression tests.
2. A text file containing the test output and the measured results for the baseline and compared candidates.
3. A short text note explaining the failure, the chosen fix, the rejected alternative, and the limits of the solution.

The completed fix and final evidence are not included in this starter. The recording should begin only after the idea is approved.
