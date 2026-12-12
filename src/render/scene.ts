import { type Framebuffer, fillDisc, mixColor, plot, tintFramebuffer } from "../engine/framebuffer.ts"
import { FLOOR_NUKAGE, floorAt, WALL_EMPTY } from "../engine/map.ts"
import { castWallRay } from "../engine/raycast.ts"
import type { GameState } from "../game/types.ts"
import {
  drawBarrelSprite,
  drawEnemySprite,
  drawPickupSprite,
  drawProjectileSprite,
} from "./sprites.ts"
import { sampleCeilingTexture, sampleFloorTexture, sampleWallTexture } from "./textures.ts"
import { drawWeaponOverlay } from "./weapon.ts"

// True 1:1 perspective projection: vertical focal length scales with height,
// and horizontal camera plane matches the physical viewport aspect ratio so walls
// and sprites are never stretched on wide terminals (e.g. VS Code integrated pane).
const VERTICAL_FOCAL = 0.96

export interface RenderScratch {
  depth: Float32Array
  width: number
}

export function createRenderScratch(): RenderScratch {
  return { depth: new Float32Array(1), width: 0 }
}

interface DrawableSprite {
  dist: number
  draw: () => void
}

export function renderDoomScene(
  fb: Framebuffer,
  scratch: RenderScratch,
  state: GameState,
): void {
  const width = fb.width
  const height = fb.height
  if (width < 4 || height < 4) {
    return
  }
  if (scratch.width !== width) {
    scratch.depth = new Float32Array(width)
    scratch.width = width
  }
  const depth = scratch.depth
  const p = state.player
  const time = state.time
  const fogColor = state.level.fogColor

  const bobOffset = Math.sin(p.bobPhase * 2) * p.bobAmount * height * 0.012
  const horizon = height * 0.5 + bobOffset
  const focal = height * VERTICAL_FOCAL
  const physAspect = (width * fb.pixelAspect) / Math.max(1, height)
  const planeLen = Math.max(0.55, Math.min(1.65, physAspect / (2 * VERTICAL_FOCAL)))

  const dirX = Math.cos(p.angle)
  const dirY = Math.sin(p.angle)
  const planeX = -dirY * planeLen
  const planeY = dirX * planeLen

  const sinceFire = time - p.lastFireTime
  const muzzleLight = sinceFire < 0.1 ? (1 - sinceFire / 0.1) * 0.42 : 0

  // 1. Floor & Ceiling casting
  const leftRayX = dirX - planeX
  const leftRayY = dirY - planeY
  const rightRayX = dirX + planeX
  const rightRayY = dirY + planeY
  const pixels = fb.pixels

  for (let y = 0; y < height; y++) {
    const dy = y + 0.5 - horizon
    const isFloor = dy > 0
    const rowDist = Math.abs(dy) < 0.35 ? 60 : (0.5 * focal) / Math.abs(dy)
    const fogFactor = Math.min(1.2, 1 / (1 + rowDist * 0.15) + muzzleLight / (1 + rowDist * 0.35))
    const rowStart = y * width

    if (rowDist > 26) {
      pixels.fill(fogColor, rowStart, rowStart + width)
      continue
    }

    const stepX = (rowDist * (rightRayX - leftRayX)) / width
    const stepY = (rowDist * (rightRayY - leftRayY)) / width
    let wx = p.x + rowDist * leftRayX
    let wy = p.y + rowDist * leftRayY

    for (let x = 0; x < width; x++) {
      let col: number
      if (isFloor) {
        const fKind = floorAt(state.map, wx, wy)
        const tex = sampleFloorTexture(fKind, wx, wy, time, rowDist)
        const light = fKind === FLOOR_NUKAGE ? Math.min(1, fogFactor + 0.48) : Math.min(1, fogFactor)
        col = mixColor(fogColor, tex, light)
      } else {
        const ceil = sampleCeilingTexture(wx, wy, rowDist)
        const light = ceil.emissive ? Math.min(1, fogFactor + 0.5) : Math.min(1, fogFactor * 0.88)
        col = mixColor(fogColor, ceil.color, light)
      }
      pixels[rowStart + x] = col
      wx += stepX
      wy += stepY
    }
  }

  // 2. DDA Raycasting for Walls & Sliding Doors
  for (let col = 0; col < width; col++) {
    const camX = (2 * (col + 0.5)) / width - 1
    const rayX = dirX + planeX * camX
    const rayY = dirY + planeY * camX

    const hit = castWallRay(state.map, p.x, p.y, rayX, rayY)
    depth[col] = hit.dist
    if (hit.kind === WALL_EMPTY) {
      continue
    }

    const wallHeight = focal / hit.dist
    const topFloat = horizon - wallHeight * 0.5
    const drawTop = Math.max(0, Math.floor(topFloat))
    const drawBottom = Math.min(height, Math.ceil(topFloat + wallHeight))

    const sideShade = hit.side === 1 ? 0.78 : 1.0
    const light = Math.min(
      1.25,
      sideShade / (1 + hit.dist * 0.13) + muzzleLight / (1 + hit.dist * 0.3),
    )

    for (let y = drawTop; y < drawBottom; y++) {
      const v = Math.max(0, Math.min(0.999, (y + 0.5 - topFloat) / wallHeight))
      const tex = sampleWallTexture(hit.kind, hit.u, v, hit.mapX, hit.mapY, time)
      const lit =
        light >= 1
          ? mixColor(tex, 0xffe8c0, (light - 1) * 0.55)
          : mixColor(fogColor, tex, light)
      pixels[y * width + col] = lit
    }
  }

  // 3. Depth-sorted 3D Sprites
  const invDet = 1 / (planeX * dirY - dirX * planeY)
  const sprites: DrawableSprite[] = []

  const projectSprite = (wx: number, wy: number) => {
    const dx = wx - p.x
    const dy = wy - p.y
    const tx = invDet * (dirY * dx - dirX * dy)
    const ty = invDet * (-planeY * dx + planeX * dy)
    return { ty, screenX: width * 0.5 * (1 + tx / ty) }
  }

  for (const enemy of state.enemies) {
    const proj = projectSprite(enemy.x, enemy.y)
    if (proj.ty <= 0.18 || proj.ty > 24) {
      continue
    }
    const boost = muzzleLight / (1 + proj.ty * 0.35)
    sprites.push({
      dist: proj.ty,
      draw: () =>
        drawEnemySprite(
          fb,
          depth,
          enemy,
          proj.screenX,
          horizon,
          proj.ty,
          focal,
          time,
          fogColor,
          boost,
        ),
    })
  }

  for (const barrel of state.barrels) {
    if (barrel.exploded && barrel.explodeTimer > 0.55) {
      continue
    }
    const proj = projectSprite(barrel.x, barrel.y)
    if (proj.ty <= 0.18 || proj.ty > 24) {
      continue
    }
    const boost = muzzleLight / (1 + proj.ty * 0.35)
    sprites.push({
      dist: proj.ty,
      draw: () =>
        drawBarrelSprite(
          fb,
          depth,
          barrel,
          proj.screenX,
          horizon,
          proj.ty,
          focal,
          time,
          fogColor,
          boost,
        ),
    })
  }

  for (const pickup of state.pickups) {
    if (pickup.collected) {
      continue
    }
    const proj = projectSprite(pickup.x, pickup.y)
    if (proj.ty <= 0.18 || proj.ty > 20) {
      continue
    }
    const boost = muzzleLight / (1 + proj.ty * 0.35)
    sprites.push({
      dist: proj.ty,
      draw: () =>
        drawPickupSprite(
          fb,
          depth,
          pickup,
          proj.screenX,
          horizon,
          proj.ty,
          focal,
          time,
          fogColor,
          boost,
        ),
    })
  }

  for (const projObj of state.projectiles) {
    const proj = projectSprite(projObj.x, projObj.y)
    if (proj.ty <= 0.15 || proj.ty > 24) {
      continue
    }
    sprites.push({
      dist: proj.ty,
      draw: () => drawProjectileSprite(fb, depth, projObj, proj.screenX, horizon, proj.ty, focal),
    })
  }

  sprites.sort((a, b) => b.dist - a.dist)
  for (const s of sprites) {
    s.draw()
  }

  // 4. Particles
  for (const pt of state.particles) {
    const proj = projectSprite(pt.x, pt.y)
    if (proj.ty <= 0.15 || proj.ty > 18) {
      continue
    }
    const col = Math.round(proj.screenX)
    if (col < 0 || col >= width || proj.ty >= (depth[col] ?? 999)) {
      continue
    }
    const sy = horizon + ((0.5 - pt.z) * focal) / proj.ty
    const fade = 1 - pt.life / pt.maxLife
    const rad = Math.max(0.7, (pt.size * focal) / proj.ty)
    fillDisc(fb, proj.screenX, sy, rad, pt.color, fade)
  }

  // 5. First-person Weapon Sprite
  if (state.phase === "playing" || state.phase === "title") {
    drawWeaponOverlay(fb, p.weapon, p.bobPhase, p.bobAmount, sinceFire, time)
  }

  // 6. Crosshair & Hitmarker (scaled cleanly to framebuffer resolution & pixel aspect)
  if (state.phase === "playing") {
    const cx = Math.floor(width / 2)
    const cy = Math.floor(height / 2)
    const armY = Math.max(2, Math.round(height / 32))
    const armX = Math.max(2, Math.round(armY / fb.pixelAspect))
    const hit = p.hitmarkerTimer > 0
    const chCol = hit ? 0xff4433 : 0xd8f0d8
    plot(fb, cx - armX, cy, chCol, 0.9)
    plot(fb, cx + armX, cy, chCol, 0.9)
    plot(fb, cx, cy - armY, chCol, 0.9)
    plot(fb, cx, cy + armY, chCol, 0.9)
    plot(fb, cx, cy, hit ? 0xffee55 : 0xffffff, 0.95)
    if (hit) {
      const hx = Math.max(1, Math.round(armX * 0.5))
      const hy = Math.max(1, Math.round(armY * 0.5))
      plot(fb, cx - hx, cy - hy, 0xff4433, 0.95)
      plot(fb, cx + hx, cy - hy, 0xff4433, 0.95)
      plot(fb, cx - hx, cy + hy, 0xff4433, 0.95)
      plot(fb, cx + hx, cy + hy, 0xff4433, 0.95)
    }
  }

  // 7. Screen Flashes
  if (state.phase === "dead") {
    tintFramebuffer(fb, 0x8a0808, 0.58)
  } else {
    if (p.painFlash > 0.01) {
      tintFramebuffer(fb, 0xcc1010, Math.min(0.52, p.painFlash * 0.48))
    }
    if (p.pickupFlash > 0.01) {
      tintFramebuffer(fb, 0xffe066, Math.min(0.28, p.pickupFlash * 0.35))
    }
  }
}
