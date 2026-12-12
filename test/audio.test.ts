import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { describe, it } from "node:test"
import { fileURLToPath } from "node:url"
import { createTestApp } from "tui"
import { createDoomController } from "../src/app.ts"
import { type AudioPlayer, SOUND_FILES } from "../src/engine/audio.ts"
import type { SoundEvent, SoundId } from "../src/game/types.ts"

const SOUND_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "sounds")

function createSpyAudio(): { audio: AudioPlayer; played: SoundEvent[] } {
  const played: SoundEvent[] = []
  let muted = false
  const audio: AudioPlayer = {
    enabled: true,
    get muted() {
      return muted
    },
    set muted(v: boolean) {
      muted = v
    },
    play(event) {
      if (!muted) {
        played.push(event)
      }
    },
    toggleMute() {
      muted = !muted
      return muted
    },
    dispose() {},
  }
  return { audio, played }
}

describe("Doom Sound System", () => {
  it("bundles valid RIFF PCM WAV files for every mapped SoundId", () => {
    const entries = Object.entries(SOUND_FILES) as [SoundId, string][]
    assert.ok(entries.length >= 20)

    for (const [id, file] of entries) {
      const fullPath = join(SOUND_DIR, file)
      assert.equal(existsSync(fullPath), true, `Missing sound file ${file} for ${id}`)
      const buf = readFileSync(fullPath)
      assert.equal(buf.subarray(0, 4).toString("ascii"), "RIFF", `${file} must be RIFF`)
      assert.equal(buf.subarray(8, 12).toString("ascii"), "WAVE", `${file} must be WAVE`)
      assert.equal(buf.readUInt16LE(20), 1, `${file} must be uncompressed PCM`)
    }
  })

  it("emits weapon, door, pickup, and exit sound events and supports N mute toggle", () => {
    const { audio, played } = createSpyAudio()
    const ctrl = createDoomController({ startPhase: "playing", audio })
    const app = createTestApp({
      columns: 90,
      rows: 26,
      fps: 60,
      heldKeys: true,
      view: ctrl.view,
      keys: ctrl.keys,
    })

    // Fire pistol
    app.press("space")
    assert.ok(played.some((e) => e.id === "pistol"), "Expected pistol sound on fire")

    // Locked red door
    ctrl.state.player.x = 11.5
    ctrl.state.player.y = 16.0
    ctrl.state.player.angle = Math.PI / 2
    app.press("e")
    assert.ok(played.some((e) => e.id === "door_locked"), "Expected door_locked sound")

    // Collect shotgun pickup
    ctrl.state.player.x = 9.2
    ctrl.state.player.y = 4.2
    app.advance(50)
    assert.ok(played.some((e) => e.id === "pickup_weapon"), "Expected pickup_weapon sound")

    // Mute with N -> subsequent shots emit nothing
    app.press("n")
    assert.equal(audio.muted, true)
    const before = played.length
    ctrl.state.time += 1
    app.press("space")
    assert.equal(played.length, before, "Muted audio must not play sounds")

    // Unmute with N and hit exit switch
    app.press("n")
    assert.equal(audio.muted, false)
    ctrl.state.player.x = 11.5
    ctrl.state.player.y = 21.0
    ctrl.state.player.angle = Math.PI / 2
    app.press("e")
    assert.ok(played.some((e) => e.id === "exit_switch"), "Expected exit_switch sound")
  })
})
