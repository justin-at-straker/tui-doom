import type { LevelDefinition } from "../levels/types.ts"

export const WALL_EMPTY = 0
export const WALL_STEEL = 1
export const WALL_STARTAN = 2
export const WALL_COMPUTER = 3
export const WALL_NUKAGE_STONE = 4
export const WALL_HELLSTONE = 5
export const WALL_DOOR = 6
export const WALL_RED_DOOR = 7
export const WALL_EXIT = 8

export const FLOOR_TILE = 0
export const FLOOR_NUKAGE = 1
export const FLOOR_CARPET = 2
export const FLOOR_EXIT = 3

export interface DoorState {
  x: number
  y: number
  lockedRed: boolean
  /** 0 = closed, 1 = fully open */
  open: number
  /** 1 = opening, -1 = closing, 0 = idle */
  dir: number
  /** Seconds before auto-closing while open */
  holdTimer: number
}

export interface LevelMap {
  width: number
  height: number
  walls: Uint8Array
  floors: Uint8Array
  doors: Map<number, DoorState>
}

export function tileIndex(map: Pick<LevelMap, "width">, x: number, y: number): number {
  return y * map.width + x
}

export function buildLevelMap(level: LevelDefinition): LevelMap {
  const height = level.rows.length
  const width = level.rows[0]?.length ?? 0
  const walls = new Uint8Array(width * height)
  const floors = new Uint8Array(width * height)
  const doors = new Map<number, DoorState>()

  for (let y = 0; y < height; y++) {
    const row = level.rows[y] ?? ""
    for (let x = 0; x < width; x++) {
      const ch = row[x] ?? "#"
      const idx = y * width + x
      switch (ch) {
        case "#":
          walls[idx] = WALL_STEEL
          break
        case "B":
          walls[idx] = WALL_STARTAN
          break
        case "C":
          walls[idx] = WALL_COMPUTER
          break
        case "N":
          walls[idx] = WALL_NUKAGE_STONE
          break
        case "H":
          walls[idx] = WALL_HELLSTONE
          break
        case "D":
          walls[idx] = WALL_DOOR
          doors.set(idx, { x, y, lockedRed: false, open: 0, dir: 0, holdTimer: 0 })
          break
        case "R":
          walls[idx] = WALL_RED_DOOR
          doors.set(idx, { x, y, lockedRed: true, open: 0, dir: 0, holdTimer: 0 })
          break
        case "X":
          walls[idx] = WALL_EXIT
          break
        case "~":
          floors[idx] = FLOOR_NUKAGE
          break
        case ",":
          floors[idx] = FLOOR_CARPET
          break
        case "!":
          floors[idx] = FLOOR_EXIT
          break
        default:
          walls[idx] = WALL_EMPTY
          floors[idx] = FLOOR_TILE
          break
      }
    }
  }

  return { width, height, walls, floors, doors }
}

export function wallAt(map: LevelMap, x: number, y: number): number {
  const tx = Math.floor(x)
  const ty = Math.floor(y)
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) {
    return WALL_STEEL
  }
  return map.walls[ty * map.width + tx] ?? WALL_STEEL
}

export function floorAt(map: LevelMap, x: number, y: number): number {
  const tx = Math.floor(x)
  const ty = Math.floor(y)
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) {
    return FLOOR_TILE
  }
  return map.floors[ty * map.width + tx] ?? FLOOR_TILE
}

export function doorAt(map: LevelMap, tx: number, ty: number): DoorState | undefined {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) {
    return undefined
  }
  return map.doors.get(ty * map.width + tx)
}

export function isSolidForMovement(map: LevelMap, x: number, y: number): boolean {
  const tx = Math.floor(x)
  const ty = Math.floor(y)
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) {
    return true
  }
  const w = map.walls[ty * map.width + tx] ?? WALL_STEEL
  if (w === WALL_EMPTY) {
    return false
  }
  if (w === WALL_DOOR || w === WALL_RED_DOOR) {
    const door = map.doors.get(ty * map.width + tx)
    return !door || door.open < 0.72
  }
  return true
}

export function isSolidForSight(map: LevelMap, x: number, y: number): boolean {
  const tx = Math.floor(x)
  const ty = Math.floor(y)
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) {
    return true
  }
  const w = map.walls[ty * map.width + tx] ?? WALL_STEEL
  if (w === WALL_EMPTY) {
    return false
  }
  if (w === WALL_DOOR || w === WALL_RED_DOOR) {
    const door = map.doors.get(ty * map.width + tx)
    return !door || door.open < 0.5
  }
  return true
}
