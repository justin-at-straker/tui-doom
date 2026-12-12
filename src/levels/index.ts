import { E1M1 } from "./e1m1.ts"
import { E1M2 } from "./e1m2.ts"
import type { LevelDefinition } from "./types.ts"

export const LEVELS: readonly LevelDefinition[] = [E1M1, E1M2]

export function getLevel(index: number): LevelDefinition {
  const safe = Math.max(0, Math.min(LEVELS.length - 1, index | 0))
  return LEVELS[safe] ?? E1M1
}

export type {
  EnemyKind,
  EnemySpawn,
  LevelDefinition,
  PickupKind,
  PickupSpawn,
  PlayerSpawn,
} from "./types.ts"
