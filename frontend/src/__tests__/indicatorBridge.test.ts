import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('klinecharts', () => ({
  registerIndicator: vi.fn(),
}));

vi.mock('../api', () => ({
  listIndicators: vi.fn(),
  calcIndicator: vi.fn(),
}));

import { registerIndicator } from 'klinecharts';
import { listIndicators, calcIndicator } from '../api';
import { setContext, clearCache, registerPythonIndicators } from '../indicatorBridge';

const mockRegisterIndicator = vi.mocked(registerIndicator);
const mockListIndicators = vi.mocked(listIndicators);
const mockCalcIndicator = vi.mocked(calcIndicator);

beforeEach(() => {
  vi.clearAllMocks();
  clearCache();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('setContext', () => {
  it('should set current symbol and period', () => {
    setContext('BTC/USDT', '1d');
    // No direct way to observe, but calc should use these
  });
});

describe('clearCache', () => {
  it('should not throw', () => {
    expect(() => clearCache()).not.toThrow();
  });
});

describe('registerPythonIndicators', () => {
  it('should call listIndicators and registerIndicator for each', async () => {
    mockListIndicators.mockResolvedValue([
      {
        name: 'DoubleMA',
        short_name: '双均线',
        params: [5, 20],
        figures: [
          { key: 'ma_short', title: 'MA短: ', type: 'line' },
          { key: 'ma_long', title: 'MA长: ', type: 'line' },
        ],
        is_overlay: true,
      },
    ]);

    const result = await registerPythonIndicators();

    expect(mockListIndicators).toHaveBeenCalledOnce();
    expect(mockRegisterIndicator).toHaveBeenCalledOnce();
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('DoubleMA');
  });

  it('should register indicator with correct name and shortName', async () => {
    mockListIndicators.mockResolvedValue([
      {
        name: 'TestInd',
        short_name: '测试',
        params: [10],
        figures: [{ key: 'val', title: 'Val', type: 'line' }],
        is_overlay: false,
      },
    ]);

    await registerPythonIndicators();

    const regCall = mockRegisterIndicator.mock.calls[0][0] as any;
    expect(regCall.name).toBe('TestInd');
    expect(regCall.shortName).toBe('测试');
    expect(regCall.calcParams).toEqual([10]);
  });

  it('should register indicator with figures config', async () => {
    mockListIndicators.mockResolvedValue([
      {
        name: 'TestInd',
        short_name: 'Test',
        params: [],
        figures: [
          { key: 'val', title: 'Value: ', type: 'line', styles: { color: '#FF0000', size: 2, style: 'dashed' } },
        ],
        is_overlay: false,
      },
    ]);

    await registerPythonIndicators();

    const regCall = mockRegisterIndicator.mock.calls[0][0] as any;
    expect(regCall.figures).toHaveLength(1);
    expect(regCall.figures[0].key).toBe('val');
    expect(regCall.figures[0].title).toBe('Value: ');
    expect(regCall.figures[0].type).toBe('line');
    expect(typeof regCall.figures[0].styles).toBe('function');

    const styles = regCall.figures[0].styles();
    expect(styles.color).toBe('#FF0000');
    expect(styles.size).toBe(2);
    expect(styles.style).toBe('dashed');
  });

  it('should handle empty indicator list', async () => {
    mockListIndicators.mockResolvedValue([]);

    const result = await registerPythonIndicators();

    expect(result).toEqual([]);
    expect(mockRegisterIndicator).not.toHaveBeenCalled();
  });

  it('should register multiple indicators', async () => {
    mockListIndicators.mockResolvedValue([
      { name: 'Ind1', short_name: 'I1', params: [5], figures: [], is_overlay: false },
      { name: 'Ind2', short_name: 'I2', params: [10], figures: [], is_overlay: true },
    ]);

    const result = await registerPythonIndicators();

    expect(result).toHaveLength(2);
    expect(mockRegisterIndicator).toHaveBeenCalledTimes(2);
  });

  it('calc function should call calcIndicator API', async () => {
    setContext('BTC/USDT', '1d');

    const mockResult = { '1000': { val: 10 }, '2000': { val: 20 } };
    mockCalcIndicator.mockResolvedValue(mockResult);

    mockListIndicators.mockResolvedValue([
      { name: 'TestCalc', short_name: 'TC', params: [5], figures: [{ key: 'val' }], is_overlay: false },
    ]);

    await registerPythonIndicators();

    const regCall = mockRegisterIndicator.mock.calls[0][0] as any;
    const kLineDataList = [
      { timestamp: 1000, open: 100, high: 110, low: 90, close: 105 },
      { timestamp: 2000, open: 105, high: 115, low: 95, close: 110 },
    ];
    const indicator = { calcParams: [5] };

    const result = await regCall.calc(kLineDataList, indicator);

    expect(mockCalcIndicator).toHaveBeenCalledWith('BTC/USDT', '1d', 'TestCalc', [5]);
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({ val: 10 });
    expect(result[1]).toEqual({ val: 20 });
  });

  it('calc function should return empty objects on error', async () => {
    setContext('BTC/USDT', '1d');
    mockCalcIndicator.mockRejectedValue(new Error('API error'));

    mockListIndicators.mockResolvedValue([
      { name: 'ErrInd', short_name: 'E', params: [], figures: [], is_overlay: false },
    ]);

    await registerPythonIndicators();

    const regCall = mockRegisterIndicator.mock.calls[0][0] as any;
    const kLineDataList = [{ timestamp: 1000 }, { timestamp: 2000 }];
    const indicator = { calcParams: [] };

    const result = await regCall.calc(kLineDataList, indicator);

    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({});
    expect(result[1]).toEqual({});
  });
});
