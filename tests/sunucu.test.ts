import { adresOku } from '../server/ayar.ts'
import { request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { uygulamaKur } from '../server/uygulama.ts'
import { ilceleriCoz, ozetle, tabloCoz } from '../server/yakit.ts'

const satir = (t: string, a: string, b: string) =>
  `<tr><td>${t}</td>${[a, b].map((f) => `<td><span class="with-tax">${f}</span><span class="without-tax">1.00</span> TL/LT</td>`).join('')}</tr>`
const HTML = `<table><thead><tr><th>Tarih</th><th>V/Max Kurşunsuz 95</th><th>V/Pro Diesel</th></tr></thead><tbody>${satir('04.08.2026', '75.00', '-')}${satir('02.08.2026', '74.00', '-')}${satir('31.07.2026', '73.50', '-')}</tbody></table>`

describe('yakıt', () => {
  it('tabloyu KDV dahil okur, "-" atlanır', () =>
    expect(tabloCoz(HTML)).toEqual({ 'V/Max Kurşunsuz 95': { '2026-08-04': 7500, '2026-08-02': 7400, '2026-07-31': 7350 } }))
  it('eksik günlere önceki fiyatı taşır; en ucuz, en pahalı, ortalama', () => {
    const o = ozetle('x', tabloCoz(HTML)['V/Max Kurşunsuz 95']!, 2026, 8, '2026-08-05')
    expect(o.gunler.map((g) => [g.kurus, g.tasindi])).toEqual([[7350, true], [7400, false], [7400, true], [7500, false], [7500, true]])
    expect([o.enUcuz.kurus, o.enPahali.kurus, o.ortalamaKurus]).toEqual([7350, 7500, 7430])
  })
  it('ilçe listesi', () => expect(ilceleriCoz('<option value="03419">BESIKTAS</option>')).toEqual([{ id: '03419', ad: 'BESIKTAS' }]))
})

describe('sunucu', () => {
  const { app } = uygulamaKur()
  let sunucu: ReturnType<typeof app.listen>
  let taban = ''
  beforeAll(async () => {
    await new Promise<void>((r) => (sunucu = app.listen(0, '127.0.0.1', () => r())))
    taban = `http://127.0.0.1:${(sunucu.address() as AddressInfo).port}`
  })
  afterAll(() => void sunucu.close())
  const gonder = (yol: string, govde: unknown, method = 'POST') =>
    fetch(taban + yol, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(govde) })

  it('hafıza yazılır, projeler birikir', async () => {
    await gonder('/api/hafiza', { sonProjeler: ['DENEME A'] }, 'PUT')
    const h = await (await gonder('/api/hafiza', { sonProjeler: ['DENEME B'], km: '42' }, 'PUT')).json()
    expect(h.km).toBe('42')
    expect(h.projeler).toEqual(expect.arrayContaining(['DENEME A', 'DENEME B']))
  })
  it('başka siteden gelen istek reddedilir', async () => {
    expect((await fetch(`${taban}/api/hafiza`, { headers: { origin: 'https://kotu.example' } })).status).toBe(403)
    const kod = await new Promise((r) => request(`${taban}/api/hafiza`, { headers: { host: 'kotu.example' } }, (y) => r(y.statusCode)).end())
    expect(kod).toBe(403)
  })
  it('görsel yolu dışına çıkılamaz, yanlış dosya türü alınmaz', async () => {
    expect((await fetch(`${taban}/api/gorsel/..%2F..%2F.env`)).status).toBe(502)
    const f = new FormData()
    f.append('dosya', new Blob(['x'], { type: 'text/html' }), 'x.html')
    expect((await fetch(`${taban}/api/gorsel`, { method: 'POST', body: f })).ok).toBe(false)
  })
  it('eksik bilgiyle form başlamaz', async () => {
    const y = await gonder('/api/form/baslat', { hedef: 'sahte', gorselId: null, girdi: { yil: 2026, ay: 8, projeler: [], gunler: [], km: '', tuketim: '', litreKurus: 0, kalemler: [] } })
    expect((await y.json()).hata).toContain('Proje adını yaz')
  })
})

it('.env adresindeki "#" bölümü kesilmez', () => {
  const env = 'PORT=\n# açıklama\nFORM_URL=https://ornek.test/#/talep/masraf\r\nFORM_GIRIS_URL="https://ornek.test/#/giris?yol=masraf" # not\nBOS=\n'
  expect(adresOku(env, 'FORM_URL')).toBe('https://ornek.test/#/talep/masraf')
  expect(adresOku(env, 'FORM_GIRIS_URL')).toBe('https://ornek.test/#/giris?yol=masraf')
  expect(adresOku(env, 'BOS')).toBe('')
  expect(adresOku(env, 'YOK')).toBe('')
})
