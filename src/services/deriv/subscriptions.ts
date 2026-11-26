import type { SubscriptionRecord } from '../../types/market';

export class SubscriptionManager {
  private subscriptionsBySymbol = new Map<string, SubscriptionRecord>();
  private reqIdToSymbol = new Map<number, string>();
  private subIdToSymbol = new Map<string, string>();
  private desiredSymbols = new Map<string, number>(); // symbol -> historyCount

  public registerDesired(symbol: string, historyCount: number): boolean {
    const alreadyActive = this.subscriptionsBySymbol.get(symbol);
    this.desiredSymbols.set(symbol, historyCount);
    if (
      alreadyActive &&
      (alreadyActive.status === 'ACTIVE' || alreadyActive.status === 'SUBSCRIBING')
    ) {
      return false; // Prevent duplicate subscription
    }
    return true;
  }

  public markSubscribing(symbol: string, reqId: number): void {
    const rec: SubscriptionRecord = {
      id: '',
      symbol,
      reqId,
      subscribedAt: Date.now(),
      lastTickAt: null,
      status: 'SUBSCRIBING',
    };
    this.subscriptionsBySymbol.set(symbol, rec);
    this.reqIdToSymbol.set(reqId, symbol);
  }

  public confirmSubscription(
    symbol: string,
    subscriptionId: string,
    reqId?: number,
  ): void {
    const existing = this.subscriptionsBySymbol.get(symbol);
    const record: SubscriptionRecord = {
      id: subscriptionId,
      symbol,
      reqId: reqId ?? existing?.reqId ?? 0,
      subscribedAt: existing?.subscribedAt ?? Date.now(),
      lastTickAt: existing?.lastTickAt ?? null,
      status: 'ACTIVE',
    };
    this.subscriptionsBySymbol.set(symbol, record);
    if (subscriptionId) {
      this.subIdToSymbol.set(subscriptionId, symbol);
    }
  }

  public recordTickArrival(symbol: string, subscriptionId?: string): void {
    const rec = this.subscriptionsBySymbol.get(symbol);
    if (rec) {
      rec.lastTickAt = Date.now();
      rec.status = 'ACTIVE';
      if (subscriptionId && !rec.id) {
        rec.id = subscriptionId;
        this.subIdToSymbol.set(subscriptionId, symbol);
      }
    }
  }

  public removeDesired(symbol: string): string | null {
    this.desiredSymbols.delete(symbol);
    const rec = this.subscriptionsBySymbol.get(symbol);
    if (!rec) return null;
    const subId = rec.id;
    rec.status = 'CANCELLING';
    if (subId) {
      this.subIdToSymbol.delete(subId);
    }
    this.reqIdToSymbol.delete(rec.reqId);
    this.subscriptionsBySymbol.delete(symbol);
    return subId || null;
  }

  public clearActiveRuntimeStateForReconnect(): Array<{
    symbol: string;
    historyCount: number;
  }> {
    this.subscriptionsBySymbol.clear();
    this.reqIdToSymbol.clear();
    this.subIdToSymbol.clear();
    return Array.from(this.desiredSymbols.entries()).map(([symbol, historyCount]) => ({
      symbol,
      historyCount,
    }));
  }

  public clearAll(): void {
    this.desiredSymbols.clear();
    this.subscriptionsBySymbol.clear();
    this.reqIdToSymbol.clear();
    this.subIdToSymbol.clear();
  }

  public getAllActive(): SubscriptionRecord[] {
    return Array.from(this.subscriptionsBySymbol.values());
  }

  public getBySymbol(symbol: string): SubscriptionRecord | undefined {
    return this.subscriptionsBySymbol.get(symbol);
  }

  public hasDesired(symbol: string): boolean {
    return this.desiredSymbols.has(symbol);
  }
}
