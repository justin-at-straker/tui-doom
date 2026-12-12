import {
  drawMeter,
  type Frame,
  mergeStyles,
  paint,
  type Rect,
  split,
  type StyleInput,
  text,
} from "tui"
import { VIDEO_MODE_LABELS, type VideoMode } from "../engine/framebuffer.ts"
import type { GameState } from "../game/types.ts"
import { currentAmmo, WEAPONS } from "../game/weapons.ts"

export interface VideoStatus {
  mode: VideoMode
  width: number
  height: number
  muted: boolean
}

const HUD_BG: StyleInput = { bg: "#1c1e22", fg: "#d6dae0" }
const HUD_PANEL: StyleInput = { bg: "#272a30", fg: "#e8ecf2" }
const HUD_LABEL: StyleInput = { bg: "#272a30", fg: "#a2acb8" }
const HUD_MUTED: StyleInput = { bg: "#121417", fg: "#98a2b0" }

function doomguyFace(state: GameState): { lines: [string, string, string]; style: StyleInput } {
  const p = state.player
  if (state.phase === "dead" || p.hp <= 0) {
    return {
      lines: [" ╭───╮ ", " │X_X│ ", " ╰───╯ "],
      style: mergeStyles(HUD_PANEL, { fg: "#ff4444", bold: true }),
    }
  }
  if (p.painFlash > 0.25) {
    return {
      lines: [" ╭───╮ ", " │>_<│ ", " ╰─o─╯ "],
      style: mergeStyles(HUD_PANEL, { fg: "#ff6b4a", bold: true }),
    }
  }
  if (p.grinTimer > 0) {
    return {
      lines: [" ╭───╮ ", " │^_~│ ", " ╰═▽═╯ "],
      style: mergeStyles(HUD_PANEL, { fg: "#ffd447", bold: true }),
    }
  }
  const cycle = Math.floor(state.time * 0.9) % 4
  const eyes = cycle === 1 ? "│•• │" : cycle === 3 ? "│ ••│" : "│•_•│"
  const color = p.hp <= 25 ? "#ff5544" : p.hp <= 55 ? "#e8a848" : "#d8c4a4"
  const mouth = p.hp <= 30 ? " ╰─~─╯ " : " ╰───╯ "
  return {
    lines: [" ╭───╮ ", ` ${eyes} `, mouth],
    style: mergeStyles(HUD_PANEL, { fg: color, bold: true }),
  }
}

export function drawStatusBanner(frame: Frame, viewport: Rect, state: GameState): void {
  if (state.bannerTimer <= 0 || !state.banner || state.phase !== "playing") {
    return
  }
  const msg = ` ${state.banner} `
  const x = viewport.x + Math.max(1, Math.floor((viewport.columns - msg.length) / 2))
  text(frame, x, viewport.y + 1, msg, { bg: "#1a1114", fg: "#ffe28a", bold: true }, viewport)
}

export function drawDoomHud(
  frame: Frame,
  hudRect: Rect,
  state: GameState,
  video: VideoStatus,
): void {
  const p = state.player
  paint(frame, hudRect, HUD_BG)

  const [bar, footer] = split(hudRect, "rows", [3, 1])
  if (!bar || !footer) {
    return
  }

  const faceWidth = 9
  const [ammoRect, healthRect, faceRect, armorRect, statusRect] = split(
    bar,
    "columns",
    [-2, -2, faceWidth, -2, -2],
    1,
  )
  if (!ammoRect || !healthRect || !faceRect || !armorRect || !statusRect) {
    return
  }

  for (const panel of [ammoRect, healthRect, faceRect, armorRect, statusRect]) {
    paint(frame, panel, HUD_PANEL)
  }

  // 1. AMMO + WEAPONS
  const ammo = currentAmmo(p)
  const spec = WEAPONS[p.weapon]
  text(frame, ammoRect.x + 1, ammoRect.y, "AMMO", HUD_LABEL, ammoRect)
  text(
    frame,
    ammoRect.x + 1,
    ammoRect.y + 1,
    `${String(ammo).padStart(3, " ")} ${spec.name}`,
    mergeStyles(HUD_PANEL, { fg: ammo <= 5 ? "#ff5244" : "#ffd24c", bold: true }),
    ammoRect,
  )
  const w1 = p.weapon === "pistol" ? "[1]" : " 1 "
  const w2 = p.owned.shotgun ? (p.weapon === "shotgun" ? "[2]" : " 2 ") : " · "
  const w3 = p.owned.chaingun ? (p.weapon === "chaingun" ? "[3]" : " 3 ") : " · "
  text(
    frame,
    ammoRect.x + 1,
    ammoRect.y + 2,
    `${w1}${w2}${w3}`,
    mergeStyles(HUD_PANEL, { fg: "#a8b2c0" }),
    ammoRect,
  )

  // 2. HEALTH
  const hpColor = p.hp <= 25 ? "#ff443a" : p.hp <= 55 ? "#f0a63a" : "#44d468"
  text(frame, healthRect.x + 1, healthRect.y, "HEALTH", HUD_LABEL, healthRect)
  text(
    frame,
    healthRect.x + 1,
    healthRect.y + 1,
    `${p.hp}%`,
    mergeStyles(HUD_PANEL, { fg: hpColor, bold: true }),
    healthRect,
  )
  if (healthRect.columns > 4) {
    drawMeter(
      frame,
      { x: healthRect.x + 1, y: healthRect.y + 2, columns: healthRect.columns - 2, rows: 1 },
      p.hp / p.maxHp,
      { style: mergeStyles(HUD_PANEL, { fg: hpColor }) },
    )
  }

  // 3. DOOMGUY FACE
  const face = doomguyFace(state)
  text(frame, faceRect.x + 1, faceRect.y, face.lines[0], face.style, faceRect)
  text(frame, faceRect.x + 1, faceRect.y + 1, face.lines[1], face.style, faceRect)
  text(frame, faceRect.x + 1, faceRect.y + 2, face.lines[2], face.style, faceRect)

  // 4. ARMOR
  text(frame, armorRect.x + 1, armorRect.y, "ARMOR", HUD_LABEL, armorRect)
  text(
    frame,
    armorRect.x + 1,
    armorRect.y + 1,
    `${p.armor}%`,
    mergeStyles(HUD_PANEL, { fg: "#58a6ff", bold: true }),
    armorRect,
  )
  if (armorRect.columns > 4) {
    drawMeter(
      frame,
      { x: armorRect.x + 1, y: armorRect.y + 2, columns: armorRect.columns - 2, rows: 1 },
      p.armor / p.maxArmor,
      { style: mergeStyles(HUD_PANEL, { fg: "#58a6ff" }) },
    )
  }

  // 5. LEVEL / KILLS / KEY / FPS
  text(frame, statusRect.x + 1, statusRect.y, state.level.name, HUD_LABEL, statusRect)
  text(
    frame,
    statusRect.x + 1,
    statusRect.y + 1,
    `KILLS ${state.kills}/${state.totalEnemies}`,
    mergeStyles(HUD_PANEL, { fg: "#f0ece8", bold: true }),
    statusRect,
  )
  const keyBadge = p.hasRedKey ? "RED KEY" : "NO KEY"
  const keyStyle = p.hasRedKey
    ? mergeStyles(HUD_PANEL, { fg: "#ff3b3b", bold: true })
    : mergeStyles(HUD_PANEL, { fg: "#6c7380" })
  const fpsText = frame.time > 800 ? ` · ${Math.min(60, frame.fps)}fps` : ""
  text(frame, statusRect.x + 1, statusRect.y + 2, `${keyBadge}${fpsText}`, keyStyle, statusRect)

  // Footer controls bar + right-aligned video/audio indicator
  paint(frame, footer, HUD_MUTED)
  const audioTag = video.muted ? "MUTE" : "SFX"
  const resTag = ` ${audioTag} · ${VIDEO_MODE_LABELS[video.mode]} ${video.width}×${video.height} `
  const controls =
    footer.columns >= 120
      ? " WASD Move · ←→ Turn · Space Fire · E Door/Exit · 1-3 Gun · M Map · V Video · N Audio · R Reset · Q Quit"
      : " WASD · ←→ Turn · Space Fire · E Use · 1-3 Gun · M Map · V Res · N Sfx · Q Quit"
  text(frame, footer.x, footer.y, controls, HUD_MUTED, footer)
  if (footer.columns > controls.length + resTag.length) {
    text(
      frame,
      footer.x + footer.columns - resTag.length,
      footer.y,
      resTag,
      mergeStyles(HUD_MUTED, { fg: "#a8b6c8" }),
      footer,
    )
  }
}
