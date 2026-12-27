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

it('proje önerisi ve geçmiş talepten şablon', async () => {
  const { app } = uygulamaKur()
  const sunucu = await new Promise<ReturnType<typeof app.listen>>((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)) })
  const t = await tarayiciAc(true)
  try {
    const s = await t.newPage({ viewport: { width: 1280, height: 900 } })
    s.on('dialog', (d) => void d.accept())
    await s.route(/^https?:\/\/(?!localhost)/, (r) => r.abort())
    await s.route('**/api/ilceler*', (r) => r.fulfill({ json: [] }))
    await s.route('**/api/projeler', (r) => r.fulfill({ json: { zaman: '2026-12-01', projeler: ['Kuzey Depo', 'Mavi Köprü', 'Sahil ve Liman Yolu'] } }))
    await s.goto(`http://localhost:${(sunucu.address() as AddressInfo).port}`)

    // Yazdıkça süzülür, klavye ve fareyle seçilir; ikinci proje "ve" ile eklenir.
    const proje = s.getByRole('combobox', { name: 'Proje adı' })
    await proje.fill('kopru')
    await s.getByRole('option', { name: 'Mavi Köprü' }).click()
    expect(await proje.inputValue()).toBe('Mavi Köprü')
    await proje.pressSequentially(' ve sahil')
    await proje.press('Enter')
    expect(await proje.inputValue()).toBe('Mavi Köprü ve Sahil ve Liman Yolu')
    await s.getByText('Formdaki listede ilk proje seçilir: Mavi Köprü', { exact: true }).waitFor()

    // İki ay geriye gidip talebi kaydet, sonra şablon yap.
    await s.getByLabel('Önceki ay').click()
    await s.getByLabel('Önceki ay').click()
    const ayAdi = () => s.locator('.ay-secici strong').innerText()
    const eski = await ayAdi()
    await s.getByRole('button', { name: 'Tüm salılar' }).click()
    await s.getByLabel('Günlük toplam km').fill('61')
    await s.getByLabel('Tüketim').fill('0,07')
    await s.getByLabel('Yakıt fiyatı').fill('88,80')
    await s.getByRole('button', { name: 'Bu talebi geçmişe kaydet' }).click()
    await s.locator('.gecmis li').first().waitFor()
    await s.evaluate(() => localStorage.clear())
    await s.goto('about:blank')
    await s.goto(`http://localhost:${(sunucu.address() as AddressInfo).port}`)

    // Yeni açılışta son talep kendiliğinden şablon olur.
    await s.getByText('talebindeki düzene göre işaretlendi').waitFor()
    expect(await ayAdi()).not.toBe(eski)
    expect(await proje.inputValue()).toBe('Mavi Köprü ve Sahil ve Liman Yolu')
    expect(await s.getByLabel('Günlük toplam km').inputValue()).toBe('61')
    expect(await s.getByLabel('Yakıt fiyatı').inputValue()).toBe('88,80')
    const gunler = await s.locator('.gun[aria-pressed=true]').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')))
    expect(gunler.length).toBeGreaterThan(2)
    expect(gunler.every((g) => g!.includes('Salı'))).toBe(true)
    // Fiyat değişince uyarı kalkar.
    await s.getByLabel('Yakıt fiyatı').fill('90')
    expect(await s.getByText('talebinden geldi').count()).toBe(0)
    // Temizle her şeyi boşaltır, geçmişe dokunmaz; sayfa yenilenince de boş kalır.
    await s.getByRole('button', { name: 'Girilen bilgileri temizle' }).click()
    const bosMu = async () => {
      for (const ad of ['Günlük toplam km', 'Tüketim', 'Yakıt fiyatı']) expect(await s.getByLabel(ad).inputValue()).toBe('')
      expect(await proje.inputValue()).toBe('')
      expect(await s.locator('.gun[aria-pressed=true]').count()).toBe(0)
      expect(await s.locator('.gecmis li').count()).toBeGreaterThan(0)
    }
    await bosMu()
    await s.reload()
    await s.locator('.gecmis li').first().waitFor()
    await bosMu()
    await s.getByRole('button', { name: /geçmişten sil/ }).first().click()
    await s.getByText('sonraki ay hazır gelir').waitFor()
  } finally {
    await t.close()
    sunucu.close()
    sunucu.closeAllConnections()
  }
})
