# Charmin & Jermaine private booking preview

The booking owner issues one private agreement link in WGOS. In the artist preview, `/sign/<agreement-id>#access=<token>` opens the SignWell agreement, waits for server verification, then offers the signed deposit or full payment. The same page displays the WGOS receipt. The original `/service-booking?agreement=<id>#access=<token>` preview entry also works.

Use the isolated WGOS backend in WGOS PR 94, which builds on PR 97. Pin the branch-specific artist URL as `WGOS_SERVICE_BOOKING_SITE_ORIGIN` and the isolated backend URL as `WGOS_SERVICE_BOOKING_API_ORIGIN`. Set `WGOS_SERVICE_BOOKING_SITE_SANDBOX_ENABLED=true` for the verified preview. Private access stays in browser memory. Reopen the original link after reloading.

Proxy regression tests run with `node --test tests/service-booking-proxy.test.mjs`. The browser workflow exercises a mobile viewport, simulated provider frames, delayed signature verification and a recorded payment. Provider-backed signing and charging use the duo's test credentials on the commissioned backend.
