import { type Canvas, createCanvas, drawCanvas, type Frame, type Rect, text } from "tui"
import {
  FLOOR_NUKAGE,
  floorAt,
  WALL_DOOR,
  WALL_EMPTY,
  WALL_EXIT,
  WALL_RED_DOOR,
  wallAt,
} from "../engine/map.ts"
import type { GameState } from "../game/types.ts"

export interface MinimapScratch {
  canvas: Canvas
}

export function createMinimapScratch(): MinimapScratch {
  return { canvas: createCanvas("blocks") }
}

export function drawMinimap(
  frame: Frame,
  viewport: Rect,
  minimap: MinimapScratch,
  state: GameState,
): void {
  const cols = state.map.width
  const rows = Math.ceil(state.map.height / 2)
  if (
    state.phase !== "playing" ||
    !state.showMinimap ||
    viewport.columns < cols + 32 ||
    viewport.rows < rows + 3
  ) {
    return
  }

  minimap.canvas.resize(cols, rows)
  minimap.canvas.clear(0x0b0d12)

  for (let y = 0; y < state.map.height; y++) {
    for (let x = 0; x < state.map.width; x++) {
      const w = wallAt(state.map, x, y)
      if (w === WALL_EMPTY) {
        if (floorAt(state.map, x, y) === FLOOR_NUKAGE) {
          minimap.canvas.set(x, y, 0x1e5c24)
        }
        continue
      }
      if (w === WALL_DOOR) {
        minimap.canvas.set(x, y, 0xd8a828)
      } else if (w === WALL_RED_DOOR) {
        minimap.canvas.set(x, y, 0xff2a2a)
      } else if (w === WALL_EXIT) {
        minimap.canvas.set(x, y, 0x44ff77)
      } else {
        minimap.canvas.set(x, y, 0x3b4252)
      }
    }
  }

  for (const item of state.pickups) {
    if (item.collected) {
      continue
    }
    minimap.canvas.set(item.x, item.y, item.kind === "red_key" ? 0xff2244 : 0xe8c448)
  }

  for (const enemy of state.enemies) {
    if (!enemy.alive) {
      continue
    }
    minimap.canvas.set(enemy.x, enemy.y, enemy.kind === "cacodemon" ? 0xff44cc : 0xff5533)
  }

  const p = state.player
  minimap.canvas.set(p.x + Math.cos(p.angle) * 1.15, p.y + Math.sin(p.angle) * 1.15, 0x66ddff)
  minimap.canvas.set(p.x, p.y, 0xffffff)

  const rect: Rect = {
    x: viewport.x + viewport.columns - cols - 2,
    y: viewport.y + 1,
    columns: cols,
    rows,
  }
  drawCanvas(frame, rect, minimap.canvas)
  text(frame, rect.x, rect.y - 1, " AUTOMAP [M] ", { bg: "#0b0d12", fg: "#a8b4c4", bold: true })
}
