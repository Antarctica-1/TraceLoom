# TraceLoom

[简体中文](README.zh-CN.md) · [在线体验](https://antarctica-1.github.io/TraceLoom/?lang=zh) · [Live demo](https://antarctica-1.github.io/TraceLoom/) · [Releases](https://github.com/Antarctica-1/TraceLoom/releases/latest) · [![Tests and privacy checks](https://github.com/Antarctica-1/TraceLoom/actions/workflows/test.yml/badge.svg)](https://github.com/Antarctica-1/TraceLoom/actions/workflows/test.yml)

Compare two browser network captures locally. See which requests failed, slowed down or disappeared. Replace URLs with short IDs before sharing a report with a teammate or an AI assistant.

![Search for orders, switch to masked IDs and review the incident report](docs/walkthrough.gif)

## 0.8.0 · Incident workbench

The optional quick tour walks through a synthetic 503, selecting just that request and opening a masked ticket. Use **Team ticket** for a [short handoff](examples/ticket.md) with up to five groups, or the [full brief](examples/diagnosis.md) for all selected rows. Click an evidence ID to locate the request. IDs reflect the current selection in time order and can change after edits. Never share the local path map. The reader shows up to 90 content lines. Review the full Markdown before copying or saving.

Generate a ticket with `node src/cli.js report examples/baseline.har examples/incident.har --ticket`.

Filter paired outcomes to distinguish new failures, persistent failures and recoveries. Missing GraphQL evidence can leave an outcome unknown. Unconfirmed rows are excluded. Press / to search, type 5xx and press Escape to clear filters. Same-route navigation groups by method and route, not by retry or exact parameters.

**Feedback** previews four fixed choices locally. Nothing is submitted automatically. [Trial guide and local summary](docs/feedback.md)

Drop two HAR files together and choose the incident. **Swap logs** resets selections and manual confirmations. Click an issue to inspect a representative request, or search for `#7` to jump to entry 7. Focus a path and use ↑ / ↓. Missing phase times show a dash. Zero is a measured value rounded to 10 ms.

Filters keep your export selection. Use **Only filtered** to restrict it, including rows beyond the first 100. Undo restores the previous selection. Optional phase timings and size bands apply to both Markdown and masked HAR and may reveal usage patterns.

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

Version 0.8.0 adds [budgets, JSON output and Edge checks](docs/developer-checks.md). The example runs from a checkout of this repository.

Run after checkout and Node.js setup in a trusted job. Reports appear in the job summary, visible to people with access to that run. Use synthetic data for public workflows. Pin a reviewed commit for production.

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

[Playwright markers](docs/operations.md) · [Evaluation](docs/coverage.md) · [Limitations](docs/compatibility.md) · [Contribution guide](CONTRIBUTING.md) · [Feedback](https://github.com/Antarctica-1/TraceLoom/issues/2)

Build with `node build.js`. Test with `npm test`. MIT licensed. The initial implementation, tests and documentation were generated with OpenAI Codex from the author's requirements.
