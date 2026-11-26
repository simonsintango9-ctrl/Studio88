export function formatTimeUtc(epochOrMs: number | null, isMs = true): string {
  if (epochOrMs === null || !Number.isFinite(epochOrMs)) return '—';
  const ms = isMs ? epochOrMs : epochOrMs * 1000;
  const d = new Date(ms);
  return d.toISOString().slice(11, 19) + ' UTC';
}

export function formatLocalTime(epochOrMs: number | null, isMs = true): string {
  if (epochOrMs === null || !Number.isFinite(epochOrMs)) return '—';
  const ms = isMs ? epochOrMs : epochOrMs * 1000;
  const d = new Date(ms);
  return d.toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatPercent(ratio: number | null, decimals = 2): string {
  if (ratio === null || !Number.isFinite(ratio)) return '—';
  return `${(ratio * 100).toFixed(decimals)}%`;
}

export function formatSignedPercent(ratio: number | null, decimals = 2): string {
  if (ratio === null || !Number.isFinite(ratio)) return '—';
  const pct = ratio * 100;
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(decimals)}%`;
}

export function formatCI(ci: [number, number] | null): string {
  if (!ci) return '—';
  return `[${(ci[0] * 100).toFixed(1)}%, ${(ci[1] * 100).toFixed(1)}%]`;
}

export function formatAgeMs(timestampMs: number | null, nowMs = Date.now()): string {
  if (timestampMs === null) return 'Never';
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ${diffSec % 60}s ago`;
  return `${Math.floor(mins / 60)}h ${mins % 60}m ago`;
}
