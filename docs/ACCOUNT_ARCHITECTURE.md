# Reverb Capital account architecture

## Current browser demo

Independent ZAR, USD, GBP and EUR paper wallets are supported. New demo profiles default to ZAR with R100,000 virtual funds; extra wallets start at zero. USD-quoted crypto prices are converted using a public USD-base FX reference feed. Simulated fills record the FX rate and both currency codes. This remains browser localStorage: unauthenticated, editable by the browser owner, browser-specific and not a financial source of truth.

## Target server architecture

- Cloudflare Pages Functions are the API boundary; Cloudflare D1 is authoritative.
- Add server-verifiable authentication. Derive user identity from the verified session, never a client-supplied user ID.
- Allow one paper wallet per user and currency (ZAR/USD/GBP/EUR). Real wallets remain disabled pending legal and provider approval.
- Store balances as integer minor units; store quantities and high-precision FX/prices as decimal strings. Never use JavaScript floating-point arithmetic for authoritative ledger balances.
- Keep ledger entries append-only; correct with reversal entries. Require idempotency keys, transactional writes and audit events.
- Persist FX source, exact rate, source/capture timestamps, spread/fees and both ledger legs for every conversion.
- Verify payment webhooks server-side before any credit. Never credit on browser redirects. Reconcile settlements against the ledger.
- Withdrawals need ownership checks, reserved funds, compliance/risk review, approvals, provider status updates and reconciliation.
- Live orders need a contracted broker, server-side credentials, pre-trade risk checks and order-state reconciliation.

## Activation sequence

1. Create a Cloudflare D1 database, bind it to Pages as DB, and apply migrations/0001_financial_accounts.sql.
2. Select an authentication provider and implement authenticated Pages Functions with ownership, role, origin/CSRF, rate-limit, idempotency and audit controls.
3. Migrate paper wallets to D1 and test concurrent order/ledger operations.
4. Integrate payment and broker providers only after contracts, compliance, operational controls and South African regulatory advice are in place.
5. Keep deposits, withdrawals, custody and live execution behind server-side feature flags until independently approved.

This schema is groundwork, not a running backend. It does not create users, authenticate requests, migrate localStorage, connect a payment provider or execute trades. A payment gateway account alone does not authorise custody of client funds or brokerage activity.
