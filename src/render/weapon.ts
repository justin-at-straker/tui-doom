import { type Framebuffer, fillBox, fillDisc, mixColor, plot } from "../engine/framebuffer.ts"
import type { WeaponId } from "../game/types.ts"
import { WEAPONS } from "../game/weapons.ts"

export function drawWeaponOverlay(
  fb: Framebuffer,
  weapon: WeaponId,
  bobPhase: number,
  bobAmount: number,
  timeSinceFire: number,
  time: number,
): void {
  const w = fb.width
  const h = fb.height
  if (w < 20 || h < 16) {
    return
  }

  const sy = Math.max(0.55, Math.min(3.5, h / 48))
  const sx = sy / fb.pixelAspect

  const swayX = Math.sin(bobPhase) * 3.5 * bobAmount * sx
  const swayY = Math.abs(Math.cos(bobPhase)) * 2.5 * bobAmount * sy

  const spec = WEAPONS[weapon]
  const recoilT =
    timeSinceFire < spec.cooldown ? Math.max(0, 1 - timeSinceFire / (spec.cooldown * 0.65)) : 0
  const kickY = recoilT * recoilT * (weapon === "shotgun" ? 8 : weapon === "chaingun" ? 3 : 5) * sy
  const flash = timeSinceFire < 0.085 ? 1 - timeSinceFire / 0.085 : 0

  const cx = w / 2 + swayX
  const baseY = h + swayY + kickY

  const muzzleY = baseY - (weapon === "shotgun" ? 21 : weapon === "chaingun" ? 18 : 17) * sy
  if (flash > 0) {
    const r =
      (weapon === "shotgun" ? 11 : weapon === "chaingun" ? 8 : 6.5) * sy * (0.6 + 0.4 * flash)
    fillDisc(fb, cx, muzzleY, r * 1.4, 0xff7718, 0.45 * flash)
    fillDisc(fb, cx, muzzleY, r * 0.85, 0xffcc33, 0.85 * flash)
    fillDisc(fb, cx, muzzleY, r * 0.42, 0xfffbe0, flash)
  }

  if (weapon === "pistol") {
    const barrelW = Math.max(3, Math.round(5 * sx))
    const barrelH = Math.round(14 * sy)
    const topY = Math.round(baseY - 18 * sy)

    fillBox(fb, cx - barrelW / 2, topY, barrelW, barrelH, 0x626b75)
    fillBox(
      fb,
      cx - barrelW / 2 + Math.max(1, Math.round(sx)),
      topY,
      Math.max(1, barrelW - Math.max(2, Math.round(2 * sx))),
      barrelH,
      0x8a94a0,
    )
    const sightW = Math.max(2, Math.round(2 * sx))
    const sightH = Math.max(1, Math.round(sy))
    fillBox(fb, cx - sightW / 2, topY - sightH, sightW, sightH, 0x262a30)
    fillBox(fb, cx - sightW / 2, topY + 1, sightW, Math.max(1, Math.round(2 * sy)), 0x181b20)
    const handW = Math.round(11 * sx)
    const handH = Math.round(8 * sy)
    fillBox(fb, cx - handW / 2, baseY - handH, handW, handH, 0x705136)
    fillBox(
      fb,
      cx - handW / 2 + Math.max(1, Math.round(sx)),
      baseY - handH + Math.max(1, Math.round(sy)),
      Math.max(2, handW - Math.max(2, Math.round(2 * sx))),
      Math.round(3 * sy),
      0x8f6b4a,
    )
  } else if (weapon === "shotgun") {
    const pumping = timeSinceFire > 0.14 && timeSinceFire < 0.54
    const pumpShift = pumping
      ? Math.sin(((timeSinceFire - 0.14) / 0.4) * Math.PI) * 3.5 * sy
      : 0

    const topY = Math.round(baseY - 22 * sy + pumpShift * 0.5)
    const barrelW = Math.max(4, Math.round(6 * sx))
    const barrelH = Math.round(17 * sy)

    fillBox(fb, cx - barrelW / 2, topY, barrelW, barrelH, 0x454b54)
    fillBox(
      fb,
      cx - barrelW / 2 + Math.max(1, Math.round(sx)),
      topY,
      Math.max(1, barrelW - Math.max(2, Math.round(3 * sx))),
      barrelH,
      0x788290,
    )
    plot(fb, cx, topY - 1, 0xffe066)
    const pumpW = Math.round(9 * sx)
    const pumpY = Math.round(topY + 9 * sy + pumpShift)
    fillBox(fb, cx - pumpW / 2, pumpY, pumpW, Math.round(7 * sy), 0x7d4620)
    fillBox(
      fb,
      cx - pumpW / 2 + Math.max(1, Math.round(sx)),
      pumpY + Math.max(1, Math.round(sy)),
      Math.max(2, pumpW - Math.max(2, Math.round(2 * sx))),
      Math.round(5 * sy),
      0x9b5a2c,
    )
    const recW = Math.round(12 * sx)
    fillBox(fb, cx - recW / 2, baseY - Math.round(7 * sy), recW, Math.round(8 * sy), 0x383d44)
    fillBox(
      fb,
      cx - Math.round(5 * sx),
      baseY - Math.round(5 * sy),
      Math.round(10 * sx),
      Math.round(6 * sy),
      0x6c4d34,
    )
  } else {
    const spin = timeSinceFire < 0.25 ? Math.floor(time * 28) % 2 : 0
    const clusterW = Math.round(14 * sx)
    const topY = Math.round(baseY - 19 * sy)
    const barrelH = Math.round(13 * sy)

    fillBox(
      fb,
      cx - clusterW / 2 - Math.max(1, Math.round(sx)),
      topY + Math.round(4 * sy),
      clusterW + Math.max(2, Math.round(2 * sx)),
      barrelH,
      0x2f343b,
    )

    const offsets = [-0.36, -0.12, 0.12, 0.36]
    for (let i = 0; i < offsets.length; i++) {
      const bx = cx + (offsets[i] ?? 0) * clusterW
      const bright = (i + spin) % 2 === 0
      const col = bright ? 0x9aa4b0 : 0x5c6470
      const bw = Math.max(1, Math.round(2.3 * sx))
      fillBox(fb, bx - bw / 2, topY, bw, barrelH, col)
    }

    fillBox(
      fb,
      cx - clusterW / 2,
      topY + Math.round(2 * sy),
      clusterW,
      Math.max(1, Math.round(2 * sy)),
      0xb88f30,
    )
    fillBox(
      fb,
      cx - clusterW / 2,
      topY + Math.round(9 * sy),
      clusterW,
      Math.max(1, Math.round(2 * sy)),
      0x8f6e22,
    )

    const bodyW = Math.round(20 * sx)
    fillBox(
      fb,
      cx - bodyW / 2,
      baseY - Math.round(7 * sy),
      bodyW,
      Math.round(8 * sy),
      0x3b4048,
    )
    for (let b = -3; b <= 3; b++) {
      const col = (b + spin) % 2 === 0 ? 0xe0b63a : 0x8f7222
      fillBox(
        fb,
        cx + b * 2.2 * sx,
        baseY - Math.round(4 * sy),
        Math.max(1, Math.round(1.5 * sx)),
        Math.round(3 * sy),
        col,
      )
    }
  }

  if (flash > 0.2) {
    const glowW = Math.round(16 * sx)
    const glowH = Math.round(14 * sy)
    for (let py = Math.max(0, Math.floor(baseY - glowH)); py < h; py++) {
      for (
        let px = Math.max(0, Math.floor(cx - glowW / 2));
        px < Math.min(w, Math.ceil(cx + glowW / 2));
        px++
      ) {
        const idx = py * w + px
        const cur = fb.pixels[idx] ?? 0
        fb.pixels[idx] = mixColor(cur, 0xffaa44, flash * 0.14)
      }
    }
  }
}
