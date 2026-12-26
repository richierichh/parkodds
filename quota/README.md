# Map admission

Off by default. The static app ignores Mapbox unless NEXT_PUBLIC_QUOTA_URL is an HTTPS Worker origin at build time. Use a separate origin from the static app. No provider credentials belong in the static export. Keep one Worker and one durable namespace for all clients. Run `node quota/test.mjs` for a local SQLite simulation.

A future authorized deployment needs an exact ORIGIN, MODE demo or standard, a restricted dedicated PUBLIC_TOKEN, and an ADMIN_KEY secret. Configure ACCOUNT, TOKEN_ID and a server-only REVOKE_KEY authorized to delete that specific public token for automated emergency shutdown. Verify the token ID independently. Never reuse a token across projects. Standard mode requires explicit billing approval. Confirm provider terms and dashboard alerts before enabling. Do not provision paid resources automatically.

Admin calls use POST with Authorization Bearer ADMIN_KEY and JSON. Send {} to /admin/read for current state or /admin/stop to latch off and attempt token deletion. Verify revocation in the provider dashboard even on success. If deletion fails, manually revoke and retry stop. There is no guaranteed provider spending cap.

POST /admin/usage with confirmed start, end and measured UTC epoch milliseconds, actual account loads, covered reservations already included in actual, and other known pending usage excluded from both. All six values are required. Keep covered at zero unless reconciliation is confirmed. Refresh within 24 hours. The service rejects overlapping resets and requires a new verified period after shutdown. A new period requires a valid token. Monitor dashboard usage and Worker limits separately. No automatic provider usage feed is configured.

Budgets are 125/day and 4,000/period for demo, 1,250/day and 40,000/period for standard. The last period slot is withheld to latch off before reaching the ceiling. No refunds. Active clients recheck every five minutes. Sessions end at two hours, period expiry, stale usage, page hide or 30 minutes idle. A leaked public token could bypass the Worker. Always restrict origins and scopes.

References: [Worker SQLite](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/) and [Mapbox token management](https://docs.mapbox.com/api/accounts/tokens/).
