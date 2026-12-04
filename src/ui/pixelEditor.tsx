// A pixel editor for palette art (the Team Designer's logo, wordmark and helmet; H-080). The picture is a grid of
// palette indices; 0 is transparent and shows the checkerboard behind the canvas. Draw with the mouse, a finger or a
// pen; or with the arrow keys and Space / Enter (a controller's d-pad and A through pad.tsx). Undo keeps 50 steps.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

export type PixelTool = 'pencil' | 'fill' | 'erase' | 'pick';

export function PixelEditor({ w, h, px, colors, color, tool, zoom, label, onChange, onPick }: {
  w: number;
  h: number;
  /** Palette index per pixel, row by row. */
  px: Uint8Array;
  /** CSS color per palette index (index 0 is never drawn). */
  colors: readonly string[];
  /** The index the pencil and fill draw with. */
  color: number;
  tool: PixelTool;
  /** CSS pixels per picture pixel. */
  zoom: number;
  label: string;
  onChange: (px: Uint8Array) => void;
  /** The pick tool's result. */
  onPick: (i: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [cur, setCur] = useState<[number, number]>([0, 0]);
  const drawing = useRef<Uint8Array | null>(null);
  const undo = useRef<Uint8Array[]>([]);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = px[y * w + x];
      if (!v) continue;
      ctx.fillStyle = colors[v];
      ctx.fillRect(x, y, 1, 1);
    }
  }, [px, w, h, colors]);

  const apply = (base: Uint8Array, x: number, y: number): Uint8Array | null => {
    if (x < 0 || y < 0 || x >= w || y >= h) return null;
    const i = y * w + x;
    if (tool === 'pick') { onPick(base[i]); return null; }
    if (tool === 'fill') {
      const from = base[i];
      if (from === color) return null;
      const out = base.slice();
      const stack = [i];
      while (stack.length) {
        const k = stack.pop()!;
        if (out[k] !== from) continue;
        out[k] = color;
        const kx = k % w, ky = (k - kx) / w;
        if (kx > 0) stack.push(k - 1);
        if (kx < w - 1) stack.push(k + 1);
        if (ky > 0) stack.push(k - w);
        if (ky < h - 1) stack.push(k + w);
      }
      return out;
    }
    const v = tool === 'erase' ? 0 : color;
    if (base[i] === v) return null;
    const out = base.slice();
    out[i] = v;
    return out;
  };
  const commit = (next: Uint8Array | null, start: boolean) => {
    if (!next) return;
    if (start) { undo.current.push(px); if (undo.current.length > 50) undo.current.shift(); }
    onChange(next);
  };
  const at = (e: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [Math.floor(((e.clientX - r.left) / r.width) * w), Math.floor(((e.clientY - r.top) / r.height) * h)];
  };
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x, y] = at(e);
    setCur([x, y]);
    const next = apply(px, x, y);
    drawing.current = tool === 'pencil' || tool === 'erase' ? next ?? px : null;
    commit(next, true);
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const [x, y] = at(e);
    const next = apply(drawing.current, x, y);
    if (next) { drawing.current = next; commit(next, false); }
  };
  const key = (e: KeyboardEvent<HTMLCanvasElement>) => {
    const step: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (step[e.key]) {
      e.preventDefault();
      setCur(([x, y]) => [Math.min(w - 1, Math.max(0, x + step[e.key][0])), Math.min(h - 1, Math.max(0, y + step[e.key][1]))]);
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      commit(apply(px, cur[0], cur[1]), true);
    } else if ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      const last = undo.current.pop();
      if (last) onChange(last);
    }
  };

  return (
    <div className="ui-pixel" style={{ width: w * zoom }}>
      <canvas
        ref={ref}
        className="ui-pixel-canvas"
        style={{ width: w * zoom, height: h * zoom }}
        role="img"
        aria-label={`${label}, ${w} by ${h} pixels. Arrow keys move, Space draws.`}
        tabIndex={0}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={() => (drawing.current = null)}
        onPointerCancel={() => (drawing.current = null)}
        onKeyDown={key}
      />
      <span className="ui-pixel-cursor" aria-hidden style={{ left: cur[0] * zoom, top: cur[1] * zoom, width: zoom, height: zoom }} />
      <div className="ui-pixel-undo">
        <button type="button" className="ui-button ui-button-quiet" onClick={() => { const last = undo.current.pop(); if (last) onChange(last); }}>Undo</button>
      </div>
    </div>
  );
}
