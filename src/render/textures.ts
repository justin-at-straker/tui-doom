import {
  FLOOR_CARPET,
  FLOOR_EXIT,
  FLOOR_NUKAGE,
  WALL_COMPUTER,
  WALL_DOOR,
  WALL_EXIT,
  WALL_HELLSTONE,
  WALL_NUKAGE_STONE,
  WALL_RED_DOOR,
  WALL_STARTAN,
} from "../engine/map.ts"

function hash2(a: number, b: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/**
 * Procedural Doom-inspired wall textures returning 0xrrggbb.
 */
export function sampleWallTexture(
  kind: number,
  u: number,
  v: number,
  cellX: number,
  cellY: number,
  time: number,
): number {
  const iu = Math.floor(u * 32) & 31
  const iv = Math.floor(v * 32) & 31
  // Subtle coarse-block shading instead of harsh 1-texel static
  const grain = 0.94 + 0.06 * hash2((iu >> 2) + cellX * 37, (iv >> 2) + cellY * 53)

  if (kind === WALL_STARTAN) {
    const panelBorder = iu === 0 || iu === 15 || iu === 16 || iu === 31 || iv === 0 || iv === 31
    const horizSeam = iv === 10 || iv === 22
    const rivet = (iu === 2 || iu === 13 || iu === 18 || iu === 29) && (iv === 2 || iv === 29)
    let r = 132
    let g = 118
    let b = 88
    if (iv < 4 || iv > 27) {
      r = 92
      g = 86
      b = 68
    } else if (iu % 4 === 0 && iv >= 12 && iv <= 20) {
      r = 104
      g = 94
      b = 70
    }
    if (panelBorder || horizSeam) {
      r *= 0.55
      g *= 0.55
      b *= 0.55
    }
    if (rivet) {
      r *= 1.2
      g *= 1.2
      b *= 1.2
    }
    return (
      (Math.min(255, (r * grain) | 0) << 16) |
      (Math.min(255, (g * grain) | 0) << 8) |
      Math.min(255, (b * grain) | 0)
    )
  }

  if (kind === WALL_COMPUTER) {
    const inScreen = iu >= 4 && iu <= 27 && iv >= 5 && iv <= 19
    if (inScreen) {
      const scanline = (iv & 1) === 0 ? 1 : 0.78
      const wave = Math.sin(iu * 0.45 + time * 3.5 + cellX) * 3.5 + 12
      if (Math.abs(iv - wave) < 1.2) {
        return 0x4cff88
      }
      const gridLine = iu % 6 === 0 || iv % 5 === 0
      return gridLine
        ? 0x164a46
        : (((0x0b * scanline) | 0) << 16) | (((0x2e * scanline) | 0) << 8) | ((0x32 * scanline) | 0)
    }
    if (iv >= 23 && iv <= 25 && (iu === 6 || iu === 11 || iu === 16 || iu === 21 || iu === 26)) {
      const phase = (Math.floor(time * 2.5) + iu + cellX) % 3 === 0
      if (iu === 6) return phase ? 0xff4433 : 0x551814
      if (iu === 11 || iu === 21) return phase ? 0x44ff77 : 0x164424
      return phase ? 0xffcc33 : 0x4e3c14
    }
    const trim = iu < 2 || iu > 29 || iv < 2 || iv > 29 ? 0.6 : 1
    const vCol = (74 * grain * trim) | 0
    const bCol = (86 * grain * trim) | 0
    return (vCol << 16) | (vCol << 8) | bCol
  }

  if (kind === WALL_NUKAGE_STONE) {
    const course = iv >> 3
    const shift = (course & 1) * 8
    const bx = (iu + shift) & 15
    const by = iv & 7
    const mortar = bx === 0 || by === 0 ? 0.48 : 1
    const blockShade = 0.8 + 0.2 * hash2(((iu + shift) >> 4) + cellX * 11, course + cellY * 7)
    if (iv > 25 && hash2(iu + cellX * 3, 9) > 0.35) {
      const pulse = 0.78 + 0.22 * Math.sin(time * 3 + iu * 0.4)
      const g = Math.min(255, (195 * pulse) | 0)
      return (0x18 << 16) | (g << 8) | 0x20
    }
    const r = Math.min(255, (84 * blockShade * mortar * grain) | 0)
    const g = Math.min(255, (98 * blockShade * mortar * grain) | 0)
    const b = Math.min(255, (82 * blockShade * mortar * grain) | 0)
    return (r << 16) | (g << 8) | b
  }

  if (kind === WALL_HELLSTONE) {
    const course = iv >> 3
    const shift = (course & 1) * 8
    const bx = (iu + shift) & 15
    const by = iv & 7
    const mortar = bx === 0 || by === 0 ? 0.35 : 1
    const blockShade = 0.72 + 0.28 * hash2(((iu + shift) >> 4) + cellX * 13, course + cellY * 19)
    const rune =
      iv >= 13 && iv <= 18 && (iu === 15 || iu === 16 || (iv === 15 && iu >= 12 && iu <= 19))
    if (rune) {
      const pulse = 0.65 + 0.35 * Math.sin(time * 4 + cellX + cellY)
      return (
        (Math.min(255, (255 * pulse) | 0) << 16) |
        (Math.min(255, (96 * pulse) | 0) << 8) |
        0x18
      )
    }
    const r = Math.min(255, (148 * blockShade * mortar * grain) | 0)
    const g = Math.min(255, (48 * blockShade * mortar * grain) | 0)
    const b = Math.min(255, (42 * blockShade * mortar * grain) | 0)
    return (r << 16) | (g << 8) | b
  }

  if (kind === WALL_DOOR || kind === WALL_RED_DOOR) {
    const isRed = kind === WALL_RED_DOOR
    const sideFrame = iu < 4 || iu > 27
    if (sideFrame) {
      if (isRed) {
        const pulse = 0.72 + 0.28 * Math.sin(time * 5)
        return (Math.min(255, (235 * pulse) | 0) << 16) | (0x1c << 8) | 0x1c
      }
      const stripe = ((iu + iv) >> 2) & 1
      return stripe ? 0xd8a828 : 0x262626
    }
    if (iu === 15 || iu === 16) {
      return 0x22262b
    }
    if (isRed && iv >= 13 && iv <= 18 && iu >= 11 && iu <= 20) {
      return 0xe52525
    }
    const rib = iv % 6 === 0 ? 0.68 : 1
    const r = (102 * grain * rib) | 0
    const g = (108 * grain * rib) | 0
    const b = (116 * grain * rib) | 0
    return (r << 16) | (g << 8) | b
  }

  if (kind === WALL_EXIT) {
    const border = iu < 3 || iu > 28 || iv < 3 || iv > 28
    if (border) {
      return 0x5c636c
    }
    if (iu >= 11 && iu <= 20 && iv >= 10 && iv <= 21) {
      const pulse = 0.75 + 0.25 * Math.sin(time * 6)
      if (iu >= 13 && iu <= 18 && iv >= 12 && iv <= 19) {
        return (Math.min(255, (255 * pulse) | 0) << 16) | (0x38 << 8) | 0x22
      }
      return 0x2a1414
    }
    if (iv >= 5 && iv <= 7 && iu >= 6 && iu <= 25) {
      return 0x3cff6a
    }
    return 0x3b424c
  }

  const seam = iu === 0 || iu === 31 || iv === 0 || iv === 15 || iv === 16 || iv === 31
  const hazard = iv >= 26 && iv <= 29
  if (hazard) {
    const stripe = ((iu + iv) >> 2) & 1
    return stripe ? 0xb58d2a : 0x2d3138
  }
  const bolt = (iu === 3 || iu === 28) && (iv === 3 || iv === 12 || iv === 19 || iv === 28)
  const shade = seam ? 0.52 : bolt ? 1.28 : 1
  const r = Math.min(255, (92 * grain * shade) | 0)
  const g = Math.min(255, (100 * grain * shade) | 0)
  const b = Math.min(255, (112 * grain * shade) | 0)
  return (r << 16) | (g << 8) | b
}

export function sampleFloorTexture(
  floorKind: number,
  wx: number,
  wy: number,
  time: number,
  dist = 1,
): number {
  const fx = wx - Math.floor(wx)
  const fy = wy - Math.floor(wy)

  if (floorKind === FLOOR_NUKAGE) {
    const wave = Math.sin(wx * 5.2 + time * 2.6) * 0.5 + Math.cos(wy * 5.6 - time * 2.1) * 0.5
    const bubble = Math.sin((wx + wy) * 9 + time * 4) > 0.85 ? 1.25 : 1
    const g = Math.min(255, ((138 + wave * 42) * bubble) | 0)
    const r = Math.min(255, ((28 + wave * 12) * bubble) | 0)
    const b = Math.min(255, ((18 + wave * 8) * bubble) | 0)
    return (r << 16) | (g << 8) | b
  }

  if (floorKind === FLOOR_CARPET) {
    const weave = dist > 5 ? 0.92 : (Math.floor(wx * 6) + Math.floor(wy * 6)) % 2 === 0 ? 1 : 0.88
    return (((126 * weave) | 0) << 16) | (((26 * weave) | 0) << 8) | ((28 * weave) | 0)
  }

  if (floorKind === FLOOR_EXIT) {
    const d = Math.hypot(fx - 0.5, fy - 0.5)
    const ring = Math.sin(d * 18 - time * 6) * 0.5 + 0.5
    const r = (60 + ring * 185) | 0
    const g = (30 + ring * 80) | 0
    const b = (20 + ring * 30) | 0
    return (r << 16) | (g << 8) | b
  }

  // Distance-filtered tile seams so far floors stay smooth without moire flicker
  const tileX = Math.floor(wx * 2)
  const tileY = Math.floor(wy * 2)
  const tx = wx * 2 - tileX
  const ty = wy * 2 - tileY
  const isGrout = tx < 0.06 || ty < 0.06
  const grout = isGrout ? Math.min(1, 0.72 + dist * 0.05) : 1
  const tone = 0.88 + 0.12 * hash2(tileX, tileY)
  const r = (72 * tone * grout) | 0
  const g = (76 * tone * grout) | 0
  const b = (84 * tone * grout) | 0
  return (r << 16) | (g << 8) | b
}

export function sampleCeilingTexture(
  wx: number,
  wy: number,
  dist = 1,
): { color: number; emissive: boolean } {
  const fx = wx - Math.floor(wx)
  const fy = wy - Math.floor(wy)
  const tx = Math.floor(wx)
  const ty = Math.floor(wy)
  if (((tx + ty) & 1) === 0 && fx > 0.34 && fx < 0.66 && fy > 0.34 && fy < 0.66) {
    return { color: 0xd8e8ff, emissive: true }
  }
  const isBeam = fx < 0.09 || fy < 0.09
  const beam = isBeam ? Math.min(1, 0.68 + dist * 0.05) : 1
  const r = (46 * beam) | 0
  const g = (50 * beam) | 0
  const b = (58 * beam) | 0
  return { color: (r << 16) | (g << 8) | b, emissive: false }
}
