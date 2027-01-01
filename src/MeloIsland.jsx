import { useEffect, useRef, useState } from 'react';
import { clock, GIVEN, islandLimited, islandSecondsLeft, setIslandSecondsLeft } from './islandTime.js';
import Melo from './Melo.jsx';
import MeloCloset from './MeloCloset.jsx';
import { closetFor } from './meloCloset.js';
import { playerStickers } from './stickerStore.js';
import { playStickerPick, playWrongBuzz } from './piano.js';
import { t } from './i18n.js';

// Melo's Island (like Pip's Island in MathPop): the whole screen is the
// island in the sea, and kids build on it with blocks: wood, stone and
// glass stack up into houses with a red roof, and trees, flowers, ponds and
// paths go on the ground. Blocks come from playing: 10 to start and 3 for
// every sticker won (every finished round of a game wins one). Taking a
// piece off gives its blocks back. Melo stands on the island: tap Melo to
// change Melo's clothes (Melo's Closet slides up over the island), or hold
// Melo and drag to move them. Saved per player and kept with the family
// account: { [playerId]: { tiles: { [spot]: "wood,wood,roof" }, pipAt } }.
// The drawing code is MathPop's island (Island.jsx there).
const KEY = 'pitchpop-melo-island-v1';
const START = 10;
const PER_STICKER = 3;
// How far down Melo's drawing Melo's feet are (Melo.jsx's viewBox).
const MELO_FEET = 0.93;

function readAll() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}
function writeAll(all) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* full: keep going */
  }
}
const spentOn = (tiles) => Object.values(tiles).reduce((n, v) => n + (typeof v === 'string' ? v.split(',').reduce((m, it) => m + (COST[it] || 0), 0) : 0), 0);
export function islandBlocks(playerId) {
  const me = { tiles: {}, ...(readAll()[playerId] || {}) };
  const stickers = playerStickers(playerId).length;
  const earned = START + stickers * PER_STICKER;
  return { earned, left: earned - spentOn(me.tiles), stickers, me };
}

const SIZE = 9;
const MELO_AT = 4 * SIZE + 4;
// The island grew a ring of new spots round the first 9 x 9 (so it doesn't
// get crowded): rows and columns -1 to 9. The first squares keep their
// numbers (so islands built before stay put, and older app versions still
// show them); new spots are saved as "row,col".
const LO = -1;
const HI = SIZE;
const LAND_R2 = 32.5; // a round island, in spots from the middle
export const spotKey = (r, c) => (r >= 0 && r < SIZE && c >= 0 && c < SIZE ? r * SIZE + c : `${r},${c}`);
const landOf = (r, c) => {
  const u = c - 4;
  const v = r - 4;
  const d = u * u + v * v;
  return d <= 19 ? 'g' : d <= LAND_R2 ? 's' : '~';
};
export const ITEMS = [
  { id: 'wood', name: 'Wood', cost: 1 },
  { id: 'stone', name: 'Stone', cost: 1 },
  { id: 'glass', name: 'Glass', cost: 1 },
  { id: 'roof', name: 'Roof', cost: 1 },
  { id: 'door', name: 'Door', cost: 1 },
  { id: 'window', name: 'Window', cost: 1 },
  { id: 'fence', name: 'Fence', cost: 1 },
  { id: 'path', name: 'Path', cost: 1 },
  { id: 'flowers', name: 'Flowers', cost: 1 },
  { id: 'tree', name: 'Tree', cost: 2 },
  { id: 'pond', name: 'Pond', cost: 2 },
];
const COST = Object.fromEntries(ITEMS.map((x) => [x.id, x.cost]));


// Each piece in the palette: the same drawing as on the island.
function ItemArt({ id }) {
  return (
    <svg viewBox={id === 'tree' ? '-18 -38 36 44' : id === 'roof' ? '-17 -19 34 28' : GROUND_ONLY.has(id) ? '-18 -14 36 24' : '-16 -21 32 30'} aria-hidden="true">
      <Thing x={0} y={0} it={id} j={0} />
    </svg>
  );
}

// The round island (seen a little from above): a round beach and a green
// hill in a ring of sea. Each land square is a spot to build on, and what's
// built is round and bubbly: wood, stone and glass are puffy round layers
// that stack up to MAX_UP (a red roof is a dome on top), trees are round,
// ponds and paths lie on the ground. A square's stack is saved as
// "wood,wood,roof" (one item, as before, still works).
export const MAX_UP = 6;
const GROUND_ONLY = new Set(['tree', 'flowers', 'pond', 'path', 'fence']);
export const stackOf = (v) => (typeof v === 'string' && v ? v.split(',').filter((x) => COST[x]) : []);
const VW = 430;
const CX = VW / 2;
const CY = 160;
const DX = 17; // half a spot, across
const DY = 8.5; // half a spot, down
const LAYER = 12; // how tall one layer is
const spotAt = (r, c) => {
  const u = c - (SIZE - 1) / 2;
  const v = r - (SIZE - 1) / 2;
  return { x: CX + (u - v) * DX, y: CY + (u + v) * DY };
};
// Each block's three faces: top (lit), left, right (in shade), and lines.
const PUFF = {
  wood: ['#f2bd80', '#d9944f', '#a86a34', '#8a5427'],
  stone: ['#e1e6ee', '#b9c2cf', '#8b95a6', '#6f7a8c'],
  glass: ['#e9fcff', '#b7ecf5', '#7fcfe0', '#ffffff'],
  roof: ['#ff8a7a', '#ef5b4c', '#b8392d', '#8f2a21'],
  door: ['#fff4dc', '#f6dfb2', '#dcb982', '#b48a4f'], // a cream wall with a door in it
  window: ['#fff4dc', '#f6dfb2', '#dcb982', '#b48a4f'], // the same wall, with windows
};
// One layer of a building: a soft-cornered block that looks like what it
// is (wood planks, stone bricks, a glass window), and a pointed red roof.
// No dark spots or holes: crowded islands full of those looked like bumps.
function Puff({ x, y, k, j }) {
  const [top, left, right, line] = PUFF[k];
  const yy = y - j * LAYER; // the bottom of this layer
  const T = yy - LAYER; // its top
  const W = 13; // half a block across (a little less than a spot)
  const H = 6.5; // half a block, front to back
  if (k === 'roof') {
    const ax = x;
    const ay = yy - 17;
    return (
      <g strokeLinejoin="round">
        <path d={`M${x - W - 2} ${yy}L${x} ${yy + H + 1}L${ax} ${ay}Z`} fill={left} stroke={left} strokeWidth="1.5" />
        <path d={`M${x} ${yy + H + 1}L${x + W + 2} ${yy}L${ax} ${ay}Z`} fill={right} stroke={right} strokeWidth="1.5" />
        <path d={`M${x - W + 3} ${yy - 1}L${ax - 1} ${ay + 4}`} stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity=".45" />
        <path d={`M${x} ${yy + H + 1}L${ax} ${ay}`} stroke={line} strokeWidth=".8" opacity=".5" />
      </g>
    );
  }
  const topD = `M${x} ${T - H}L${x + W} ${T}L${x} ${T + H}L${x - W} ${T}Z`;
  const leftD = `M${x - W} ${T}L${x} ${T + H}L${x} ${yy + H}L${x - W} ${yy}Z`;
  const rightD = `M${x} ${T + H}L${x + W} ${T}L${x + W} ${yy}L${x} ${yy + H}Z`;
  const glass = k === 'glass';
  return (
    <g strokeLinejoin="round" opacity={glass ? 0.92 : 1}>
      <path d={leftD} fill={left} stroke={left} strokeWidth="1.2" />
      <path d={rightD} fill={right} stroke={right} strokeWidth="1.2" />
      <path d={topD} fill={top} stroke={top} strokeWidth="1.2" />
      {k === 'wood' && (
        <g stroke={line} strokeWidth=".7" opacity=".55">
          <path d={`M${x - W} ${T + 4}L${x} ${T + H + 4}L${x + W} ${T + 4}M${x - W} ${T + 8}L${x} ${T + H + 8}L${x + W} ${T + 8}`} fill="none" />
        </g>
      )}
      {k === 'stone' && (
        <g stroke={line} strokeWidth=".7" opacity=".55" fill="none">
          <path d={`M${x - W} ${T + 6}L${x} ${T + H + 6}L${x + W} ${T + 6}M${x - 7} ${T + 3.5}v6M${x + 6} ${T + 9.5}v5M${x - 4} ${T + 12}v-5`} />
        </g>
      )}
      {glass && (
        <g stroke="#fff" fill="none" strokeLinecap="round">
          <path d={`M${x - W + 3} ${T + 7}l4 -3`} strokeWidth="1.6" />
          <path d={`M${x + 4} ${T + H + 6}l4 -3`} strokeWidth="1.3" opacity=".8" />
          <path d={`M${x} ${T + H}V${yy + H}`} strokeWidth=".8" opacity=".9" />
        </g>
      )}
      {k === 'door' &&
        (() => {
          // An arched red door with a gold knob, on the front-left side.
          const at = (f, up = 0) => [x - W + f * W, yy + f * H - up];
          const hd = LAYER * 0.88;
          const [ax, ay] = at(0.24);
          const [bx, by] = at(0.76);
          const [tx, ty] = at(0.51, hd + 2.6);
          const [kx, ky] = at(0.66, hd * 0.42);
          return (
            <g>
              <path d={`M${ax} ${ay}L${ax} ${ay - hd}Q${tx} ${ty} ${bx} ${by - hd}L${bx} ${by}Z`} fill="#c2452d" stroke="#8a2a18" strokeWidth=".8" />
              <path d={`M${(ax + bx) / 2} ${(ay + by) / 2}V${(ay + by) / 2 - hd - 1}`} stroke="#8a2a18" strokeWidth=".5" opacity=".6" />
              <circle cx={kx} cy={ky} r="1" fill="#ffd43b" />
            </g>
          );
        })()}
      {k === 'window' &&
        (() => {
          // A blue window with white panes on each side of the block.
          const pane = (sx, sy) => {
            // sx: -1 front-left side, 1 front-right side
            const at = (f, up) => (sx < 0 ? [x - W + f * W, yy + f * H - up] : [x + f * W, yy + H - f * H - up]);
            const lo = LAYER * 0.22;
            const hi = LAYER * 0.78;
            const q = [at(0.28, lo), at(0.72, lo), at(0.72, hi), at(0.28, hi)];
            const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
            const [m1, m2, m3, m4] = [mid(q[0], q[1]), mid(q[1], q[2]), mid(q[2], q[3]), mid(q[3], q[0])];
            return (
              <g key={sx}>
                <path d={`M${q.map((pt) => pt.join(' ')).join('L')}Z`} fill={sy} stroke="#fff" strokeWidth="1.1" strokeLinejoin="round" />
                <path d={`M${m1[0]} ${m1[1]}L${m3[0]} ${m3[1]}M${m2[0]} ${m2[1]}L${m4[0]} ${m4[1]}`} stroke="#fff" strokeWidth=".8" />
              </g>
            );
          };
          return (
            <g>
              {pane(-1, '#7fd3f0')}
              {pane(1, '#58b6db')}
            </g>
          );
        })()}
      {/* A soft light edge where the top meets the front. */}
      <path d={`M${x - W} ${T}L${x} ${T + H}L${x + W} ${T}`} fill="none" stroke="#fff" strokeWidth=".9" opacity=".5" />
    </g>
  );
}
// A soft shadow on the ground, cast to the right (the sun is up on the left).
const Shade = ({ x, y, w = 14 }) => <ellipse cx={x + 4} cy={y + 2.5} rx={w} ry={w * 0.42} fill="#1d5a2a" opacity=".22" />;
// A white picket fence. Fences side by side join up: `links` lists the
// neighbouring spots (as [row step, column step]) that have a fence too.
function Picket({ x, y, links }) {
  const ends = (links && links.length ? links : [[0, -1], [0, 1]]).map(([dr, dc]) => [x + ((dc - dr) * DX) / 2, y + ((dc + dr) * DY) / 2]);
  const post = (px, py, k) => <path key={k} d={`M${px - 1.6} ${py}V${py - 9}l1.6 -2.2l1.6 2.2V${py}Z`} fill="#fffdf7" stroke="#b9ab8f" strokeWidth=".6" strokeLinejoin="round" />;
  return (
    <g>
      {ends.map(([ex, ey], k) => (
        <g key={k} strokeLinecap="round">
          {[-3.2, -7].map((dy) => (
            <g key={dy}>
              <line x1={x} y1={y + dy} x2={ex} y2={ey + dy} stroke="#b9ab8f" strokeWidth="2.4" />
              <line x1={x} y1={y + dy} x2={ex} y2={ey + dy} stroke="#fffdf7" strokeWidth="1.4" />
            </g>
          ))}
        </g>
      ))}
      {ends.map(([ex, ey], k) => post((x + ex) / 2, (y + ey) / 2 + 0.5, `m${k}`))}
      {post(x, y + 0.5, 'c')}
    </g>
  );
}
function Thing({ x, y, it, j, links }) {
  if (it === 'fence') return <Picket x={x} y={y} links={links} />;
  if (it === 'tree')
    return (
      <g>
        <Shade x={x + 3} y={y} w={11} />
        <rect x={x - 2.5} y={y - 20} width="5" height="21" rx="2.5" fill="#8a5a32" />
        <rect x={x} y={y - 20} width="2.5" height="21" rx="1.2" fill="#6e4524" />
        <circle cx={x + 7} cy={y - 18} r="7.5" fill="#2f8f48" />
        <circle cx={x} cy={y - 26} r="11.5" fill="#3fae5c" />
        <circle cx={x + 4} cy={y - 23} r="8" fill="#349c51" />
        <circle cx={x - 7} cy={y - 18} r="7.5" fill="#4cc06a" />
        <ellipse cx={x - 4} cy={y - 32} rx="4.5" ry="2.8" fill="#fff" opacity=".4" />
      </g>
    );
  if (it === 'flowers')
    return (
      <g>
        {[
          [-7, 0, '#f472b6'],
          [6, 1, '#facc15'],
          [0, 4, '#a78bfa'],
        ].map(([dx, dy, col]) => (
          <g key={dx}>
            <path d={`M${x + dx} ${y + dy}v-6`} stroke="#3f8f2f" strokeWidth="1.4" />
            <circle cx={x + dx} cy={y + dy - 7} r="3" fill={col} />
            <circle cx={x + dx} cy={y + dy - 7} r="1.1" fill="#fff7cc" />
          </g>
        ))}
      </g>
    );
  if (it === 'pond')
    return (
      <g>
        <ellipse cx={x} cy={y + 1} rx="16" ry="8" fill="#5c8f3a" />
        <ellipse cx={x} cy={y} rx="15" ry="7" fill="#2f86c4" />
        <ellipse cx={x + 1} cy={y + 1} rx="12" ry="5" fill="#4fb3ea" />
        <ellipse cx={x - 4} cy={y - 2} rx="5" ry="1.6" fill="#fff" opacity=".55" className="isl-wave" />
      </g>
    );
  if (it === 'path')
    return (
      <g fill="#efe4cc" stroke="#d3c4a3" strokeWidth="0.8">
        <ellipse cx={x - 6} cy={y} rx="5" ry="2.6" />
        <ellipse cx={x + 5} cy={y - 2} rx="4.5" ry="2.4" />
        <ellipse cx={x + 1} cy={y + 3} rx="4" ry="2.2" />
      </g>
    );
  return (
    <>
      {j === 0 && <Shade x={x} y={y} w={15} />}
      <Puff x={x} y={y} k={it} j={j} />
    </>
  );
}
// A wavy oval (a natural shoreline): points round an oval nudged in and
// out, joined with smooth curves. The same seed draws the same shape.
function shore(cx, cy, rx, ry, wob, seed) {
  const n = 14;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + wob * (Math.sin(a * 2 + seed) * 0.7 + 0.5 * Math.sin(a * 3 + seed * 1.7) + 0.3 * Math.sin(a * 5 + seed * 2.3));
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
  });
  const p = (i) => pts[(i + n) % n];
  let d = `M${p(0)[0].toFixed(1)} ${p(0)[1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return `${d}Z`;
}
// Pinch to zoom the island (1x to 3x) and drag it about when zoomed, on the
// build screen. A drag isn't a tap, so nothing is built by moving around.
function useZoom(on) {
  const box = useRef(null);
  const pan = useRef(null);
  const svg = useRef(null);
  const z = useRef({ s: 1, x: 0, y: 0 });
  const [zoomed, setZoomed] = useState(false);
  const g = useRef({ pts: new Map(), start: null, moved: false, raf: 0 });
  const MAX = 4;
  // The transform goes straight on the drawing (no redraw while fingers
  // move), once a frame, so pinching and dragging stay smooth.
  const paint = () => {
    if (g.current.raf) return;
    g.current.raf = requestAnimationFrame(() => {
      g.current.raf = 0;
      const { s, x, y } = z.current;
      if (svg.current) svg.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${s})`;
    });
  };
  const clamp = (n) => {
    const el = pan.current;
    if (!el) return n;
    const w = el.clientWidth;
    const h = el.clientHeight;
    const s = Math.min(MAX, Math.max(1, n.s));
    return { s, x: Math.min(0, Math.max(w * (1 - s), n.x)), y: Math.min(0, Math.max(h * (1 - s), n.y)) };
  };
  const set = (n) => {
    z.current = clamp(n);
    paint();
  };
  const local = (e) => {
    const r = pan.current.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const begin = () => {
    const p = [...g.current.pts.values()];
    if (!p.length) return;
    const mid = p.length > 1 ? [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2] : p[0];
    const dist = p.length > 1 ? Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) : 0;
    g.current.start = { mid, dist, z: { ...z.current } };
  };
  const end = (e) => {
    g.current.pts.delete(e.pointerId);
    if (g.current.pts.size) begin();
    else setZoomed(z.current.s > 1.02);
  };
  if (!on) return { box, pan, svg, handlers: {}, zoomed: false, reset: () => {} };
  const handlers = {
    onPointerDown: (e) => {
      if (!pan.current) return;
      g.current.pts.set(e.pointerId, local(e));
      if (g.current.pts.size === 1) g.current.moved = false;
      begin();
    },
    onPointerMove: (e) => {
      if (!g.current.pts.has(e.pointerId)) return;
      g.current.pts.set(e.pointerId, local(e));
      const st = g.current.start;
      const p = [...g.current.pts.values()];
      if (p.length > 1 && st.dist) {
        const mid = [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2];
        const s = Math.min(MAX, Math.max(1, (st.z.s * Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1])) / st.dist));
        // Keep the spot under the fingers where it was.
        const ix = (st.mid[0] - st.z.x) / st.z.s;
        const iy = (st.mid[1] - st.z.y) / st.z.s;
        set({ s, x: mid[0] - ix * s, y: mid[1] - iy * s });
        g.current.moved = true;
      } else if (p.length === 1 && st.z.s > 1) {
        const dx = p[0][0] - st.mid[0];
        const dy = p[0][1] - st.mid[1];
        if (Math.abs(dx) + Math.abs(dy) > 6) g.current.moved = true;
        if (g.current.moved) set({ s: st.z.s, x: st.z.x + dx, y: st.z.y + dy });
      }
    },
    onPointerUp: end,
    onPointerCancel: end,
    onClickCapture: (e) => {
      if (g.current.moved) {
        e.stopPropagation();
        e.preventDefault();
        g.current.moved = false;
      }
    },
  };
  return {
    box,
    pan,
    svg,
    handlers,
    zoomed,
    reset: () => {
      z.current = { s: 1, x: 0, y: 0 };
      if (svg.current) {
        svg.current.style.transition = 'transform .25s ease';
        paint();
        setTimeout(() => svg.current && (svg.current.style.transition = ''), 300);
      }
      setZoomed(false);
    },
  };
}

// The island itself, set in the sea: shallow turquoise water round it, a
// beach with wet sand and foam, a green hill sloping down to the sand,
// palms and rocks on the beach, and a little dock with a boat. When
// building, soft dots show where things go.
function IslandGround({ build, order }) {
  const g = (dx, dy, rx, ry, w, seed) => shore(CX + dx, CY + dy, rx, ry, w, seed);
  return (
    <g>
      <defs>
        <radialGradient id="isl-shallow" cx="50%" cy="45%" r="50%">
          <stop offset="45%" stopColor="#6fdbe0" stopOpacity=".9" />
          <stop offset="75%" stopColor="#56c3e6" stopOpacity=".5" />
          <stop offset="100%" stopColor="#56c3e6" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="isl-grass" cx="38%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#9be36b" />
          <stop offset="60%" stopColor="#7ccd52" />
          <stop offset="100%" stopColor="#5fb23e" />
        </radialGradient>
      </defs>
      {/* The sea floor shows through shallow water round the island,
          fading into the deep blue. */}
      <ellipse cx={CX} cy={CY + 18} rx="250" ry="122" fill="url(#isl-shallow)" />
      <path d={g(0, 10, 214, 104, 0.05, 1)} fill="#9fe7dc" opacity=".55" />
      {[0, 1, 2].map((k) => (
        <path key={k} d={g(0, 12, 204 + k * 14, 99 + k * 7, 0.03, 2 + k)} fill="none" stroke="#fff" strokeWidth={1.8 - k * 0.4} opacity={0.45 - k * 0.12} className="isl-ripple" style={{ animationDelay: `${k * -1.1}s` }} />
      ))}
      {/* Beach: wet sand where the waves reach, dry sand above, foam on the edge. */}
      <path d={g(0, 7, 194, 94, 0.045, 1)} fill="#e2bf78" />
      <path d={g(0, 3, 186, 89, 0.045, 1)} fill="#f7e0a0" />
      <path d={g(0, 7, 194, 94, 0.045, 1)} fill="none" stroke="#fff" strokeWidth="2.6" opacity=".85" className="isl-foam" />
      <path d={g(0, 9, 200, 97, 0.045, 1)} fill="none" stroke="#fff" strokeWidth="1.2" opacity=".5" className="isl-foam" style={{ animationDelay: '-1.6s' }} />
      {/* The green hill: a soft grassy slope down to the sand. */}
      <path d={g(0, 7, 160, 77, 0.06, 7)} fill="#e9d08e" opacity=".9" />
      <path d={g(0, 5, 157, 75, 0.06, 7)} fill="#5aa63a" />
      <path d={g(0, 1, 154, 73, 0.06, 7)} fill="url(#isl-grass)" />
      <path d={g(-44, -18, 66, 24, 0.08, 4)} fill="#a6ea78" opacity=".55" />
      {/* Little tufts of grass. */}
      {[[-90, 20], [70, -30], [110, 30], [-40, -50], [20, 52], [-120, -10]].map(([dx, dy]) => (
        <path key={`${dx}${dy}`} d={`M${CX + dx} ${CY + dy}l-2 -5M${CX + dx} ${CY + dy}l0 -6M${CX + dx} ${CY + dy}l2 -5`} stroke="#4e9e34" strokeWidth="1.3" strokeLinecap="round" />
      ))}
      {build &&
        order.map(([r, c]) => {
          const { x, y } = spotAt(r, c);
          return <ellipse key={`${r},${c}`} cx={x} cy={y} rx="3" ry="1.5" fill="#fff" opacity={landOf(r, c) === 'g' ? 0.4 : 0.55} />;
        })}
      {/* Rocks and palms on the beach, a dock and a boat. */}
      <Rock x={CX - 176} y={CY + 30} s={1} />
      <Rock x={CX + 168} y={CY - 8} s={0.8} />
      <Rock x={CX + 60} y={CY + 108} s={0.7} />
      <Palm x={CX - 168} y={CY - 6} flip={false} />
      <Palm x={CX + 178} y={CY + 26} flip />
      <g className="isl-dock">
        <path d={`M${CX + 112} ${CY + 82}l40 20l10 -5l-40 -20z`} fill="#b07a45" stroke="#7d5230" strokeWidth="1" />
        {[0, 1, 2, 3].map((k) => (
          <path key={k} d={`M${CX + 118 + k * 10} ${CY + 82 + k * 5}l10 -5`} stroke="#7d5230" strokeWidth=".8" />
        ))}
        <rect x={CX + 150} y={CY + 99} width="2.4" height="8" fill="#6e4524" />
      </g>
      <g className="isl-boat">
        <path d={`M${CX + 168} ${CY + 112}q14 9 30 0l-4 6q-11 5 -22 0z`} fill="#fff" stroke="#c9d6e6" strokeWidth=".8" />
        <path d={`M${CX + 183} ${CY + 111}v-20l11 18z`} fill="#ffd23f" />
        <path d={`M${CX + 183} ${CY + 111}v-20`} stroke="#8a5a32" strokeWidth="1.2" />
      </g>
    </g>
  );
}
function Palm({ x, y, flip }) {
  const f = flip ? -1 : 1;
  return (
    <g>
      <ellipse cx={x + 6} cy={y + 2} rx="12" ry="4" fill="#9c7a3c" opacity=".3" />
      <path d={`M${x} ${y}q${3 * f} -16 ${-4 * f} -32`} stroke="#9a6b3c" strokeWidth="4.5" strokeLinecap="round" fill="none" />
      <path d={`M${x} ${y}q${3 * f} -16 ${-4 * f} -32`} stroke="#c08a52" strokeWidth="1.6" strokeDasharray="2 3" fill="none" />
      {[-60, -20, 25, 65, 160].map((a) => (
        <path key={a} d={`M${x - 4 * f} ${y - 32}q${Math.cos((a * Math.PI) / 180) * 10} ${-8 + Math.sin((a * Math.PI) / 180) * 6} ${Math.cos((a * Math.PI) / 180) * 18} ${Math.sin((a * Math.PI) / 180) * 9 + 4}`} stroke={a > 90 ? '#2f8f48' : '#3fae5c'} strokeWidth="4" strokeLinecap="round" fill="none" />
      ))}
      <circle cx={x - 4 * f} cy={y - 30} r="2.4" fill="#7a4f25" />
    </g>
  );
}
function Rock({ x, y, s }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="3" cy="3" rx="13" ry="4" fill="#000" opacity=".12" />
      <path d="M-11 2q-2 -9 6 -12q8 -4 13 2q5 5 2 10q-10 4 -21 0z" fill="#9aa3b2" />
      <path d="M-5 -10q8 -4 13 2q-6 -1 -10 4q-3 -4 -3 -6z" fill="#c3cad6" />
    </g>
  );
}

// A spot's key back to its row and column ("r,c", or a number on the first 9 x 9).
const keyToSpot = (k) => {
  if (typeof k === 'string' && k.includes(',')) return k.split(',').map(Number);
  const n = Number(k);
  return Number.isFinite(n) ? [Math.floor(n / SIZE), n % SIZE] : [4, 4];
};
// The spot under a point of the drawing.
const spotUnder = (x, y) => {
  const a = (x - CX) / DX; // u - v
  const b = (y - CY) / DY; // u + v
  return [Math.round((b - a) / 2 + 4), Math.round((a + b) / 2 + 4)];
};

export function IslandMap({ tiles = {}, wear, onTile, onPip, onPipMove, pipAt = MELO_AT, bare = false, pipSize = 54 }) {
  const zoom = useZoom(Boolean(onTile) && !bare);
  const order = [];
  for (let sum = LO * 2; sum <= HI * 2; sum++)
    for (let r = LO; r <= HI; r++) {
      const c = sum - r;
      if (c >= LO && c <= HI && landOf(r, c) !== '~') order.push([r, c]);
    }
  // Where Melo stands (they can be moved: hold Melo, then drag).
  const [pr, pc] = keyToSpot(pipAt);
  const pipKey = landOf(pr, pc) !== '~' ? spotKey(pr, pc) : MELO_AT;
  const home = spotAt(4, 4);
  const pip = spotAt(...keyToSpot(pipKey));
  // Melo's drawing is pipSize wide and 1.3 times as tall; Melo's feet are
  // MELO_FEET of the way down it.
  const pipTall = pipSize * 1.3 * MELO_FEET;
  const top = Math.min(CY - 130, home.y - pipTall - 4);
  // Moving Melo: hold Melo for a moment, then drag to an empty spot.
  const [drag, setDrag] = useState(null); // { x, y, r, c, ok }
  const press = useRef({ timer: 0, skipClick: false });
  const toSvg = (cx, cy) => {
    const el = zoom.svg.current;
    const m = el?.getScreenCTM();
    if (!m) return null;
    const pt = new DOMPoint(cx, cy).matrixTransform(m.inverse());
    return { x: pt.x, y: pt.y };
  };
  const canStand = (r, c) => landOf(r, c) !== '~' && !stackOf(tiles[spotKey(r, c)]).length;
  const pipDown = (e) => {
    if (!onPipMove) return;
    e.stopPropagation(); // not a pan or pinch
    const start = [e.clientX, e.clientY];
    let live = null;
    const move = (ev) => {
      if (!live) {
        if (Math.hypot(ev.clientX - start[0], ev.clientY - start[1]) > 10) stop();
        return;
      }
      ev.preventDefault();
      const q = toSvg(ev.clientX, ev.clientY);
      if (!q) return;
      const y = q.y + 18; // Melo stands a little below the finger, so it shows
      // The nearest spot Melo can stand on (empty land), if one is close.
      let best = null;
      for (const [r, c] of order) {
        if (!(canStand(r, c) || spotKey(r, c) === pipKey)) continue;
        const t = spotAt(r, c);
        const d = Math.hypot((t.x - q.x) / DX, (t.y - y) / DY);
        if (d < 1.6 && (!best || d < best.d)) best = { r, c, d };
      }
      const [r, c] = best ? [best.r, best.c] : spotUnder(q.x, y);
      live = { x: q.x, y, r, c, ok: Boolean(best) };
      setDrag(live);
    };
    const up = () => {
      if (live) {
        press.current.skipClick = true;
        if (live.ok && spotKey(live.r, live.c) !== pipKey) {
          playStickerPick();
          onPipMove(spotKey(live.r, live.c));
        } else if (!live.ok) playWrongBuzz();
      }
      stop();
    };
    function stop() {
      clearTimeout(press.current.timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      live = null;
      setDrag(null);
    }
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    press.current.timer = setTimeout(() => {
      live = { x: pip.x, y: pip.y, r: pr, c: pc, ok: true };
      setDrag(live);
      playStickerPick();
      navigator.vibrate?.(15);
    }, 380);
  };
  const pipClick = () => {
    if (press.current.skipClick) {
      press.current.skipClick = false;
      return;
    }
    onPip?.();
  };
  const at = drag || pip;
  const bottom = CY + 128;
  return (
    <div ref={zoom.box} className={`isl-map isl-round${onTile ? '' : ' isl-map-view'}${bare ? ' isl-bare' : ''}${zoom.zoomed ? ' isl-zoomed' : ''}`} {...zoom.handlers}>
      {zoom.zoomed && (
        <button type="button" className="isl-zoom-reset" onClick={(e) => { e.stopPropagation(); zoom.reset(); }}>
          {t('Zoom out')}
        </button>
      )}
      <div className="isl-pan" ref={zoom.pan}>
      <svg ref={zoom.svg} style={onTile && !bare ? { transformOrigin: '0 0' } : undefined} viewBox={`0 ${top} ${VW} ${bottom - top}`} role="group" aria-label="Melo's island">
        <IslandGround build={Boolean(onTile) && !bare} order={order} />
        {order.map(([r, c]) => {
          const i = spotKey(r, c);
          const { x, y } = spotAt(r, c);
          const stack = stackOf(tiles[i]);
          const land = landOf(r, c) === 'g' ? 'Grass' : 'Sand';
          const name = stack.length ? stack.map((it) => ITEMS.find((t) => t.id === it)?.name).join(', ') : land;
          const links = stack[0] === 'fence' ? [[-1, 0], [1, 0], [0, -1], [0, 1]].filter(([dr, dc]) => stackOf(tiles[spotKey(r + dr, c + dc)])[0] === 'fence') : null;
          const things = stack.map((it, j) => <Thing key={j} x={x} y={y} it={it} j={j} links={links} />);
          if (i === pipKey && !drag)
            return (
          <g key={i} className="isl-col isl-pip3" onClick={pipClick} onPointerDown={pipDown} role={onPip ? 'button' : undefined} aria-label="Melo">
            <ellipse cx={at.x} cy={at.y + 2} rx={pipSize * 0.3} ry={pipSize * 0.07} fill="rgba(0,0,0,0.16)" />
            {/* Melo's own drawing, placed straight in the picture (iPhones
                draw a foreignObject too big and in the wrong place). */}
            <g transform={`translate(${at.x - pipSize / 2} ${at.y - pipTall})`}>
              <Melo size={pipSize} mood="wave" wear={{ ...(wear || {}), place: undefined }} />
            </g>
          </g>
            );
          if (!onTile)
            return (
              <g key={i} aria-label={name}>
                {things}
              </g>
            );
          return (
            <g
              key={i}
              className="isl-col"
              role="button"
              tabIndex={0}
              aria-label={name}
              onClick={() => onTile(i)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onTile(i)}
            >
              <path d={`M${x} ${y - DY}l${DX} ${DY}l${-DX} ${DY}l${-DX} ${-DY}z`} fill="transparent" />
              {things}
              {/* Tall things can be tapped on their body too (not the ground ones). */}
              {stack.length > 0 && !GROUND_ONLY.has(stack[0]) && <rect x={x - 12} y={y - stack.length * LAYER - 4} width="24" height={stack.length * LAYER + 4} fill="transparent" />}
              {stack[0] === 'tree' && <rect x={x - 12} y={y - 36} width="24" height="36" fill="transparent" />}
            </g>
          );
        })}
        {/* Melo's body is low in their drawing, so the spots in front of
            Melo would catch a tap on Melo: an invisible target on top. */}
        {!drag && (onPip || onPipMove) && (
          <rect
            className="isl-pip3 isl-pip-hit"
            x={at.x - pipSize * 0.42}
            y={at.y - pipTall * 0.62}
            width={pipSize * 0.84}
            height={pipTall * 0.66}
            fill="transparent"
            onClick={pipClick}
            onPointerDown={pipDown}
          />
        )}
        {drag && (
          <g className="isl-pip-drag" pointerEvents="none">
            {(() => {
              const t = spotAt(drag.r, drag.c);
              return <path d={`M${t.x} ${t.y - DY}l${DX} ${DY}l${-DX} ${DY}l${-DX} ${-DY}z`} fill={drag.ok ? 'rgba(80,220,120,.45)' : 'rgba(255,90,90,.45)'} stroke="#fff" strokeWidth="1.2" />;
            })()}
            <ellipse cx={drag.x} cy={drag.y + 8} rx={pipSize * 0.3} ry={pipSize * 0.07} fill="rgba(0,0,0,0.2)" />
            <g transform={`translate(${drag.x - pipSize / 2} ${drag.y - pipTall - 6})`}>
              <Melo size={pipSize} mood="cheer" wear={{ ...(wear || {}), place: undefined }} />
            </g>
          </g>
        )}
      </svg>
      </div>
    </div>
  );
}


// The island on the home card, where Melo lives: tap Melo to dress them,
// tap the island to build.
export function HomeIsland({ playerId, wear, onOpen, onMelo }) {
  const me = readAll()[playerId] || {};
  // With island time on, a small clock shows the minutes saved up.
  const [, redraw] = useState(0);
  useEffect(() => {
    const again = () => redraw((n) => n + 1);
    window.addEventListener('pitchpop-island-time', again);
    return () => window.removeEventListener('pitchpop-island-time', again);
  }, []);
  const limited = islandLimited(playerId);
  const left = limited ? islandSecondsLeft(playerId) : 0;
  return (
    <div
      className="home-island"
      role="button"
      tabIndex={0}
      aria-label={t("Melo's Island: tap to build")}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target.closest('.isl-pip3')) onMelo?.();
        else onOpen?.();
      }}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onOpen?.()}
    >
      <IslandMap tiles={me.tiles || {}} wear={wear} pipAt={me.pipAt ?? MELO_AT} bare pipSize={92} />
      {limited && (
        <span className={`home-island-time${left > 0 ? '' : ' home-island-rest'}`}>
          {left > 0 ? t('{time} island time', { time: clock(left) }) : t('Finish a round for island time')}
        </span>
      )}
    </div>
  );
}

const NAMES = { wood: 'Wood', stone: 'Stone', glass: 'Glass', roof: 'Roof', door: 'Door', window: 'Window', fence: 'Fence', path: 'Path', flowers: 'Flowers', tree: 'Tree', pond: 'Pond' };

export default function MeloIsland({ playerId, playerColors, colors, engine, dressFirst = false, onBack }) {
  const [, redraw] = useState(0);
  const [pick, setPick] = useState('wood');
  const [note, setNote] = useState(null); // a short message over the island
  const [dressing, setDressing] = useState(dressFirst);
  const [more, setMore] = useState(false);
  // Island time (islandTime.js): with a limit on, the minutes count down
  // while the island is open and on screen; at 0 the island rests until
  // the next finished activity.
  const limited = islandLimited(playerId);
  const [left, setLeft] = useState(() => islandSecondsLeft(playerId));
  const leftRef = useRef(left);
  useEffect(() => {
    if (!limited) return undefined;
    let ticks = 0;
    const id = setInterval(() => {
      if (document.hidden || leftRef.current <= 0) return;
      leftRef.current -= 1;
      setLeft(leftRef.current);
      ticks += 1;
      if (ticks % 10 === 0 || leftRef.current === 0) setIslandSecondsLeft(playerId, leftRef.current);
    }, 1000);
    return () => {
      clearInterval(id);
      setIslandSecondsLeft(playerId, leftRef.current);
    };
  }, [limited, playerId]);
  const timeUp = limited && left <= 0;
  const b = islandBlocks(playerId);
  const tiles = b.me.tiles;
  const wear = closetFor(playerId).wear;

  function say(text) {
    setNote({ text, n: (note?.n || 0) + 1 });
    clearTimeout(say.timer);
    say.timer = setTimeout(() => setNote(null), 2600);
  }

  function place(i) {
    const all = readAll();
    const me = { ...b.me, tiles: { ...tiles } };
    const stack = stackOf(me.tiles[i]);
    const top = stack[stack.length - 1];
    if (pick === 'erase') {
      if (!stack.length) return;
      stack.pop();
      playStickerPick();
    } else {
      if (top && GROUND_ONLY.has(top)) {
        playWrongBuzz();
        say(t('Take it off first to build there.'));
        return;
      }
      if (pick === 'door' && stack.length) {
        playWrongBuzz();
        say(t('A door goes at the bottom, on the ground. Then build on top of it!'));
        return;
      }
      if (GROUND_ONLY.has(pick) && stack.length) {
        playWrongBuzz();
        say(t('{thing} goes on the ground.', { thing: t(NAMES[pick]) }));
        return;
      }
      if (stack.length >= MAX_UP) {
        playWrongBuzz();
        say(t("That's as high as it goes!"));
        return;
      }
      if (COST[pick] > b.left) {
        playWrongBuzz();
        say(t('You need more blocks! Finish a round of any game to win a sticker: 3 more blocks.'));
        return;
      }
      stack.push(pick);
      playStickerPick();
    }
    if (stack.length) me.tiles[i] = stack.join(',');
    else delete me.tiles[i];
    me.tilesAt = Date.now();
    all[playerId] = me;
    writeAll(all);
    redraw((n) => n + 1);
  }

  return (
    <div className={`isl isl-full${dressing ? ' isl-dressing' : ''}`}>
      <div className="isl-top">
        {onBack && (
          <button type="button" className="isl-glass isl-back" aria-label={t('Back')} onClick={onBack}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
        <button type="button" className="isl-glass isl-count" onClick={() => setMore(true)}>
          <i className="isl-block isl-wood" aria-hidden="true" /> {Math.max(0, b.left)}
          <span className="isl-count-word">{t(b.left === 1 ? 'block' : 'blocks')}</span>
        </button>
        {limited && (
          <span className={`isl-glass isl-time${left <= 60 ? ' isl-time-low' : ''}`} role="timer" aria-label={t('Island time left')}>
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" strokeWidth="2.4" />
              <path d="M12 9v4l2.5 2M9.5 2.5h5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
            {clock(Math.max(0, left))}
          </span>
        )}
        <span className="isl-top-gap" />
        <button type="button" className="isl-glass isl-dress-btn" onClick={() => { playStickerPick(); setDressing(true); }}>
          <Melo size={22} wear={wear} />
          {t('Dress Melo')}
        </button>
      </div>
      {note && (
        <div key={note.n} className="isl-note isl-glass-card" role="status">
          {note.text}
        </div>
      )}
      <div className="isl-stage">
        <IslandMap
          tiles={tiles}
          wear={wear}
          onTile={place}
          pipAt={b.me.pipAt ?? MELO_AT}
          onPipMove={(k) => {
            const all = readAll();
            all[playerId] = { ...b.me, pipAt: k, tilesAt: Date.now() };
            writeAll(all);
            redraw((n) => n + 1);
          }}
          onPip={() => {
            playStickerPick();
            setDressing(true);
          }}
        />
      </div>
      <div className="isl-palette isl-glass-card" role="radiogroup" aria-label={t('What to place')}>
        {ITEMS.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={pick === x.id} className={`isl-pick${pick === x.id ? ' isl-pick-on' : ''}`} onClick={() => { setPick(x.id); playStickerPick(); }}>
            <span className="isl-pick-art">
              <ItemArt id={x.id} />
            </span>
            <small>{t(x.name)}</small>
            <i className="isl-cost">{x.cost}</i>
          </button>
        ))}
        <button type="button" role="radio" aria-checked={pick === 'erase'} className={`isl-pick${pick === 'erase' ? ' isl-pick-on' : ''}`} onClick={() => { setPick('erase'); playStickerPick(); }}>
          <span className="isl-pick-art">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 16l8-8 6 6-5 5H8z" fill="#fda4af" stroke="#be123c" strokeWidth="1.6" strokeLinejoin="round" />
              <path d="M3 21h18" stroke="#be123c" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </span>
          <small>{t('Take off')}</small>
        </button>
      </div>
      {dressing && (
        <div className="isl-dress-layer">
          <div className="isl-dress-sheet">
            <MeloCloset key={playerId} playerId={playerId} playerColors={playerColors} colors={colors} engine={engine} />
            <button type="button" className="isl-sheet-done isl-dress-done" onClick={() => { playStickerPick(); setDressing(false); redraw((n) => n + 1); }}>
              {t('Done')}
            </button>
          </div>
        </div>
      )}
      {timeUp && (
        <div className="isl-sheet-back isl-timeup">
          <div className="isl-sheet" role="dialog" aria-live="polite">
            <div className="isl-timeup-melo">
              <Melo size={84} wear={wear} />
            </div>
            <b className="isl-timeup-title">{t('Melo is resting now')}</b>
            <small className="isl-timeup-text">
              {t('Finish a round of any game to get {min} more minutes on the island.', { min: GIVEN / 60 })}
            </small>
            {onBack && (
              <button type="button" className="isl-sheet-done" onClick={onBack}>
                {t('Go play')}
              </button>
            )}
          </div>
        </div>
      )}
      {more && (
        <div className="isl-sheet-back" onClick={() => setMore(false)}>
          <div className="isl-sheet" role="dialog" onClick={(e) => e.stopPropagation()}>
            <span className="isl-sheet-grip" aria-hidden="true" />
            <div className="isl-earn">
              <b>{t('Earn more blocks')}</b>
              <span className="isl-earn-chips">
                <span>
                  {t('Each sticker you win')} <b>+{PER_STICKER}</b>
                </span>
              </span>
              <small>{t('Finish a round of any game to win a sticker. Tap a spot again to stack on top. Hold Melo to move them. Pinch the island to zoom in.')}</small>
            </div>
            <button type="button" className="isl-sheet-done" onClick={() => setMore(false)}>
              {t('Back to building')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
