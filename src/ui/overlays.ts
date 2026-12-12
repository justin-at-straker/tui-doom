import { center, drawBox, type Frame, mergeStyles, paint, type Rect, type StyleInput, text } from "tui"
import type { GameState } from "../game/types.ts"
import { getLevel, LEVELS } from "../levels/index.ts"

const OVERLAY_BG: StyleInput = { bg: "#141013", fg: "#f0ece8" }

export function drawPhaseOverlay(frame: Frame, viewport: Rect, state: GameState): void {
  if (state.phase === "playing") {
    return
  }

  const boxW = Math.min(viewport.columns - 4, 54)
  const boxH = Math.min(viewport.rows - 2, 12)
  if (boxW < 24 || boxH < 7) {
    return
  }
  const boxRect = center(viewport, boxW, boxH)
  paint(frame, boxRect, OVERLAY_BG)

  const title =
    state.phase === "title"
      ? ` TUI DOOM · ${state.level.name} `
      : state.phase === "level_clear"
        ? ` ${state.level.id} CLEARED `
        : state.phase === "victory"
          ? " EPISODE COMPLETE "
          : " YOU DIED "

  const borderColor =
    state.phase === "victory" || state.phase === "level_clear"
      ? "#44d468"
      : state.phase === "dead"
        ? "#ff3838"
        : "#d94e2a"

  const inner = drawBox(frame.cells, boxRect, {
    border: "double",
    title,
    style: frame.styles.style(mergeStyles(OVERLAY_BG, { fg: borderColor })),
    titleStyle: frame.styles.style(mergeStyles(OVERLAY_BG, { fg: "#ffe28a", bold: true })),
  })

  if (state.phase === "title") {
    text(
      frame,
      inner.x + 2,
      inner.y + 1,
      "KNEE-DEEP IN THE TERMINAL",
      mergeStyles(OVERLAY_BG, { fg: "#ff5a36", bold: true }),
      inner,
    )
    text(
      frame,
      inner.x + 2,
      inner.y + 3,
      `• ${LEVELS.length} Levels: E1M1 Hangar → E1M2 Nuclear Plant`,
      OVERLAY_BG,
      inner,
    )
    text(
      frame,
      inner.x + 2,
      inner.y + 4,
      "• Grab the RED KEYCARD & hit the EXIT switch [E]",
      OVERLAY_BG,
      inner,
    )
    text(
      frame,
      inner.x + 2,
      inner.y + 5,
      "• Shoot green barrels to blast demons",
      mergeStyles(OVERLAY_BG, { fg: "#8fe880" }),
      inner,
    )
    text(
      frame,
      inner.x + 2,
      inner.y + 7,
      "PRESS [ENTER] OR [SPACE] TO RIP AND TEAR",
      mergeStyles(OVERLAY_BG, { fg: "#ffd447", bold: true }),
      inner,
    )
  } else if (state.phase === "level_clear" || state.phase === "victory") {
    const acc =
      state.shotsFired > 0 ? Math.round((state.shotsHit / state.shotsFired) * 100) : 0
    const heading =
      state.phase === "level_clear"
        ? `${state.level.name} CLEARED!`
        : "ALL LEVELS CLEARED! HELL DEFEATED!"
    text(
      frame,
      inner.x + 2,
      inner.y + 1,
      heading,
      mergeStyles(OVERLAY_BG, { fg: "#44e068", bold: true }),
      inner,
    )
    text(
      frame,
      inner.x + 2,
      inner.y + 3,
      `KILLS:    ${state.kills} / ${state.totalEnemies}`,
      OVERLAY_BG,
      inner,
    )
    text(
      frame,
      inner.x + 2,
      inner.y + 4,
      `ITEMS:    ${state.itemsCollected} / ${state.totalItems}`,
      OVERLAY_BG,
      inner,
    )
    text(
      frame,
      inner.x + 2,
      inner.y + 5,
      `ACCURACY: ${acc}%   TIME: ${state.time.toFixed(1)}s`,
      OVERLAY_BG,
      inner,
    )
    const prompt =
      state.phase === "level_clear"
        ? `PRESS [ENTER] FOR ${getLevel(state.levelIndex + 1).name}`
        : "PRESS [R] TO PLAY AGAIN · [Q] TO QUIT"
    text(
      frame,
      inner.x + 2,
      inner.y + 7,
      prompt,
      mergeStyles(OVERLAY_BG, { fg: "#ffd447", bold: true }),
      inner,
    )
  } else {
    text(
      frame,
      inner.x + 2,
      inner.y + 1,
      "THE DEMONS GOT YOU.",
      mergeStyles(OVERLAY_BG, { fg: "#ff443a", bold: true }),
      inner,
    )
    text(
      frame,
      inner.x + 2,
      inner.y + 3,
      `LEVEL: ${state.level.name}`,
      OVERLAY_BG,
      inner,
    )
    text(
      frame,
      inner.x + 2,
      inner.y + 4,
      `KILLS: ${state.kills}/${state.totalEnemies}   TIME: ${state.time.toFixed(1)}s`,
      OVERLAY_BG,
      inner,
    )
    text(
      frame,
      inner.x + 2,
      inner.y + 7,
      "PRESS [R] OR [ENTER] TO RETRY LEVEL · [Q] QUIT",
      mergeStyles(OVERLAY_BG, { fg: "#ffd447", bold: true }),
      inner,
    )
  }
}
