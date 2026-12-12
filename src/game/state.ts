import {
  buildLevelMap,
  doorAt,
  FLOOR_NUKAGE,
  floorAt,
  isSolidForMovement,
  type LevelMap,
  WALL_DOOR,
  WALL_EXIT,
  WALL_RED_DOOR,
  wallAt,
} from "../engine/map.ts"
import { getLevel, LEVELS } from "../levels/index.ts"
import { damagePlayer, emitSound, fireWeapon } from "./combat.ts"
import {
  spawnBarrelsFromLevel,
  spawnEnemiesFromLevel,
  spawnPickupsFromLevel,
  updateDoors,
  updateEnemies,
  updateParticles,
  updatePickups,
  updateProjectiles,
} from "./entities.ts"
import type { GamePhase, GameState, InputState, PlayerState } from "./types.ts"

export function createGameState(startPhase: GamePhase = "title", levelIndex = 0): GameState {
  const level = getLevel(levelIndex)
  const enemies = spawnEnemiesFromLevel(level)
  const pickups = spawnPickupsFromLevel(level)
  return {
    phase: startPhase,
    levelIndex,
    level,
    time: 0,
    map: buildLevelMap(level),
    player: {
      x: level.playerStart.x,
      y: level.playerStart.y,
      angle: level.playerStart.angle,
      hp: 100,
      maxHp: 100,
      armor: 25,
      maxArmor: 100,
      bullets: 50,
      shells: 8,
      weapon: "pistol",
      owned: { pistol: true, shotgun: false, chaingun: false },
      hasRedKey: false,
      bobPhase: 0,
      bobAmount: 0,
      lastFireTime: -10,
      painFlash: 0,
      pickupFlash: 0,
      hitmarkerTimer: 0,
      grinTimer: 0,
      nukageCooldown: 0,
    },
    enemies,
    pickups,
    barrels: spawnBarrelsFromLevel(level),
    projectiles: [],
    particles: [],
    nextProjectileId: 1,
    showMinimap: true,
    banner: `${level.name} - ${level.subtitle}`,
    bannerTimer: 4.5,
    kills: 0,
    totalEnemies: enemies.length,
    itemsCollected: 0,
    totalItems: pickups.length,
    shotsFired: 0,
    shotsHit: 0,
    rngSeed: 0x19931210,
    sounds: [],
  }
}

export function resetGame(state: GameState, phase: GamePhase = "playing", levelIndex = 0): void {
  const fresh = createGameState(phase, levelIndex)
  Object.assign(state, fresh)
}

/**
 * Loads the next level while carrying over the player's weapons, health (min 75), armor, and ammo.
 */
export function advanceToNextLevel(state: GameState): boolean {
  const nextIndex = state.levelIndex + 1
  if (nextIndex >= LEVELS.length) {
    state.phase = "victory"
    return false
  }
  const prevPlayer = state.player
  const next = createGameState("playing", nextIndex)
  next.player.hp = Math.max(75, prevPlayer.hp)
  next.player.armor = prevPlayer.armor
  next.player.bullets = Math.max(50, prevPlayer.bullets)
  next.player.shells = Math.max(8, prevPlayer.shells)
  next.player.owned = { ...prevPlayer.owned }
  next.player.weapon = prevPlayer.weapon
  next.showMinimap = state.showMinimap
  Object.assign(state, next)
  return true
}

export function setBanner(state: GameState, message: string, duration = 2.6): void {
  state.banner = message
  state.bannerTimer = duration
}

export function interactAhead(state: GameState): boolean {
  if (state.phase !== "playing") {
    return false
  }
  const p = state.player
  const dirX = Math.cos(p.angle)
  const dirY = Math.sin(p.angle)

  for (const reach of [0.7, 1.15, 1.55]) {
    const tx = Math.floor(p.x + dirX * reach)
    const ty = Math.floor(p.y + dirY * reach)
    const w = wallAt(state.map, tx, ty)

    if (w === WALL_EXIT) {
      const hasNext = state.levelIndex + 1 < LEVELS.length
      state.phase = hasNext ? "level_clear" : "victory"
      emitSound(state, "exit_switch", 1)
      setBanner(
        state,
        hasNext ? `${state.level.id} CLEARED! PRESS ENTER FOR NEXT LEVEL` : "EPISODE COMPLETE!",
        99,
      )
      return true
    }

    if (w === WALL_DOOR || w === WALL_RED_DOOR) {
      const door = doorAt(state.map, tx, ty)
      if (!door) {
        continue
      }
      if (door.lockedRed && !p.hasRedKey) {
        setBanner(state, "LOCKED! REQUIRES RED KEYCARD", 2.2)
        emitSound(state, "door_locked", 0.9)
        return true
      }
      const targets = [door]
      for (const [ox, oy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const neighbor = doorAt(state.map, tx + ox, ty + oy)
        if (neighbor && neighbor.lockedRed === door.lockedRed) {
          targets.push(neighbor)
        }
      }
      for (const d of targets) {
        d.dir = 1
        d.holdTimer = 4.5
      }
      emitSound(state, "door_open", 0.9)
      setBanner(state, door.lockedRed ? "RED DOOR UNLOCKED!" : "DOOR OPENED", 1.5)
      return true
    }
  }
  return false
}

function tryMovePlayer(map: LevelMap, player: PlayerState, dx: number, dy: number): boolean {
  const pad = 0.25
  let moved = false
  const nx = player.x + dx
  if (
    !isSolidForMovement(map, nx - pad, player.y - pad) &&
    !isSolidForMovement(map, nx + pad, player.y - pad) &&
    !isSolidForMovement(map, nx - pad, player.y + pad) &&
    !isSolidForMovement(map, nx + pad, player.y + pad)
  ) {
    player.x = nx
    moved = moved || Math.abs(dx) > 1e-6
  }
  const ny = player.y + dy
  if (
    !isSolidForMovement(map, player.x - pad, ny - pad) &&
    !isSolidForMovement(map, player.x + pad, ny - pad) &&
    !isSolidForMovement(map, player.x - pad, ny + pad) &&
    !isSolidForMovement(map, player.x + pad, ny + pad)
  ) {
    player.y = ny
    moved = moved || Math.abs(dy) > 1e-6
  }
  return moved
}

export function stepGame(state: GameState, input: InputState, rawDt: number): void {
  const dt = Math.min(0.08, Math.max(0, rawDt))
  state.time += dt

  if (state.bannerTimer > 0) {
    state.bannerTimer = Math.max(0, state.bannerTimer - dt)
  }

  if (state.phase !== "playing") {
    return
  }

  const p = state.player
  p.painFlash = Math.max(0, p.painFlash - dt * 1.9)
  p.pickupFlash = Math.max(0, p.pickupFlash - dt * 1.6)
  p.hitmarkerTimer = Math.max(0, p.hitmarkerTimer - dt)
  p.grinTimer = Math.max(0, p.grinTimer - dt)

  const turnSpeed = 2.55
  if (input.turn !== 0) {
    p.angle += input.turn * turnSpeed * dt
  }

  const moveSpeed = input.sprint ? 5.2 : 3.75
  const dirX = Math.cos(p.angle)
  const dirY = Math.sin(p.angle)
  const rightX = -dirY
  const rightY = dirX

  let vx = dirX * input.forward + rightX * input.strafe
  let vy = dirY * input.forward + rightY * input.strafe
  const mag = Math.hypot(vx, vy)
  if (mag > 1) {
    vx /= mag
    vy /= mag
  }

  const moved =
    mag > 0.01 ? tryMovePlayer(state.map, p, vx * moveSpeed * dt, vy * moveSpeed * dt) : false
  if (moved) {
    p.bobPhase += dt * (input.sprint ? 12.5 : 9.5)
    p.bobAmount = Math.min(1, p.bobAmount + dt * 6)
  } else {
    p.bobAmount = Math.max(0, p.bobAmount - dt * 5)
  }

  if (input.firing) {
    fireWeapon(state)
  }

  if (floorAt(state.map, p.x, p.y) === FLOOR_NUKAGE) {
    p.nukageCooldown -= dt
    if (p.nukageCooldown <= 0) {
      damagePlayer(state, 5, "RADIOACTIVE NUKAGE!")
      p.nukageCooldown = 0.85
    }
  } else {
    p.nukageCooldown = Math.max(0, p.nukageCooldown - dt)
  }

  for (const barrel of state.barrels) {
    if (barrel.exploded) {
      barrel.explodeTimer += dt
    }
  }

  updateDoors(state, dt)
  updatePickups(state)
  updateEnemies(state, dt)
  updateProjectiles(state, dt)
  updateParticles(state, dt)
}
