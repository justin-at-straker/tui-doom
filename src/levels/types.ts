export type EnemyKind = "zombieman" | "imp" | "cacodemon"

export type PickupKind =
  | "medkit"
  | "armor"
  | "shells"
  | "bullets"
  | "shotgun"
  | "chaingun"
  | "red_key"

export interface EnemySpawn {
  kind: EnemyKind
  x: number
  y: number
}

export interface PickupSpawn {
  kind: PickupKind
  x: number
  y: number
}

export interface PlayerSpawn {
  x: number
  y: number
  angle: number
}

export interface LevelDefinition {
  id: string
  name: string
  subtitle: string
  fogColor: number
  /**
   * Grid rows using map legend:
   * `#` steel, `B` startan, `C` computer, `N` nukage stone, `H` hellstone,
   * `D` door, `R` red-key door, `X` exit switch,
   * `.` floor tile, `~` nukage, `,` carpet, `!` exit pad
   */
  rows: readonly string[]
  playerStart: PlayerSpawn
  enemies: readonly EnemySpawn[]
  pickups: readonly PickupSpawn[]
  barrels: readonly (readonly [number, number])[]
}
