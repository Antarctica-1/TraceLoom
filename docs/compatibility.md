# HAR compatibility

The Edge browser test generates actual Playwright recordHar captures against an intercepted local fixture. The extension test uses the Edge DevTools network panel. Browser versions are recorded in the test output.

The synthetic matrix in test/compatibility.test.js checks missing or negative timings, status zero, incomplete initiators, MIME fallback, XHR and fetch hints, and preflight requests. These tests do not certify compatibility with Firefox, Safari, Charles, Proxyman, Fiddler or mitmproxy. Verified samples from those exporters are still needed.

Unknown time is normalized to zero for totals. Missing phases remain unavailable. A status of zero is a failure signal and does not identify the cause. Resource filters are heuristic. They never silently remove requests from the export.

Large imports show reading, parsing and analysis stages. JSON.parse and matching remain synchronous within their stage. The original CSP and 32 MiB limit remain in place.

To contribute an exporter case, create a minimal synthetic fixture using only reserved example hosts, no real credentials and no personal data. Include the exporter version and expected behavior. Do not attach real HAR files to issues.
