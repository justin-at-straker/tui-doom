import { isSolidForMovement, isSolidForSight } from "../engine/map.ts"
import { hasLineOfSight } from "../engine/raycast.ts"
import type { LevelDefinition } from "../levels/types.ts"
import { damagePlayer, emitSound, emitWorldSound, nextRand, spawnBurst } from "./combat.ts"
import type { Barrel, Enemy, GameState, Pickup, SoundId } from "./types.ts"

export function spawnEnemiesFromLevel(level: LevelDefinition): Enemy[] {
  return level.enemies.map((def, i) => {
    const maxHp = def.kind === "cacodemon" ? 130 : def.kind === "imp" ? 65 : 35
    const speed = def.kind === "cacodemon" ? 1.55 : def.kind === "imp" ? 1.95 : 1.65
    const radius = def.kind === "cacodemon" ? 0.38 : 0.3
    return {
      id: i + 1,
      kind: def.kind,
      x: def.x,
      y: def.y,
      hp: maxHp,
      maxHp,
      radius,
      speed,
      alive: true,
      alerted: false,
      attackCooldown: 0.9 + (i % 3) * 0.35,
      attackAnim: 0,
      painTimer: 0,
      deathTimer: 0,
      animSeed: i * 1.73,
    }
  })
}

export function spawnPickupsFromLevel(level: LevelDefinition): Pickup[] {
  return level.pickups.map((def, i) => ({
    id: i + 1,
    kind: def.kind,
    x: def.x,
    y: def.y,
    collected: false,
  }))
}

export function spawnBarrelsFromLevel(level: LevelDefinition): Barrel[] {
  return level.barrels.map(([x, y], i) => ({
    id: i + 1,
    x,
    y,
    hp: 20,
    exploded: false,
    explodeTimer: 0,
  }))
}

export function updateDoors(state: GameState, dt: number): void {
  const p = state.player
  for (const door of state.map.doors.values()) {
    if (door.dir > 0) {
      door.open = Math.min(1, door.open + dt * 1.9)
      if (door.open >= 1) {
        door.dir = 0
      }
    } else if (door.open > 0) {
      const playerInside = Math.hypot(p.x - (door.x + 0.5), p.y - (door.y + 0.5)) < 0.85
      if (playerInside) {
        door.holdTimer = Math.max(door.holdTimer, 1.5)
      } else {
        door.holdTimer -= dt
        if (door.holdTimer <= 0) {
          door.dir = -1
          emitWorldSound(state, "door_close", door.x + 0.5, door.y + 0.5, 12)
        }
      }
    }
    if (door.dir < 0) {
      if (Math.hypot(p.x - (door.x + 0.5), p.y - (door.y + 0.5)) < 0.85) {
        door.dir = 1
        door.holdTimer = 3.0
      } else {
        door.open = Math.max(0, door.open - dt * 1.4)
        if (door.open <= 0) {
          door.dir = 0
        }
      }
    }
  }
}

export function updatePickups(state: GameState): void {
  const p = state.player
  for (const item of state.pickups) {
    if (item.collected) {
      continue
    }
    if (Math.hypot(item.x - p.x, item.y - p.y) > 0.62) {
      continue
    }

    let picked = false
    let message = ""
    let duration = 2.6

    switch (item.kind) {
      case "medkit":
        if (p.hp < p.maxHp) {
          p.hp = Math.min(p.maxHp, p.hp + 25)
          message = "PICKED UP MEDKIT (+25 HP)"
          picked = true
        }
        break
      case "armor":
        if (p.armor < p.maxArmor) {
          p.armor = Math.min(p.maxArmor, p.armor + 50)
          message = "PICKED UP SECURITY ARMOR (+50)"
          picked = true
        }
        break
      case "shells":
        p.shells = Math.min(50, p.shells + 8)
        message = "PICKED UP SHOTGUN SHELLS (+8)"
        picked = true
        break
      case "bullets":
        p.bullets = Math.min(200, p.bullets + 25)
        message = "PICKED UP AMMO BOX (+25 BULLETS)"
        picked = true
        break
      case "shotgun":
        p.owned.shotgun = true
        p.shells = Math.min(50, p.shells + 8)
        p.weapon = "shotgun"
        message = "YOU GOT THE SHOTGUN! [2]"
        picked = true
        break
      case "chaingun":
        p.owned.chaingun = true
        p.bullets = Math.min(200, p.bullets + 30)
        p.weapon = "chaingun"
        message = "YOU GOT THE CHAINGUN! [3]"
        picked = true
        break
      case "red_key":
        p.hasRedKey = true
        message = "PICKED UP THE RED KEYCARD!"
        duration = 3.5
        picked = true
        break
    }

    if (picked) {
      item.collected = true
      state.itemsCollected++
      state.banner = message
      state.bannerTimer = duration
      p.pickupFlash = 0.45
      p.grinTimer = 1.1
      const soundId: SoundId =
        item.kind === "red_key"
          ? "pickup_key"
          : item.kind === "shotgun" || item.kind === "chaingun"
            ? "pickup_weapon"
            : "pickup_item"
      emitSound(state, soundId, 0.9)
    }
  }
}

export function updateEnemies(state: GameState, dt: number): void {
  const p = state.player
  for (const enemy of state.enemies) {
    if (!enemy.alive) {
      enemy.deathTimer += dt
      continue
    }
    if (enemy.painTimer > 0) {
      enemy.painTimer = Math.max(0, enemy.painTimer - dt)
    }
    if (enemy.attackAnim > 0) {
      enemy.attackAnim = Math.max(0, enemy.attackAnim - dt)
    }

    const dx = p.x - enemy.x
    const dy = p.y - enemy.y
    const dist = Math.hypot(dx, dy)
    const seesPlayer = dist < 13.5 && hasLineOfSight(state.map, enemy.x, enemy.y, p.x, p.y)

    if (seesPlayer) {
      if (!enemy.alerted) {
        const sightSound: SoundId =
          enemy.kind === "cacodemon"
            ? "cacodemon_sight"
            : enemy.kind === "imp"
              ? "imp_sight"
              : "zombieman_sight"
        emitWorldSound(state, sightSound, enemy.x, enemy.y, 15)
      }
      enemy.alerted = true
    }
    if (!enemy.alerted) {
      continue
    }

    const standoff = enemy.kind === "zombieman" ? 3.2 : enemy.kind === "imp" ? 2.4 : 3.5
    if (dist > standoff) {
      const nx = enemy.x + (dx / dist) * enemy.speed * dt
      const ny = enemy.y + (dy / dist) * enemy.speed * dt
      const r = enemy.radius
      if (
        !isSolidForMovement(state.map, nx - r, enemy.y - r) &&
        !isSolidForMovement(state.map, nx + r, enemy.y + r)
      ) {
        enemy.x = nx
      }
      if (
        !isSolidForMovement(state.map, enemy.x - r, ny - r) &&
        !isSolidForMovement(state.map, enemy.x + r, ny + r)
      ) {
        enemy.y = ny
      }
    }

    for (const other of state.enemies) {
      if (other.id === enemy.id || !other.alive) {
        continue
      }
      const ox = enemy.x - other.x
      const oy = enemy.y - other.y
      const od = Math.hypot(ox, oy)
      if (od > 0.001 && od < 0.72) {
        const push = (0.72 - od) * dt * 2.2
        const px = enemy.x + (ox / od) * push
        const py = enemy.y + (oy / od) * push
        if (!isSolidForMovement(state.map, px, enemy.y)) enemy.x = px
        if (!isSolidForMovement(state.map, enemy.x, py)) enemy.y = py
      }
    }

    enemy.attackCooldown -= dt
    if (seesPlayer && enemy.attackCooldown <= 0 && enemy.painTimer <= 0) {
      enemy.attackAnim = 0.24
      if (enemy.kind === "zombieman") {
        enemy.attackCooldown = 1.45 + nextRand(state) * 0.6
        emitWorldSound(state, "pistol", enemy.x, enemy.y, 14)
        const hitChance = Math.max(0.2, 0.72 - dist * 0.045)
        if (nextRand(state) < hitChance) {
          damagePlayer(state, 5 + Math.floor(nextRand(state) * 5))
        }
      } else {
        const speed = enemy.kind === "cacodemon" ? 6.2 : 5.4
        const dmg = enemy.kind === "cacodemon" ? 15 : 10
        enemy.attackCooldown =
          (enemy.kind === "cacodemon" ? 1.55 : 1.85) + nextRand(state) * 0.5
        emitWorldSound(state, "fireball_shoot", enemy.x, enemy.y, 15)
        state.projectiles.push({
          id: state.nextProjectileId++,
          x: enemy.x + (dx / dist) * 0.35,
          y: enemy.y + (dy / dist) * 0.35,
          vx: (dx / dist) * speed,
          vy: (dy / dist) * speed,
          damage: dmg,
          color: enemy.kind === "cacodemon" ? 0xff44cc : 0xff6a18,
          coreColor: enemy.kind === "cacodemon" ? 0xffe0ff : 0xfff3a0,
          age: 0,
          alive: true,
        })
      }
    }
  }
}

export function updateProjectiles(state: GameState, dt: number): void {
  const p = state.player
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const proj = state.projectiles[i]
    if (!proj || !proj.alive) {
      state.projectiles.splice(i, 1)
      continue
    }
    proj.age += dt
    proj.x += proj.vx * dt
    proj.y += proj.vy * dt

    if (proj.age > 5 || isSolidForSight(state.map, proj.x, proj.y)) {
      spawnBurst(state, proj.x - proj.vx * dt, proj.y - proj.vy * dt, 0.5, proj.color, 6, 2.2)
      emitWorldSound(state, "fireball_hit", proj.x, proj.y, 14)
      state.projectiles.splice(i, 1)
      continue
    }

    if (Math.hypot(proj.x - p.x, proj.y - p.y) < 0.38) {
      damagePlayer(state, proj.damage)
      spawnBurst(state, proj.x, proj.y, 0.5, proj.color, 8, 2.4)
      emitSound(state, "fireball_hit", 0.85)
      state.projectiles.splice(i, 1)
    }
  }
}

export function updateParticles(state: GameState, dt: number): void {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i]
    if (!pt) {
      state.particles.splice(i, 1)
      continue
    }
    pt.life += dt
    if (pt.life >= pt.maxLife) {
      state.particles.splice(i, 1)
      continue
    }
    pt.x += pt.vx * dt
    pt.y += pt.vy * dt
    pt.vz -= 4.5 * dt
    pt.z = Math.max(0.05, pt.z + pt.vz * dt)
  }
}
