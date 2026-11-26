# DERIV QUANT AI — Digit Intelligence & Market Analysis Terminal

A browser-based quantitative digit research terminal built with React 19, TypeScript, Vite, Tailwind CSS, Zustand, Recharts, Zod, Vitest, and Playwright. Connects directly to Deriv's public market-data WebSocket infrastructure without requiring account tokens or passwords.

## Architecture & Protocol Compatibility

- **Primary Public Endpoint**: `wss://api.derivws.com/trading/v1/options/ws/public` (`DerivV1PublicAdapter`)
  - Discovers supported markets dynamically via `active_symbols` (`underlying_symbol`, `underlying_symbol_name`, `pip_size` step).
  - Subscribes to live ticks and bootstraps history via `ticks_history` (`subscribe: 1`, `pip_size` decimal precision).
  - Manages subscription IDs (`forget`, `forget_all`), heartbeats (`ping`/`pong`), exponential backoff + jitter reconnection, and duplicate/out-of-order tick protection.
- **Isolated Legacy Compatibility Adapter**: `wss://ws.derivws.com/websockets/v3?app_id={app_id}` (`DerivV3LegacyAdapter`, default App ID `3496`)
  - Strictly isolated from v1 schemas; never mixes v1 and v3 message formats.
- **Precision-Correct Digit Extraction** (`src/engines/digitExtractor.ts`):
  - String-safe decimal normalization preserving trailing zeros (e.g., `9876.30 -> 0`, `1000.00 -> 0`, `1234.56 -> 6`). Never relies on unsafe IEEE-754 floating-point multiplication.
- **Quantitative & Statistical Engines** (`src/engines/`):
  - `frequencyEngine.ts`: 0–9 counts, deviations, z-scores, streaks, gaps, rolling 25-tick frequencies, multi-window consistency, Wilson CI, and Hot/Cold/Overdue classifications with explicit statistical limitations.
  - `markovEngine.ts`: 10×10 transition counts, conditional probabilities, lift, Cramér's V, and sample sufficiency.
  - `patternEngine.ts`: consecutive repeats, parity/band streaks, alternating A-B-A runs, and repeated 2-/3-digit sequence clusters.
  - `statisticalTests.ts`: Chi-square goodness-of-fit (`df=9`), Bonferroni multiple-testing awareness, Shannon entropy, and lag-1/lag-2 autocorrelation.
  - `probabilityEngine.ts` & `signalEngine.ts`: Matches & Differs evaluation with configurable 6-component scoring (`20/20/15/10/20/15`) and explicit `NO SIGNAL` safety gates.
  - `backtestEngine.ts` & `quantWorker.ts`: Strictly causal walk-forward backtester (zero look-ahead bias) executed off-thread via Web Worker, reporting Brier score, Log Loss, Wilson CI, and in-sample vs out-of-sample hit rates.
- **Isolated Simulation Mode** (`src/services/simulation/simulationEngine.ts`):
  - Generates synthetic tick streams locally for offline testing (`UNIFORM_RANDOM`, `BIASED_DIGIT`, `CLUSTER_STREAK`), clearly labeled and strictly separated from live Deriv buffers.

## Local Development & Verification

```bash
npm install
npm run dev          # Starts Vite dev server on port 3000
npm run lint         # TypeScript type-checking (tsc --noEmit)
npm test             # Run Vitest unit & integration suite
npm run build        # Production bundle in dist/
```

## Production Deployment

1. Run `npm run build` to generate the static production bundle in `dist/`.
2. Serve `dist/` over HTTPS via any static host or Node/Nginx reverse proxy (`npm run preview` for local preview).
3. No server-side secrets or Deriv account credentials are required for public market-data analysis.
