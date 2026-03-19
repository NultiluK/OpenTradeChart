import { registerIndicator } from 'klinecharts';
import { listIndicators, calcIndicator, type IndicatorMeta } from './api';

interface CacheEntry {
  symbol: string;
  period: string;
  params: string;
  data: Record<string, any>;
}

const indicatorCache = new Map<string, CacheEntry>();

let _currentSymbol = '';
let _currentPeriod = '';

export function setContext(symbol: string, period: string) {
  _currentSymbol = symbol;
  _currentPeriod = period;
}

export function clearCache() {
  indicatorCache.clear();
}

function makeCacheKey(name: string, params: any[]): string {
  return `${_currentSymbol}|${_currentPeriod}|${name}|${JSON.stringify(params)}`;
}

export async function registerPythonIndicators(): Promise<IndicatorMeta[]> {
  const indicators = await listIndicators();

  for (const ind of indicators) {
    const figuresConfig = ind.figures.map((f) => {
      const fig: any = {
        key: f.key,
        title: f.title || '',
        type: f.type || 'line',
      };
      if (f.baseValue != null) {
        fig.baseValue = f.baseValue;
      }
      if (f.styles) {
        const s = f.styles;
        fig.styles = () => {
          const result: any = {};
          if (s.color) result.color = s.color;
          if (s.size) result.size = s.size;
          if (s.style) {
            const styleMap: Record<string, string> = {
              solid: 'solid',
              dashed: 'dashed',
              dotted: 'dotted',
            };
            result.style = styleMap[s.style] || 'solid';
          }
          return result;
        };
      }
      return fig;
    });

    const indicatorName = ind.name;
    const defaultParams = [...ind.params];

    registerIndicator({
      name: indicatorName,
      shortName: ind.short_name || indicatorName,
      calcParams: defaultParams,
      figures: figuresConfig,
      calc: (kLineDataList: any[], indicator: any) => {
        const params = indicator.calcParams || defaultParams;
        const cacheKey = makeCacheKey(indicatorName, params);
        const cached = indicatorCache.get(cacheKey);

        if (
          cached &&
          cached.symbol === _currentSymbol &&
          cached.period === _currentPeriod &&
          cached.params === JSON.stringify(params)
        ) {
          return mapResultToArray(cached.data, kLineDataList);
        }

        return calcIndicator(_currentSymbol, _currentPeriod, indicatorName, params)
          .then((result) => {
            indicatorCache.set(cacheKey, {
              symbol: _currentSymbol,
              period: _currentPeriod,
              params: JSON.stringify(params),
              data: result,
            });
            return mapResultToArray(result, kLineDataList);
          })
          .catch(() => {
            return kLineDataList.map(() => ({}));
          });
      },
    });
  }

  return indicators;
}

function mapResultToArray(
  result: Record<string, any>,
  kLineDataList: any[],
): any[] {
  return kLineDataList.map((kline: any) => {
    const ts = String(kline.timestamp);
    return result[ts] || {};
  });
}
