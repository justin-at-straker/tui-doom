import type { LevelMap } from "../engine/map.ts"
import type { EnemyKind, LevelDefinition, PickupKind } from "../levels/types.ts"

export type GamePhase = "title" | "playing" | "level_clear" | "dead" | "victory"

export type WeaponId = "pistol" | "shotgun" | "chaingun"

export type SoundId =
  | "pistol"
  | "shotgun"
  | "chaingun"
  | "barrel_explode"
  | "door_open"
  | "door_close"
  | "door_locked"
  | "fireball_shoot"
  | "fireball_hit"
  | "pickup_item"
  | "pickup_weapon"
  | "pickup_key"
  | "player_pain"
  | "player_death"
  | "enemy_pain"
  | "zombieman_death"
  | "imp_death"
  | "cacodemon_death"
  | "zombieman_sight"
  | "imp_sight"
  | "cacodemon_sight"
  | "exit_switch"

export interface SoundEvent {
  id: SoundId
  volume?: number
}

export interface InputState {
  forward: number // -1..1
  strafe: number // -1..1
  turn: number // -1..1
  firing: boolean
  sprint: boolean
}

export interface PlayerState {
  x: number
  y: number
  angle: number
  hp: number
  maxHp: number
  armor: number
  maxArmor: number
  bullets: number
  shells: number
  weapon: WeaponId
  owned: Record<WeaponId, boolean>
  hasRedKey: boolean
  bobPhase: number
  bobAmount: number
  lastFireTime: number
  painFlash: number
  pickupFlash: number
  hitmarkerTimer: number
  grinTimer: number
  nukageCooldown: number
}

export interface Enemy {
  id: number
  kind: EnemyKind
  x: number
  y: number
  hp: number
  maxHp: number
  radius: number
  speed: number
  alive: boolean
  alerted: boolean
  attackCooldown: number
  attackAnim: number
  painTimer: number
  deathTimer: number
  animSeed: number
}

export interface Pickup {
  id: number
  kind: PickupKind
  x: number
  y: number
  collected: boolean
}

export interface Barrel {
  id: number
  x: number
  y: number
  hp: number
  exploded: boolean
  explodeTimer: number
}

export interface Projectile {
  id: number
  x: number
  y: number
  vx: number
  vy: number
  damage: number
  color: number
  coreColor: number
  age: number
  alive: boolean
}

export interface Particle {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  color: number
  life: number
  maxLife: number
  size: number
}

export interface GameState {
  phase: GamePhase
  levelIndex: number
  level: LevelDefinition
  time: number
  map: LevelMap
  player: PlayerState
  enemies: Enemy[]
  pickups: Pickup[]
  barrels: Barrel[]
  projectiles: Projectile[]
  particles: Particle[]
  nextProjectileId: number
  showMinimap: boolean
  banner: string
  bannerTimer: number
  kills: number
  totalEnemies: number
  itemsCollected: number
  totalItems: number
  shotsFired: number
  shotsHit: number
  rngSeed: number
  /** Pending audio events drained by the host each frame. */
  sounds: SoundEvent[]
}
