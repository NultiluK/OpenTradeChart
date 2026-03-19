import type { KLineData } from 'klinecharts';
import { searchSymbols as apiSearchSymbols, getKLine } from './api';

export interface SymbolInfo {
  ticker: string;
  name?: string;
  exchange?: string;
  market?: string;
  pricePrecision?: number;
  volumePrecision?: number;
}

export interface Period {
  multiplier: number;
  timespan: string;
  text: string;
}

function periodToString(period: Period): string {
  const map: Record<string, string> = {
    minute: 'm',
    hour: 'h',
    day: 'd',
    week: 'w',
    month: 'M',
  };
  return `${period.multiplier}${map[period.timespan] || period.timespan}`;
}

type SubscribeCallback = (data: KLineData) => void;

export class CustomDatafeed {
  private _currentSource: string = '';
  private _wsConnections: Map<string, WebSocket> = new Map();

  setSource(source: string) {
    this._currentSource = source;
  }

  async searchSymbols(search?: string): Promise<SymbolInfo[]> {
    if (!search) return [];
    try {
      return await apiSearchSymbols(search, this._currentSource || undefined);
    } catch {
      return [];
    }
  }

  async getHistoryKLineData(
    symbol: SymbolInfo,
    period: Period,
    from: number,
    to: number,
  ): Promise<KLineData[]> {
    const periodStr = periodToString(period);
    try {
      const data = await getKLine(
        symbol.ticker,
        periodStr,
        from,
        to,
        this._currentSource || undefined,
      );
      return data as unknown as KLineData[];
    } catch {
      return [];
    }
  }

  subscribe(
    symbol: SymbolInfo,
    period: Period,
    callback: SubscribeCallback,
  ): void {
    const periodStr = periodToString(period);
    const key = `${symbol.ticker}_${periodStr}`;

    this._closeWs(key);

    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${location.host}/ws/kline/${encodeURIComponent(symbol.ticker)}/${periodStr}`;

    try {
      const ws = new WebSocket(wsUrl);
      this._wsConnections.set(key, ws);

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.timestamp) {
            callback(data as KLineData);
          }
        } catch { /* ignore */ }
      };

      ws.onclose = () => {
        this._wsConnections.delete(key);
      };

      const pingInterval = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send('ping');
        } else {
          clearInterval(pingInterval);
        }
      }, 20000);
    } catch { /* WebSocket not available */ }
  }

  unsubscribe(symbol: SymbolInfo, period: Period): void {
    const periodStr = periodToString(period);
    const key = `${symbol.ticker}_${periodStr}`;
    this._closeWs(key);
  }

  private _closeWs(key: string): void {
    const ws = this._wsConnections.get(key);
    if (ws) {
      ws.close();
      this._wsConnections.delete(key);
    }
  }
}
