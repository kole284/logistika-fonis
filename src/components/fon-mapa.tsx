"use client";

import { useRef, useState, type PointerEvent } from "react";
import { fonisChip } from "@/components/fonis-styles";
import { GRID_H, GRID_W, rectFromCells, spratLabel, ZGRADA_LABELS, type Rect, type Sala, type Zgrada } from "@/lib/sale";
import { cn } from "@/lib/utils";

const CELL = 20;

export type Floor = { zgrada: Zgrada; sprat: number };
export type Tone = "normal" | "selected" | "warn" | "muted";

/**
 * One floor of FON as a grid, with the rooms logistika drew on it.
 * - `onRoomClick`: rooms are buttons (select one, or toggle in a picker).
 * - `drawing`: drag on the grid to draw that room's rectangle; `onDraw` gets it.
 */
export function FonMapa({
  sale,
  floor,
  floors,
  onFloorChange,
  tone,
  onRoomClick,
  drawing,
  onDraw,
}: {
  sale: Sala[];
  floor: Floor;
  /** Floors offered as tabs. */
  floors: Floor[];
  onFloorChange: (floor: Floor) => void;
  tone?: (sala: Sala) => Tone;
  onRoomClick?: (sala: Sala) => void;
  /** The room being drawn (shown as a preview while dragging). */
  drawing?: Sala | null;
  onDraw?: (rect: Rect) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [start, setStart] = useState<{ x: number; y: number } | null>(null);
  const [preview, setPreview] = useState<Rect | null>(null);
  const onFloor = sale.filter((s) => s.mapa && s.zgrada === floor.zgrada && s.sprat === floor.sprat);

  function cellAt(event: PointerEvent): { x: number; y: number } {
    const box = svgRef.current!.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * GRID_W,
      y: ((event.clientY - box.top) / box.height) * GRID_H,
    };
  }

  function down(event: PointerEvent<SVGSVGElement>) {
    if (!drawing) return;
    event.preventDefault();
    (event.target as Element).setPointerCapture?.(event.pointerId);
    const cell = cellAt(event);
    setStart(cell);
    setPreview(rectFromCells(cell, cell));
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    if (!drawing || !start) return;
    setPreview(rectFromCells(start, cellAt(event)));
  }

  function up() {
    if (!drawing || !preview) return;
    onDraw?.(preview);
    setStart(null);
    setPreview(null);
  }

  const key = (f: Floor) => `${f.zgrada}:${f.sprat}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Sprat">
        {floors.map((f) => (
          <button
            key={key(f)}
            type="button"
            role="tab"
            aria-selected={key(f) === key(floor)}
            data-active={key(f) === key(floor)}
            onClick={() => onFloorChange(f)}
            className={fonisChip}
          >
            {ZGRADA_LABELS[f.zgrada]} · {spratLabel(f.zgrada, f.sprat)}
          </button>
        ))}
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${GRID_W * CELL} ${GRID_H * CELL}`}
        role="img"
        aria-label={`Mapa: ${ZGRADA_LABELS[floor.zgrada]}, ${spratLabel(floor.zgrada, floor.sprat)}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        className={cn(
          "w-full touch-none rounded-2xl border border-white/10 bg-black/20 select-none",
          drawing && "cursor-crosshair",
        )}
      >
        <defs>
          <pattern id="fon-grid" width={CELL} height={CELL} patternUnits="userSpaceOnUse">
            <path d={`M ${CELL} 0 L 0 0 0 ${CELL}`} fill="none" stroke="rgb(255 255 255 / 0.06)" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#fon-grid)" />

        {onFloor.map((s) => {
          const r = s.mapa!;
          const t = tone?.(s) ?? "normal";
          const isDrawing = drawing?.id === s.id;
          const clickable = !!onRoomClick && !drawing;
          return (
            <g
              key={s.id}
              role={clickable ? "button" : undefined}
              tabIndex={clickable ? 0 : undefined}
              aria-label={clickable ? `Sala ${s.naziv}` : undefined}
              aria-pressed={clickable && t === "selected" ? true : clickable ? false : undefined}
              onClick={clickable ? () => onRoomClick(s) : undefined}
              onKeyDown={
                clickable
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onRoomClick(s);
                      }
                    }
                  : undefined
              }
              className={cn(clickable && "cursor-pointer outline-none [&:focus-visible>rect]:stroke-white")}
              opacity={isDrawing && preview ? 0.25 : 1}
            >
              <rect
                x={r.x * CELL + 1}
                y={r.y * CELL + 1}
                width={r.w * CELL - 2}
                height={r.h * CELL - 2}
                rx={6}
                className={cn(
                  "transition-colors",
                  t === "normal" && "fill-white/10 stroke-white/30 hover:fill-white/20",
                  t === "selected" && "fill-fonis-accent/40 stroke-fonis-accent",
                  t === "warn" && "fill-red-500/30 stroke-red-400",
                  t === "muted" && "fill-white/5 stroke-white/10",
                )}
                strokeWidth={2}
              />
              <text
                x={(r.x + r.w / 2) * CELL}
                y={(r.y + r.h / 2) * CELL}
                textAnchor="middle"
                dominantBaseline="central"
                className={cn("pointer-events-none fill-white text-[14px] font-medium", t === "muted" && "fill-white/40")}
              >
                {s.naziv}
              </text>
            </g>
          );
        })}

        {preview && (
          <rect
            x={preview.x * CELL + 1}
            y={preview.y * CELL + 1}
            width={preview.w * CELL - 2}
            height={preview.h * CELL - 2}
            rx={6}
            className="fill-fonis-accent/30 stroke-fonis-accent"
            strokeWidth={2}
            strokeDasharray="6 4"
          />
        )}
      </svg>
      {drawing && (
        <p className="text-sm text-fonis-accent">
          Prevuci po mreži da ucrtaš salu „{drawing.naziv}“ ({ZGRADA_LABELS[drawing.zgrada]}, {spratLabel(drawing.zgrada, drawing.sprat)}).
        </p>
      )}
    </div>
  );
}
