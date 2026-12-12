import { type Framebuffer, fillDisc, mixColor, plot, scaleColor } from "../engine/framebuffer.ts"
import type { Barrel, Enemy, Pickup, Projectile } from "../game/types.ts"

export function drawEnemySprite(
  fb: Framebuffer,
  depth: Float32Array,
  enemy: Enemy,
  screenX: number,
  horizon: number,
  dist: number,
  focal: number,
  time: number,
  fogColor: number,
  lightBoost: number,
): void {
  const spriteHeight = (focal / dist) * (enemy.kind === "cacodemon" ? 0.92 : 0.96)
  const spriteWidth = (spriteHeight * (enemy.kind === "cacodemon" ? 0.95 : 0.68)) / fb.pixelAspect
  if (spriteWidth < 1 || spriteHeight < 1) {
    return
  }

  const collapse = enemy.alive ? 0 : Math.min(1, enemy.deathTimer * 3.2)
  const floorY = horizon + (0.5 * focal) / dist
  const hoverOffset =
    enemy.kind === "cacodemon" && enemy.alive
      ? -spriteHeight * (0.24 + 0.06 * Math.sin(time * 3.4 + enemy.animSeed))
      : 0

  const effectiveH = Math.max(2, spriteHeight * (1 - collapse * 0.72))
  const bottomY = floorY + hoverOffset
  const topY = bottomY - effectiveH

  const left = Math.max(0, Math.floor(screenX - spriteWidth / 2))
  const right = Math.min(fb.width - 1, Math.ceil(screenX + spriteWidth / 2))
  const top = Math.max(0, Math.floor(topY))
  const bottom = Math.min(fb.height - 1, Math.ceil(bottomY))

  const fog = Math.max(0.15, Math.min(1.25, 1 / (1 + dist * 0.14) + lightBoost))
  const walkBob = enemy.alive ? Math.sin(time * 9 + enemy.animSeed) : 0
  const isHurt = enemy.painTimer > 0
  const isAttack = enemy.attackAnim > 0

  for (let px = left; px <= right; px++) {
    if (dist >= (depth[px] ?? 999)) {
      continue
    }
    const u = (px - (screenX - spriteWidth / 2)) / spriteWidth
    const cx = (u - 0.5) * 2

    for (let py = top; py <= bottom; py++) {
      const v = (py - topY) / effectiveH
      let color = -1

      if (!enemy.alive && collapse >= 0.85) {
        const ell = cx * cx + ((v - 0.65) * 2.5) ** 2
        if (ell < 0.82) {
          const base =
            enemy.kind === "cacodemon" ? 0x6e1828 : enemy.kind === "imp" ? 0x5c2214 : 0x4d1818
          color = ell < 0.35 ? 0x991616 : base
        }
      } else if (enemy.kind === "cacodemon") {
        const cy = (v - 0.5) * 2
        const r = Math.hypot(cx, cy)
        const hornL = Math.abs(cx + 0.62) < 0.16 && cy < -0.58 && cy > -1.0
        const hornR = Math.abs(cx - 0.62) < 0.16 && cy < -0.58 && cy > -1.0
        const hornTop = Math.abs(cx) < 0.15 && cy < -0.78 && cy > -1.02
        if (hornL || hornR || hornTop) {
          color = 0xd8cdb0
        } else if (r <= 0.88) {
          const shade = Math.max(0.35, 1 - Math.hypot(cx + 0.2, cy + 0.25) * 0.65)
          color = scaleColor(0xc82222, shade)
          if (Math.sin(cx * 12) * Math.cos(cy * 12) > 0.55) {
            color = mixColor(color, 0x701018, 0.45)
          }
          const eyeDist = Math.hypot(cx * 1.15, (cy + 0.18) * 1.45)
          if (eyeDist < 0.34) {
            color = eyeDist < 0.12 ? 0x09160a : eyeDist < 0.24 ? 0x55ff55 : 0x1a7724
          }
          if (cy > 0.18 && cy < 0.62 && Math.abs(cx) < 0.56 - (cy - 0.18) * 0.45) {
            const tooth = Math.abs((cx * 10) % 2) < 0.45 && (cy < 0.28 || cy > 0.52)
            color = tooth ? 0xefe8d2 : isAttack ? 0xff9933 : 0x1b2466
          }
        }
      } else if (enemy.kind === "imp") {
        const headR = Math.hypot(cx * 1.5, (v - 0.16) * 5.2)
        const horn = Math.abs(Math.abs(cx) - 0.32) < 0.1 && v > 0.02 && v < 0.13
        const torso = v >= 0.26 && v <= 0.62 && Math.abs(cx) < 0.52 - (v - 0.26) * 0.32
        const armSwing = isAttack ? -0.14 : walkBob * 0.08
        const armL = cx < -0.4 && cx > -0.78 && v > 0.28 + armSwing && v < 0.58 + armSwing
        const armR = cx > 0.4 && cx < 0.78 && v > 0.28 - armSwing && v < 0.58 - armSwing
        const legL = cx < -0.06 && cx > -0.44 && v > 0.6 && v < 0.96 + walkBob * 0.04
        const legR = cx > 0.06 && cx < 0.44 && v > 0.6 && v < 0.96 - walkBob * 0.04

        if (horn) {
          color = 0xd6c6a0
        } else if (headR < 0.55) {
          color = scaleColor(0x9b5a34, 0.75 + (0.55 - headR) * 0.5)
          if (v > 0.12 && v < 0.19 && (Math.abs(cx + 0.14) < 0.08 || Math.abs(cx - 0.14) < 0.08)) {
            color = isAttack ? 0xfff055 : 0xff3318
          }
        } else if (torso) {
          const chestShade = 0.68 + 0.32 * (1 - Math.abs(cx))
          color = scaleColor(0x8a4e2c, chestShade)
          if (v > 0.34 && v < 0.42 && Math.abs(cx) < 0.25 && Math.abs(cx) > 0.08) {
            color = 0xcbb894
          }
        } else if (armL || armR) {
          color = isAttack && v > 0.44 ? 0xffaa22 : 0x7a4224
        } else if (legL || legR) {
          color = v > 0.88 ? 0x3b2014 : 0x6d3b20
        }
      } else {
        const headR = Math.hypot(cx * 1.65, (v - 0.14) * 5.6)
        const torso = v >= 0.24 && v <= 0.6 && Math.abs(cx) < 0.46
        const gun = cx > 0.1 && cx < 0.75 && v > 0.38 && v < 0.48
        const armL = cx < -0.36 && cx > -0.64 && v > 0.28 && v < 0.56
        const legL = cx < -0.05 && cx > -0.38 && v > 0.58 && v < 0.96 + walkBob * 0.04
        const legR = cx > 0.05 && cx < 0.38 && v > 0.58 && v < 0.96 - walkBob * 0.04

        if (headR < 0.48) {
          color = v < 0.11 ? 0x3b6e32 : 0xd0a284
          if (v > 0.13 && v < 0.17 && (Math.abs(cx + 0.11) < 0.06 || Math.abs(cx - 0.11) < 0.06)) {
            color = 0xff2222
          }
        } else if (gun) {
          color = isAttack && cx > 0.58 ? 0xffee66 : 0x383e46
        } else if (torso) {
          const armor = 0.74 + 0.26 * (1 - Math.abs(cx))
          color =
            v > 0.35 && v < 0.5 && cx < 0.05 && cx > -0.25
              ? 0x991818
              : scaleColor(0x6d7c58, armor)
        } else if (armL) {
          color = 0x5c6848
        } else if (legL || legR) {
          color = v > 0.86 ? 0x262626 : 0x5a503a
        }
      }

      if (color < 0) {
        continue
      }
      if (isHurt) {
        color = mixColor(color, 0xff3030, 0.72)
      }
      const lit =
        fog >= 1 ? mixColor(color, 0xfff0d0, (fog - 1) * 0.5) : mixColor(fogColor, color, fog)
      plot(fb, px, py, lit)
    }
  }
}

export function drawBarrelSprite(
  fb: Framebuffer,
  depth: Float32Array,
  barrel: Barrel,
  screenX: number,
  horizon: number,
  dist: number,
  focal: number,
  time: number,
  fogColor: number,
  lightBoost: number,
): void {
  const floorY = horizon + (0.5 * focal) / dist

  if (barrel.exploded) {
    if (barrel.explodeTimer > 0.55) {
      return
    }
    const t = barrel.explodeTimer / 0.55
    const radius = (focal / dist) * (0.28 + t * 0.75)
    const cy = floorY - (focal / dist) * 0.32
    const col = Math.round(screenX)
    if (col >= 0 && col < fb.width && dist < (depth[col] ?? 999)) {
      fillDisc(fb, screenX, cy, radius, 0xff6618, (1 - t) * 0.65)
      fillDisc(fb, screenX, cy, radius * 0.55, 0xffee66, (1 - t) * 0.95)
    }
    return
  }

  const h = (focal / dist) * 0.56
  const w = (h * 0.68) / fb.pixelAspect
  const topY = floorY - h
  const left = Math.max(0, Math.floor(screenX - w / 2))
  const right = Math.min(fb.width - 1, Math.ceil(screenX + w / 2))
  const top = Math.max(0, Math.floor(topY))
  const bottom = Math.min(fb.height - 1, Math.ceil(floorY))
  const fog = Math.max(0.18, Math.min(1.2, 1 / (1 + dist * 0.14) + lightBoost))

  for (let px = left; px <= right; px++) {
    if (dist >= (depth[px] ?? 999)) {
      continue
    }
    const u = (px - (screenX - w / 2)) / w
    const cyl = Math.sin(u * Math.PI)
    for (let py = top; py <= bottom; py++) {
      const v = (py - topY) / h
      let color = scaleColor(0x525d56, 0.45 + cyl * 0.65)
      if (v < 0.15) {
        const pulse = 0.78 + 0.22 * Math.sin(time * 6 + u * 6)
        color = scaleColor(0x44ee33, pulse)
      } else if (Math.abs(v - 0.34) < 0.06 || Math.abs(v - 0.72) < 0.06) {
        color = scaleColor(0x2c3230, 0.6 + cyl * 0.4)
      } else if (v > 0.42 && v < 0.62 && u > 0.32 && u < 0.68) {
        color = scaleColor(0x3ad62a, 0.55 + cyl * 0.55)
      }
      plot(fb, px, py, mixColor(fogColor, color, Math.min(1, fog)))
    }
  }
}

export function drawPickupSprite(
  fb: Framebuffer,
  depth: Float32Array,
  pickup: Pickup,
  screenX: number,
  horizon: number,
  dist: number,
  focal: number,
  time: number,
  fogColor: number,
  lightBoost: number,
): void {
  if (pickup.collected) {
    return
  }
  const floorY = horizon + (0.5 * focal) / dist
  const bob = Math.sin(time * 4.2 + pickup.id) * 0.04 * (focal / dist)
  const isWeapon = pickup.kind === "shotgun" || pickup.kind === "chaingun"
  const h = (focal / dist) * (pickup.kind === "red_key" ? 0.28 : isWeapon ? 0.3 : 0.34)
  const w = (h * (isWeapon ? 1.85 : 1.15)) / fb.pixelAspect
  const bottomY = floorY - (focal / dist) * 0.05 + bob
  const topY = bottomY - h

  const left = Math.max(0, Math.floor(screenX - w / 2))
  const right = Math.min(fb.width - 1, Math.ceil(screenX + w / 2))
  const top = Math.max(0, Math.floor(topY))
  const bottom = Math.min(fb.height - 1, Math.ceil(bottomY))
  const fog = Math.max(0.25, Math.min(1.25, 1 / (1 + dist * 0.12) + lightBoost))

  for (let px = left; px <= right; px++) {
    if (dist >= (depth[px] ?? 999)) {
      continue
    }
    const u = (px - (screenX - w / 2)) / w
    for (let py = top; py <= bottom; py++) {
      const v = (py - topY) / h
      let color = -1

      if (pickup.kind === "medkit") {
        color = 0xddd8cc
        if (
          (Math.abs(u - 0.5) < 0.14 && v > 0.2 && v < 0.8) ||
          (Math.abs(v - 0.5) < 0.16 && u > 0.22 && u < 0.78)
        ) {
          color = 0xe62020
        }
      } else if (pickup.kind === "armor") {
        const vest =
          v > 0.15 && Math.abs(u - 0.5) < 0.44 && !(v < 0.35 && Math.abs(u - 0.5) < 0.16)
        if (vest) {
          color = Math.abs(u - 0.5) < 0.22 ? 0x45cc52 : 0x2a8834
        }
      } else if (pickup.kind === "shells") {
        if (v > 0.25) {
          color = v < 0.45 ? 0xd8a828 : 0xb82424
        }
      } else if (pickup.kind === "bullets") {
        if (v > 0.25) {
          color = Math.abs(v - 0.55) < 0.12 ? 0xd6b842 : 0x56643a
        }
      } else if (pickup.kind === "red_key") {
        const pulse = 0.75 + 0.25 * Math.sin(time * 7)
        if (u > 0.15 && u < 0.85 && v > 0.1 && v < 0.9) {
          color = v < 0.35 ? 0xffe4d6 : scaleColor(0xff2020, pulse)
        }
      } else if (pickup.kind === "shotgun") {
        if (v > 0.32 && v < 0.62) {
          color = u < 0.35 ? 0x8b4c24 : 0x4d545e
        } else if (v >= 0.62 && v < 0.8 && u < 0.28) {
          color = 0x6f3b1a
        }
      } else if (pickup.kind === "chaingun") {
        if (v > 0.25 && v < 0.78) {
          color = u > 0.45 ? (Math.floor(v * 8) % 2 === 0 ? 0xd4a842 : 0x444a52) : 0x525862
        }
      }

      if (color < 0) {
        continue
      }
      plot(fb, px, py, mixColor(fogColor, color, Math.min(1, fog)))
    }
  }
}

export function drawProjectileSprite(
  fb: Framebuffer,
  depth: Float32Array,
  proj: Projectile,
  screenX: number,
  horizon: number,
  dist: number,
  focal: number,
): void {
  const col = Math.round(screenX)
  if (col < 0 || col >= fb.width || dist >= (depth[col] ?? 999)) {
    return
  }
  const r = Math.max(1.2, (focal / dist) * 0.16)
  fillDisc(fb, screenX, horizon, r * 1.9, proj.color, 0.35)
  fillDisc(fb, screenX, horizon, r, proj.color, 0.92)
  fillDisc(fb, screenX, horizon, r * 0.5, proj.coreColor, 1)
}
