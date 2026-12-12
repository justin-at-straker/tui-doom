import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { createTestApp, widthOf } from "tui"
import { createDoomController } from "../src/app.ts"
import {
  createFramebuffer,
  nextVideoMode,
  QUADRANT_CHARS,
  resizeFramebuffer,
  SEXTANT_CHARS,
} from "../src/engine/framebuffer.ts"

describe("High-Resolution Framebuffer Modes", () => {
  it("maps every quadrant (16) and sextant (64) bitmask to a unique single-width Unicode glyph", () => {
    assert.equal(QUADRANT_CHARS.length, 16)
    assert.equal(SEXTANT_CHARS.length, 64)

    const quadSet = new Set<number>()
    for (let i = 0; i < QUADRANT_CHARS.length; i++) {
      const cp = QUADRANT_CHARS[i]!
      assert.equal(quadSet.has(cp), false, `Duplicate quadrant code point at mask ${i}`)
      quadSet.add(cp)
      assert.equal(widthOf(String.fromCodePoint(cp)), 1, `Quadrant mask ${i} must be 1 cell wide`)
    }

    const sextSet = new Set<number>()
    for (let i = 0; i < SEXTANT_CHARS.length; i++) {
      const cp = SEXTANT_CHARS[i]!
      assert.equal(sextSet.has(cp), false, `Duplicate sextant code point at mask ${i}`)
      sextSet.add(cp)
      assert.equal(widthOf(String.fromCodePoint(cp)), 1, `Sextant mask ${i} must be 1 cell wide`)
    }
  })

  it("scales framebuffer dimensions and pixelAspect for half, quad, sext, and vga modes", () => {
    const fb = createFramebuffer()

    resizeFramebuffer(fb, 100, 30, "half")
    assert.equal(fb.width, 100)
    assert.equal(fb.height, 60)
    assert.equal(fb.pixelAspect, 1.0)

    resizeFramebuffer(fb, 100, 30, "quad")
    assert.equal(fb.width, 200)
    assert.equal(fb.height, 60)
    assert.equal(fb.pixelAspect, 0.5)

    resizeFramebuffer(fb, 100, 30, "sext")
    assert.equal(fb.width, 200)
    assert.equal(fb.height, 90)
    assert.equal(fb.pixelAspect, 0.75)

    resizeFramebuffer(fb, 100, 30, "vga", { width: 8, height: 16 })
    assert.ok(fb.width >= 200 && fb.width <= 360)
    assert.ok(fb.height >= 100 && fb.height <= 220)
    assert.equal(fb.pixelAspect, 1.0)
  })

  it("cycles video modes with V key and auto-selects VGA when terminal supports Kitty graphics", () => {
    // Non-graphics terminal: defaults to quad (2x2) and cycles quad -> half -> sext -> quad
    assert.equal(nextVideoMode("quad", false), "half")
    assert.equal(nextVideoMode("half", false), "sext")
    assert.equal(nextVideoMode("sext", false), "quad")

    const ctrl = createDoomController({ startPhase: "playing", videoMode: "auto" })
    const app = createTestApp({
      columns: 100,
      rows: 30,
      fps: 60,
      heldKeys: true,
      view: ctrl.view,
      keys: ctrl.keys,
    })

    assert.equal(ctrl.videoMode(), "quad")
    assert.deepEqual(ctrl.resolution(), { width: 200, height: 52 })

    app.press("v")
    assert.equal(ctrl.videoMode(), "half")
    assert.deepEqual(ctrl.resolution(), { width: 100, height: 52 })

    app.press("v")
    assert.equal(ctrl.videoMode(), "sext")
    assert.deepEqual(ctrl.resolution(), { width: 200, height: 78 })

    // Kitty graphics terminal: defaults to vga and emits image graphics data
    const ctrlGfx = createDoomController({ startPhase: "playing", videoMode: "auto" })
    const appGfx = createTestApp({
      columns: 100,
      rows: 30,
      fps: 60,
      graphics: true,
      heldKeys: true,
      view: ctrlGfx.view,
      keys: ctrlGfx.keys,
    })

    assert.equal(ctrlGfx.videoMode(), "vga")
    assert.ok(ctrlGfx.resolution().width >= 200)
    assert.ok(appGfx.graphics().length > 0, "Expected Kitty graphics protocol output in VGA mode")
  })
})
