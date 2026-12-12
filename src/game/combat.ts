import { castSightDistance, hasLineOfSight } from "../engine/raycast.ts"
import type { Barrel, Enemy, GameState, SoundId } from "./types.ts"
import { currentAmmo, WEAPONS } from "./weapons.ts"

export function emitSound(state: GameState, id: SoundId, volume = 1): void {
  if (volume <= 0.04) {
    return
  }
  state.sounds.push({ id, volume: Math.min(1, Math.max(0.05, volume)) })
}

export function emitWorldSound(state: GameState, id: SoundId, x: number, y: number, maxRange = 14): void {
  const dist = Math.hypot(x - state.player.x, y - state.player.y)
  if (dist >= maxRange) {
    return
  }
  const volume = Math.max(0.12, 1 - dist / maxRange)
  emitSound(state, id, volume)
}

export function nextRand(state: GameState): number {
  state.rngSeed = (Math.imul(state.rngSeed, 1664525) + 1013904223) >>> 0
  return state.rngSeed / 4294967296
}

export function spawnBurst(
  state: GameState,
  x: number,
  y: number,
  z: number,
  color: number,
  count: number,
  speed = 2.6,
): void {
  for (let i = 0; i < count; i++) {
    const a = nextRand(state) * Math.PI * 2
    const s = (0.35 + nextRand(state) * 0.85) * speed
    state.particles.push({
      x,
      y,
      z,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      vz: (nextRand(state) - 0.2) * 1.8,
      color,
      life: 0,
      maxLife: 0.25 + nextRand(state) * 0.35,
      size: 0.04 + nextRand(state) * 0.04,
    })
  }
}

export function damagePlayer(state: GameState, amount: number, reason?: string): void {
  if (state.phase !== "playing" || amount <= 0) {
    return
  }
  const p = state.player
  const absorbed = Math.min(p.armor, Math.floor(amount * 0.45))
  p.armor -= absorbed
  p.hp = Math.max(0, p.hp - (amount - absorbed))
  p.painFlash = Math.min(1, p.painFlash + 0.55)
  if (reason) {
    state.banner = reason
    state.bannerTimer = 1.4
  }
  if (p.hp <= 0) {
    state.phase = "dead"
    state.banner = "YOU DIED - PRESS R TO RESTART"
    state.bannerTimer = 99
    emitSound(state, "player_death", 1)
  } else {
    emitSound(state, "player_pain", 0.9)
  }
}

export function damageEnemy(state: GameState, enemy: Enemy, damage: number): void {
  if (!enemy.alive) {
    return
  }
  enemy.hp -= damage
  enemy.alerted = true
  enemy.painTimer = 0.16
  spawnBurst(state, enemy.x, enemy.y, 0.55, 0xcc1818, 5, 1.8)
  if (enemy.hp <= 0) {
    enemy.hp = 0
    enemy.alive = false
    enemy.deathTimer = 0
    state.kills++
    state.player.grinTimer = 0.8
    spawnBurst(state, enemy.x, enemy.y, 0.5, 0xdd1818, 12, 2.8)
    const deathSound: SoundId =
      enemy.kind === "cacodemon"
        ? "cacodemon_death"
        : enemy.kind === "imp"
          ? "imp_death"
          : "zombieman_death"
    emitWorldSound(state, deathSound, enemy.x, enemy.y, 16)
  } else {
    emitWorldSound(state, "enemy_pain", enemy.x, enemy.y, 14)
  }
}

export function explodeBarrel(state: GameState, barrel: Barrel): void {
  if (barrel.exploded) {
    return
  }
  barrel.exploded = true
  barrel.explodeTimer = 0
  spawnBurst(state, barrel.x, barrel.y, 0.4, 0xff8822, 18, 4.2)
  spawnBurst(state, barrel.x, barrel.y, 0.45, 0xffee55, 10, 3.0)
  state.banner = "KABOOM!"
  state.bannerTimer = 1.2
  emitWorldSound(state, "barrel_explode", barrel.x, barrel.y, 20)

  const BLAST_RADIUS = 3.2
  for (const enemy of state.enemies) {
    if (!enemy.alive) {
      continue
    }
    const dist = Math.hypot(enemy.x - barrel.x, enemy.y - barrel.y)
    if (dist < BLAST_RADIUS && hasLineOfSight(state.map, barrel.x, barrel.y, enemy.x, enemy.y)) {
      const dmg = Math.round(95 * (1 - dist / BLAST_RADIUS))
      damageEnemy(state, enemy, Math.max(20, dmg))
    }
  }

  for (const other of state.barrels) {
    if (other.exploded || other.id === barrel.id) {
      continue
    }
    const dist = Math.hypot(other.x - barrel.x, other.y - barrel.y)
    if (dist < BLAST_RADIUS) {
      explodeBarrel(state, other)
    }
  }

  const pDist = Math.hypot(state.player.x - barrel.x, state.player.y - barrel.y)
  if (pDist < BLAST_RADIUS * 0.85) {
    const dmg = Math.round(45 * (1 - pDist / (BLAST_RADIUS * 0.85)))
    damagePlayer(state, dmg, "BLAST DAMAGE!")
  }
}

export function fireWeapon(state: GameState): boolean {
  if (state.phase !== "playing") {
    return false
  }
  const p = state.player
  const spec = WEAPONS[p.weapon]
  if (state.time - p.lastFireTime < spec.cooldown) {
    return false
  }
  if (currentAmmo(p) < spec.ammoPerShot) {
    if (p.weapon === "shotgun" && p.bullets > 0) {
      p.weapon = "pistol"
      state.banner = "OUT OF SHELLS - SWITCHED TO PISTOL"
      state.bannerTimer = 1.8
    } else {
      state.banner = "OUT OF AMMO!"
      state.bannerTimer = 1.4
      return false
    }
  }

  const activeSpec = WEAPONS[p.weapon]
  if (activeSpec.ammoType === "shells") {
    p.shells = Math.max(0, p.shells - activeSpec.ammoPerShot)
  } else {
    p.bullets = Math.max(0, p.bullets - activeSpec.ammoPerShot)
  }
  p.lastFireTime = state.time
  state.shotsFired++
  emitSound(state, p.weapon, p.weapon === "chaingun" ? 0.78 : 0.95)

  for (const enemy of state.enemies) {
    if (enemy.alive && Math.hypot(enemy.x - p.x, enemy.y - p.y) < 10.5) {
      enemy.alerted = true
    }
  }

  let landedAny = false

  for (let pellet = 0; pellet < activeSpec.pellets; pellet++) {
    const jitter = (nextRand(state) - 0.5) * 2 * activeSpec.spread
    const rayAngle = p.angle + jitter
    const rx = Math.cos(rayAngle)
    const ry = Math.sin(rayAngle)
    const wallDist = castSightDistance(state.map, p.x, p.y, rx, ry)

    let bestDist = wallDist
    let hitEnemy: Enemy | null = null
    let hitBarrel: Barrel | null = null

    for (const enemy of state.enemies) {
      if (!enemy.alive) {
        continue
      }
      const ex = enemy.x - p.x
      const ey = enemy.y - p.y
      const along = ex * rx + ey * ry
      if (along <= 0.1 || along >= bestDist) {
        continue
      }
      const perp = Math.abs(ex * -ry + ey * rx)
      if (perp <= enemy.radius + 0.14) {
        bestDist = along
        hitEnemy = enemy
        hitBarrel = null
      }
    }

    for (const barrel of state.barrels) {
      if (barrel.exploded) {
        continue
      }
      const bx = barrel.x - p.x
      const by = barrel.y - p.y
      const along = bx * rx + by * ry
      if (along <= 0.1 || along >= bestDist) {
        continue
      }
      const perp = Math.abs(bx * -ry + by * rx)
      if (perp <= 0.34) {
        bestDist = along
        hitBarrel = barrel
        hitEnemy = null
      }
    }

    if (hitEnemy) {
      damageEnemy(state, hitEnemy, activeSpec.damagePerPellet)
      landedAny = true
    } else if (hitBarrel) {
      hitBarrel.hp -= activeSpec.damagePerPellet
      spawnBurst(state, hitBarrel.x, hitBarrel.y, 0.4, 0x66ff44, 4, 2.0)
      landedAny = true
      if (hitBarrel.hp <= 0) {
        explodeBarrel(state, hitBarrel)
      }
    } else if (wallDist < 20) {
      spawnBurst(
        state,
        p.x + rx * (wallDist - 0.08),
        p.y + ry * (wallDist - 0.08),
        0.5,
        0xffdd88,
        2,
        1.4,
      )
    }
  }

  if (landedAny) {
    state.shotsHit++
    p.hitmarkerTimer = 0.16
  }
  return true
}
