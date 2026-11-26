import { DEFAULT_BUFFER_CONFIG } from '../../config/defaults';
import type { TickRecord } from '../../types/market';

export interface BufferIngestResult {
  accepted: number;
  duplicatesDropped: number;
  invalidRejected: number;
  outOfOrderHandled: number;
}

export class MarketTickBufferManager {
  private buffers = new Map<string, TickRecord[]>();
  private seenKeys = new Map<string, Set<string>>();
  private maxBufferSize: number = DEFAULT_BUFFER_CONFIG.maxBufferSize;

  public setMaxBufferSize(size: number): void {
    this.maxBufferSize = Math.max(100, Math.min(10000, size));
    for (const symbol of this.buffers.keys()) {
      this.trimBuffer(symbol);
    }
  }

  public getTicks(symbol: string): TickRecord[] {
    return this.buffers.get(symbol) ?? [];
  }

  public clearSymbol(symbol: string): void {
    this.buffers.delete(symbol);
    this.seenKeys.delete(symbol);
  }

  public clearAll(): void {
    this.buffers.clear();
    this.seenKeys.clear();
  }

  public ingestBatch(symbol: string, incoming: TickRecord[]): BufferIngestResult {
    const result: BufferIngestResult = {
      accepted: 0,
      duplicatesDropped: 0,
      invalidRejected: 0,
      outOfOrderHandled: 0,
    };

    if (!this.buffers.has(symbol)) {
      this.buffers.set(symbol, []);
      this.seenKeys.set(symbol, new Set());
    }

    const buf = this.buffers.get(symbol)!;
    const seen = this.seenKeys.get(symbol)!;
    let needsSort = false;

    for (const tick of incoming) {
      if (!this.isValidTick(tick)) {
        result.invalidRejected++;
        continue;
      }

      const dedupeKey = `${tick.epoch}:${tick.rawQuote}`;
      if (seen.has(dedupeKey)) {
        result.duplicatesDropped++;
        continue;
      }

      const lastTick = buf.length > 0 ? buf[buf.length - 1] : null;
      if (lastTick && tick.epoch < lastTick.epoch) {
        result.outOfOrderHandled++;
        needsSort = true;
      }

      buf.push(tick);
      seen.add(dedupeKey);
      result.accepted++;
    }

    if (needsSort) {
      buf.sort((a, b) => a.epoch - b.epoch);
    }

    this.trimBuffer(symbol);
    return result;
  }

  public replaceWithSnapshot(symbol: string, snapshot: TickRecord[]): BufferIngestResult {
    this.clearSymbol(symbol);
    const sorted = [...snapshot].sort((a, b) => a.epoch - b.epoch);
    return this.ingestBatch(symbol, sorted);
  }

  public getLastTickTimestamp(symbol: string): number | null {
    const buf = this.buffers.get(symbol);
    if (!buf || buf.length === 0) return null;
    const latest = buf[buf.length - 1];
    return latest.receivedAt;
  }

  public isFeedStale(
    symbol: string,
    staleThresholdMs: number = DEFAULT_BUFFER_CONFIG.staleThresholdMs,
    nowMs: number = Date.now(),
  ): boolean {
    const buf = this.buffers.get(symbol);
    if (!buf || buf.length === 0) return true;
    const latest = buf[buf.length - 1];
    // Use receivedAt for live ticks, or epoch*1000 fallback if historical-only
    const ageMs = nowMs - latest.receivedAt;
    return ageMs > staleThresholdMs;
  }

  public getDataQualityRatio(symbol: string, windowSize: number): number {
    const buf = this.buffers.get(symbol);
    if (!buf || buf.length === 0) return 0;
    const slice = buf.length > windowSize ? buf.slice(-windowSize) : buf;
    let validCount = 0;
    for (const t of slice) {
      if (t.lastDigit !== null && t.precisionStatus !== 'INVALID') {
        validCount++;
      }
    }
    return validCount / slice.length;
  }

  private isValidTick(tick: TickRecord): boolean {
    if (!tick.symbol) return false;
    if (!Number.isFinite(tick.epoch) || tick.epoch <= 0) return false;
    if (!Number.isFinite(tick.numericQuote)) return false;
    if (tick.precisionStatus === 'INVALID' || tick.lastDigit === null) return false;
    return true;
  }

  private trimBuffer(symbol: string): void {
    const buf = this.buffers.get(symbol);
    const seen = this.seenKeys.get(symbol);
    if (!buf || !seen) return;

    if (buf.length > this.maxBufferSize) {
      const excess = buf.length - this.maxBufferSize;
      const removed = buf.splice(0, excess);
      for (const r of removed) {
        seen.delete(`${r.epoch}:${r.rawQuote}`);
      }
    }
  }
}
