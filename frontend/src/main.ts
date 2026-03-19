import { init, type Chart, LoadDataType } from 'klinecharts';
import { CustomDatafeed, type SymbolInfo, type Period } from './datafeed';
import {
  registerPythonIndicators,
  setContext,
  clearCache,
} from './indicatorBridge';
import {
  initDrawingSync,
  loadDrawings,
  clearDrawingsFromChart,
  saveDrawingsNow,
  scheduleSaveDrawings,
} from './drawingSync';
import { listDataSources, type IndicatorMeta } from './api';
import { registerProOverlays } from './overlays';

let chart: Chart | null = null;
const datafeed = new CustomDatafeed();

let currentSymbol: SymbolInfo = {
  ticker: 'BTC/USDT',
  name: 'BTC/USDT',
  exchange: 'Binance',
};
let currentPeriod: Period = { multiplier: 1, timespan: 'day', text: '日K' };

const PERIODS: Period[] = [
  { multiplier: 1, timespan: 'minute', text: '1分' },
  { multiplier: 5, timespan: 'minute', text: '5分' },
  { multiplier: 15, timespan: 'minute', text: '15分' },
  { multiplier: 30, timespan: 'minute', text: '30分' },
  { multiplier: 1, timespan: 'hour', text: '1时' },
  { multiplier: 4, timespan: 'hour', text: '4时' },
  { multiplier: 1, timespan: 'day', text: '日K' },
  { multiplier: 1, timespan: 'week', text: '周K' },
];

const BUILTIN_MAIN = ['MA', 'EMA', 'SMA', 'BOLL', 'SAR', 'BBI'];
const BUILTIN_SUB = ['VOL', 'MACD', 'KDJ', 'RSI', 'BIAS', 'CCI', 'DMI', 'OBV', 'WR', 'MTM', 'EMV', 'ROC', 'AO'];

/** 副图指标默认高度（像素） */
const SUB_PANE_DEFAULT_HEIGHT = 200;

let pythonIndicators: IndicatorMeta[] = [];

interface ActiveIndicator {
  paneId: string;
  name: string;
  isOverlay: boolean;
}
const activeIndicators: ActiveIndicator[] = [];

// ---- Overlay selection tracking ----
let selectedOverlayId: string | null = null;

// ---- Drawing tools (flat list, no submenu) ----
interface DrawToolItem { name: string; label: string; icon: string }

const ICON = {
  horizontalStraightLine: '<svg viewBox="0 0 22 22"><path d="M12.41465,11L18.5,11C18.7761,11,19,11.22386,19,11.5C19,11.77614,18.7761,12,18.5,12L12.41465,12C12.20873,12.5826,11.65311,13,11,13C10.34689,13,9.79127,12.5826,9.58535,12L3.5,12C3.223857,12,3,11.77614,3,11.5C3,11.22386,3.223857,11,3.5,11L9.58535,11C9.79127,10.417404,10.34689,10,11,10C11.65311,10,12.20873,10.417404,12.41465,11Z" fill="currentColor"/></svg>',
  horizontalRayLine: '<svg viewBox="0 0 22 22"><path d="M6.91465,11L11.08535,11C11.29127,10.417404,11.84689,10,12.5,10C13.15311,10,13.70873,10.417404,13.91465,11L18.5,11C18.7761,11,19,11.22386,19,11.5C19,11.77614,18.7761,12,18.5,12L13.91465,12C13.70873,12.5826,13.15311,13,12.5,13C11.84689,13,11.29127,12.5826,11.08535,12L6.91465,12C6.70873,12.5826,6.15311,13,5.5,13C4.671573,13,4,12.32843,4,11.5C4,10.671573,4.671573,10,5.5,10C6.15311,10,6.70873,10.417404,6.91465,11Z" fill="currentColor"/></svg>',
  horizontalSegment: '<svg viewBox="0 0 22 22"><path d="M6.91465,12.5C6.70873,13.0826,6.15311,13.5,5.5,13.5C4.671573,13.5,4,12.82843,4,12C4,11.171573,4.671573,10.5,5.5,10.5C6.15311,10.5,6.70873,10.917404,6.91465,11.5L16.0853,11.5C16.2913,10.917404,16.847,10.5,17.5,10.5C18.3284,10.5,19,11.171573,19,12C19,12.82843,18.3284,13.5,17.5,13.5C16.847,13.5,16.2913,13.0826,16.0853,12.5L6.91465,12.5Z" fill="currentColor"/></svg>',
  verticalStraightLine: '<svg viewBox="0 0 22 22"><path d="M11,12.41465L11,18.5C11,18.7761,11.22386,19,11.5,19C11.77614,19,12,18.7761,12,18.5L12,12.41465C12.5826,12.20873,13,11.65311,13,11C13,10.34689,12.5826,9.79127,12,9.58535L12,3.5C12,3.223857,11.77614,3,11.5,3C11.22386,3,11,3.223857,11,3.5L11,9.58535C10.417404,9.79127,10,10.34689,10,11C10,11.65311,10.417404,12.20873,11,12.41465Z" fill="currentColor"/></svg>',
  verticalRayLine: '<svg viewBox="0 0 22 22"><path d="M11.666,19C10.837,19,10.166,18.328,10.166,17.5C10.166,16.847,10.583,16.291,11.166,16.085L11.166,11.915C10.583,11.709,10.166,11.153,10.166,10.5C10.166,9.847,10.583,9.291,11.166,9.085L11.166,4.5C11.166,4.224,11.389,4,11.666,4C11.942,4,12.166,4.224,12.166,4.5L12.166,9.085C12.748,9.291,13.166,9.847,13.166,10.5C13.166,11.153,12.748,11.709,12.166,11.915L12.166,16.085C12.748,16.291,13.166,16.847,13.166,17.5C13.166,18.328,12.494,19,11.666,19Z" fill="currentColor"/></svg>',
  verticalSegment: '<svg viewBox="0 0 22 22"><path d="M11.166,6.915C11.748,6.709,12.166,6.153,12.166,5.5C12.166,4.672,11.494,4,10.666,4C9.837,4,9.166,4.672,9.166,5.5C9.166,6.153,9.583,6.709,10.166,6.915L10.166,16.085C9.583,16.291,9.166,16.847,9.166,17.5C9.166,18.328,9.837,19,10.666,19C11.494,19,12.166,18.328,12.166,17.5C12.166,16.847,11.748,16.291,11.166,16.085L11.166,6.915Z" fill="currentColor"/></svg>',
  straightLine: '<svg viewBox="0 0 22 22"><path d="M5.146,15.753C4.951,15.948,4.951,16.265,5.146,16.46C5.342,16.655,5.658,16.655,5.854,16.46L8.157,14.157C8.352,14.251,8.572,14.303,8.803,14.303C9.632,14.303,10.303,13.632,10.303,12.803C10.303,12.572,10.251,12.352,10.157,12.157L12.157,10.157C12.352,10.251,12.572,10.303,12.803,10.303C13.632,10.303,14.303,9.632,14.303,8.803C14.303,8.572,14.251,8.352,14.157,8.157L16.46,5.854C16.655,5.658,16.655,5.342,16.46,5.146C16.265,4.951,15.948,4.951,15.753,5.146L13.45,7.449C13.254,7.356,13.035,7.303,12.803,7.303C11.975,7.303,11.303,7.975,11.303,8.803C11.303,9.035,11.356,9.254,11.449,9.45L9.45,11.449C9.254,11.356,9.035,11.303,8.803,11.303C7.975,11.303,7.303,11.975,7.303,12.803C7.303,13.035,7.356,13.254,7.449,13.45L5.146,15.753Z" fill="currentColor"/></svg>',
  rayLine: '<svg viewBox="0 0 22 22"><path d="M7.573,14.546C7.667,14.741,7.72,14.961,7.72,15.192C7.72,16.021,7.048,16.692,6.22,16.692C5.391,16.692,4.72,16.021,4.72,15.192C4.72,14.364,5.391,13.692,6.22,13.692C6.451,13.692,6.67,13.745,6.866,13.839L9.866,10.839C9.772,10.643,9.72,10.424,9.72,10.192C9.72,9.364,10.391,8.692,11.22,8.692C11.451,8.692,11.67,8.745,11.866,8.839L15.462,5.243C15.657,5.047,15.974,5.047,16.169,5.243C16.365,5.438,16.365,5.754,16.169,5.95L12.573,9.546C12.667,9.741,12.72,9.961,12.72,10.192C12.72,11.021,12.048,11.692,11.22,11.692C10.988,11.692,10.769,11.64,10.573,11.546L7.573,14.546Z" fill="currentColor"/></svg>',
  segment: '<svg viewBox="0 0 22 22"><path d="M15.72,8.462C16.548,8.462,17.22,7.79,17.22,6.962C17.22,6.133,16.548,5.462,15.72,5.462C14.891,5.462,14.22,6.133,14.22,6.962C14.22,7.193,14.272,7.413,14.366,7.608L7.366,14.608C7.17,14.514,6.951,14.462,6.72,14.462C5.891,14.462,5.22,15.133,5.22,15.962C5.22,16.79,5.891,17.462,6.72,17.462C7.548,17.462,8.22,16.79,8.22,15.962C8.22,15.73,8.167,15.511,8.073,15.315L15.073,8.316C15.269,8.409,15.488,8.462,15.72,8.462Z" fill="currentColor"/></svg>',
  arrow: '<svg viewBox="0 0 22 22"><path d="M17.064,7.034L18,3.586L14.508,4.51L15.354,5.345L6.02,14.561C5.876,14.517,5.724,14.494,5.566,14.494C4.701,14.494,4,15.186,4,16.04C4,16.894,4.701,17.586,5.566,17.586C6.43,17.586,7.131,16.894,7.131,16.04C7.131,15.722,7.034,15.427,6.867,15.181L16.092,6.074L17.064,7.034Z" fill="currentColor"/></svg>',
  priceLine: '<svg viewBox="0 0 22 22"><path d="M6.915,13.005L18.5,13.005C18.776,13.005,19,13.229,19,13.505C19,13.781,18.776,14.005,18.5,14.005L6.915,14.005C6.709,14.588,6.153,15.005,5.5,15.005C4.672,15.005,4,14.333,4,13.505C4,12.677,4.672,12.005,5.5,12.005C6.153,12.005,6.709,12.422,6.915,13.005Z" fill="currentColor"/></svg>',
  priceChannelLine: '<svg viewBox="0 0 22 22"><path d="M3.146,14.178C2.951,13.983,2.951,13.666,3.146,13.471L7.391,9.226C7.354,9.095,7.334,8.957,7.334,8.814C7.334,7.986,8.006,7.314,8.834,7.314C8.977,7.314,9.115,7.334,9.246,7.371L13.753,2.864C13.948,2.669,14.265,2.669,14.46,2.864C14.655,3.06,14.655,3.376,14.46,3.571L10.069,7.962C10.236,8.204,10.334,8.498,10.334,8.814C10.334,9.643,9.663,10.314,8.834,10.314C8.518,10.314,8.224,10.216,7.983,10.049L3.854,14.178C3.658,14.373,3.342,14.373,3.146,14.178ZM7.677,19.189C7.482,18.993,7.482,18.677,7.677,18.481L9.98,16.178C9.887,15.983,9.834,15.763,9.834,15.532C9.834,14.703,10.506,14.032,11.334,14.032C11.566,14.032,11.785,14.084,11.981,14.178L13.98,12.178C13.887,11.983,13.834,11.763,13.834,11.532C13.834,10.703,14.506,10.032,15.334,10.032C15.566,10.032,15.785,10.084,15.981,10.178L18.284,7.875C18.479,7.68,18.796,7.68,18.991,7.875C19.186,8.07,19.186,8.387,18.991,8.582L16.688,10.885C16.782,11.081,16.834,11.3,16.834,11.532C16.834,12.36,16.163,13.032,15.334,13.032C15.103,13.032,14.883,12.979,14.688,12.885L12.688,14.885C12.782,15.081,12.834,15.3,12.834,15.532C12.834,16.36,12.163,17.032,11.334,17.032C11.103,17.032,10.883,16.979,10.688,16.885L8.384,19.189C8.189,19.384,7.873,19.384,7.677,19.189Z" fill="currentColor"/></svg>',
  parallelStraightLine: '<svg viewBox="0 0 22 22"><path d="M3.337,12.632C3.532,12.827,3.849,12.827,4.044,12.632L11.822,4.854C12.017,4.658,12.017,4.342,11.822,4.146C11.627,3.951,11.31,3.951,11.115,4.146L3.337,11.925C3.141,12.12,3.141,12.436,3.337,12.632ZM5.001,17.035C4.806,16.84,4.806,16.523,5.001,16.328L7.305,14.025C7.211,13.829,7.158,13.61,7.158,13.378C7.158,12.55,7.83,11.878,8.658,11.878C8.89,11.878,9.109,11.931,9.305,12.024L11.305,10.025C11.211,9.829,11.158,9.61,11.158,9.378C11.158,8.55,11.83,7.878,12.658,7.878C12.89,7.878,13.109,7.931,13.305,8.024L15.608,5.721C15.803,5.526,16.12,5.526,16.315,5.721C16.51,5.917,16.51,6.233,16.315,6.429L14.012,8.732C14.106,8.927,14.158,9.147,14.158,9.378C14.158,10.207,13.487,10.878,12.658,10.878C12.427,10.878,12.207,10.826,12.012,10.732L10.012,12.732C10.106,12.927,10.158,13.147,10.158,13.378C10.158,14.207,9.487,14.878,8.658,14.878C8.427,14.878,8.207,14.826,8.012,14.732L5.709,17.035C5.513,17.23,5.197,17.23,5.001,17.035ZM10.416,18.328C10.22,18.523,9.904,18.523,9.709,18.328C9.513,18.133,9.513,17.816,9.709,17.621L12.305,15.025C12.211,14.829,12.158,14.61,12.158,14.378C12.158,13.55,12.83,12.878,13.658,12.878C13.89,12.878,14.109,12.931,14.305,13.024L17.487,9.843C17.682,9.647,17.999,9.647,18.194,9.843C18.389,10.038,18.389,10.355,18.194,10.55L15.012,13.732C15.106,13.927,15.158,14.147,15.158,14.378C15.158,15.207,14.487,15.878,13.658,15.878C13.427,15.878,13.207,15.826,13.012,15.732L10.416,18.328Z" fill="currentColor"/></svg>',
  fibonacciLine: '<svg viewBox="0 0 22 22"><path d="M13.189,6C12.983,6.583,12.427,7,11.774,7C11.121,7,10.566,6.583,10.36,6L3.5,6C3.224,6,3,5.776,3,5.5C3,5.224,3.224,5,3.5,5L10.36,5C10.566,4.417,11.121,4,11.774,4C12.427,4,12.983,4.417,13.189,5L18.5,5C18.776,5,19,5.224,19,5.5C19,5.776,18.776,6,18.5,6L13.189,6ZM3,8.5C3,8.224,3.224,8,3.5,8L18.5,8C18.776,8,19,8.224,19,8.5C19,8.776,18.776,9,18.5,9L3.5,9C3.224,9,3,8.776,3,8.5ZM3.279,11.5C3.279,11.224,3.502,11,3.779,11L18.779,11C19.055,11,19.279,11.224,19.279,11.5C19.279,11.776,19.055,12,18.779,12L3.779,12C3.502,12,3.279,11.776,3.279,11.5ZM3.139,14.5C3.139,14.224,3.363,14,3.639,14L18.639,14C18.915,14,19.139,14.224,19.139,14.5C19.139,14.776,18.915,15,18.639,15L3.639,15C3.363,15,3.139,14.776,3.139,14.5ZM13.189,18C12.983,18.583,12.427,19,11.774,19C11.121,19,10.566,18.583,10.36,18L3.779,18C3.502,18,3.279,17.776,3.279,17.5C3.279,17.224,3.502,17,3.779,17L10.36,17C10.566,16.417,11.121,16,11.774,16C12.427,16,12.983,16.417,13.189,17L18.779,17C19.055,17,19.279,17.224,19.279,17.5C19.279,17.776,19.055,18,18.779,18L13.189,18Z" fill="currentColor"/></svg>',
  fibonacciSegment: '<svg viewBox="0 0 22 22"><path d="M4.915,6C4.709,6.583,4.153,7,3.5,7C2.672,7,2,6.328,2,5.5C2,4.672,2.672,4,3.5,4C4.153,4,4.709,4.417,4.915,5L18.226,5C18.502,5,18.726,5.224,18.726,5.5C18.726,5.776,18.502,6,18.226,6L4.915,6ZM2.726,8.5C2.726,8.224,2.95,8,3.226,8L18.226,8C18.502,8,18.726,8.224,18.726,8.5C18.726,8.776,18.502,9,18.226,9L3.226,9C2.95,9,2.726,8.776,2.726,8.5ZM3.004,11.5C3.004,11.224,3.228,11,3.504,11L18.504,11C18.78,11,19.004,11.224,19.004,11.5C19.004,11.776,18.78,12,18.504,12L3.504,12C3.228,12,3.004,11.776,3.004,11.5ZM2.865,14.5C2.865,14.224,3.089,14,3.365,14L18.365,14C18.641,14,18.865,14.224,18.865,14.5C18.865,14.776,18.641,15,18.365,15L3.365,15C3.089,15,2.865,14.776,2.865,14.5ZM20,17.5C20,18.328,19.328,19,18.5,19C17.847,19,17.291,18.583,17.085,18L3.504,18C3.228,18,3.004,17.776,3.004,17.5C3.004,17.224,3.228,17,3.504,17L17.085,17C17.291,16.417,17.847,16,18.5,16C19.328,16,20,16.672,20,17.5Z" fill="currentColor"/></svg>',
  fibonacciCircle: '<svg viewBox="0 0 22 22"><ellipse cx="10.5" cy="11.5" rx="1.5" ry="1.5" fill="currentColor"/><ellipse cx="17.5" cy="11.5" rx="1.5" ry="1.5" fill="currentColor"/><ellipse cx="10.5" cy="11.5" rx="7" ry="7" fill="none" stroke="currentColor" stroke-width="1"/><ellipse cx="10.5" cy="11.5" rx="5" ry="5" fill="none" stroke="currentColor" stroke-width="1"/><ellipse cx="10.5" cy="11.5" rx="3" ry="3" fill="none" stroke="currentColor" stroke-width="1"/></svg>',
  fibonacciSpiral: '<svg viewBox="0 0 22 22"><path d="M3,7.325C5.906,3.389,11.498,2.813,14.667,6.319C14.906,6.155,15.192,6.06,15.5,6.06C15.845,6.06,16.163,6.18,16.416,6.381L18.451,4.238L19,4.817L16.895,7.034C16.963,7.211,17,7.403,17,7.605C17,8.458,16.328,9.149,15.5,9.149C14.672,9.149,14,8.458,14,7.605C14,7.364,14.053,7.136,14.149,6.933C11.327,3.748,6.252,4.254,3.613,7.827L3,7.325ZM14.09,15.472C15.743,13.79,16.245,11.525,15.563,9.301L16.301,9.05C17.072,11.566,16.498,14.158,14.628,16.06C12.287,18.442,8.624,18.699,6.413,16.45C4.553,14.557,4.521,11.197,6.368,9.318C7.891,7.768,10.075,7.706,11.567,9.224C11.955,9.617,12.248,10.084,12.434,10.577L14.145,8.774L14.694,9.353L12.65,11.506C12.658,11.597,12.663,11.688,12.664,11.779C12.874,12.045,13,12.385,13,12.754C13,13.607,12.328,14.299,11.5,14.299C10.672,14.299,10,13.607,10,12.754C10,11.901,10.672,11.209,11.5,11.209C11.604,11.209,11.705,11.22,11.803,11.241L11.818,11.226C11.699,10.719,11.429,10.219,11.028,9.812C9.844,8.608,8.137,8.656,6.908,9.906C5.38,11.461,5.407,14.288,6.954,15.862C8.846,17.787,12.035,17.563,14.09,15.472Z" fill="currentColor"/></svg>',
  fibonacciSpeedResistanceFan: '<svg viewBox="0 0 22 22"><path d="M4,17.085L4,3.5C4,3.224,4.224,3,4.5,3C4.776,3,5,3.224,5,3.5L5,10L7.576,10L9.813,4.464C9.916,4.208,10.208,4.084,10.464,4.187C10.72,4.291,10.843,4.582,10.74,4.838L8.654,10L11.085,10C11.291,9.417,11.847,9,12.5,9C12.652,9,12.798,9.022,12.936,9.064L16.646,5.354C16.842,5.158,17.158,5.158,17.354,5.354C17.549,5.549,17.549,5.865,17.354,6.061L13.748,9.667C13.907,9.905,14,10.192,14,10.5C14,11.153,13.583,11.709,13,11.915L13,14.364L18.371,12.194C18.627,12.09,18.919,12.214,19.022,12.47C19.126,12.726,19.002,13.017,18.746,13.121L13,15.442L13,18L19.5,18C19.776,18,20,18.224,20,18.5C20,18.776,19.776,19,19.5,19L5.915,19C5.709,19.583,5.153,20,4.5,20C3.672,20,3,19.328,3,18.5C3,17.847,3.417,17.291,4,17.085Z" fill="currentColor" fill-rule="evenodd"/></svg>',
  fibonacciExtension: '<svg viewBox="0 0 22 22"><path d="M17,4.5C17,5.328,16.328,6,15.5,6C15.093,6,14.724,5.838,14.454,5.575L5.99,8.325C5.997,8.383,6,8.441,6,8.5C6,9.153,5.583,9.709,5,9.915L5,11.085C5.426,11.236,5.764,11.574,5.915,12L19.5,12C19.776,12,20,12.224,20,12.5C20,12.776,19.776,13,19.5,13L5.915,13C5.709,13.583,5.153,14,4.5,14C3.672,14,3,13.328,3,12.5C3,11.847,3.417,11.291,4,11.085L4,9.915C3.417,9.709,3,9.153,3,8.5C3,7.672,3.672,7,4.5,7C4.904,7,5.271,7.16,5.541,7.42L14.009,4.668C14.003,4.613,14,4.557,14,4.5C14,3.672,14.672,3,15.5,3C16.328,3,17,3.672,17,4.5Z" fill="currentColor"/></svg>',
  gannBox: '<svg viewBox="0 0 22 22"><path d="M20,3.5C20,4.153,19.583,4.709,19,4.915L19,18.5C19,18.776,18.776,19,18.5,19L4.915,19C4.709,19.583,4.153,20,3.5,20C2.672,20,2,19.328,2,18.5C2,17.847,2.417,17.291,3,17.085L3,3.5C3,3.224,3.224,3,3.5,3L17.085,3C17.291,2.417,17.847,2,18.5,2C19.328,2,20,2.672,20,3.5ZM17.085,4C17.236,4.426,17.574,4.764,18,4.915L18,8L14,8L14,4L17.085,4ZM13,4L13,8L9,8L9,4L13,4ZM13,9L9,9L9,13L13,13L13,9ZM13,14L9,14L9,18L13,18L13,14ZM14,18L14,14L18,14L18,18L14,18ZM18,13L14,13L14,9L18,9L18,13ZM4.915,18C4.764,17.574,4.426,17.236,4,17.085L4,14L8,14L8,18L4.915,18ZM4,8L4,4L8,4L8,8L4,8ZM8,9L8,13L4,13L4,9L8,9Z" fill="currentColor" fill-rule="evenodd"/></svg>',
  circle: '<svg viewBox="0 0 22 22"><ellipse cx="10.5" cy="11.5" rx="1.5" ry="1.5" fill="currentColor"/><ellipse cx="17.5" cy="11.5" rx="1.5" ry="1.5" fill="currentColor"/><ellipse cx="10.5" cy="11.5" rx="7" ry="7" fill="none" stroke="currentColor" stroke-width="1"/></svg>',
  triangle: '<svg viewBox="0 0 22 22"><path d="M11.576,6.998C11.551,6.999,11.526,7,11.5,7C11.34,7,11.186,6.975,11.041,6.929L5.554,16.433C5.714,16.591,5.838,16.784,5.915,17L16.085,17C16.219,16.623,16.499,16.315,16.857,16.145L11.576,6.998ZM12.508,6.611C12.81,6.337,13,5.941,13,5.5C13,4.672,12.328,4,11.5,4C10.672,4,10,4.672,10,5.5C10,5.801,10.088,6.081,10.241,6.315L4.645,16.007C4.597,16.002,4.549,16,4.5,16C3.672,16,3,16.672,3,17.5C3,18.328,3.672,19,4.5,19C5.153,19,5.709,18.583,5.915,18L16.085,18C16.291,18.583,16.847,19,17.5,19C18.328,19,19,18.328,19,17.5C19,16.837,18.569,16.274,17.972,16.076L12.508,6.611Z" fill="currentColor" fill-rule="evenodd"/></svg>',
  rect: '<svg viewBox="0 0 22 22"><path d="M19,4.5C19,5.153,18.583,5.709,18,5.915L18,18.5C18,18.776,17.776,19,17.5,19L5.915,19C5.709,19.583,5.153,20,4.5,20C3.672,20,3,19.328,3,18.5C3,17.847,3.417,17.291,4,17.085L4,4.5C4,4.224,4.224,4,4.5,4L16.085,4C16.291,3.417,16.847,3,17.5,3C18.328,3,19,3.672,19,4.5ZM5,5L16.085,5C16.236,5.426,16.574,5.764,17,5.915L17,18L5.915,18C5.764,17.574,5.426,17.236,5,17.085L5,5Z" fill="currentColor" fill-rule="evenodd"/></svg>',
  parallelogram: '<svg viewBox="0 0 22 22"><path d="M19.64,7.994C20.403,7.923,21,7.281,21,6.5C21,5.672,20.328,5,19.5,5C18.847,5,18.291,5.417,18.085,6L7.621,6C7.345,6,7.121,6.224,7.121,6.5C7.121,6.548,7.127,6.594,7.14,6.638L3.229,15.024C2.53,15.152,2,15.764,2,16.5C2,17.328,2.672,18,3.5,18C4.153,18,4.709,17.583,4.915,17L14.596,17C14.646,17.076,14.716,17.14,14.804,17.181C15.055,17.297,15.352,17.189,15.469,16.939L19.64,7.994ZM14.79,16.029L18.655,7.74C18.394,7.561,18.193,7.303,18.085,7L8.075,7L4.25,15.201C4.557,15.378,4.795,15.661,4.915,16L14.621,16C14.68,16,14.737,16.01,14.79,16.029Z" fill="currentColor" fill-rule="evenodd"/></svg>',
  threeWaves: '<svg viewBox="0 0 22 22"><path d="M10,10.635C10,11.025,9.851,11.38,9.608,11.646L12.169,15.172C12.275,15.148,12.386,15.135,12.5,15.135C12.597,15.135,12.691,15.144,12.782,15.161L16.109,11.197C16.039,11.023,16,10.834,16,10.635C16,9.806,16.672,9.135,17.5,9.135C18.328,9.135,19,9.806,19,10.635C19,11.463,18.328,12.135,17.5,12.135C17.24,12.135,16.995,12.069,16.781,11.952L13.655,15.677C13.87,15.937,14,16.271,14,16.635C14,17.463,13.328,18.135,12.5,18.135C11.672,18.135,11,17.463,11,16.635C11,16.284,11.12,15.962,11.322,15.707L8.715,12.12C8.645,12.13,8.573,12.135,8.5,12.135C8.162,12.135,7.85,12.023,7.6,11.835L4.506,15.522C4.809,15.796,5,16.193,5,16.635C5,17.463,4.328,18.135,3.5,18.135C2.672,18.135,2,17.463,2,16.635C2,15.807,2.672,15.135,3.5,15.135C3.508,15.135,3.516,15.135,3.525,15.135L7.034,10.953C7.012,10.851,7,10.744,7,10.635C7,9.806,7.672,9.135,8.5,9.135C9.328,9.135,10,9.806,10,10.635Z" fill="currentColor"/></svg>',
  fiveWaves: '<svg viewBox="0 0 22 22"><path d="M10,10.635C10,11.025,9.851,11.38,9.608,11.646L12.169,15.172C12.275,15.148,12.386,15.135,12.5,15.135C12.597,15.135,12.691,15.144,12.782,15.161L16.109,11.197C16.039,11.023,16,10.834,16,10.635C16,9.806,16.672,9.135,17.5,9.135C18.328,9.135,19,9.806,19,10.635C19,11.463,18.328,12.135,17.5,12.135C17.24,12.135,16.995,12.069,16.781,11.952L13.655,15.677C13.87,15.937,14,16.271,14,16.635C14,17.463,13.328,18.135,12.5,18.135C11.672,18.135,11,17.463,11,16.635C11,16.284,11.12,15.962,11.322,15.707L8.715,12.12C8.645,12.13,8.573,12.135,8.5,12.135C8.162,12.135,7.85,12.023,7.6,11.835L4.506,15.522C4.809,15.796,5,16.193,5,16.635C5,17.463,4.328,18.135,3.5,18.135C2.672,18.135,2,17.463,2,16.635C2,15.807,2.672,15.135,3.5,15.135C3.508,15.135,3.516,15.135,3.525,15.135L7.034,10.953C7.012,10.851,7,10.744,7,10.635C7,9.806,7.672,9.135,8.5,9.135C9.328,9.135,10,9.806,10,10.635Z" fill="currentColor"/></svg>',
  anyWaves: '<svg viewBox="0 0 22 22"><path d="M10,10.635C10,11.025,9.851,11.38,9.608,11.646L12.169,15.172C12.275,15.148,12.386,15.135,12.5,15.135C12.597,15.135,12.691,15.144,12.782,15.161L16.109,11.197C16.039,11.023,16,10.834,16,10.635C16,9.806,16.672,9.135,17.5,9.135C18.328,9.135,19,9.806,19,10.635C19,11.463,18.328,12.135,17.5,12.135C17.24,12.135,16.995,12.069,16.781,11.952L13.655,15.677C13.87,15.937,14,16.271,14,16.635C14,17.463,13.328,18.135,12.5,18.135C11.672,18.135,11,17.463,11,16.635C11,16.284,11.12,15.962,11.322,15.707L8.715,12.12C8.645,12.13,8.573,12.135,8.5,12.135C8.162,12.135,7.85,12.023,7.6,11.835L4.506,15.522C4.809,15.796,5,16.193,5,16.635C5,17.463,4.328,18.135,3.5,18.135C2.672,18.135,2,17.463,2,16.635C2,15.807,2.672,15.135,3.5,15.135C3.508,15.135,3.516,15.135,3.525,15.135L7.034,10.953C7.012,10.851,7,10.744,7,10.635C7,9.806,7.672,9.135,8.5,9.135C9.328,9.135,10,9.806,10,10.635Z" fill="currentColor"/></svg>',
  eightWaves: '<svg viewBox="0 0 22 22"><path d="M10,10.635C10,11.025,9.851,11.38,9.608,11.646L12.169,15.172C12.275,15.148,12.386,15.135,12.5,15.135C12.597,15.135,12.691,15.144,12.782,15.161L16.109,11.197C16.039,11.023,16,10.834,16,10.635C16,9.806,16.672,9.135,17.5,9.135C18.328,9.135,19,9.806,19,10.635C19,11.463,18.328,12.135,17.5,12.135C17.24,12.135,16.995,12.069,16.781,11.952L13.655,15.677C13.87,15.937,14,16.271,14,16.635C14,17.463,13.328,18.135,12.5,18.135C11.672,18.135,11,17.463,11,16.635C11,16.284,11.12,15.962,11.322,15.707L8.715,12.12C8.645,12.13,8.573,12.135,8.5,12.135C8.162,12.135,7.85,12.023,7.6,11.835L4.506,15.522C4.809,15.796,5,16.193,5,16.635C5,17.463,4.328,18.135,3.5,18.135C2.672,18.135,2,17.463,2,16.635C2,15.807,2.672,15.135,3.5,15.135C3.508,15.135,3.516,15.135,3.525,15.135L7.034,10.953C7.012,10.851,7,10.744,7,10.635C7,9.806,7.672,9.135,8.5,9.135C9.328,9.135,10,9.806,10,10.635Z" fill="currentColor"/></svg>',
  abcd: '<svg viewBox="0 0 22 22"><path d="M21,5.5C21,6.328,20.328,7,19.5,7C19.414,7,19.329,6.993,19.247,6.979L15.626,15.509C15.859,15.773,16,16.12,16,16.5C16,17.328,15.328,18,14.5,18C13.847,18,13.291,17.583,13.085,17L3.915,17C3.709,17.583,3.153,18,2.5,18C1.672,18,1,17.328,1,16.5C1,15.672,1.672,15,2.5,15C2.584,15,2.666,15.007,2.747,15.02L6.369,6.486C6.139,6.222,6,5.877,6,5.5C6,4.672,6.672,4,7.5,4C8.153,4,8.709,4.417,8.915,5L18.085,5C18.291,4.417,18.847,4,19.5,4C20.328,4,21,4.672,21,5.5Z" fill="currentColor" fill-rule="evenodd"/></svg>',
  xabcd: '<svg viewBox="0 0 22 22"><path d="M5.922,5.94C6.04,5.905,6.153,5.856,6.257,5.795L9.127,9.894C9.045,10.08,9,10.284,9,10.5C9,10.795,9.085,11.071,9.233,11.303L4.976,16.751L5.922,5.94ZM4.923,5.885C4.381,5.659,4,5.124,4,4.5C4,3.672,4.672,3,5.5,3C6.216,3,6.814,3.501,6.964,4.172L15.131,4.886C15.365,4.364,15.89,4,16.5,4C17.328,4,18,4.672,18,5.5C18,6.09,17.66,6.6,17.165,6.845L18.426,14.002C18.451,14.001,18.475,14,18.5,14C19.328,14,20,14.672,20,15.5C20,16.328,19.328,17,18.5,17C17.933,17,17.439,16.685,17.184,16.22L5.997,18.598C5.946,19.381,5.296,20,4.5,20C3.672,20,3,19.328,3,18.5C3,17.869,3.389,17.33,3.941,17.108L4.923,5.885Z" fill="currentColor" fill-rule="evenodd"/></svg>',
};

const DRAW_TOOLS: DrawToolItem[] = [
  { name: 'horizontalStraightLine', label: '水平直线', icon: ICON.horizontalStraightLine },
  { name: 'horizontalRayLine', label: '水平射线', icon: ICON.horizontalRayLine },
  { name: 'horizontalSegment', label: '水平线段', icon: ICON.horizontalSegment },
  { name: 'verticalStraightLine', label: '垂直直线', icon: ICON.verticalStraightLine },
  { name: 'verticalRayLine', label: '垂直射线', icon: ICON.verticalRayLine },
  { name: 'verticalSegment', label: '垂直线段', icon: ICON.verticalSegment },
  { name: 'straightLine', label: '直线', icon: ICON.straightLine },
  { name: 'rayLine', label: '射线', icon: ICON.rayLine },
  { name: 'segment', label: '线段', icon: ICON.segment },
  { name: 'arrow', label: '箭头', icon: ICON.arrow },
  { name: 'priceLine', label: '价格线', icon: ICON.priceLine },
  { name: 'priceChannelLine', label: '价格通道线', icon: ICON.priceChannelLine },
  { name: 'parallelStraightLine', label: '平行直线', icon: ICON.parallelStraightLine },
  { name: 'circle', label: '圆', icon: ICON.circle },
  { name: 'rect', label: '矩形', icon: ICON.rect },
  { name: 'parallelogram', label: '平行四边形', icon: ICON.parallelogram },
  { name: 'triangle', label: '三角形', icon: ICON.triangle },
  { name: 'fibonacciLine', label: '斐波那契回撤', icon: ICON.fibonacciLine },
  { name: 'fibonacciSegment', label: '斐波那契线段', icon: ICON.fibonacciSegment },
  { name: 'fibonacciCircle', label: '斐波那契圆', icon: ICON.fibonacciCircle },
  { name: 'fibonacciSpiral', label: '斐波那契螺旋', icon: ICON.fibonacciSpiral },
  { name: 'fibonacciSpeedResistanceFan', label: '斐波那契速阻扇', icon: ICON.fibonacciSpeedResistanceFan },
  { name: 'fibonacciExtension', label: '斐波那契延伸', icon: ICON.fibonacciExtension },
  { name: 'gannBox', label: '江恩箱', icon: ICON.gannBox },
  { name: 'xabcd', label: 'XABCD', icon: ICON.xabcd },
  { name: 'abcd', label: 'ABCD', icon: ICON.abcd },
  { name: 'threeWaves', label: '三浪', icon: ICON.threeWaves },
  { name: 'fiveWaves', label: '五浪', icon: ICON.fiveWaves },
  { name: 'eightWaves', label: '八浪', icon: ICON.eightWaves },
  { name: 'anyWaves', label: '任意浪', icon: ICON.anyWaves },
];

let activeDrawTool: string | null = null;

// ---- Init ----
async function initApp() {
  registerProOverlays();
  createChart();
  setupKeyboardDelete();
  renderPeriodBar();
  renderDrawSidebar();
  await loadDataSources();
  await loadPythonIndicators();
  setupSymbolSearch();
  setupIndicatorPanels();
  renderBuiltinPanel();
  await loadChartData();
}

function createChart() {
  const container = document.getElementById('chart-container');
  if (!container) return;

  chart = init(container, {
    styles: {
      grid: {
        show: true,
        horizontal: { color: 'rgba(255,255,255,0.06)' },
        vertical: { color: 'rgba(255,255,255,0.06)' },
      },
    },
    locale: 'zh-CN',
  });
  if (!chart) return;

  chart.createIndicator('MA', true, { id: 'candle_pane' });
  const volPaneId = chart.createIndicator('VOL', false, { height: SUB_PANE_DEFAULT_HEIGHT });
  if (volPaneId) {
    activeIndicators.push({ paneId: volPaneId, name: 'VOL', isOverlay: false });
  }
  activeIndicators.push({ paneId: 'candle_pane', name: 'MA', isOverlay: true });

  initDrawingSync(chart);
  setContext(currentSymbol.ticker, periodToString(currentPeriod));
}

// ---- Delete key support ----
function setupKeyboardDelete() {
  document.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
      return;
    }

    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedOverlayId) {
      chart?.removeOverlay(selectedOverlayId);
      selectedOverlayId = null;
      scheduleSaveDrawings();
      e.preventDefault();
    }
  });
}

function createOverlayWithTracking(overlayName: string) {
  if (!chart) return;
  const overlayId = chart.createOverlay({
    name: overlayName,
    onDrawEnd: () => {
      scheduleSaveDrawings();
      return true;
    },
    onPressedMoveEnd: () => {
      scheduleSaveDrawings();
      return true;
    },
    onSelected: (event: any) => {
      selectedOverlayId = event.overlay?.id ?? null;
      return true;
    },
    onDeselected: () => {
      selectedOverlayId = null;
      return true;
    },
  });
  return overlayId;
}

async function loadChartData() {
  if (!chart) return;

  const now = Date.now();
  const periodMs = periodToMs(currentPeriod);
  const from = now - periodMs * 500;

  const data = await datafeed.getHistoryKLineData(currentSymbol, currentPeriod, from, now);
  if (data && data.length > 0) {
    chart.applyNewData(data);
  }

  chart.setLoadDataCallback(async (params) => {
    const { type, data: boundaryData, callback } = params;
    const count = 500;
    try {
      if (type === LoadDataType.Forward) {
        // 向左滚动：加载更早的数据，boundaryData 为当前最左侧（最旧）的 K 线
        if (!boundaryData?.timestamp) {
          callback([], false);
          return;
        }
        const end = boundaryData.timestamp;
        const start = end - periodMs * count;
        const moreData = await datafeed.getHistoryKLineData(currentSymbol, currentPeriod, start, end);
        const hasMore = moreData.length >= count;
        callback(moreData, hasMore);
      } else if (type === LoadDataType.Backward) {
        // 向右滚动：加载更新的数据，boundaryData 为当前最右侧（最新）的 K 线
        if (!boundaryData?.timestamp) {
          callback([], false);
          return;
        }
        const start = boundaryData.timestamp + periodMs; // 从下一条开始，避免重复
        const end = start + periodMs * count;
        const moreData = await datafeed.getHistoryKLineData(currentSymbol, currentPeriod, start, end);
        const hasMore = moreData.length >= count;
        callback(moreData, hasMore);
      } else {
        callback([], false);
      }
    } catch {
      callback([], false);
    }
  });

  datafeed.subscribe(currentSymbol, currentPeriod, (data) => {
    chart!.updateData(data);
  });

  loadDrawings(currentSymbol.ticker);
}

function showLoadingTip() {
  const el = document.getElementById('loading-tip');
  if (el) el.style.display = 'flex';
}
function hideLoadingTip() {
  const el = document.getElementById('loading-tip');
  if (el) el.style.display = 'none';
}

async function switchSymbol(symbol: SymbolInfo) {
  if (!chart) return;
  datafeed.unsubscribe(currentSymbol, currentPeriod);
  await saveDrawingsNow(currentSymbol.ticker);
  clearDrawingsFromChart();
  currentSymbol = symbol;
  setContext(currentSymbol.ticker, periodToString(currentPeriod));
  clearCache();
  const input = document.getElementById('symbol-input') as HTMLInputElement;
  if (input) input.value = symbol.ticker;
  showLoadingTip();
  try {
    await loadChartData();
  } finally {
    hideLoadingTip();
  }
}

async function switchPeriod(period: Period) {
  if (!chart) return;
  datafeed.unsubscribe(currentSymbol, currentPeriod);
  currentPeriod = period;
  setContext(currentSymbol.ticker, periodToString(currentPeriod));
  clearCache();
  updatePeriodBarActive();
  showLoadingTip();
  try {
    await loadChartData();
  } finally {
    hideLoadingTip();
  }
}

// ---- Period bar ----
function renderPeriodBar() {
  const bar = document.getElementById('period-bar');
  if (!bar) return;
  for (const p of PERIODS) {
    const btn = document.createElement('button');
    btn.className = 'period-btn';
    btn.textContent = p.text;
    btn.dataset.period = `${p.multiplier}${p.timespan}`;
    if (p.multiplier === currentPeriod.multiplier && p.timespan === currentPeriod.timespan) {
      btn.classList.add('active');
    }
    btn.addEventListener('click', () => switchPeriod(p));
    bar.appendChild(btn);
  }
}

function updatePeriodBarActive() {
  document.querySelectorAll('.period-btn').forEach((el) => {
    const btn = el as HTMLElement;
    btn.classList.toggle('active', btn.dataset.period === `${currentPeriod.multiplier}${currentPeriod.timespan}`);
  });
}

// ---- Drawing sidebar (flat list, all tools visible) ----
function renderDrawSidebar() {
  const sidebar = document.getElementById('draw-sidebar');
  if (!sidebar) return;

  const pointerBtn = document.createElement('button');
  pointerBtn.className = 'draw-btn';
  pointerBtn.title = '选择';
  pointerBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M5 3l14 8-6 2-3 6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
  pointerBtn.addEventListener('click', () => {
    activeDrawTool = null;
    updateDrawBtnActive();
  });
  sidebar.appendChild(pointerBtn);

  const sep1 = document.createElement('div');
  sep1.className = 'draw-divider';
  sidebar.appendChild(sep1);

  DRAW_TOOLS.forEach((tool) => {
    const btn = document.createElement('button');
    btn.className = 'draw-btn';
    btn.dataset.tool = tool.name;
    btn.title = tool.label;
    btn.innerHTML = tool.icon;
    btn.addEventListener('click', () => {
      if (activeDrawTool === tool.name) {
        activeDrawTool = null;
      } else {
        activeDrawTool = tool.name;
        createOverlayWithTracking(tool.name);
      }
      updateDrawBtnActive();
    });
    sidebar.appendChild(btn);
  });

  const sep2 = document.createElement('div');
  sep2.className = 'draw-divider';
  sidebar.appendChild(sep2);

  const clearBtn = document.createElement('button');
  clearBtn.className = 'draw-btn';
  clearBtn.title = '清除所有绘图';
  clearBtn.innerHTML = '<svg viewBox="0 0 22 22"><path d="M16.967,8.671C16.667,8.671,16.425,8.916,16.425,9.218L16.425,16.632C16.425,17.322,16.007,17.907,15.514,17.907L13.931,17.907L13.931,9.216C13.931,8.917,13.687,8.671,13.389,8.671C13.09,8.671,12.846,8.917,12.846,9.218L12.846,17.907L10.152,17.907L10.152,9.218C10.152,8.917,9.908,8.671,9.61,8.671C9.311,8.671,9.067,8.917,9.067,9.22L9.067,17.907L7.486,17.907C6.993,17.907,6.575,17.322,6.575,16.632L6.575,9.218C6.575,8.916,6.333,8.671,6.033,8.671C5.733,8.671,5.491,8.916,5.491,9.218L5.491,16.632C5.491,17.938,6.386,19,7.486,19L15.512,19C16.613,19,17.509,17.938,17.509,16.632L17.509,9.218C17.509,8.916,17.267,8.671,16.967,8.671ZM18.458,6.212L4.542,6.212C4.244,6.212,4,6.458,4,6.758C4,7.059,4.244,7.305,4.542,7.305L18.458,7.305C18.756,7.305,19,7.059,19,6.758C19,6.458,18.756,6.212,18.458,6.212ZM8.681,5.1L14.319,5.1C14.618,5.1,14.861,4.853,14.861,4.55C14.861,4.248,14.618,4,14.319,4L8.681,4C8.383,4,8.139,4.248,8.139,4.55C8.139,4.853,8.383,5.1,8.681,5.1Z" fill="currentColor"/></svg>';
  clearBtn.addEventListener('click', () => {
    activeDrawTool = null;
    selectedOverlayId = null;
    chart?.removeOverlay();
    scheduleSaveDrawings();
    updateDrawBtnActive();
  });
  sidebar.appendChild(clearBtn);
}

function updateDrawBtnActive() {
  document.querySelectorAll('.draw-btn[data-tool]').forEach((el) => {
    (el as HTMLElement).classList.toggle('active', (el as HTMLElement).dataset.tool === activeDrawTool);
  });
}

// ---- Data sources ----
async function loadDataSources() {
  try {
    const { sources } = await listDataSources();
    const select = document.getElementById('datasource-select') as HTMLSelectElement;
    if (select && sources) {
      for (const s of sources) {
        const opt = document.createElement('option');
        opt.value = s;
        opt.textContent = s;
        select.appendChild(opt);
      }
      select.addEventListener('change', () => {
        datafeed.setSource(select.value);
        loadChartData();
      });
    }
  } catch { /* backend not available */ }
}

// ---- Indicators ----
async function loadPythonIndicators() {
  try {
    pythonIndicators = await registerPythonIndicators();
    renderIndicatorPanel();
  } catch {
    // Python indicators not available
  }
}

function renderIndicatorPanel() {
  const panel = document.getElementById('indicator-panel');
  if (!panel) return;
  panel.innerHTML = '<h3>Python 自定义指标</h3>';

  if (pythonIndicators.length === 0) {
    panel.innerHTML += '<div style="color:#666;font-size:12px;padding:4px 0">暂无可用指标，请在 indicators/ 目录添加</div>';
    return;
  }

  for (const ind of pythonIndicators) {
    panel.appendChild(createIndicatorRow(ind.short_name || ind.name, ind.name, ind.is_overlay, `(${ind.params.join(', ')})`));
  }
}

function renderBuiltinPanel() {
  const panel = document.getElementById('builtin-panel');
  if (!panel) return;
  panel.innerHTML = '<h3>内置指标</h3>';

  const addSection = (title: string, names: string[], isOverlay: boolean) => {
    const header = document.createElement('div');
    header.className = 'section-title';
    header.textContent = title;
    panel.appendChild(header);
    for (const name of names) {
      panel.appendChild(createIndicatorRow(name, name, isOverlay));
    }
  };

  addSection('主图叠加', BUILTIN_MAIN, true);
  addSection('副图指标', BUILTIN_SUB, false);
}

function createIndicatorRow(displayName: string, indicatorName: string, isOverlay: boolean, suffix?: string): HTMLElement {
  const item = document.createElement('div');
  item.className = 'indicator-item';

  const tag = document.createElement('span');
  tag.className = `ind-tag ${isOverlay ? 'overlay' : 'sub'}`;
  tag.textContent = isOverlay ? '主图' : '副图';

  const label = document.createElement('span');
  label.className = 'ind-name';
  label.textContent = suffix ? `${displayName} ${suffix}` : displayName;

  const btn = document.createElement('button');
  btn.textContent = '添加';
  btn.addEventListener('click', () => addIndicator(indicatorName, isOverlay));

  item.appendChild(tag);
  item.appendChild(label);
  item.appendChild(btn);
  return item;
}

function addIndicator(name: string, isOverlay: boolean) {
  if (!chart) return;
  if (isOverlay) {
    chart.createIndicator(name, true, { id: 'candle_pane' });
    activeIndicators.push({ paneId: 'candle_pane', name, isOverlay: true });
  } else {
    const paneId = chart.createIndicator(name, false, { height: SUB_PANE_DEFAULT_HEIGHT });
    if (paneId) {
      activeIndicators.push({ paneId, name, isOverlay: false });
    }
  }
  chart.resize();
}

function removeIndicator(index: number) {
  if (!chart) return;
  const ind = activeIndicators[index];
  if (!ind) return;
  chart.removeIndicator(ind.paneId, ind.name);
  activeIndicators.splice(index, 1);
  chart.resize();
}

function renderManagePanel() {
  const panel = document.getElementById('manage-panel');
  if (!panel) return;
  panel.innerHTML = '<h3>当前指标</h3>';

  if (activeIndicators.length === 0) {
    panel.innerHTML += '<div style="color:#666;font-size:12px;padding:4px 0">暂无指标</div>';
    return;
  }

  activeIndicators.forEach((ind, i) => {
    const item = document.createElement('div');
    item.className = 'indicator-item';

    const tag = document.createElement('span');
    tag.className = `ind-tag ${ind.isOverlay ? 'overlay' : 'sub'}`;
    tag.textContent = ind.isOverlay ? '主图' : '副图';

    const label = document.createElement('span');
    label.className = 'ind-name';
    label.textContent = ind.name;

    const btn = document.createElement('button');
    btn.className = 'remove';
    btn.textContent = '移除';
    btn.addEventListener('click', () => {
      removeIndicator(i);
      renderManagePanel();
    });

    item.appendChild(tag);
    item.appendChild(label);
    item.appendChild(btn);
    panel.appendChild(item);
  });
}

// ---- Symbol search ----
function setupSymbolSearch() {
  const input = document.getElementById('symbol-input') as HTMLInputElement;
  const results = document.getElementById('search-results')!;
  let debounceTimer: ReturnType<typeof setTimeout>;

  input.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async () => {
      const kw = input.value.trim();
      if (kw.length < 1) { results.classList.remove('visible'); return; }
      const symbols = await datafeed.searchSymbols(kw);
      results.innerHTML = '';
      if (symbols.length === 0) { results.classList.remove('visible'); return; }
      for (const s of symbols.slice(0, 20)) {
        const item = document.createElement('div');
        item.className = 'search-item';
        item.innerHTML = `<span class="sym-name">${s.ticker}</span><span class="sym-exchange">${s.exchange || ''}</span>`;
        item.addEventListener('click', () => { results.classList.remove('visible'); switchSymbol(s); });
        results.appendChild(item);
      }
      results.classList.add('visible');
    }, 300);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const ticker = input.value.trim();
      if (ticker) { results.classList.remove('visible'); switchSymbol({ ticker, name: ticker }); }
    }
  });

  document.addEventListener('click', (e) => {
    if (!(e.target as Element).closest('.symbol-search-wrap')) results.classList.remove('visible');
  });
}

// ---- Dropdown panels ----
function setupIndicatorPanels() {
  setupDropdown('py-indicator-btn', 'indicator-panel');
  setupDropdown('builtin-indicator-btn', 'builtin-panel');
  setupDropdown('manage-indicator-btn', 'manage-panel', () => renderManagePanel());
}

function setupDropdown(btnId: string, panelId: string, onOpen?: () => void) {
  const btn = document.getElementById(btnId);
  const panel = document.getElementById(panelId);
  if (!btn || !panel) return;

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const wasVisible = panel.classList.contains('visible');
    document.querySelectorAll('.dropdown-panel').forEach((p) => p.classList.remove('visible'));
    if (!wasVisible) {
      if (onOpen) onOpen();
      panel.classList.add('visible');
      const rect = btn.getBoundingClientRect();
      panel.style.top = `${rect.bottom + 4}px`;
      panel.style.right = `${Math.max(4, window.innerWidth - rect.right)}px`;
    }
  });

  document.addEventListener('click', (e) => {
    if (!panel.contains(e.target as Node) && e.target !== btn) panel.classList.remove('visible');
  });
}

// ---- Utils ----
function periodToString(period: Period): string {
  const map: Record<string, string> = { minute: 'm', hour: 'h', day: 'd', week: 'w' };
  return `${period.multiplier}${map[period.timespan] || period.timespan}`;
}

function periodToMs(period: Period): number {
  const map: Record<string, number> = { minute: 60000, hour: 3600000, day: 86400000, week: 604800000 };
  return period.multiplier * (map[period.timespan] || 86400000);
}

initApp();
