# TraceLoom

[简体中文](README.zh-CN.md) · [在线体验](https://antarctica-1.github.io/TraceLoom/?lang=zh) · [Live demo](https://antarctica-1.github.io/TraceLoom/) · [Releases](https://github.com/Antarctica-1/TraceLoom/releases/latest) · [![Tests and privacy checks](https://github.com/Antarctica-1/TraceLoom/actions/workflows/test.yml/badge.svg)](https://github.com/Antarctica-1/TraceLoom/actions/workflows/test.yml)

Compare two browser network captures locally. See which requests failed, slowed down or disappeared. Replace URLs with short IDs before sharing a report with a teammate or an AI assistant.

![Search for orders, switch to masked IDs and review the incident report](docs/walkthrough.gif)

## Try it in a minute

1. Open the demo with synthetic data. Search for `/orders`. Three calls returned 401.
2. Clear the search. The session refresh changed from 200 to 503 and took 1,120 ms instead of 90 ms. Timing alone cannot establish causality.
3. Select **Mask for sharing**. Check the report under **AI brief** before copying. The tool never sends a request to a model.

For real traffic, download **TraceLoom.html** and verify its release checksum. Open it locally in Edge. Import the incident HAR, then add the healthy baseline. GitHub hosts the online page. The local file needs no account, server or installation.

Local paths are visible by default. Never share original HAR files or the private mapping file. Filters change the view, while checkboxes control exports. With all requests selected, reports also include missing calls and repeated groups. Timing and behavior can still identify a service. See [privacy](PRIVACY.md) and [export boundaries](SECURITY.md).

## Developer tools

Load the unpacked [extension](extension/) in developer mode. Reopen DevTools, choose TraceLoom and mark steps in the same order for both recordings. The recorder does not read response bodies. To detect GraphQL errors inside HTTP 200 responses, import a HAR that includes response bodies.

## CLI

Use Node.js 22 or newer from a source checkout. No runtime dependencies. The npm package is staged locally and has not been published.

```sh
node src/cli.js report examples/baseline.har examples/incident.har
node src/cli.js gate examples/baseline.har examples/incident.har
node src/cli.js clean examples/incident.har clean.har
node src/cli.js verify clean.har
```

With two HAR arguments, report and gate take baseline first and write Markdown to stdout. For file output use `report current.har output.md baseline.har`. The gate exits 1 for errors or slowdowns and 2 for invalid input. The example intentionally fails the gate.

## CI

Run after checkout and Node.js setup in a trusted job. Reports appear in the job summary, visible to people with access to that run. Use synthetic data for public workflows. Pin a reviewed commit for production.

```yaml
- uses: Antarctica-1/TraceLoom@v0.7.0
  with:
    baseline: examples/baseline.har
    current: examples/incident.har
    gate: 'false'
```

[Playwright markers](docs/operations.md) · [Evaluation](docs/coverage.md) · [Limitations](docs/compatibility.md) · [Contribution guide](CONTRIBUTING.md) · [Feedback](https://github.com/Antarctica-1/TraceLoom/issues/2)

Build with `node build.js`. Test with `npm test`. MIT licensed. The initial implementation, tests and documentation were generated with OpenAI Codex from the author's requirements.
