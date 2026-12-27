// Arka plan müziği: telif sorunu olmasın diye notalardan sentezlenir (hazır kayıt kullanılmaz).
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

export function muzikYaz(saniye) {
  const HIZ = 44100
  const n = Math.ceil(saniye * HIZ)
  const sol = new Float32Array(n)
  const sag = new Float32Array(n)
  const hz = (midi) => 440 * 2 ** ((midi - 69) / 12)
  const vurus = 60 / 104
  const ses = (bas, sure, midi, guc, yer, tini) => {
    const b = Math.floor(bas * HIZ)
    const son = Math.min(n, b + Math.floor(sure * HIZ))
    const w = (2 * Math.PI * hz(midi)) / HIZ
    for (let i = b; i < son; i++) {
      const t = (i - b) / HIZ
      const kalan = (son - i) / HIZ
      const v = tini(w * (i - b), t) * guc * Math.min(1, t / 0.012) * Math.min(1, kalan / 0.06)
      sol[i] += v * (1 - yer)
      sag[i] += v * yer
    }
  }
  const tel = (f, t) => (Math.sin(f) + 0.35 * Math.sin(2 * f) + 0.12 * Math.sin(3 * f)) * Math.exp(-t * 4.2)
  const yastik = (f, t) => (Math.sin(f) + 0.3 * Math.sin(2.003 * f)) * Math.min(1, t / 0.5)
  const bas = (f, t) => (Math.sin(f) + 0.2 * Math.sin(2 * f)) * Math.exp(-t * 2.2)
  // I - V - vi - IV, re majör
  const akorlar = [[62, 66, 69], [57, 61, 64], [59, 62, 66], [55, 59, 62]]
  const ARPEJ = [0, 1, 2, 1, 0, 2, 1, 2]
  const olcu = vurus * 4
  for (let o = 0; o * olcu < saniye; o++) {
    const a = akorlar[o % 4]
    const t0 = o * olcu
    a.forEach((m, i) => ses(t0, olcu, m, 0.035, 0.3 + i * 0.2, yastik))
    if (o > 0) for (let k = 0; k < 4; k += 2) ses(t0 + k * vurus, vurus * 1.8, a[0] - 24, 0.2, 0.5, bas)
    ARPEJ.forEach((x, k) => ses(t0 + (k * vurus) / 2, 0.7, a[x] + 12 + (o % 8 > 3 && k === 7 ? 12 : 0), 0.13, k % 2 ? 0.7 : 0.3, tel))
    if (o > 1) for (let k = 0; k < 8; k++) {
      // Yumuşak zil; sabit tohumlu gürültü
      const b = Math.floor((t0 + (k * vurus) / 2) * HIZ)
      let r = 1234 + k
      for (let i = 0; i < 2200 && b + i < n; i++) {
        r = (r * 16807) % 2147483647
        const v = (r / 1073741823.5 - 1) * 0.022 * Math.exp(-i / 420) * (k % 2 ? 1 : 0.5)
        sol[b + i] += v
        sag[b + i] += v
      }
    }
  }
  const buf = Buffer.alloc(44 + n * 4)
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22)
  buf.writeUInt32LE(HIZ, 24); buf.writeUInt32LE(HIZ * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40)
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.tanh(sol[i]) * 30000), 44 + i * 4)
    buf.writeInt16LE(Math.round(Math.tanh(sag[i]) * 30000), 46 + i * 4)
  }
  writeFileSync(join(import.meta.dirname, 'assets', 'muzik.wav'), buf)
}
