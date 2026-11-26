import { ALL_PREFERRED_SYMBOLS } from '../../config/markets';
import { extractLastDigit } from '../../engines/digitExtractor';
import type { MarketSymbol, TickRecord } from '../../types/market';
import type { Digit } from '../../types/quant';

export type SimulationRegime = 'UNIFORM_RANDOM' | 'BIASED_DIGIT' | 'CLUSTER_STREAK';

export interface SimulationConfig {
  regime: SimulationRegime;
  biasedDigit: Digit;
  biasStrength: number; // 0.15 .. 0.35 probability for biasedDigit
  tickIntervalMs: number;
}

const SIMULATED_METADATA: Record<
  string,
  { name: string; decimals: number; basePrice: number }
> = {
  '1HZ10V': { name: 'Volatility 10 (1s) Index [SIM]', decimals: 2, basePrice: 6420.15 },
  '1HZ25V': { name: 'Volatility 25 (1s) Index [SIM]', decimals: 2, basePrice: 3120.42 },
  '1HZ50V': { name: 'Volatility 50 (1s) Index [SIM]', decimals: 2, basePrice: 2840.77 },
  '1HZ75V': { name: 'Volatility 75 (1s) Index [SIM]', decimals: 2, basePrice: 5110.33 },
  '1HZ100V': { name: 'Volatility 100 (1s) Index [SIM]', decimals: 2, basePrice: 1245.80 },
  R_10: { name: 'Volatility 10 Index [SIM]', decimals: 3, basePrice: 6412.125 },
  R_25: { name: 'Volatility 25 Index [SIM]', decimals: 3, basePrice: 2345.678 },
  R_50: { name: 'Volatility 50 Index [SIM]', decimals: 4, basePrice: 194.5123 },
  R_75: { name: 'Volatility 75 Index [SIM]', decimals: 4, basePrice: 43210.5012 },
  R_100: { name: 'Volatility 100 Index [SIM]', decimals: 2, basePrice: 428.50 },
};

export function getSimulatedMarketCatalog(): MarketSymbol[] {
  return ALL_PREFERRED_SYMBOLS.map((symbol) => {
    const meta = SIMULATED_METADATA[symbol] ?? {
      name: `${symbol} [SIM]`,
      decimals: 2,
      basePrice: 1000.0,
    };
    return {
      symbol,
      displayName: meta.name,
      market: 'synthetic_index',
      submarket: 'random_index',
      subgroup: 'synthetics',
      symbolType: 'synthetic_index',
      pipStep: Math.pow(10, -meta.decimals),
      decimalPlaces: meta.decimals,
      precisionSource: 'pip_size_decimals',
      isTradingSuspended: false,
      exchangeIsOpen: true,
      isPreferred: true,
    };
  });
}

function sampleSimulatedDigit(config: SimulationConfig, prevDigit: Digit | null): Digit {
  const r = Math.random();
  if (config.regime === 'BIASED_DIGIT') {
    if (r < config.biasStrength) return config.biasedDigit;
    const others = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter(
      (d) => d !== config.biasedDigit,
    );
    return others[Math.floor(Math.random() * others.length)] as Digit;
  }
  if (config.regime === 'CLUSTER_STREAK' && prevDigit !== null) {
    if (r < 0.28) return prevDigit;
  }
  return Math.floor(Math.random() * 10) as Digit;
}

/**
 * Generates an independent simulated tick sequence (explicitly marked source: 'SIMULATION').
 * Completely decoupled from live Deriv WebSocket state.
 */
export function generateSimulatedTicks(
  symbol: string,
  count: number,
  config: SimulationConfig,
  startEpochSec?: number,
): TickRecord[] {
  const meta = SIMULATED_METADATA[symbol] ?? {
    name: symbol,
    decimals: 2,
    basePrice: 500.0,
  };
  const stepSec = symbol.startsWith('1HZ') ? 1 : 2;
  const baseEpoch = startEpochSec ?? Math.floor(Date.now() / 1000) - count * stepSec;
  const ticks: TickRecord[] = [];

  let currentPrice = meta.basePrice;
  let prevDigit: Digit | null = null;
  const pip = Math.pow(10, -meta.decimals);

  for (let i = 0; i < count; i++) {
    const targetDigit = sampleSimulatedDigit(config, prevDigit);
    prevDigit = targetDigit;

    const delta = (Math.random() - 0.5) * 1.6;
    currentPrice = Math.max(10, currentPrice + delta);

    // Format integer/prefix at (decimals - 1) and enforce targetDigit as final decimal digit
    const scaleStr = currentPrice.toFixed(meta.decimals);
    const prefix = scaleStr.slice(0, -1);
    const rawQuote = `${prefix}${targetDigit}`;
    const extraction = extractLastDigit(rawQuote, meta.decimals);
    const epoch = baseEpoch + i * stepSec;

    ticks.push({
      id: `SIM-${symbol}-${epoch}-${rawQuote}-${i}`,
      symbol,
      epoch,
      receivedAt: Date.now() - (count - 1 - i) * stepSec * 1000,
      rawQuote: extraction.formattedPrice ?? rawQuote,
      numericQuote: Number(rawQuote),
      ask: Number((Number(rawQuote) + pip * 2).toFixed(meta.decimals)),
      bid: Number((Number(rawQuote) - pip * 2).toFixed(meta.decimals)),
      decimalPlaces: meta.decimals,
      lastDigit: extraction.lastDigit,
      precisionStatus: extraction.precisionStatus,
      source: 'SIMULATION',
      isHistorical: true,
    });
  }

  return ticks;
}

export class SimulationStreamRunner {
  private timers = new Map<string, ReturnType<typeof setInterval>>();
  private lastPrice = new Map<string, number>();
  private lastDigit = new Map<string, Digit>();

  public startStream(
    symbol: string,
    config: SimulationConfig,
    onTick: (tick: TickRecord) => void,
  ): void {
    this.stopStream(symbol);
    const meta = SIMULATED_METADATA[symbol] ?? {
      name: symbol,
      decimals: 2,
      basePrice: 500.0,
    };

    const intervalMs = symbol.startsWith('1HZ')
      ? Math.min(config.tickIntervalMs, 1000)
      : config.tickIntervalMs;

    const timer = setInterval(() => {
      const prevPrice = this.lastPrice.get(symbol) ?? meta.basePrice;
      const prevDig = this.lastDigit.get(symbol) ?? null;
      const targetDigit = sampleSimulatedDigit(config, prevDig);

      const nextBase = Math.max(10, prevPrice + (Math.random() - 0.5) * 1.4);
      const scaleStr = nextBase.toFixed(meta.decimals);
      const rawQuote = `${scaleStr.slice(0, -1)}${targetDigit}`;
      const extraction = extractLastDigit(rawQuote, meta.decimals);
      const epoch = Math.floor(Date.now() / 1000);
      const pip = Math.pow(10, -meta.decimals);

      this.lastPrice.set(symbol, Number(rawQuote));
      if (extraction.lastDigit !== null) {
        this.lastDigit.set(symbol, extraction.lastDigit);
      }

      onTick({
        id: `SIM-${symbol}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        symbol,
        epoch,
        receivedAt: Date.now(),
        rawQuote: extraction.formattedPrice ?? rawQuote,
        numericQuote: Number(rawQuote),
        ask: Number((Number(rawQuote) + pip * 2).toFixed(meta.decimals)),
        bid: Number((Number(rawQuote) - pip * 2).toFixed(meta.decimals)),
        decimalPlaces: meta.decimals,
        lastDigit: extraction.lastDigit,
        precisionStatus: extraction.precisionStatus,
        source: 'SIMULATION',
      });
    }, intervalMs);

    this.timers.set(symbol, timer);
  }

  public stopStream(symbol: string): void {
    const t = this.timers.get(symbol);
    if (t) {
      clearInterval(t);
      this.timers.delete(symbol);
    }
  }

  public stopAll(): void {
    for (const t of this.timers.values()) {
      clearInterval(t);
    }
    this.timers.clear();
  }
}
