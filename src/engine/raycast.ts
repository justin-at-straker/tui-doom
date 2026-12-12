import {
  doorAt,
  isSolidForSight,
  type LevelMap,
  WALL_DOOR,
  WALL_EMPTY,
  WALL_RED_DOOR,
  wallAt,
} from "./map.ts"

export interface RayHit {
  kind: number
  dist: number
  side: number
  mapX: number
  mapY: number
  u: number
}

/**
 * DDA raycast supporting recessed sliding doors.
 */
export function castWallRay(
  map: LevelMap,
  ox: number,
  oy: number,
  rayX: number,
  rayY: number,
  maxSteps = 48,
): RayHit {
  let mapX = Math.floor(ox)
  let mapY = Math.floor(oy)

  const deltaX = Math.abs(1 / (rayX === 0 ? 1e-6 : rayX))
  const deltaY = Math.abs(1 / (rayY === 0 ? 1e-6 : rayY))
  const stepX = rayX < 0 ? -1 : 1
  const stepY = rayY < 0 ? -1 : 1

  let sideX = (rayX < 0 ? ox - mapX : mapX + 1 - ox) * deltaX
  let sideY = (rayY < 0 ? oy - mapY : mapY + 1 - oy) * deltaY

  let side = 0

  for (let step = 0; step < maxSteps; step++) {
    if (sideX < sideY) {
      sideX += deltaX
      mapX += stepX
      side = 0
    } else {
      sideY += deltaY
      mapY += stepY
      side = 1
    }

    const tile = wallAt(map, mapX, mapY)
    if (tile === WALL_EMPTY) {
      continue
    }

    if (tile === WALL_DOOR || tile === WALL_RED_DOOR) {
      const door = doorAt(map, mapX, mapY)
      const openAmt = door ? door.open : 0
      const dDist = side === 0 ? sideX - deltaX * 0.5 : sideY - deltaY * 0.5
      const hitX = ox + rayX * dDist
      const hitY = oy + rayY * dDist
      if (Math.floor(hitX) === mapX && Math.floor(hitY) === mapY) {
        const rawU = side === 0 ? hitY - Math.floor(hitY) : hitX - Math.floor(hitX)
        if (rawU >= openAmt) {
          return {
            kind: tile,
            dist: Math.max(0.05, dDist),
            side,
            mapX,
            mapY,
            u: rawU - openAmt,
          }
        }
      }
      continue
    }

    const dist = Math.max(0.05, side === 0 ? sideX - deltaX : sideY - deltaY)
    const hitX = ox + rayX * dist
    const hitY = oy + rayY * dist
    const u = side === 0 ? hitY - Math.floor(hitY) : hitX - Math.floor(hitX)
    return { kind: tile, dist, side, mapX, mapY, u }
  }

  return { kind: WALL_EMPTY, dist: maxSteps, side, mapX, mapY, u: 0 }
}

/**
 * Simple sightline ray distance (for hitscan weapons).
 */
export function castSightDistance(
  map: LevelMap,
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  maxSteps = 48,
): number {
  let mapX = Math.floor(ox)
  let mapY = Math.floor(oy)
  const deltaX = Math.abs(1 / (dx === 0 ? 1e-6 : dx))
  const deltaY = Math.abs(1 / (dy === 0 ? 1e-6 : dy))
  const stepX = dx < 0 ? -1 : 1
  const stepY = dy < 0 ? -1 : 1
  let sideX = (dx < 0 ? ox - mapX : mapX + 1 - ox) * deltaX
  let sideY = (dy < 0 ? oy - mapY : mapY + 1 - oy) * deltaY
  let side = 0
  for (let i = 0; i < maxSteps; i++) {
    if (sideX < sideY) {
      sideX += deltaX
      mapX += stepX
      side = 0
    } else {
      sideY += deltaY
      mapY += stepY
      side = 1
    }
    if (isSolidForSight(map, mapX + 0.5, mapY + 0.5)) {
      return Math.max(0.05, side === 0 ? sideX - deltaX : sideY - deltaY)
    }
  }
  return maxSteps
}

/**
 * Checks unobstructed line-of-sight between two world points.
 */
export function hasLineOfSight(
  map: LevelMap,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): boolean {
  const dx = x1 - x0
  const dy = y1 - y0
  const dist = Math.hypot(dx, dy)
  if (dist < 0.05) {
    return true
  }
  const steps = Math.ceil(dist * 7)
  for (let i = 1; i < steps; i++) {
    const t = i / steps
    if (isSolidForSight(map, x0 + dx * t, y0 + dy * t)) {
      return false
    }
  }
  return true
}
