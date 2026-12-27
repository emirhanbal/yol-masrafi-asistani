// Uydurma belgeleri PNG olarak üretir: npm run eval:gorseller
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { tarayiciAc } from '../server/form.ts'
import { ORNEKLER, type Ornek } from './ornekler.ts'

export const KLASOR = join(import.meta.dirname, 'gorseller')

function html(o: Ornek) {
  const b = o.belge
  const satir = ([a, c]: [string, string]) => `<div class="s"><span>${a}</span><b>${c}</b></div>`
  const fis = o.tur === 'otopark'
  return `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;padding:${fis ? '40px' : '0'};background:${fis ? '#8a8177' : '#f2f4f8'};width:max-content}
    .k{${fis ? "width:320px;background:#fbfaf4;padding:26px 22px;font:17px/1.7 'Courier New',monospace" : 'width:430px;background:#fff;padding:18px;font:15px/1.5 "Segoe UI",sans-serif'};color:#1b1b1b;${o.stil ?? ''}}
    h1{font-size:1.1em;text-align:center;margin:0 0 12px} .s{display:flex;justify-content:space-between;gap:16px}
    .g{display:grid;grid-template-columns:9.2em 1fr auto;gap:10px;padding:.5em 0;border-bottom:1px solid #e3e6ec} .g b{white-space:nowrap}
    small{display:block;text-align:center;color:#555;margin:0 0 10px}
  </style><div class="k"><h1>${b.baslik}</h1><small>${fis ? 'BİLGİ FİŞİ · UYDURMA ÖRNEKTİR' : 'Plaka: 00 ÖRN 000 · uydurma örnek'}</small>
  ${(b.satirlar ?? []).map(satir).join('')}
  ${(b.gecisler ?? []).map(([t, y, u]) => `<div class="g"><span>${t}</span><span>${y}</span><b>${u} TL</b></div>`).join('')}
  ${(b.alt ?? []).map(satir).join('')}
  ${b.not ? `<p>${b.not}</p>` : ''}</div>`
}

if (import.meta.main) {
  mkdirSync(KLASOR, { recursive: true })
  const t = await tarayiciAc(true)
  const s = await t.newPage({ deviceScaleFactor: 1.5 })
  for (const o of ORNEKLER) {
    await s.setContent(html(o))
    await s.locator('body').screenshot({ path: join(KLASOR, `${o.id}.png`) })
  }
  await t.close()
  console.log(`${ORNEKLER.length} görsel üretildi: ${KLASOR}`)
}
