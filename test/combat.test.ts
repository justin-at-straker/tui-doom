import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { damagePlayer, fireWeapon } from "../src/game/combat.ts"
import { createGameState } from "../src/game/state.ts"
import { switchWeapon } from "../src/game/weapons.ts"

describe("Combat, Weapons & Barrels", () => {
  it("consumes ammo, applies hitscan damage, and awards kills", () => {
    const state = createGameState("playing", 0)
    const target = state.enemies[0]!
    state.player.x = target.x
    state.player.y = target.y - 2.0
    state.player.angle = Math.PI / 2

    const ammoBefore = state.player.bullets
    assert.equal(fireWeapon(state), true)
    assert.equal(state.player.bullets, ammoBefore - 1)
    assert.equal(state.shotsFired, 1)
    assert.ok(target.hp < target.maxHp)

    // Respects cooldown immediately after firing
    assert.equal(fireWeapon(state), false)

    // Finish enemy after cooldown
    state.time += 1.0
    fireWeapon(state)
    state.time += 1.0
    fireWeapon(state)
    assert.equal(target.alive, false)
    assert.equal(state.kills, 1)
  })

  it("detonates explosive barrels and damages nearby enemies", () => {
    const state = createGameState("playing", 0)
    const barrel = state.barrels[0]!
    const enemy = state.enemies[0]!

    enemy.x = barrel.x + 0.8
    enemy.y = barrel.y
    state.player.x = barrel.x
    state.player.y = barrel.y - 2.2
    state.player.angle = Math.PI / 2

    fireWeapon(state)
    state.time += 0.5
    fireWeapon(state)

    assert.equal(barrel.exploded, true)
    assert.equal(enemy.alive, false)
  })

  it("splits incoming damage between armor and health and transitions to dead at 0 HP", () => {
    const state = createGameState("playing", 0)
    state.player.hp = 100
    state.player.armor = 50

    damagePlayer(state, 20)
    assert.equal(state.player.armor, 41) // floor(20 * 0.45) = 9 absorbed
    assert.equal(state.player.hp, 89) // 11 to health

    damagePlayer(state, 250)
    assert.equal(state.player.hp, 0)
    assert.equal(state.phase, "dead")
  })

  it("blocks switching to unowned weapons and allows switching once owned", () => {
    const state = createGameState("playing", 0)
    assert.equal(switchWeapon(state, "shotgun"), false)
    assert.equal(state.player.weapon, "pistol")

    state.player.owned.shotgun = true
    assert.equal(switchWeapon(state, "shotgun"), true)
    assert.equal(state.player.weapon, "shotgun")
  })
})
