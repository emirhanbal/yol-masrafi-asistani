import type { AddressInfo } from 'node:net'
import { expect, it } from 'vitest'
import { hafizaGuncelle } from '../server/depo.ts'
import { tarayiciAc } from '../server/form.ts'
import { uygulamaKur } from '../server/uygulama.ts'

// dist/ klasöründeki derlenmiş arayüzü dener; dış servis çağırmaz.
it('gün seçimi, onay kuralı ve telefon genişliği', async () => {
  hafizaGuncelle({
    km: '50', tuketim: '0,08', sonProjeler: ['ÖRNEK'],
    noktalar: [{ ad: 'Çok uzun adlı bir başlangıç noktası, Örnek Mahallesi', lat: 41, lon: 29 }, { ad: 'Bitiş', lat: 41.1, lon: 29.1 }],
  })
  const { app } = uygulamaKur()
  const sunucu = await new Promise<ReturnType<typeof app.listen>>((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)) })
  const t = await tarayiciAc(true)
  try {
    const s = await t.newPage({ viewport: { width: 390, height: 844 } })
    await s.route(/^https?:\/\/(?!localhost)/, (r) => r.abort())
    await s.route('**/api/ilceler*', (r) => r.fulfill({ json: [] }))
    await s.goto(`http://localhost:${(sunucu.address() as AddressInfo).port}`)
    await s.getByRole('button', { name: 'Tüm çarşambalar' }).click()
    const gun = await s.locator('.gun[aria-pressed=true]').count()
    expect(gun).toBeGreaterThan(2)
    await s.getByLabel('Yakıt fiyatı').fill('96,10')
    const toplam = () => s.locator('.toplam .gizli').innerText()
    const yakit = await toplam()
    await s.getByRole('button', { name: 'Tutarı elle yaz' }).first().click()
    await s.getByLabel('Tutar', { exact: true }).fill('100')
    expect(await toplam()).toBe(yakit)
    await s.getByRole('button', { name: 'Tutarı onayla' }).click()
    expect(await toplam()).not.toBe(yakit)
    await s.getByRole('button', { name: 'Haritadan hesapla' }).click()
    await s.locator('.noktalar li').first().waitFor()
    expect(await s.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  } finally {
    await t.close()
    sunucu.close()
    sunucu.closeAllConnections()
  }
})