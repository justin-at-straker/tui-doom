import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { createTestApp } from "tui"
import { createDoomController } from "../src/app.ts"
import { damagePlayer } from "../src/game/combat.ts"
import { stepGame } from "../src/game/state.ts"

describe("TUI Doom Integration (createTestApp)", () => {
  it("renders title screen and HUD cleanly at 80x24 and 120x34, and starts on Enter", () => {
    for (const [columns, rows] of [
      [80, 24],
      [120, 34],
    ] as const) {
      const ctrl = createDoomController({ startPhase: "title" })
      const app = createTestApp({
        columns,
        rows,
        fps: 60,
        heldKeys: true,
        view: ctrl.view,
        keys: ctrl.keys,
      })

      const screenText = app.screen().join("\n")
      assert.ok(screenText.includes("TUI DOOM"), `Expected title at ${columns}x${rows}`)
      assert.ok(screenText.includes("HEALTH"), `Expected HEALTH HUD at ${columns}x${rows}`)
      assert.ok(screenText.includes("AMMO"), `Expected AMMO HUD at ${columns}x${rows}`)
      assert.ok(screenText.includes("ARMOR"), `Expected ARMOR HUD at ${columns}x${rows}`)

      app.press("enter")
      assert.equal(ctrl.state.phase, "playing")
    }
  })

  it("moves smoothly with held W and prevents clipping into walls", () => {
    const ctrl = createDoomController({ startPhase: "playing" })
    const app = createTestApp({
      columns: 80,
      rows: 24,
      fps: 60,
      heldKeys: true,
      view: ctrl.view,
      keys: ctrl.keys,
    })

    const startY = ctrl.state.player.y
    app.press("w")
    app.advance(200)
    assert.ok(ctrl.state.player.y > startY + 0.1)

    ctrl.state.player.x = 12.0
    ctrl.state.player.y = 1.4
    ctrl.state.player.angle = -Math.PI / 2
    for (let i = 0; i < 25; i++) {
      stepGame(ctrl.state, { forward: 1, strafe: 0, turn: 0, firing: false, sprint: true }, 0.05)
    }
    assert.ok(ctrl.state.player.y >= 1.2)
  })

  it("supports pickups, weapon switching, minimap toggle, multi-level E1M1 -> E1M2 progression, and episode victory", () => {
    const ctrl = createDoomController({ startPhase: "playing", startLevel: 0 })
    const app = createTestApp({
      columns: 90,
      rows: 26,
      fps: 60,
      heldKeys: true,
      view: ctrl.view,
      keys: ctrl.keys,
    })

    // Collect Shotgun on E1M1
    ctrl.state.player.x = 9.2
    ctrl.state.player.y = 4.2
    app.advance(50)
    assert.equal(ctrl.state.player.owned.shotgun, true)
    assert.equal(ctrl.state.player.weapon, "shotgun")

    app.press("1")
    assert.equal(ctrl.state.player.weapon, "pistol")
    app.press("m")
    assert.equal(ctrl.state.showMinimap, false)

    // Exit E1M1 -> level_clear overlay
    ctrl.state.player.x = 11.5
    ctrl.state.player.y = 21.0
    ctrl.state.player.angle = Math.PI / 2
    app.press("e")
    assert.equal(ctrl.state.phase, "level_clear")
    assert.ok(app.screen().join("\n").includes("E1M1 CLEARED"))

    // Press Enter -> advances to E1M2 carrying over owned Shotgun!
    app.press("enter")
    assert.equal(ctrl.state.phase, "playing")
    assert.equal(ctrl.state.level.id, "E1M2")
    assert.equal(ctrl.state.player.owned.shotgun, true)

    // Exit E1M2 -> episode victory!
    ctrl.state.player.x = 11.5
    ctrl.state.player.y = 21.0
    ctrl.state.player.angle = Math.PI / 2
    app.press("e")
    assert.equal(ctrl.state.phase, "victory")
    assert.ok(app.screen().join("\n").includes("EPISODE COMPLETE"))

    // Restart from Victory goes back to E1M1
    app.press("r")
    assert.equal(ctrl.state.phase, "playing")
    assert.equal(ctrl.state.level.id, "E1M1")

    // Death screen & retry
    damagePlayer(ctrl.state, 300)
    app.advance(20)
    assert.equal(ctrl.state.phase, "dead")
    assert.ok(app.screen().join("\n").includes("YOU DIED"))
  })
})
