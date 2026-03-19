const BASE = '';

export async function fetchJSON<T = any>(url: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(`${BASE}${url}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!resp.ok) {
    throw new Error(`API ${url} failed: ${resp.status} ${resp.statusText}`);
  }
  return resp.json();
}

export function listDataSources(): Promise<{ sources: string[] }> {
  return fetchJSON('/api/data/sources');
}

export function searchSymbols(keyword: string, source?: string): Promise<any[]> {
  const params = new URLSearchParams({ keyword });
  if (source) params.set('source', source);
  return fetchJSON(`/api/data/symbols/search?${params}`);
}

export interface KLineDataItem {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  turnover?: number;
}

export function getKLine(
  symbol: string,
  period: string,
  start?: number,
  end?: number,
  source?: string,
): Promise<KLineDataItem[]> {
  const params = new URLSearchParams({ symbol, period });
  if (start) params.set('start', String(start));
  if (end) params.set('end', String(end));
  if (source) params.set('source', source);
  return fetchJSON(`/api/data/kline?${params}`);
}

export interface IndicatorMeta {
  name: string;
  short_name: string;
  params: any[];
  figures: Array<{
    key: string;
    title?: string;
    type?: string;
    baseValue?: number;
    styles?: Record<string, any>;
  }>;
  is_overlay: boolean;
}

export function listIndicators(): Promise<IndicatorMeta[]> {
  return fetchJSON('/api/indicators');
}

export function calcIndicator(
  symbol: string,
  period: string,
  indicatorName: string,
  params?: any[],
): Promise<Record<string, any>> {
  return fetchJSON('/api/indicators/calc', {
    method: 'POST',
    body: JSON.stringify({
      symbol,
      period,
      indicator_name: indicatorName,
      params: params || [],
    }),
  });
}

export function getDrawings(symbol: string): Promise<any[]> {
  return fetchJSON(`/api/drawings/${encodeURIComponent(symbol)}`);
}

export function saveDrawings(symbol: string, drawings: any[]): Promise<any> {
  return fetchJSON(`/api/drawings/${encodeURIComponent(symbol)}`, {
    method: 'POST',
    body: JSON.stringify({ drawings }),
  });
}

export function deleteDrawing(symbol: string, drawingId: string): Promise<any> {
  return fetchJSON(`/api/drawings/${encodeURIComponent(symbol)}/${drawingId}`, {
    method: 'DELETE',
  });
}
