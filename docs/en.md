# TraceLoom — compare two browser sessions locally

[Live demo](https://antarctica-1.github.io/TraceLoom/) · [Offline release](https://github.com/Antarctica-1/TraceLoom/releases/tag/v0.6.0)

Use synthetic examples online. Use the verified local file for real logs.

Which request failed after the last change? Open TraceLoom.html from a source checkout. No sign-in or server is required. English is the default. Switch to Chinese in the header. Local mode shows real paths. Mask the view before taking screenshots. Never share the private path map.

1. Select Session retries, then Failed. Request R007 changed from HTTP 200 to 503. This observation alone cannot establish the cause of the surrounding failures.
2. Select Reordered calls. Compare request 6 with baseline request 9. Ambiguous calls need review.
3. Preview the summary with AI brief. Review the contents before saving. The synthetic HAR omits original text but timing patterns may still be recognizable.

For DevTools, enable developer mode in Edge and load the extension folder unpacked. Reopen DevTools and select TraceLoom. Use only traffic you are authorized to inspect. Clear the panel after use. Never attach real logs or credentials to public issues.

Run `npm run demo` with Node.js 22.14 or later for a self-checking synthetic example. [Report a problem](https://github.com/Antarctica-1/TraceLoom/issues/new/choose) with synthetic data and reproduction steps only.
