import { getDrawings, saveDrawings } from './api';

let _chart: any = null;
let _currentSymbol = '';
let _saveTimeout: ReturnType<typeof setTimeout> | null = null;

export function initDrawingSync(chart: any) {
  _chart = chart;
}

export async function loadDrawings(symbol: string) {
  _currentSymbol = symbol;
  if (!_chart) return;

  try {
    const drawings = await getDrawings(symbol);
    if (drawings && drawings.length > 0) {
      for (const d of drawings) {
        try {
          _chart.createOverlay({
            name: d.name,
            id: d.id,
            points: d.points,
            styles: d.styles || {},
            lock: d.lock || false,
            visible: d.visible !== false,
            extendData: d.extendData || {},
            onDrawEnd: () => { scheduleSaveDrawings(); return true; },
            onPressedMoveEnd: () => { scheduleSaveDrawings(); return true; },
          });
        } catch {
          // skip invalid overlays
        }
      }
    }
  } catch {
    // no drawings yet
  }
}

export function scheduleSaveDrawings() {
  if (_saveTimeout) {
    clearTimeout(_saveTimeout);
  }
  _saveTimeout = setTimeout(() => {
    _performSave();
  }, 1000);
}

/** 立即保存当前品种的绘图，用于切换品种前保存 */
export async function saveDrawingsNow(symbol?: string): Promise<void> {
  if (_saveTimeout) {
    clearTimeout(_saveTimeout);
    _saveTimeout = null;
  }
  await _performSave(symbol ?? _currentSymbol);
}

async function _performSave(targetSymbol?: string) {
  const symbol = targetSymbol ?? _currentSymbol;
  if (!_chart || !symbol) return;

  try {
    let overlays: any;
    if (typeof _chart.getOverlays === 'function') {
      overlays = _chart.getOverlays();
    } else if (typeof (_chart as any).getChartStore === 'function') {
      overlays = (_chart as any).getChartStore().getOverlayStore().getInstances();
    } else {
      overlays = null;
    }

    const drawings: any[] = [];

    if (overlays && typeof overlays === 'object') {
      if (Array.isArray(overlays)) {
        for (const o of overlays) {
          drawings.push({
            id: o.id || `overlay_${Date.now()}_${Math.random().toString(36).slice(2)}`,
            name: o.name,
            points: o.points || [],
            styles: o.styles || {},
            lock: o.lock || false,
            visible: o.visible !== false,
            extendData: o.extendData || {},
          });
        }
      } else {
        for (const paneId of Object.keys(overlays)) {
          const paneOverlays = overlays[paneId];
          if (Array.isArray(paneOverlays)) {
            for (const o of paneOverlays) {
              drawings.push({
                id: o.id || `overlay_${Date.now()}_${Math.random().toString(36).slice(2)}`,
                name: o.name,
                points: o.points || [],
                styles: o.styles || {},
                lock: o.lock || false,
                visible: o.visible !== false,
                extendData: o.extendData || {},
              });
            }
          }
        }
      }
    }

    await saveDrawings(symbol, drawings);
  } catch {
    // save failed silently
  }
}

export function clearDrawingsFromChart() {
  if (_chart) {
    _chart.removeOverlay();
  }
}
