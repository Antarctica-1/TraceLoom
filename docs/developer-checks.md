# Developer checks

Run from the project root on Node.js 22 or later. Use synthetic traffic on shared runners. Raw HAR files may contain credentials. Keep them outside artifacts and caches.

```sh
node build.js
npm test
node tools/preflight.js
node src/cli.js gate examples/baseline.har examples/incident.har --max-errors 4 --max-slow 3 --max-p95-ms 1120 --max-missing 0 --json
```

The example passes at equality. Lower the P95 limit to 1119 to get exit 1 with p95 in exceeded. Exit 2 indicates invalid input or execution failure. The JSON form takes baseline then incident, emits only aggregate fields and supports --config. Use --summary instead for a compact Markdown table with up to 20 example issues.

## Local composite Action after checkout and Node setup

```yaml
- uses: ./
  with:
    baseline: examples/baseline.har
    current: examples/incident.har
    gate: 'true'
    max-errors: '4'
    max-slow: '3'
    max-p95-ms: '1120'
    max-missing: '0'
```

Set limits for your service. A gate defaults to zero errors and zero slowdowns. The P95 and baseline-only limits are optional. All limits apply to the entire capture. P95 uses rounded 10 ms timings. An HTTP exchange counts once even if a GraphQL batch includes multiple errors. Missing bodies can hide application failures. A pending manual pair is not a confirmed slowdown. With gate disabled the Action reports without enforcing budgets.

## Reproduce

Install the locked evaluation dependencies with `npm ci --prefix eval --ignore-scripts --no-audit`. The Edge checks require Microsoft Edge on the test machine.

- `node test/bench.js` measures paired parse, analysis, export and verification. It uses repeated URLs and reports the median of five runs.
- `node test/performance.cjs` checks a single synthetic HAR with 20,000 distinct paths and embedded content. Import includes two animation frames. Search measures synchronous filtering and layout. The ten-page check measures repeated rendering, not human reading time. The script enforces a 100-row DOM bound, last-row navigation and masking. Timings vary by machine. Pass a previous compatible standalone HTML path to compare builds locally.
- `node eval/developer.cjs` runs Express and GraphQL on loopback and records a real browser exchange with CORS preflight, a mixed HTTP 200 batch and a finite event stream. It checks the CLI result, verifies clean HAR structure and searches outputs for synthetic markers.
- `node test/workbench.cjs` checks selection scope, dual import, undo, phase timing, keyboard controls and language switching. `node eval/extension.cjs` checks the native DevTools panel.

The 32 MiB and 20,000 entry limits apply per input. Parsing and analysis still run on the main thread. Pagination bounds rendered rows, not total memory. In-memory URL reuse is bounded per capture. It skips request bodies, OPTIONS and GraphQL. The cache is never exported.
