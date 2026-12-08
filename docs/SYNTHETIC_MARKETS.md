# Reverb Capital — Synthetic Market Engine

## What this adds

A central Cloudflare Durable Object coordinates eight original simulated instruments. All connected clients receive the same authoritative price updates over one WebSocket connection.

Markets included:

- REV25 — Reverb 25
- REV50 — Reverb 50
- REV75 — Reverb 75
- REV100 — Reverb 100
- REVSURGE — Reverb Surge
- REVCRASH — Reverb Crash
- REVTREND — Reverb Trend
- REVRANGE — Reverb Range

The model uses configurable volatility, drift, momentum, mean reversion, regime changes and occasional bounded jumps. It is deliberately a simulation, not a representation of exchange prices or a promise of predictable returns.

## Architecture

- One SQLite-backed Durable Object owns all eight markets, so price state is shared across visitors.
- One WebSocket per browser receives a combined market snapshot and updates.
- The engine ticks every two seconds while at least one client is connected.
- WebSocket Hibernation is used so idle connected sockets do not pin the object in memory.
- One-minute candles are retained for up to seven days and returned by the history endpoint.
- Price state and candle history are persisted at minute boundaries.
- The engine pauses when there are no connected clients. On reconnect it resumes from its last persisted state; it does not claim to have generated unseen ticks while offline.

## Endpoints

After deployment, replace `<ENGINE_HOST>` with the Worker URL.

- `GET https://<ENGINE_HOST>/health`
- `GET https://<ENGINE_HOST>/markets`
- `GET https://<ENGINE_HOST>/history?symbol=REV25&limit=1440`
- `wss://<ENGINE_HOST>/ws`

History is returned as one-minute OHLC candles. The frontend can aggregate these into larger chart intervals.

## Deploy as a separate Cloudflare Worker

Cloudflare Pages Functions can bind to a Durable Object, but Pages cannot define and deploy the Durable Object class itself. This repository therefore keeps the engine as a separate Worker project. See the official Pages binding guidance:
https://developers.cloudflare.com/pages/functions/bindings/

1. In Cloudflare, open Workers & Pages and create a Worker named `revcap-synthetic-engine`.
2. Connect this repository to the Worker with Git integration, or deploy the `synthetic-engine` folder using Wrangler.
3. Ensure the Worker uses the included `synthetic-engine/wrangler.jsonc` configuration. The first deployment creates the SQLite-backed Durable Object namespace using migration `v1`.
4. Keep the Worker on the Free plan initially. Monitor Workers and Durable Objects usage in the dashboard.
5. Test `/health`, `/markets`, and `/history?symbol=REV25`.
6. Add the deployed Worker URL to the Reverb Capital frontend configuration before enabling synthetic charts.

### Important deployment note

The Durable Object class must be deployed as a Worker. A Pages Function alone cannot create this class. The Pages project will only need to connect to the Worker endpoint, so no D1 database or paid market-data API is required for this synthetic feed.

## Free-plan safeguards

- One shared Durable Object keeps the alarm count lower than running one object per symbol.
- The engine ticks every two seconds, not continuously at millisecond frequency.
- The alarm is only scheduled while at least one WebSocket client is connected.
- Outgoing WebSocket broadcasts are not billed as individual DO requests; incoming WebSocket messages are metered under Cloudflare's published rules.
- Free-plan quotas are hard limits: exceeding them can cause operations to fail. Monitor daily request and compute-duration usage before inviting more users.

## Disclosure

All Reverb synthetic instruments are computer-generated simulated markets. They are not exchange-listed assets, do not track real-world markets and are for demonstration and paper-trading purposes only.
