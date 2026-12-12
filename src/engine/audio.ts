import { type ChildProcessByStdio, spawn } from "node:child_process"
import { existsSync } from "node:fs"
import { dirname, join } from "node:path"
import type { Writable } from "node:stream"
import { fileURLToPath } from "node:url"
import type { SoundEvent, SoundId } from "../game/types.ts"

export const SOUND_FILES: Record<SoundId, string> = {
  pistol: "dspistol.wav",
  shotgun: "dsshotgn.wav",
  chaingun: "dspistol.wav",
  barrel_explode: "dsbarexp.wav",
  door_open: "dsdoropn.wav",
  door_close: "dsdorcls.wav",
  door_locked: "dsnoway.wav",
  fireball_shoot: "dsfirsht.wav",
  fireball_hit: "dsfirxpl.wav",
  pickup_item: "dsitemup.wav",
  pickup_weapon: "dswpnup.wav",
  pickup_key: "dsgetpow.wav",
  player_pain: "dsplpain.wav",
  player_death: "dspldeth.wav",
  enemy_pain: "dspopain.wav",
  zombieman_death: "dspodth1.wav",
  imp_death: "dsbgdth1.wav",
  cacodemon_death: "dscacdth.wav",
  zombieman_sight: "dsposit1.wav",
  imp_sight: "dsbgsit1.wav",
  cacodemon_sight: "dscacsit.wav",
  exit_switch: "dsswtchn.wav",
}

export interface AudioPlayer {
  readonly enabled: boolean
  muted: boolean
  play: (event: SoundEvent) => void
  toggleMute: () => boolean
  dispose: () => void
}

const DEFAULT_SOUND_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "assets",
  "sounds",
)

// Persistent Windows WinMM waveOut polyphonic mixer daemon (compiled in-memory once at startup).
// Loads all WAV files from the directory into RAM and plays overlapping PCM voices with <2ms latency.
const WIN32_MIXER_PS = `
$ErrorActionPreference = 'SilentlyContinue'
$code = @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class DoomAudio {
  [StructLayout(LayoutKind.Sequential)]
  struct WAVEFORMATEX {
    public ushort wFormatTag;
    public ushort nChannels;
    public uint nSamplesPerSec;
    public uint nAvgBytesPerSec;
    public ushort nBlockAlign;
    public ushort wBitsPerSample;
    public ushort cbSize;
  }

  [StructLayout(LayoutKind.Sequential)]
  struct WAVEHDR {
    public IntPtr lpData;
    public uint dwBufferLength;
    public uint dwBytesRecorded;
    public IntPtr dwUser;
    public uint dwFlags;
    public uint dwLoops;
    public IntPtr lpNext;
    public IntPtr reserved;
  }

  [DllImport("winmm.dll")]
  static extern int waveOutOpen(out IntPtr hWaveOut, uint uDeviceID, ref WAVEFORMATEX lpFormat, IntPtr dwCallback, IntPtr dwInstance, uint dwFlags);
  [DllImport("winmm.dll")]
  static extern int waveOutPrepareHeader(IntPtr hWaveOut, ref WAVEHDR lpWaveOutHdr, uint uSize);
  [DllImport("winmm.dll")]
  static extern int waveOutWrite(IntPtr hWaveOut, ref WAVEHDR lpWaveOutHdr, uint uSize);
  [DllImport("winmm.dll")]
  static extern int waveOutUnprepareHeader(IntPtr hWaveOut, ref WAVEHDR lpWaveOutHdr, uint uSize);
  [DllImport("winmm.dll")]
  static extern int waveOutClose(IntPtr hWaveOut);
  [DllImport("winmm.dll")]
  static extern int waveOutSetVolume(IntPtr hWaveOut, uint dwVolume);

  const uint WAVE_MAPPER = 0xFFFFFFFF;
  const uint WHDR_DONE = 0x00000001;

  class SoundData {
    public WAVEFORMATEX fmt;
    public byte[] pcm;
  }

  static readonly Dictionary<string, SoundData> Bank = new Dictionary<string, SoundData>(StringComparer.OrdinalIgnoreCase);
  static int ActiveVoices = 0;

  public static void LoadDirectory(string dir) {
    if (!Directory.Exists(dir)) return;
    foreach (var path in Directory.GetFiles(dir, "*.wav")) {
      try {
        var data = ParseWav(File.ReadAllBytes(path));
        if (data != null) Bank[Path.GetFileName(path)] = data;
      } catch {}
    }
  }

  static SoundData ParseWav(byte[] raw) {
    if (raw.Length < 44) return null;
    if (Encoding.ASCII.GetString(raw, 0, 4) != "RIFF" || Encoding.ASCII.GetString(raw, 8, 4) != "WAVE") return null;
    WAVEFORMATEX fmt = new WAVEFORMATEX();
    bool hasFmt = false;
    byte[] pcm = null;
    int pos = 12;
    while (pos + 8 <= raw.Length) {
      string id = Encoding.ASCII.GetString(raw, pos, 4);
      int size = BitConverter.ToInt32(raw, pos + 4);
      int dataStart = pos + 8;
      if (size < 0 || dataStart + size > raw.Length) break;
      if (id == "fmt " && size >= 16) {
        fmt.wFormatTag = BitConverter.ToUInt16(raw, dataStart);
        fmt.nChannels = BitConverter.ToUInt16(raw, dataStart + 2);
        fmt.nSamplesPerSec = BitConverter.ToUInt32(raw, dataStart + 4);
        fmt.nAvgBytesPerSec = BitConverter.ToUInt32(raw, dataStart + 8);
        fmt.nBlockAlign = BitConverter.ToUInt16(raw, dataStart + 12);
        fmt.wBitsPerSample = BitConverter.ToUInt16(raw, dataStart + 14);
        fmt.cbSize = 0;
        hasFmt = (fmt.wFormatTag == 1);
      } else if (id == "data") {
        pcm = new byte[size];
        Buffer.BlockCopy(raw, dataStart, pcm, 0, size);
      }
      pos = dataStart + size + (size & 1);
    }
    if (!hasFmt || pcm == null || pcm.Length == 0) return null;
    return new SoundData { fmt = fmt, pcm = pcm };
  }

  public static void Play(string file, double volume) {
    SoundData s;
    if (!Bank.TryGetValue(file, out s)) return;
    if (Interlocked.Increment(ref ActiveVoices) > 16) {
      Interlocked.Decrement(ref ActiveVoices);
      return;
    }
    ThreadPool.QueueUserWorkItem(_ => {
      IntPtr hOut = IntPtr.Zero;
      GCHandle pinned = default(GCHandle);
      try {
        WAVEFORMATEX fmt = s.fmt;
        if (waveOutOpen(out hOut, WAVE_MAPPER, ref fmt, IntPtr.Zero, IntPtr.Zero, 0) != 0) return;
        double clamped = Math.Max(0.05, Math.Min(1.0, volume));
        uint ch = (uint)(clamped * 0xFFFF);
        waveOutSetVolume(hOut, (ch << 16) | ch);
        pinned = GCHandle.Alloc(s.pcm, GCHandleType.Pinned);
        WAVEHDR hdr = new WAVEHDR {
          lpData = pinned.AddrOfPinnedObject(),
          dwBufferLength = (uint)s.pcm.Length
        };
        uint hdrSize = (uint)Marshal.SizeOf(typeof(WAVEHDR));
        if (waveOutPrepareHeader(hOut, ref hdr, hdrSize) == 0) {
          if (waveOutWrite(hOut, ref hdr, hdrSize) == 0) {
            int waited = 0;
            while ((hdr.dwFlags & WHDR_DONE) == 0 && waited < 4000) {
              Thread.Sleep(10);
              waited += 10;
            }
          }
          waveOutUnprepareHeader(hOut, ref hdr, hdrSize);
        }
      } catch {} finally {
        if (hOut != IntPtr.Zero) waveOutClose(hOut);
        if (pinned.IsAllocated) pinned.Free();
        Interlocked.Decrement(ref ActiveVoices);
      }
    });
  }
}
'@
Add-Type -TypeDefinition $code -Language CSharp
[DoomAudio]::LoadDirectory($env:TUI_DOOM_SOUNDS)
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line -or $line -eq 'QUIT') { break }
  $parts = $line.Split('|')
  if ($parts.Length -ge 2) {
    $vol = 1.0
    [void][double]::TryParse($parts[1], [System.Globalization.CultureInfo]::InvariantCulture, [ref]$vol)
    [DoomAudio]::Play($parts[0], $vol)
  }
}
`

export function createNoopAudio(): AudioPlayer {
  const player: AudioPlayer = {
    enabled: false,
    muted: true,
    play() {},
    toggleMute() {
      player.muted = !player.muted
      return player.muted
    },
    dispose() {},
  }
  return player
}

export function createAudioPlayer(options: { muted?: boolean; soundDir?: string } = {}): AudioPlayer {
  const soundDir = options.soundDir ?? DEFAULT_SOUND_DIR
  if (!existsSync(soundDir)) {
    return createNoopAudio()
  }

  let proc: ChildProcessByStdio<Writable, null, null> | null = null
  let alive = true
  let muted = options.muted ?? false

  const startWin32Daemon = () => {
    try {
      const child = spawn(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-Command", WIN32_MIXER_PS],
        {
          env: { ...process.env, TUI_DOOM_SOUNDS: soundDir },
          stdio: ["pipe", "ignore", "ignore"],
          windowsHide: true,
        },
      )
      proc = child
      child.on("exit", () => {
        if (proc === child) proc = null
      })
      child.on("error", () => {
        if (proc === child) proc = null
      })
    } catch {
      proc = null
    }
  }

  if (process.platform === "win32") {
    startWin32Daemon()
  }

  const player: AudioPlayer = {
    enabled: true,
    get muted() {
      return muted
    },
    set muted(v: boolean) {
      muted = v
    },
    play(event: SoundEvent) {
      if (!alive || muted) {
        return
      }
      const file = SOUND_FILES[event.id]
      if (!file) {
        return
      }
      const volume = Math.max(0.05, Math.min(1, event.volume ?? 1))

      if (process.platform === "win32") {
        if (proc && !proc.killed && proc.stdin.writable) {
          proc.stdin.write(`${file}|${volume.toFixed(2)}\n`)
        }
        return
      }

      const fullPath = join(soundDir, file)
      if (!existsSync(fullPath)) {
        return
      }
      // Best-effort macOS / Linux non-blocking playback
      const cmd = process.platform === "darwin" ? "afplay" : "aplay"
      const args = process.platform === "darwin" ? ["-v", volume.toFixed(2), fullPath] : ["-q", fullPath]
      try {
        const child = spawn(cmd, args, { stdio: "ignore", detached: true })
        child.unref()
      } catch {
        // Audio unavailable on host
      }
    },
    toggleMute() {
      muted = !muted
      return muted
    },
    dispose() {
      alive = false
      if (proc && !proc.killed) {
        try {
          proc.stdin.write("QUIT\n")
          proc.stdin.end()
        } catch {
          // ignore
        }
        proc.kill()
        proc = null
      }
    },
  }

  return player
}
