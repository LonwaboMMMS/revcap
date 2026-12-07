# Reverb Capital

A premium multi-market trading platform foundation for forex, cryptocurrencies, global indices and synthetic indices.

## Current milestone

- Responsive desktop and mobile trading-terminal interface.
- Dark midnight-purple and plum visual identity.
- Portfolio overview using clearly labelled virtual funds.
- Market watchlist with Crypto, Forex and Indices filters.
- Interactive candlestick chart using TradingView Lightweight Charts.
- Public Binance spot ticker and candle data for BTC, ETH, SOL and BNB.
- Market news and account activity placeholders.

## Data and execution status

This project is currently a market-information and paper-trading interface. It is **not connected to a broker**, does not place real orders and does not provide investment advice. The displayed $100,000 portfolio is virtual. Forex, global-index and synthetic-index prices currently shown are illustrative placeholders, not live quotes. Synthetic indices are not yet connected.

## Candidate free data sources

Provider availability, rate limits, redistribution terms and regional access must be checked before production use.

| Market / data | Candidate source | Integration direction |
| --- | --- | --- |
| Crypto prices and candles | Binance public market API | Public REST endpoints; connected in this milestone |
| Forex | Twelve Data / Alpha Vantage | Free-tier API key; rate limits apply |
| Global indices | Twelve Data / Finnhub / Stooq | Verify symbol coverage and delayed-data terms |
| Synthetic indices | Deriv public market-data WebSocket | Use supported public market-data endpoints |
| Financial news | GDELT DOC API / publisher RSS feeds | Aggregate headlines with source attribution and timestamps |
| Economic calendar | Public economic-calendar feeds | Verify licensing and update cadence before use |

Free APIs are not guaranteed to be real-time, unlimited or licensed for redistribution. The production platform should display source, timestamp and delayed/live status for every feed, and must never silently substitute sample data for live prices.

## Run and deploy

This is a static site. Open index.html in a browser or serve the repository with a static web server. Deploy the repository root to Cloudflare Pages with no build command and / as the output directory.

## Next milestones

1. Create a unified instrument schema and server-side feed adapters.
2. Connect verified forex, indices and Deriv synthetic-index feeds.
3. Add source timestamps, caching, connection health and rate-limit handling.
4. Build Markets, instrument detail, Trade, Portfolio, Watchlist, Activity and Settings views.
5. Implement paper-trading orders, positions, valuation and risk controls.
6. Add attributed financial headlines and an economic calendar.
7. Add authentication and secure account storage before considering real-money functionality.
