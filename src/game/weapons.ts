import type { GameState, PlayerState, WeaponId } from "./types.ts"

export interface WeaponSpec {
  id: WeaponId
  slot: number
  name: string
  ammoType: "bullets" | "shells"
  ammoPerShot: number
  pellets: number
  spread: number
  damagePerPellet: number
  cooldown: number
  automatic: boolean
}

export const WEAPONS: Record<WeaponId, WeaponSpec> = {
  pistol: {
    id: "pistol",
    slot: 1,
    name: "PISTOL",
    ammoType: "bullets",
    ammoPerShot: 1,
    pellets: 1,
    spread: 0.025,
    damagePerPellet: 18,
    cooldown: 0.32,
    automatic: false,
  },
  shotgun: {
    id: "shotgun",
    slot: 2,
    name: "SHOTGUN",
    ammoType: "shells",
    ammoPerShot: 1,
    pellets: 7,
    spread: 0.11,
    damagePerPellet: 12,
    cooldown: 0.72,
    automatic: false,
  },
  chaingun: {
    id: "chaingun",
    slot: 3,
    name: "CHAINGUN",
    ammoType: "bullets",
    ammoPerShot: 1,
    pellets: 1,
    spread: 0.055,
    damagePerPellet: 13,
    cooldown: 0.11,
    automatic: true,
  },
}

export function currentAmmo(player: PlayerState): number {
  const spec = WEAPONS[player.weapon]
  return spec.ammoType === "shells" ? player.shells : player.bullets
}

export function switchWeapon(state: GameState, weapon: WeaponId): boolean {
  if (state.phase !== "playing") {
    return false
  }
  if (!state.player.owned[weapon]) {
    state.banner = `NO ${WEAPONS[weapon].name} YET`
    state.bannerTimer = 1.5
    return false
  }
  state.player.weapon = weapon
  state.banner = WEAPONS[weapon].name
  state.bannerTimer = 1.2
  return true
}
