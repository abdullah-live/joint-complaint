'use client';

import { useEffect, useImperativeHandle, useRef, useState, type PointerEvent, type Ref } from 'react';
import { MAX_SIGNATURE_BYTES, MAX_SIGNATURE_SIZE } from '@/lib/schemas';
import { Icon } from './Icon';

type Point = { x: number; y: number };
export type SignaturePadHandle = { toPng: () => string | null; clear: () => void };

const HEIGHT = 155;
const INK = '#17369b';
// The largest area of the pad that is exported, in CSS pixels
const MAX_EXPORT = { width: 1190, height: 490 };

function drawStrokes(node: HTMLCanvasElement, strokes: Point[][], ratio: number, left = 0, top = 0) {
  const ctx = node.getContext('2d');
  if (!ctx) return;
  ctx.scale(ratio, ratio);
  ctx.translate(-left, -top);
  ctx.strokeStyle = ctx.fillStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [first, ...rest] of strokes) {
    if (!first) continue;
    ctx.beginPath();
    if (rest.length === 0) {
      ctx.arc(first.x, first.y, 1.3, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.moveTo(first.x, first.y);
    for (const p of rest) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
}

/** Only the area with ink, so a signature is equally readable from a phone or a wide screen. */
function croppedPng(strokes: Point[][]): string | null {
  const points = strokes.flat();
  if (!points.length) return null;
  const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
  const margin = 6;
  const left = Math.min(...xs) - margin;
  const top = Math.min(...ys) - margin;
  // A minimum size keeps a tiny mark from being blown up in the PDF.
  const width = Math.min(Math.max(Math.max(...xs) - left + margin, 120), MAX_EXPORT.width);
  const height = Math.min(Math.max(Math.max(...ys) - top + margin, 40), MAX_EXPORT.height);
  // Doubled for sharpness, unless that is larger than the server accepts (png.ts).
  const max = MAX_SIGNATURE_SIZE;
  const sharpest = Math.min(2, max.width / width, max.height / height);
  // Very ornate signatures get a little less sharp until they fit.
  let png = '';
  for (const step of [1, 0.75, 0.6, 0.5, 0.375, 0.25]) {
    const ratio = sharpest * step;
    const node = document.createElement('canvas');
    node.width = Math.min(Math.ceil(width * ratio), max.width);
    node.height = Math.min(Math.ceil(height * ratio), max.height);
    drawStrokes(node, strokes, ratio, left, top);
    png = node.toDataURL('image/png');
    if (png.length * 0.75 <= MAX_SIGNATURE_BYTES) break;
  }
  return png;
}

type Props = { ref: Ref<SignaturePadHandle>; label: string; placeholder: string; describedBy: string };

/** Strokes are kept as points, so the drawing stays sharp when a phone is rotated. */
export function SignaturePad({ ref, label, placeholder, describedBy }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Point[][]>([]);
  const active = useRef<number | null>(null);
  const [empty, setEmpty] = useState(true);

  const paint = () => {
    const node = canvas.current;
    if (!node) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    node.width = Math.round(Math.max(1, node.clientWidth) * ratio);
    node.height = HEIGHT * ratio;
    drawStrokes(node, strokes.current, ratio);
  };

  useImperativeHandle(ref, () => ({
    toPng: () => croppedPng(strokes.current),
    clear: () => {
      strokes.current = [];
      setEmpty(true);
      paint();
    },
  }));

  useEffect(() => {
    const observer = new ResizeObserver(paint);
    if (canvas.current) observer.observe(canvas.current);
    return () => observer.disconnect();
  }, []);

  const point = (e: PointerEvent<HTMLCanvasElement>): Point => {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };

  return (
    <div className="pad">{empty && <span aria-hidden="true"><Icon name="pen" />{placeholder}</span>}<canvas
      ref={canvas}
      role="img"
      aria-label={label}
      aria-describedby={describedBy}
      onPointerDown={(e) => {
        if (active.current !== null || e.button !== 0) return;
        active.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        strokes.current.push([point(e)]);
        setEmpty(false);
        paint();
      }}
      onPointerMove={(e) => {
        if (active.current !== e.pointerId) return;
        strokes.current.at(-1)?.push(point(e));
        paint();
      }}
      onPointerUp={() => (active.current = null)}
      onPointerCancel={() => (active.current = null)}
    /></div>
  );
}
