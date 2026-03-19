import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  fetchJSON,
  listDataSources,
  searchSymbols,
  getKLine,
  listIndicators,
  calcIndicator,
  getDrawings,
  saveDrawings,
  deleteDrawing,
} from '../api';

function mockJsonResponse(data: any, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : 'Error',
    json: () => Promise.resolve(data),
  };
}

let mockFetch: ReturnType<typeof vi.fn>;

beforeEach(() => {
  mockFetch = vi.fn().mockResolvedValue(mockJsonResponse({}));
  vi.stubGlobal('fetch', mockFetch);
});

describe('fetchJSON', () => {
  it('should call fetch with correct URL and headers', async () => {
    mockFetch.mockResolvedValue(mockJsonResponse({ ok: true }));

    const result = await fetchJSON('/api/test');

    expect(mockFetch).toHaveBeenCalledOnce();
    expect(mockFetch.mock.calls[0][0]).toBe('/api/test');
    expect(mockFetch.mock.calls[0][1]).toEqual(
      expect.objectContaining({ headers: { 'Content-Type': 'application/json' } }),
    );
    expect(result).toEqual({ ok: true });
  });

  it('should throw on non-ok response', async () => {
    mockFetch.mockResolvedValue(mockJsonResponse({}, 500));

    await expect(fetchJSON('/api/fail')).rejects.toThrow('API /api/fail failed: 500');
  });

  it('should merge custom init options', async () => {
    mockFetch.mockResolvedValue(mockJsonResponse({}));

    await fetchJSON('/api/test', { method: 'POST', body: '{}' });

    expect(mockFetch).toHaveBeenCalledOnce();
    const opts = mockFetch.mock.calls[0][1];
    expect(opts.method).toBe('POST');
    expect(opts.body).toBe('{}');
    expect(opts.headers).toEqual({ 'Content-Type': 'application/json' });
  });
});

describe('listDataSources', () => {
  it('should call correct endpoint', async () => {
    mockFetch.mockResolvedValue(mockJsonResponse({ sources: ['binance', 'akshare'] }));

    const result = await listDataSources();

    expect(mockFetch).toHaveBeenCalledOnce();
    expect(mockFetch.mock.calls[0][0]).toBe('/api/data/sources');
    expect(result.sources).toEqual(['binance', 'akshare']);
  });
});

describe('searchSymbols', () => {
  it('should include keyword param', async () => {
    mockFetch.mockResolvedValue(mockJsonResponse([]));

    await searchSymbols('BTC');

    expect(mockFetch).toHaveBeenCalledOnce();
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain('keyword=BTC');
  });

  it('should include source param when provided', async () => {
    mockFetch.mockResolvedValue(mockJsonResponse([]));

    await searchSymbols('BTC', 'binance');

    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain('keyword=BTC');
    expect(url).toContain('source=binance');
  });

  it('should not include source param when not provided', async () => {
    mockFetch.mockResolvedValue(mockJsonResponse([]));

    await searchSymbols('BTC');

    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).not.toContain('source=');
  });
});

describe('getKLine', () => {
  it('should include required params', async () => {
    mockFetch.mockResolvedValue(mockJsonResponse([]));

    await getKLine('BTC/USDT', '1d');

    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain('symbol=BTC');
    expect(url).toContain('period=1d');
  });

  it('should include optional start/end params', async () => {
    mockFetch.mockResolvedValue(mockJsonResponse([]));

    await getKLine('BTC/USDT', '1d', 1000, 2000);

    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain('start=1000');
    expect(url).toContain('end=2000');
  });

  it('should include source param', async () => {
    mockFetch.mockResolvedValue(mockJsonResponse([]));

    await getKLine('BTC/USDT', '1d', undefined, undefined, 'akshare');

    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain('source=akshare');
  });
});

describe('listIndicators', () => {
  it('should call correct endpoint', async () => {
    const indicators = [{ name: 'DoubleMA', short_name: '双均线', params: [5, 20] }];
    mockFetch.mockResolvedValue(mockJsonResponse(indicators));

    const result = await listIndicators();

    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toBe('/api/indicators');
    expect(result).toEqual(indicators);
  });
});

describe('calcIndicator', () => {
  it('should POST with correct body', async () => {
    mockFetch.mockResolvedValue(mockJsonResponse({ '1000': { ma_short: 10 } }));

    await calcIndicator('BTC/USDT', '1d', 'DoubleMA', [5, 20]);

    expect(mockFetch).toHaveBeenCalledOnce();
    const opts = mockFetch.mock.calls[0][1];
    expect(opts.method).toBe('POST');
    const body = JSON.parse(opts.body);
    expect(body.symbol).toBe('BTC/USDT');
    expect(body.period).toBe('1d');
    expect(body.indicator_name).toBe('DoubleMA');
    expect(body.params).toEqual([5, 20]);
  });

  it('should default params to empty array', async () => {
    mockFetch.mockResolvedValue(mockJsonResponse({}));

    await calcIndicator('BTC/USDT', '1d', 'DoubleMA');

    const opts = mockFetch.mock.calls[0][1];
    const body = JSON.parse(opts.body);
    expect(body.params).toEqual([]);
  });
});

describe('getDrawings', () => {
  it('should call correct endpoint with encoded symbol', async () => {
    mockFetch.mockResolvedValue(mockJsonResponse([]));

    await getDrawings('BTC/USDT');

    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain('/api/drawings/');
    expect(url).toContain('BTC');
  });
});

describe('saveDrawings', () => {
  it('should POST drawings array', async () => {
    mockFetch.mockResolvedValue(mockJsonResponse({ status: 'ok' }));

    const drawings = [{ id: 'd1', name: 'line', points: [] }];
    await saveDrawings('BTC/USDT', drawings);

    expect(mockFetch).toHaveBeenCalledOnce();
    const opts = mockFetch.mock.calls[0][1];
    expect(opts.method).toBe('POST');
    const body = JSON.parse(opts.body);
    expect(body.drawings).toEqual(drawings);
  });
});

describe('deleteDrawing', () => {
  it('should call DELETE with correct path', async () => {
    mockFetch.mockResolvedValue(mockJsonResponse({ status: 'ok' }));

    await deleteDrawing('BTC/USDT', 'drawing_1');

    expect(mockFetch).toHaveBeenCalledOnce();
    const url = mockFetch.mock.calls[0][0] as string;
    expect(url).toContain('/api/drawings/');
    expect(url).toContain('drawing_1');
    const opts = mockFetch.mock.calls[0][1];
    expect(opts.method).toBe('DELETE');
  });
});
