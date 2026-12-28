
- Realtime subscriptions name their channel through uniqueChannelName, because a reused name returns the already-subscribed channel and adding listeners to it throws.
- Component tests that need navigation mock @/lib/router-compat with src/test/memoryRouterCompat instead of mounting a real router, because router loading is asynchronous and the tests assert synchronously.
- Module scope never touches window, document or storage; design tokens live in styles.css (Tailwind v4).
- Per-screen files in routes/ carry their own sign-in guard; navigation goes through @/lib/router-compat; server-only code lives in lib/*.functions.ts, because pages render on the server first.
