import { DurableObject } from "cloudflare:workers";

const MARKET_CONFIG = [
  { symbol: "REV25", name: "Reverb 25", initialPrice: 2500, volatility: 0.00022, drift: 0.000002, meanReversion: 0.025, jumpChance: 0.0002, jumpSize: 0.001 },
  { symbol: "REV50", name: "Reverb 50", initialPrice: 5000, volatility: 0.00042, drift: 0.000002, meanReversion: 0.018, jumpChance: 0.0004, jumpSize: 0.002 },
  { symbol: "REV75", name: "Reverb 75", initialPrice: 7500, volatility: 0.00072, drift: 0.000001, meanReversion: 0.012, jumpChance: 0.0007, jumpSize: 0.0035 },
  { symbol: "REV100", name: "Reverb 100", initialPrice: 10000, volatility: 0.00105, drift: 0.000001, meanReversion: 0.009, jumpChance: 0.001, jumpSize: 0.005 },
  { symbol: "REVSURGE", name: "Reverb Surge", initialPrice: 1500, volatility: 0.0008, drift: 0.000012, meanReversion: 0.008, jumpChance: 0.0012, jumpSize: 0.006, jumpBias: 1 },
  { symbol: "REVCRASH", name: "Reverb Crash", initialPrice: 1200, volatility: 0.0008, drift: -0.000006, meanReversion: 0.008, jumpChance: 0.0012, jumpSize: 0.006, jumpBias: -1 },
  { symbol: "REVTREND", name: "Reverb Trend", initialPrice: 3000, volatility: 0.0005, drift: 0.000003, meanReversion: 0.004, jumpChance: 0.0003, jumpSize: 0.002 },
  { symbol: "REVRANGE", name: "Reverb Range", initialPrice: 1000, volatility: 0.00038, drift: 0, meanReversion: 0.12, jumpChance: 0.0001, jumpSize: 0.001 }
];

const HISTORY_MINUTES = 10080;
const TICK_INTERVAL_MS = 2000;
const ALLOWED_ORIGINS = new Set([
  "https://revcap.pages.dev",
  "https://reverbdailymedia.co.za",
  "https://www.reverbdailymedia.co.za",
  "http://localhost:8788",
  "http://127.0.0.1:8788"
]);

function corsHeaders(origin) {
  const allowed = ALLOWED_ORIGINS.has(origin) ? origin : "https://revcap.pages.dev";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function json(data, status = 200, origin = "") {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...corsHeaders(origin) }
  });
}

function nextRandom(state) {
  let x = state.rng >>> 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.rng = x >>> 0;
  return state.rng / 4294967296;
}

function makeHistory(config, seed, now) {
  const state = {
    symbol: config.symbol,
    name: config.name,
    price: config.initialPrice,
    momentum: 0,
    rng: seed >>> 0 || 1,
    regime: 0,
    regimeTicks: 0,
    tickCount: 0,
    lastMinute: 0
  };
  const candles = [];
  const endMinute = Math.floor(now / 60000);
  let price = config.initialPrice;
  for (let i = HISTORY_MINUTES - 1; i >= 0; i--) {
    const time = (endMinute - i) * 60;
    const noise = (nextRandom(state) + nextRandom(state) + nextRandom(state) - 1.5) * 1.1547;
    const regimeDrift = state.regime === 1 ? config.volatility * 0.16 : state.regime === 2 ? -config.volatility * 0.16 : 0;
    const change = config.drift + regimeDrift + noise * config.volatility * 2.2;
    const open = price;
    const close = Math.max(0.01, open * (1 + change));
    const wick = Math.abs(noise) * config.volatility * 1.4;
    candles.push({
      time,
      open: Number(open.toFixed(5)),
      high: Number((Math.max(open, close) * (1 + wick)).toFixed(5)),
      low: Number((Math.min(open, close) * (1 - wick)).toFixed(5)),
      close: Number(close.toFixed(5))
    });
    price = close;
    if (i % 360 === 0) state.regime = Math.floor(nextRandom(state) * 3);
  }
  state.price = price;
  state.lastMinute = endMinute;
  return { state, candles };
}

function calculateChange24h(market) {
  const candles = market.candles || [];
  // Compare the current price with the opening price of the candle
  // that began 1,440 minutes (24 hours) before the latest candle.
  if (candles.length < 1441) return null;
  const reference = candles[candles.length - 1440];
  if (!reference || !Number.isFinite(reference.open) || reference.open <= 0) return null;
  return Number((((market.state.price - reference.open) / reference.open) * 100).toFixed(5));
}

function publicMarket(market) {
  return {
    symbol: market.state.symbol,
    name: market.state.name,
    price: market.state.price,
    change24h: calculateChange24h(market),
    volatility: market.config.volatility,
    regime: ["RANGE", "UPTREND", "DOWNTREND"][market.state.regime] || "RANGE",
    timestamp: Date.now(),
    source: "REVERB_SYNTHETIC_ENGINE"
  };
}

export class SyntheticMarketEngine extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.env = env;
    this.ready = ctx.blockConcurrencyWhile(async () => {
      this.markets = {};
      for (let i = 0; i < MARKET_CONFIG.length; i++) {
        const config = MARKET_CONFIG[i];
        let saved = await ctx.storage.get("market:" + config.symbol);
        if (!saved) {
          const seed = (0x9e3779b9 ^ ((i + 1) * 0x85ebca6b)) >>> 0;
          const generated = makeHistory(config, seed, Date.now());
          saved = { config, state: generated.state, candles: generated.candles, change24h: 0 };
          await ctx.storage.put("market:" + config.symbol, saved);
        }
        this.markets[config.symbol] = saved;
      }
    });
  }

  async fetch(request) {
    await this.ready;
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    if (url.pathname === "/history") {
      const symbol = (url.searchParams.get("symbol") || "REV25").toUpperCase();
      const market = this.markets[symbol];
      if (!market) return json({ error: "Unknown synthetic instrument" }, 404, origin);
      const limit = Math.min(10080, Math.max(1, Number(url.searchParams.get("limit")) || 1440));
      return json({
        symbol,
        name: market.state.name,
        interval: "1m",
        candles: market.candles.slice(-limit),
        market: publicMarket(market),
        disclaimer: "Simulated synthetic market data generated by Reverb Capital."
      }, 200, origin);
    }

    if (url.pathname === "/markets") {
      return json({
        markets: Object.values(this.markets).map(publicMarket),
        disclaimer: "These are simulated instruments, not real-world exchange prices."
      }, 200, origin);
    }

    if (url.pathname === "/ws") {
      if (request.headers.get("Upgrade") !== "websocket") {
        return json({ error: "WebSocket upgrade required" }, 426, origin);
      }
      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ connectedAt: Date.now() });
      server.send(JSON.stringify({
        type: "snapshot",
        serverTime: Date.now(),
        markets: Object.values(this.markets).map(publicMarket)
      }));
      await this.ensureAlarm();
      return new Response(null, { status: 101, webSocket: client });
    }

    return json({ service: "Reverb Synthetic Market Engine", status: "online" }, 200, origin);
  }

  async ensureAlarm() {
    const alarm = await this.ctx.storage.getAlarm();
    if (alarm === null) await this.ctx.storage.setAlarm(Date.now() + TICK_INTERVAL_MS);
  }

  async alarm() {
    await this.ready;
    const sockets = this.ctx.getWebSockets();
    if (!sockets.length) return;

    const now = Date.now();
    const minute = Math.floor(now / 60000);
    const updates = [];

    for (const market of Object.values(this.markets)) {
      const s = market.state;
      const c = market.config;
      s.tickCount++;
      s.regimeTicks++;

      if (s.regimeTicks > 300 + Math.floor(nextRandom(s) * 900)) {
        s.regime = Math.floor(nextRandom(s) * 3);
        s.regimeTicks = 0;
      }

      const random = (nextRandom(s) + nextRandom(s) + nextRandom(s) - 1.5) * 1.1547;
      const regimeDrift = s.regime === 1 ? c.volatility * 0.12 : s.regime === 2 ? -c.volatility * 0.12 : 0;
      const targetPull = ((c.initialPrice - s.price) / c.initialPrice) * c.meanReversion;
      let move = c.drift + regimeDrift + targetPull + s.momentum * 0.08 + random * c.volatility;
      if (nextRandom(s) < c.jumpChance) move += (nextRandom(s) * 2 - 1 + (c.jumpBias || 0)) * c.jumpSize;
      move = Math.max(-0.035, Math.min(0.035, move));

      const previous = s.price;
      s.price = Math.max(0.01, previous * (1 + move));
      s.momentum = Math.max(-c.volatility * 4, Math.min(c.volatility * 4, s.momentum * 0.88 + move * 0.12));

      const barTime = minute * 60;
      let bar = market.candles[market.candles.length - 1];
      if (!bar || bar.time !== barTime) {
        bar = { time: barTime, open: previous, high: s.price, low: s.price, close: s.price };
        market.candles.push(bar);
        if (market.candles.length > HISTORY_MINUTES) market.candles.shift();
        s.lastMinute = minute;
      } else {
        bar.high = Math.max(bar.high, s.price);
        bar.low = Math.min(bar.low, s.price);
        bar.close = s.price;
      }

      market.change24h = calculateChange24h(market);
      updates.push(publicMarket(market));
    }

    const payload = JSON.stringify({ type: "tick", serverTime: now, markets: updates });
    for (const socket of sockets) {
      try { socket.send(payload); } catch { /* Closed clients are removed by the runtime. */ }
    }

    if (minute !== this.lastPersistedMinute) {
      this.lastPersistedMinute = minute;
      for (const market of Object.values(this.markets)) {
        await this.ctx.storage.put("market:" + market.state.symbol, market);
      }
    }

    if (this.ctx.getWebSockets().length) {
      await this.ctx.storage.setAlarm(Date.now() + TICK_INTERVAL_MS);
    }
  }

  async webSocketClose() {
    if (!this.ctx.getWebSockets().length) await this.ctx.storage.deleteAlarm();
  }

  async webSocketError() {
    if (!this.ctx.getWebSockets().length) await this.ctx.storage.deleteAlarm();
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request.headers.get("Origin") || "") });
    }
    if (url.pathname === "/health") {
      return json({ status: "ok", service: "reverb-synthetic-engine", instruments: MARKET_CONFIG.length, tickIntervalMs: TICK_INTERVAL_MS }, 200, request.headers.get("Origin") || "");
    }
    const id = env.SYNTHETIC_ENGINE.idFromName("reverb-global-synthetic-markets-v1");
    const stub = env.SYNTHETIC_ENGINE.get(id);
    return stub.fetch(request);
  }
};
