import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../api', () => ({
  getDrawings: vi.fn(),
  saveDrawings: vi.fn(),
}));

import { getDrawings, saveDrawings } from '../api';
import { initDrawingSync, loadDrawings, scheduleSaveDrawings, clearDrawingsFromChart } from '../drawingSync';

const mockGetDrawings = vi.mocked(getDrawings);
const mockSaveDrawings = vi.mocked(saveDrawings);

function createMockChart() {
  return {
    createOverlay: vi.fn(),
    removeOverlay: vi.fn(),
    getOverlays: vi.fn().mockReturnValue({}),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('initDrawingSync', () => {
  it('should set chart instance without errors', () => {
    const chart = createMockChart();
    expect(() => initDrawingSync(chart)).not.toThrow();
  });
});

describe('loadDrawings', () => {
  it('should do nothing when chart is not initialized', async () => {
    initDrawingSync(null);
    await loadDrawings('BTC/USDT');
    expect(mockGetDrawings).not.toHaveBeenCalled();
  });

  it('should load drawings from API and create overlays', async () => {
    const chart = createMockChart();
    initDrawingSync(chart);

    mockGetDrawings.mockResolvedValue([
      { id: 'd1', name: 'trendline', points: [{ x: 1, y: 100 }], styles: {}, lock: false, visible: true, extendData: {} },
    ]);

    await loadDrawings('BTC/USDT');

    expect(mockGetDrawings).toHaveBeenCalledWith('BTC/USDT');
    expect(chart.createOverlay).toHaveBeenCalledOnce();
    expect(chart.createOverlay).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'trendline',
        id: 'd1',
        points: [{ x: 1, y: 100 }],
      }),
    );
  });

  it('should create multiple overlays', async () => {
    const chart = createMockChart();
    initDrawingSync(chart);

    mockGetDrawings.mockResolvedValue([
      { id: 'd1', name: 'line1', points: [], styles: {}, lock: false, visible: true, extendData: {} },
      { id: 'd2', name: 'line2', points: [], styles: {}, lock: true, visible: false, extendData: {} },
    ]);

    await loadDrawings('TEST');

    expect(chart.createOverlay).toHaveBeenCalledTimes(2);
  });

  it('should handle empty drawings array', async () => {
    const chart = createMockChart();
    initDrawingSync(chart);

    mockGetDrawings.mockResolvedValue([]);

    await loadDrawings('EMPTY');

    expect(chart.createOverlay).not.toHaveBeenCalled();
  });

  it('should handle API error gracefully', async () => {
    const chart = createMockChart();
    initDrawingSync(chart);

    mockGetDrawings.mockRejectedValue(new Error('API error'));

    await expect(loadDrawings('ERR')).resolves.toBeUndefined();
  });

  it('should skip invalid overlays without crashing', async () => {
    const chart = createMockChart();
    chart.createOverlay
      .mockImplementationOnce(() => { throw new Error('invalid'); })
      .mockImplementationOnce(() => {});

    initDrawingSync(chart);

    mockGetDrawings.mockResolvedValue([
      { id: 'bad', name: 'invalid', points: [] },
      { id: 'good', name: 'valid', points: [] },
    ]);

    await loadDrawings('TEST');

    expect(chart.createOverlay).toHaveBeenCalledTimes(2);
  });
});

describe('scheduleSaveDrawings', () => {
  it('should debounce and call save after 1 second', async () => {
    const chart = createMockChart();
    chart.getOverlays.mockReturnValue({
      'candle_pane': [
        { id: 'o1', name: 'trendline', points: [{ x: 1 }], styles: {}, lock: false, visible: true, extendData: {} },
      ],
    });
    initDrawingSync(chart);

    mockSaveDrawings.mockResolvedValue({ status: 'ok' });

    // Trigger loadDrawings first to set symbol
    mockGetDrawings.mockResolvedValue([]);
    await loadDrawings('BTC/USDT');

    scheduleSaveDrawings();

    expect(mockSaveDrawings).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1000);

    expect(mockSaveDrawings).toHaveBeenCalledOnce();
    expect(mockSaveDrawings).toHaveBeenCalledWith('BTC/USDT', expect.any(Array));
  });

  it('should reset debounce on repeated calls', async () => {
    const chart = createMockChart();
    chart.getOverlays.mockReturnValue({});
    initDrawingSync(chart);

    mockSaveDrawings.mockResolvedValue({ status: 'ok' });
    mockGetDrawings.mockResolvedValue([]);
    await loadDrawings('TEST');

    scheduleSaveDrawings();
    await vi.advanceTimersByTimeAsync(500);

    scheduleSaveDrawings();
    await vi.advanceTimersByTimeAsync(500);

    expect(mockSaveDrawings).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(500);

    expect(mockSaveDrawings).toHaveBeenCalledOnce();
  });

  it('should not save when chart is not initialized', async () => {
    initDrawingSync(null);

    scheduleSaveDrawings();
    await vi.advanceTimersByTimeAsync(1500);

    expect(mockSaveDrawings).not.toHaveBeenCalled();
  });

  it('should collect overlays from multiple panes', async () => {
    const chart = createMockChart();
    chart.getOverlays.mockReturnValue({
      'candle_pane': [
        { id: 'o1', name: 'line1', points: [], styles: {}, lock: false, visible: true, extendData: {} },
      ],
      'sub_pane': [
        { id: 'o2', name: 'line2', points: [], styles: {}, lock: false, visible: true, extendData: {} },
      ],
    });
    initDrawingSync(chart);

    mockSaveDrawings.mockResolvedValue({ status: 'ok' });
    mockGetDrawings.mockResolvedValue([]);
    await loadDrawings('MULTI_PANE');

    scheduleSaveDrawings();
    await vi.advanceTimersByTimeAsync(1000);

    const savedDrawings = mockSaveDrawings.mock.calls[0][1];
    expect(savedDrawings).toHaveLength(2);
  });
});

describe('clearDrawingsFromChart', () => {
  it('should call removeOverlay on chart', () => {
    const chart = createMockChart();
    initDrawingSync(chart);

    clearDrawingsFromChart();

    expect(chart.removeOverlay).toHaveBeenCalledOnce();
  });

  it('should not throw when chart is null', () => {
    initDrawingSync(null);

    expect(() => clearDrawingsFromChart()).not.toThrow();
  });
});
