import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { CustomDatafeed } from '../datafeed';

vi.mock('../api', () => ({
  searchSymbols: vi.fn(),
  getKLine: vi.fn(),
}));

import { searchSymbols as apiSearchSymbols, getKLine } from '../api';

const mockSearchSymbols = vi.mocked(apiSearchSymbols);
const mockGetKLine = vi.mocked(getKLine);

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('CustomDatafeed', () => {
  let datafeed: CustomDatafeed;

  beforeEach(() => {
    datafeed = new CustomDatafeed();
  });

  describe('setSource', () => {
    it('should set the current source', () => {
      datafeed.setSource('binance');
      expect((datafeed as any)._currentSource).toBe('binance');
    });
  });

  describe('searchSymbols', () => {
    it('should return empty array when search is empty', async () => {
      const result = await datafeed.searchSymbols('');
      expect(result).toEqual([]);
      expect(mockSearchSymbols).not.toHaveBeenCalled();
    });

    it('should return empty array when search is undefined', async () => {
      const result = await datafeed.searchSymbols(undefined);
      expect(result).toEqual([]);
    });

    it('should call API with keyword', async () => {
      mockSearchSymbols.mockResolvedValue([
        { ticker: 'BTC/USDT', name: 'BTC/USDT', exchange: 'Binance', market: 'spot', pricePrecision: 2, volumePrecision: 6 },
      ] as any);

      const result = await datafeed.searchSymbols('BTC');

      expect(mockSearchSymbols).toHaveBeenCalledWith('BTC', undefined);
      expect(result).toHaveLength(1);
    });

    it('should pass source when set', async () => {
      mockSearchSymbols.mockResolvedValue([]);

      datafeed.setSource('akshare');
      await datafeed.searchSymbols('平安');

      expect(mockSearchSymbols).toHaveBeenCalledWith('平安', 'akshare');
    });

    it('should return empty array on error', async () => {
      mockSearchSymbols.mockRejectedValue(new Error('Network error'));

      const result = await datafeed.searchSymbols('BTC');
      expect(result).toEqual([]);
    });
  });

  describe('getHistoryKLineData', () => {
    const symbol = { ticker: 'BTC/USDT', name: 'BTC/USDT', exchange: 'Binance', market: 'spot', pricePrecision: 2, volumePrecision: 6 };

    it('should call getKLine with correct period string', async () => {
      mockGetKLine.mockResolvedValue([]);

      await datafeed.getHistoryKLineData(
        symbol as any,
        { multiplier: 1, timespan: 'day', text: '1D' },
        1000,
        2000,
      );

      expect(mockGetKLine).toHaveBeenCalledWith('BTC/USDT', '1d', 1000, 2000, undefined);
    });

    it('should convert minute period', async () => {
      mockGetKLine.mockResolvedValue([]);

      await datafeed.getHistoryKLineData(
        symbol as any,
        { multiplier: 5, timespan: 'minute', text: '5m' },
        1000,
        2000,
      );

      expect(mockGetKLine).toHaveBeenCalledWith('BTC/USDT', '5m', 1000, 2000, undefined);
    });

    it('should convert hour period', async () => {
      mockGetKLine.mockResolvedValue([]);

      await datafeed.getHistoryKLineData(
        symbol as any,
        { multiplier: 4, timespan: 'hour', text: '4h' },
        1000,
        2000,
      );

      expect(mockGetKLine).toHaveBeenCalledWith('BTC/USDT', '4h', 1000, 2000, undefined);
    });

    it('should convert week period', async () => {
      mockGetKLine.mockResolvedValue([]);

      await datafeed.getHistoryKLineData(
        symbol as any,
        { multiplier: 1, timespan: 'week', text: '1W' },
        1000,
        2000,
      );

      expect(mockGetKLine).toHaveBeenCalledWith('BTC/USDT', '1w', 1000, 2000, undefined);
    });

    it('should pass source when set', async () => {
      mockGetKLine.mockResolvedValue([]);

      datafeed.setSource('akshare');
      await datafeed.getHistoryKLineData(
        symbol as any,
        { multiplier: 1, timespan: 'day', text: '1D' },
        1000,
        2000,
      );

      expect(mockGetKLine).toHaveBeenCalledWith('BTC/USDT', '1d', 1000, 2000, 'akshare');
    });

    it('should return empty array on error', async () => {
      mockGetKLine.mockRejectedValue(new Error('Network error'));

      const result = await datafeed.getHistoryKLineData(
        symbol as any,
        { multiplier: 1, timespan: 'day', text: '1D' },
        1000,
        2000,
      );

      expect(result).toEqual([]);
    });
  });

  describe('subscribe / unsubscribe', () => {
    const symbol = { ticker: 'BTC/USDT', name: 'BTC/USDT', exchange: 'Binance' } as any;
    const period = { multiplier: 1, timespan: 'day', text: '1D' };

    it('should handle subscribe gracefully when WebSocket is not available', () => {
      vi.stubGlobal('WebSocket', undefined);
      vi.stubGlobal('location', { protocol: 'http:', host: 'localhost:3000' });

      expect(() => {
        datafeed.subscribe(symbol, period, () => {});
      }).not.toThrow();
    });

    it('should handle unsubscribe when no active connection', () => {
      expect(() => {
        datafeed.unsubscribe(symbol, period);
      }).not.toThrow();
    });
  });
});
