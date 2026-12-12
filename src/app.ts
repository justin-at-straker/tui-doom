import { type Frame, type Key, matchesShortcut, split } from "tui"
import { type AudioPlayer, createNoopAudio } from "./engine/audio.ts"
import {
  createFramebuffer,
  nextVideoMode,
  presentFramebuffer,
  releaseFramebufferResources,
  resizeFramebuffer,
  VIDEO_MODE_LABELS,
  type VideoMode,
} from "./engine/framebuffer.ts"
import { fireWeapon } from "./game/combat.ts"
import {
  advanceToNextLevel,
  createGameState,
  interactAhead,
  resetGame,
  setBanner,
  stepGame,
} from "./game/state.ts"
import type { GamePhase, GameState, InputState } from "./game/types.ts"
import { switchWeapon } from "./game/weapons.ts"
import { createRenderScratch, renderDoomScene } from "./render/scene.ts"
import { drawDoomHud, drawStatusBanner, type VideoStatus } from "./ui/hud.ts"
import { createMinimapScratch, drawMinimap } from "./ui/minimap.ts"
import { drawPhaseOverlay } from "./ui/overlays.ts"

export interface DoomControllerOptions {
  startPhase?: GamePhase
  startLevel?: number
  videoMode?: VideoMode | "auto"
  audio?: AudioPlayer
  onQuit?: () => void
}

export interface DoomController {
  state: GameState
  videoMode: () => VideoMode
  resolution: () => { width: number; height: number }
  view: (frame: Frame) => void
  keys: (key: Key, frame: Frame) => boolean
}

export function createDoomController(options: DoomControllerOptions = {}): DoomController {
  const {
    startPhase = "title",
    startLevel = 0,
    videoMode: initialMode = "auto",
    audio = createNoopAudio(),
    onQuit,
  } = options
  const state = createGameState(startPhase, startLevel)
  let selectedMode: VideoMode | "auto" = initialMode
  let activeMode: VideoMode = initialMode === "auto" ? "quad" : initialMode
  let hasGraphics = false

  const fb = createFramebuffer(activeMode)
  const renderScratch = createRenderScratch()
  const minimapScratch = createMinimapScratch()

  let pendingFire = false

  function resolveMode(frame: Frame): VideoMode {
    hasGraphics = frame.graphics
    if (selectedMode === "auto") {
      return frame.graphics ? "vga" : "quad"
    }
    if (selectedMode === "vga" && !frame.graphics) {
      return "quad"
    }
    return selectedMode
  }

  function readInput(frame: Frame): InputState {
    const forward =
      (frame.held("w") || frame.held("up") ? 1 : 0) -
      (frame.held("s") || frame.held("down") ? 1 : 0)
    const strafe = (frame.held("d") ? 1 : 0) - (frame.held("a") ? 1 : 0)
    const turn =
      (frame.held("right") || frame.held("l") ? 1 : 0) -
      (frame.held("left") || frame.held("j") ? 1 : 0)
    const firing = pendingFire || frame.held(" ") || frame.held("f")
    pendingFire = false
    const sprint = frame.held("shift")
    return { forward, strafe, turn, firing, sprint }
  }

  function flushSounds() {
    if (state.sounds.length === 0) {
      return
    }
    for (const s of state.sounds) {
      audio.play(s)
    }
    state.sounds.length = 0
  }

  function view(frame: Frame) {
    if (frame.rect.columns < 20 || frame.rect.rows < 8) {
      return
    }
    const dt = frame.delta > 0 ? frame.delta / 1000 : 0
    stepGame(state, readInput(frame), dt)
    flushSounds()

    const [viewport, hudRect] = split(frame.rect, "rows", [-1, 4])
    if (!viewport || !hudRect) {
      return
    }

    const mode = resolveMode(frame)
    if (activeMode === "vga" && mode !== "vga") {
      releaseFramebufferResources(frame, fb)
    }
    activeMode = mode

    resizeFramebuffer(fb, viewport.columns, viewport.rows, activeMode, frame.cellSize)

    renderDoomScene(fb, renderScratch, state)
    presentFramebuffer(frame, viewport, fb)

    drawMinimap(frame, viewport, minimapScratch, state)
    drawStatusBanner(frame, viewport, state)
    drawPhaseOverlay(frame, viewport, state)

    const video: VideoStatus = {
      mode: activeMode,
      width: fb.width,
      height: fb.height,
      muted: audio.muted,
    }
    drawDoomHud(frame, hudRect, state, video)
  }

  function keys(key: Key): boolean {
    if (matchesShortcut(key, "ctrl+c") || matchesShortcut(key, "q")) {
      onQuit?.()
      return true
    }

    // Allow cycling video resolution or muting audio on any screen
    if (matchesShortcut(key, "v")) {
      const next = nextVideoMode(activeMode, hasGraphics)
      selectedMode = next
      activeMode = next
      setBanner(state, `VIDEO MODE: ${VIDEO_MODE_LABELS[next]}`, 2.0)
      return true
    }
    if (matchesShortcut(key, "n")) {
      const nowMuted = audio.toggleMute()
      setBanner(state, nowMuted ? "AUDIO MUTED" : "AUDIO ON", 1.8)
      return true
    }

    if (state.phase === "title") {
      if (matchesShortcut(key, "enter") || matchesShortcut(key, "space")) {
        state.phase = "playing"
        return true
      }
      return false
    }

    if (state.phase === "level_clear") {
      if (matchesShortcut(key, "enter") || matchesShortcut(key, "space")) {
        advanceToNextLevel(state)
        return true
      }
      if (matchesShortcut(key, "r")) {
        resetGame(state, "playing", state.levelIndex)
        return true
      }
      return false
    }

    if (state.phase === "dead") {
      if (matchesShortcut(key, "r") || matchesShortcut(key, "enter")) {
        resetGame(state, "playing", state.levelIndex)
        return true
      }
      return false
    }

    if (state.phase === "victory") {
      if (matchesShortcut(key, "r") || matchesShortcut(key, "enter")) {
        resetGame(state, "playing", 0)
        return true
      }
      return false
    }

    if (matchesShortcut(key, "space") || matchesShortcut(key, "f")) {
      fireWeapon(state)
      flushSounds()
      pendingFire = true
      return true
    }
    if (key.mouse?.action === "press" && key.mouse.button === "left") {
      fireWeapon(state)
      flushSounds()
      return true
    }
    if (matchesShortcut(key, "e")) {
      interactAhead(state)
      flushSounds()
      return true
    }
    if (key.name === "char" && key.text === "1") {
      switchWeapon(state, "pistol")
      return true
    }
    if (key.name === "char" && key.text === "2") {
      switchWeapon(state, "shotgun")
      return true
    }
    if (key.name === "char" && key.text === "3") {
      switchWeapon(state, "chaingun")
      return true
    }
    if (matchesShortcut(key, "m")) {
      state.showMinimap = !state.showMinimap
      return true
    }
    if (matchesShortcut(key, "r")) {
      resetGame(state, "playing", state.levelIndex)
      return true
    }
    return false
  }

  return {
    state,
    videoMode: () => activeMode,
    resolution: () => ({ width: fb.width, height: fb.height }),
    view,
    keys,
  }
}
