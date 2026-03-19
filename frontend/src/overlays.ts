import { registerOverlay, utils } from 'klinecharts';

interface Coordinate {
  x: number;
  y: number;
}

function rotatePoint(point: Coordinate, center: Coordinate, angle: number): Coordinate {
  const x = (point.x - center.x) * Math.cos(angle) - (point.y - center.y) * Math.sin(angle) + center.x;
  const y = (point.x - center.x) * Math.sin(angle) + (point.y - center.y) * Math.cos(angle) + center.y;
  return { x, y };
}

function extendLine(coords: Coordinate[], bounding: { width: number; height: number }) {
  if (coords.length > 1) {
    let end: Coordinate;
    if (coords[0].x === coords[1].x && coords[0].y !== coords[1].y) {
      end = coords[0].y < coords[1].y ? { x: coords[0].x, y: bounding.height } : { x: coords[0].x, y: 0 };
    } else if (coords[0].x > coords[1].x) {
      end = { x: 0, y: utils.getLinearYFromCoordinates(coords[0], coords[1], { x: 0, y: coords[0].y }) };
    } else {
      end = { x: bounding.width, y: utils.getLinearYFromCoordinates(coords[0], coords[1], { x: bounding.width, y: coords[0].y }) };
    }
    return { coordinates: [coords[0], end] };
  }
  return [];
}

function distance(p1: Coordinate, p2: Coordinate): number {
  const dx = Math.abs(p1.x - p2.x);
  const dy = Math.abs(p1.y - p2.y);
  return Math.sqrt(dx * dx + dy * dy);
}

const arrow = {
  name: 'arrow',
  totalStep: 3,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  createPointFigures: ({ coordinates }: any) => {
    if (coordinates.length > 1) {
      const dir = coordinates[1].x > coordinates[0].x ? 0 : 1;
      const si = utils.getLinearSlopeIntercept(coordinates[0], coordinates[1]);
      let angle: number;
      if (si) {
        angle = Math.atan(si[0]) + Math.PI * dir;
      } else {
        angle = coordinates[1].y > coordinates[0].y ? Math.PI / 2 : Math.PI / 2 * 3;
      }
      const p1 = rotatePoint({ x: coordinates[1].x - 8, y: coordinates[1].y + 4 }, coordinates[1], angle);
      const p2 = rotatePoint({ x: coordinates[1].x - 8, y: coordinates[1].y - 4 }, coordinates[1], angle);
      return [
        { type: 'line', attrs: { coordinates } },
        { type: 'line', ignoreEvent: true, attrs: { coordinates: [p1, coordinates[1], p2] } },
      ];
    }
    return [];
  },
};

const circle = {
  name: 'circle',
  totalStep: 3,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  styles: { circle: { color: 'rgba(22, 119, 255, 0.15)' } },
  createPointFigures: ({ coordinates }: any) => {
    if (coordinates.length > 1) {
      const r = distance(coordinates[0], coordinates[1]);
      return { type: 'circle', attrs: { ...coordinates[0], r }, styles: { style: 'stroke_fill' } };
    }
    return [];
  },
};

const rect = {
  name: 'rect',
  totalStep: 3,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  styles: { polygon: { color: 'rgba(22, 119, 255, 0.15)' } },
  createPointFigures: ({ coordinates }: any) =>
    coordinates.length > 1
      ? [{
          type: 'polygon',
          attrs: {
            coordinates: [
              coordinates[0],
              { x: coordinates[1].x, y: coordinates[0].y },
              coordinates[1],
              { x: coordinates[0].x, y: coordinates[1].y },
            ],
          },
          styles: { style: 'stroke_fill' },
        }]
      : [],
};

const parallelogram = {
  name: 'parallelogram',
  totalStep: 4,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  styles: { polygon: { color: 'rgba(22, 119, 255, 0.15)' } },
  createPointFigures: ({ coordinates }: any) => {
    if (coordinates.length === 2) {
      return [{ type: 'line', ignoreEvent: true, attrs: { coordinates } }];
    }
    if (coordinates.length === 3) {
      const p4 = { x: coordinates[0].x + (coordinates[2].x - coordinates[1].x), y: coordinates[2].y };
      return [{ type: 'polygon', attrs: { coordinates: [coordinates[0], coordinates[1], coordinates[2], p4] }, styles: { style: 'stroke_fill' } }];
    }
    return [];
  },
  performEventPressedMove: ({ points, performPointIndex, performPoint }: any) => {
    if (performPointIndex < 2) {
      points[0].price = performPoint.price;
      points[1].price = performPoint.price;
    }
  },
  performEventMoveForDrawing: ({ currentStep, points, performPoint }: any) => {
    if (currentStep === 2) points[0].price = performPoint.price;
  },
};

const triangle = {
  name: 'triangle',
  totalStep: 4,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  styles: { polygon: { color: 'rgba(22, 119, 255, 0.15)' } },
  createPointFigures: ({ coordinates }: any) => [
    { type: 'polygon', attrs: { coordinates }, styles: { style: 'stroke_fill' } },
  ],
};

const fibonacciCircle = {
  name: 'fibonacciCircle',
  totalStep: 3,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  createPointFigures: ({ coordinates }: any) => {
    if (coordinates.length > 1) {
      const r = distance(coordinates[0], coordinates[1]);
      const levels = [0.236, 0.382, 0.5, 0.618, 0.786, 1];
      const circles: any[] = [];
      const texts: any[] = [];
      levels.forEach((l) => {
        const cr = r * l;
        circles.push({ ...coordinates[0], r: cr });
        texts.push({ x: coordinates[0].x, y: coordinates[0].y + cr + 6, text: `${(l * 100).toFixed(1)}%` });
      });
      return [
        { type: 'circle', attrs: circles, styles: { style: 'stroke' } },
        { type: 'text', ignoreEvent: true, attrs: texts },
      ];
    }
    return [];
  },
};

const fibonacciSegment = {
  name: 'fibonacciSegment',
  totalStep: 3,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  createPointFigures: ({ coordinates, overlay, precision }: any) => {
    const lines: any[] = [];
    const texts: any[] = [];
    if (coordinates.length > 1) {
      const left = coordinates[1].x > coordinates[0].x ? coordinates[0].x : coordinates[1].x;
      const levels = [1, 0.786, 0.618, 0.5, 0.382, 0.236, 0];
      const dy = coordinates[0].y - coordinates[1].y;
      const pts = overlay.points;
      const dv = pts[0].value - pts[1].value;
      levels.forEach((l) => {
        const y = coordinates[1].y + dy * l;
        const price = (pts[1].value + dv * l).toFixed(precision.price);
        lines.push({ coordinates: [{ x: coordinates[0].x, y }, { x: coordinates[1].x, y }] });
        texts.push({ x: left, y, text: `${price} (${(l * 100).toFixed(1)}%)`, baseline: 'bottom' });
      });
    }
    return [
      { type: 'line', attrs: lines },
      { type: 'text', ignoreEvent: true, attrs: texts },
    ];
  },
};

const fibonacciSpiral = {
  name: 'fibonacciSpiral',
  totalStep: 3,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  createPointFigures: ({ coordinates, bounding }: any) => {
    if (coordinates.length > 1) {
      const baseR = distance(coordinates[0], coordinates[1]) / Math.sqrt(24);
      const dir = coordinates[1].x > coordinates[0].x ? 0 : 1;
      const si = utils.getLinearSlopeIntercept(coordinates[0], coordinates[1]);
      let angle: number;
      if (si) {
        angle = Math.atan(si[0]) + Math.PI * dir;
      } else {
        angle = coordinates[1].y > coordinates[0].y ? Math.PI / 2 : Math.PI / 2 * 3;
      }
      const o1 = rotatePoint({ x: coordinates[0].x - baseR, y: coordinates[0].y }, coordinates[0], angle);
      const o2 = rotatePoint({ x: coordinates[0].x - baseR, y: coordinates[0].y - baseR }, coordinates[0], angle);
      const arcs: any[] = [
        { ...o1, r: baseR, startAngle: angle, endAngle: angle + Math.PI / 2 },
        { ...o2, r: baseR * 2, startAngle: angle + Math.PI / 2, endAngle: angle + Math.PI },
      ];
      let cx = coordinates[0].x - baseR;
      let cy = coordinates[0].y - baseR;
      for (let i = 2; i < 9; i++) {
        const r = arcs[i - 2].r + arcs[i - 1].r;
        let sa = 0;
        switch (i % 4) {
          case 0: sa = angle; cx -= arcs[i - 2].r; break;
          case 1: sa = angle + Math.PI / 2; cy -= arcs[i - 2].r; break;
          case 2: sa = angle + Math.PI; cx += arcs[i - 2].r; break;
          case 3: sa = angle + Math.PI / 2 * 3; cy += arcs[i - 2].r; break;
        }
        const center = rotatePoint({ x: cx, y: cy }, coordinates[0], angle);
        arcs.push({ ...center, r, startAngle: sa, endAngle: sa + Math.PI / 2 });
      }
      return [
        { type: 'arc', attrs: arcs },
        { type: 'line', attrs: extendLine(coordinates, bounding) },
      ];
    }
    return [];
  },
};

const fibonacciSpeedResistanceFan = {
  name: 'fibonacciSpeedResistanceFan',
  totalStep: 3,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  createPointFigures: ({ coordinates, bounding }: any) => {
    const gridLines: any[] = [];
    let fanLines: any[] = [];
    const texts: any[] = [];
    if (coordinates.length > 1) {
      const textOffsetX = coordinates[1].x > coordinates[0].x ? -38 : 4;
      const textOffsetY = coordinates[1].y > coordinates[0].y ? -2 : 20;
      const dx = coordinates[1].x - coordinates[0].x;
      const dy = coordinates[1].y - coordinates[0].y;
      [1, 0.75, 0.618, 0.5, 0.382, 0.25, 0].forEach((l) => {
        const px = coordinates[1].x - dx * l;
        const py = coordinates[1].y - dy * l;
        gridLines.push({ coordinates: [{ x: px, y: coordinates[0].y }, { x: px, y: coordinates[1].y }] });
        gridLines.push({ coordinates: [{ x: coordinates[0].x, y: py }, { x: coordinates[1].x, y: py }] });
        fanLines = fanLines.concat(extendLine([coordinates[0], { x: px, y: coordinates[1].y }], bounding) as any);
        fanLines = fanLines.concat(extendLine([coordinates[0], { x: coordinates[1].x, y: py }], bounding) as any);
        texts.unshift({ x: coordinates[0].x + textOffsetX, y: py + 10, text: `${l.toFixed(3)}` });
        texts.unshift({ x: px - 18, y: coordinates[0].y + textOffsetY, text: `${l.toFixed(3)}` });
      });
    }
    return [
      { type: 'line', attrs: gridLines },
      { type: 'line', attrs: fanLines },
      { type: 'text', ignoreEvent: true, attrs: texts },
    ];
  },
};

const fibonacciExtension = {
  name: 'fibonacciExtension',
  totalStep: 4,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  createPointFigures: ({ coordinates, overlay, precision }: any) => {
    const lines: any[] = [];
    const texts: any[] = [];
    if (coordinates.length > 2) {
      const pts = overlay.points;
      const dv = pts[1].value - pts[0].value;
      const dy = coordinates[1].y - coordinates[0].y;
      const levels = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
      const left = coordinates[2].x > coordinates[1].x ? coordinates[1].x : coordinates[2].x;
      levels.forEach((l) => {
        const y = coordinates[2].y + dy * l;
        const price = (pts[2].value + dv * l).toFixed(precision.price);
        lines.push({ coordinates: [{ x: coordinates[1].x, y }, { x: coordinates[2].x, y }] });
        texts.push({ x: left, y, text: `${price} (${(l * 100).toFixed(1)}%)`, baseline: 'bottom' });
      });
    }
    return [
      { type: 'line', attrs: { coordinates }, styles: { style: 'dashed' } },
      { type: 'line', attrs: lines },
      { type: 'text', ignoreEvent: true, attrs: texts },
    ];
  },
};

const gannBox = {
  name: 'gannBox',
  totalStep: 3,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  styles: { polygon: { color: 'rgba(22, 119, 255, 0.15)' } },
  createPointFigures: ({ coordinates }: any) => {
    if (coordinates.length > 1) {
      const [e0, e1] = coordinates;
      const dy4 = (e1.y - e0.y) / 4;
      const dx = e1.x - e0.x;
      const diags = [
        { coordinates: [e0, { x: e1.x, y: e1.y - dy4 }] },
        { coordinates: [e0, { x: e1.x, y: e1.y - dy4 * 2 }] },
        { coordinates: [{ x: e0.x, y: e1.y }, { x: e1.x, y: e0.y + dy4 }] },
        { coordinates: [{ x: e0.x, y: e1.y }, { x: e1.x, y: e0.y + dy4 * 2 }] },
        { coordinates: [{ ...e0 }, { x: e0.x + dx * 0.236, y: e1.y }] },
        { coordinates: [{ ...e0 }, { x: e0.x + dx * 0.5, y: e1.y }] },
        { coordinates: [{ x: e0.x, y: e1.y }, { x: e0.x + dx * 0.236, y: e0.y }] },
        { coordinates: [{ x: e0.x, y: e1.y }, { x: e0.x + dx * 0.5, y: e0.y }] },
      ];
      const crosses = [
        { coordinates: [e0, e1] },
        { coordinates: [{ x: e0.x, y: e1.y }, { x: e1.x, y: e0.y }] },
      ];
      return [
        {
          type: 'line',
          attrs: [
            { coordinates: [e0, { x: e1.x, y: e0.y }] },
            { coordinates: [{ x: e1.x, y: e0.y }, e1] },
            { coordinates: [e1, { x: e0.x, y: e1.y }] },
            { coordinates: [{ x: e0.x, y: e1.y }, e0] },
          ],
        },
        {
          type: 'polygon',
          ignoreEvent: true,
          attrs: { coordinates: [e0, { x: e1.x, y: e0.y }, e1, { x: e0.x, y: e1.y }] },
          styles: { style: 'fill' },
        },
        { type: 'line', attrs: diags, styles: { style: 'dashed' } },
        { type: 'line', attrs: crosses },
      ];
    }
    return [];
  },
};

const threeWaves = {
  name: 'threeWaves',
  totalStep: 5,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  createPointFigures: ({ coordinates }: any) => {
    const texts = coordinates.map((c: Coordinate, i: number) => ({ ...c, text: `(${i})`, baseline: 'bottom' }));
    return [
      { type: 'line', attrs: { coordinates } },
      { type: 'text', ignoreEvent: true, attrs: texts },
    ];
  },
};

const fiveWaves = {
  name: 'fiveWaves',
  totalStep: 7,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  createPointFigures: ({ coordinates }: any) => {
    const texts = coordinates.map((c: Coordinate, i: number) => ({ ...c, text: `(${i})`, baseline: 'bottom' }));
    return [
      { type: 'line', attrs: { coordinates } },
      { type: 'text', ignoreEvent: true, attrs: texts },
    ];
  },
};

const eightWaves = {
  name: 'eightWaves',
  totalStep: 10,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  createPointFigures: ({ coordinates }: any) => {
    const texts = coordinates.map((c: Coordinate, i: number) => ({ ...c, text: `(${i})`, baseline: 'bottom' }));
    return [
      { type: 'line', attrs: { coordinates } },
      { type: 'text', ignoreEvent: true, attrs: texts },
    ];
  },
};

const anyWaves = {
  name: 'anyWaves',
  totalStep: Number.MAX_SAFE_INTEGER,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  createPointFigures: ({ coordinates }: any) => {
    const texts = coordinates.map((c: Coordinate, i: number) => ({ ...c, text: `(${i})`, baseline: 'bottom' }));
    return [
      { type: 'line', attrs: { coordinates } },
      { type: 'text', ignoreEvent: true, attrs: texts },
    ];
  },
};

const abcd = {
  name: 'abcd',
  totalStep: 5,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  createPointFigures: ({ coordinates }: any) => {
    let ac: Coordinate[] = [];
    let bd: Coordinate[] = [];
    const labels = ['A', 'B', 'C', 'D'];
    const texts = coordinates.map((c: Coordinate, i: number) => ({ ...c, baseline: 'bottom', text: `(${labels[i]})` }));
    if (coordinates.length > 2) {
      ac = [coordinates[0], coordinates[2]];
      if (coordinates.length > 3) bd = [coordinates[1], coordinates[3]];
    }
    return [
      { type: 'line', attrs: { coordinates } },
      { type: 'line', attrs: [{ coordinates: ac }, { coordinates: bd }], styles: { style: 'dashed' } },
      { type: 'text', ignoreEvent: true, attrs: texts },
    ];
  },
};

const xabcd = {
  name: 'xabcd',
  totalStep: 6,
  needDefaultPointFigure: true,
  needDefaultXAxisFigure: true,
  needDefaultYAxisFigure: true,
  styles: { polygon: { color: 'rgba(22, 119, 255, 0.15)' } },
  createPointFigures: ({ coordinates }: any) => {
    const dashed: any[] = [];
    const polygons: any[] = [];
    const labels = ['X', 'A', 'B', 'C', 'D'];
    const texts = coordinates.map((c: Coordinate, i: number) => ({ ...c, baseline: 'bottom', text: `(${labels[i]})` }));
    if (coordinates.length > 2) {
      dashed.push({ coordinates: [coordinates[0], coordinates[2]] });
      polygons.push({ coordinates: [coordinates[0], coordinates[1], coordinates[2]] });
      if (coordinates.length > 3) {
        dashed.push({ coordinates: [coordinates[1], coordinates[3]] });
        if (coordinates.length > 4) {
          dashed.push({ coordinates: [coordinates[2], coordinates[4]] });
          polygons.push({ coordinates: [coordinates[2], coordinates[3], coordinates[4]] });
        }
      }
    }
    return [
      { type: 'line', attrs: { coordinates } },
      { type: 'line', attrs: dashed, styles: { style: 'dashed' } },
      { type: 'polygon', ignoreEvent: true, attrs: polygons },
      { type: 'text', ignoreEvent: true, attrs: texts },
    ];
  },
};

const overlays = [
  arrow, circle, rect, parallelogram, triangle,
  fibonacciCircle, fibonacciSegment, fibonacciSpiral, fibonacciSpeedResistanceFan, fibonacciExtension,
  gannBox,
  threeWaves, fiveWaves, eightWaves, anyWaves,
  abcd, xabcd,
];

export function registerProOverlays() {
  overlays.forEach((o) => registerOverlay(o as any));
}
