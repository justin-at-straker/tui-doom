import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
  buildLevelMap,
  doorAt,
  isSolidForMovement,
  WALL_EMPTY,
  WALL_EXIT,
  WALL_RED_DOOR,
  wallAt,
} from "../src/engine/map.ts"
import { castWallRay, hasLineOfSight } from "../src/engine/raycast.ts"
import { createGameState, interactAhead, stepGame } from "../src/game/state.ts"
import { LEVELS } from "../src/levels/index.ts"

describe("Levels & Map Engine", () => {
  it("validates every registered level's geometry, perimeter, spawns, keys, and exits", () => {
    assert.ok(LEVELS.length >= 2, "Expected at least 2 levels in registry")

    for (const level of LEVELS) {
      const map = buildLevelMap(level)
      assert.ok(map.width >= 8 && map.height >= 8, `${level.id} dimensions too small`)

      // All rows must have consistent width
      for (let y = 0; y < level.rows.length; y++) {
        assert.equal(
          level.rows[y]?.length,
          map.width,
          `${level.id} row ${y} width mismatch`,
        )
      }

      // Outer perimeter must be completely sealed
      for (let x = 0; x < map.width; x++) {
        assert.notEqual(wallAt(map, x, 0), WALL_EMPTY, `${level.id} north edge open at x=${x}`)
        assert.notEqual(
          wallAt(map, x, map.height - 1),
          WALL_EMPTY,
          `${level.id} south edge open at x=${x}`,
        )
      }
      for (let y = 0; y < map.height; y++) {
        assert.notEqual(wallAt(map, 0, y), WALL_EMPTY, `${level.id} west edge open at y=${y}`)
        assert.notEqual(
          wallAt(map, map.width - 1, y),
          WALL_EMPTY,
          `${level.id} east edge open at y=${y}`,
        )
      }

      // Player, enemies, pickups, and barrels must spawn on walkable floor
      assert.equal(
        isSolidForMovement(map, level.playerStart.x, level.playerStart.y),
        false,
        `${level.id} playerStart is inside a solid tile`,
      )
      for (const e of level.enemies) {
        assert.equal(
          isSolidForMovement(map, e.x, e.y),
          false,
          `${level.id} enemy ${e.kind} at (${e.x}, ${e.y}) is inside a solid tile`,
        )
      }
      for (const p of level.pickups) {
        assert.equal(
          isSolidForMovement(map, p.x, p.y),
          false,
          `${level.id} pickup ${p.kind} at (${p.x}, ${p.y}) is inside a solid tile`,
        )
      }
      for (const [bx, by] of level.barrels) {
        assert.equal(
          isSolidForMovement(map, bx, by),
          false,
          `${level.id} barrel at (${bx}, ${by}) is inside a solid tile`,
        )
      }

      // Every level needs an exit switch; if it has a red door it must have a red keycard
      let hasExit = false
      let hasRedDoor = false
      for (let i = 0; i < map.walls.length; i++) {
        if (map.walls[i] === WALL_EXIT) hasExit = true
        if (map.walls[i] === WALL_RED_DOOR) hasRedDoor = true
      }
      assert.equal(hasExit, true, `${level.id} is missing an EXIT switch`)
      if (hasRedDoor) {
        assert.ok(
          level.pickups.some((p) => p.kind === "red_key"),
          `${level.id} has a Red Door but no Red Keycard pickup`,
        )
      }
    }
  })

  it("opens standard doors, updates raycast visibility, and enforces Red Keycard on Red Doors", () => {
    const state = createGameState("playing", 0)

    // Closed door at (7, 3) blocks sight from (8.1, 3.5) to (5.5, 3.5)
    assert.equal(hasLineOfSight(state.map, 8.1, 3.5, 5.5, 3.5), false)
    const closedHit = castWallRay(state.map, 8.1, 3.5, -1, 0)
    assert.equal(closedHit.mapX, 7)
    assert.equal(closedHit.mapY, 3)

    // Open door with interactAhead
    state.player.x = 8.1
    state.player.y = 3.5
    state.player.angle = Math.PI
    assert.equal(interactAhead(state), true)
    const door = doorAt(state.map, 7, 3)!
    assert.equal(door.dir, 1)

    for (let i = 0; i < 15; i++) {
      stepGame(state, { forward: 0, strafe: 0, turn: 0, firing: false, sprint: false }, 0.05)
    }
    assert.ok(door.open >= 0.9)
    assert.equal(hasLineOfSight(state.map, 8.1, 3.5, 5.5, 3.5), true)

    // Red Door lock & double-door unlock
    state.player.x = 11.5
    state.player.y = 16.0
    state.player.angle = Math.PI / 2
    interactAhead(state)
    const redL = doorAt(state.map, 11, 17)!
    const redR = doorAt(state.map, 12, 17)!
    assert.equal(redL.dir, 0)
    assert.ok(state.banner.includes("RED KEYCARD"))

    state.player.hasRedKey = true
    interactAhead(state)
    assert.equal(redL.dir, 1)
    assert.equal(redR.dir, 1)
  })
})
