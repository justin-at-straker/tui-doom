import { type ColorDepth, runApp } from "tui"
import { createDoomController } from "./app.ts"
import { createAudioPlayer } from "./engine/audio.ts"
import type { VideoMode } from "./engine/framebuffer.ts"

function parseVideoMode(argv: readonly string[]): VideoMode | "auto" {
  for (const arg of argv) {
    if (arg.startsWith("--mode=")) {
      const val = arg.slice("--mode=".length)
      if (val === "half" || val === "quad" || val === "sext" || val === "vga" || val === "auto") {
        return val
      }
    }
  }
  return "auto"
}

function parseColorDepth(argv: readonly string[]): ColorDepth {
  for (const arg of argv) {
    if (arg.startsWith("--colors=")) {
      const val = arg.slice("--colors=".length)
      if (val === "truecolor" || val === "256" || val === "16" || val === "none") {
        return val
      }
    }
  }
  if (process.env.NO_COLOR) {
    return "none"
  }
  return "truecolor"
}

const args = process.argv.slice(2)
const audio = createAudioPlayer({ muted: args.includes("--mute") })
let app: ReturnType<typeof runApp> | null = null

const cleanup = () => {
  audio.dispose()
}

const controller = createDoomController({
  startPhase: "title",
  videoMode: parseVideoMode(args),
  audio,
  onQuit: () => {
    cleanup()
    app?.exit(0)
  },
})

app = runApp({
  fps: 60,
  heldKeys: true,
  mouse: { motion: false },
  colors: parseColorDepth(args),
  surfaces: false,
  onSignal: cleanup,
  view: controller.view,
  keys: controller.keys,
})
