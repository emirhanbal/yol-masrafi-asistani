// Demo için uygulamayı uydurma verilerle gezer, ekran görüntülerini ve imleç yerlerini kaydeder.
// Çalıştırma: node video/cek.ts   (ardından: node video/uret.mjs)
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import type { Locator } from 'playwright'

const VERI = join(import.meta.dirname, '..', 'data', 'video')
rmSync(VERI, { recursive: true, force: true })
process.env.VERI_KLASORU = VERI
const { uygulamaKur } = await import('../server/uygulama.ts')
const { tarayiciAc } = await import('../server/form.ts')
const { ayar } = await import('../server/ayar.ts')
const { projeListesiYaz } = await import('../server/depo.ts')
projeListesiYaz(['ÖRNEK PROJE', 'ÖRNEK KÖPRÜ', 'DEMO KÖPRÜ', 'DEMO KÖPRÜ BAKIM', 'Mavi Vadi', 'Sahil Yolu'])

const CIKTI = join(import.meta.dirname, 'assets', 'ekran')
mkdirSync(CIKTI, { recursive: true })
const G = 1360
const Y = 765
type Kare = { dosya: string; x: number; y: number }
const sahneler: Record<string, Kare[]> = {}
let hatirlatmaAcik = false

const { app, form } = uygulamaKur({
  gorunmezForm: true,
  // Çekim, bilgisayardaki gerçek hatırlatmaya dokunmaz.
  zamanlayici: { destek: true, acikMi: async () => hatirlatmaAcik, ac: async () => { hatirlatmaAcik = true }, kapat: async () => { hatirlatmaAcik = false }, dene: async () => {} },
})
const sunucu = await new Promise<ReturnType<typeof app.listen>>((r) => {
  const s = app.listen(0, '127.0.0.1', () => r(s))
})
const t = await tarayiciAc(true)
const s = await t.newPage({ viewport: { width: G, height: Y }, deviceScaleFactor: 1.6 })
await s.goto(`http://localhost:${(sunucu.address() as AddressInfo).port}`)
await s.waitForTimeout(900)

async function kare(sahne: string, hedef: Locator, bekle = 700) {
  await s.waitForTimeout(bekle)
  const k = (await hedef.boundingBox())!
  const l = (sahneler[sahne] ??= [])
  const dosya = `${sahne}-${l.length + 1}.jpg`
  await s.screenshot({ path: join(CIKTI, dosya), type: 'jpeg', quality: 92 })
  l.push({ dosya, x: (k.x + Math.min(k.width / 2, 160)) / G, y: Math.min(0.96, (k.y + k.height / 2) / Y) })
}
const kaydir = (l: Locator, pay = 24) => l.evaluate((e, p) => scrollTo({ top: e.getBoundingClientRect().top + scrollY - p }), pay)
const bolum = (n: number) => s.locator('.bolum').nth(n - 1)
const dugme = (name: string | RegExp) => s.getByRole('button', { name })

// Örnek hep Ağustos 2026: fişler o aya ait.
const simdi = new Date()
for (let i = (simdi.getFullYear() - 2026) * 12 + simdi.getMonth() - 7; i > 0; i--) await s.getByLabel('Önceki ay').click()
await s.getByRole('combobox', { name: 'Proje adı' }).fill('örn')
await kare('gunler', s.getByRole('option', { name: 'ÖRNEK PROJE' }))
await s.getByRole('option', { name: 'ÖRNEK PROJE' }).click()
await kaydir(bolum(1))
await kare('gunler', dugme('Tüm çarşambalar'))
await dugme('Tüm çarşambalar').click()
await kare('gunler', dugme(/^12\.08\.2026/))

await kaydir(bolum(3))
await dugme('Haritadan hesapla').click()
for (const q of ['Kadıköy İskelesi', 'Maslak']) {
  await s.getByLabel('Adres ya da yer adı').fill(q)
  await s.getByRole('button', { name: 'Ara', exact: true }).click()
  await s.locator('.sonuclar button').first().click({ timeout: 20_000 })
}
await kare('harita', dugme('Rotayı hesapla'), 1500)
await dugme('Rotayı hesapla').click()
await s.locator('.rota-sonuc').waitFor({ timeout: 25_000 })
await kare('harita', dugme('Bu mesafeyi kullan'), 1500)
await dugme('Bu mesafeyi kullan').click()
await dugme('Haritayı kapat').click()

await kaydir(bolum(4))
await s.getByLabel('Tüketim').fill('0,08')
await s.locator('option[value="03419"]').waitFor({ state: 'attached', timeout: 15_000 })
await s.getByLabel('İlçe').selectOption('03419')
await kare('yakit', dugme('Ayın fiyatlarını getir'))
await dugme('Ayın fiyatlarını getir').click()
await s.locator('.fiyat-secimi').waitFor({ timeout: 20_000 })
await dugme(/Ortalama/).click()
await kare('yakit', dugme(/Ortalama/), 1200)

await kaydir(bolum(5))
await kare('fis', dugme('HGS görseli ekle'))
for (const [tur, f] of [['HGS', 'h02'], ['Otopark', 'o04']] as const) {
  const [d] = await Promise.all([s.waitForEvent('filechooser'), dugme(`${tur} görseli ekle`).click()])
  await d.setFiles(join(import.meta.dirname, '..', 'eval', 'gorseller', `${f}.png`))
  await s.locator('.fis').nth(tur === 'HGS' ? 0 : 1).waitFor()
}
if (ayar.geminiAnahtar) {
  await kare('fis', s.locator('.fis').first(), 300)
  await s.waitForFunction(() => document.querySelectorAll('.fis').length === 2 && !document.querySelector('.taraniyor'), null, { timeout: 120_000 })
} else {
  // Anahtar yoksa tutarlar elle yazılır; video metni de buna göre değişir.
  await s.getByLabel('Tutar', { exact: true }).nth(0).fill('190,00')
  await s.getByLabel('Tutar', { exact: true }).nth(1).fill('153,00')
}
await kare('fis', dugme('Tutarı onayla').first())
await dugme('Tutarı onayla').first().click()
await dugme('Tutarı onayla').first().click()
await kare('fis', s.locator('.toplam'), 1200)

await kaydir(bolum(5))
await kare('form', dugme('Sahte formda dene'), 300)
await dugme('Sahte formda dene').click()
while (!form.sayfa || form.durum.asama !== 'giris-bekliyor') await s.waitForTimeout(100)
await form.sayfa.setViewportSize({ width: G, height: Y })
await form.sayfa.waitForTimeout(500)
const formKare = async () => {
  const l = sahneler.form!
  const dosya = `form-${l.length + 1}.jpg`
  await form.sayfa!.screenshot({ path: join(CIKTI, dosya), type: 'jpeg', quality: 92 })
  l.push({ dosya, x: 0.5, y: 0.45 })
}
await formKare()
await form.sayfa.click('#giris button')
const asama = (): string => form.durum.asama
while (asama() !== 'bitti') {
  if (asama() === 'hata') throw new Error(form.durum.mesaj)
  await s.waitForTimeout(200)
}
await formKare()
await s.waitForTimeout(1200)
await s.locator('.form-durum').scrollIntoViewIfNeeded()
await kare('form', s.locator('.form-durum'))

s.on('dialog', (d) => void d.accept())
await dugme('Bu talebi geçmişe kaydet').click()
await s.locator('.gecmis li').waitFor()
await s.evaluate(() => scrollTo(0, 0))
await kare('gecmis', dugme('Şablon yap'))
await dugme('Şablon yap').click()
await kaydir(bolum(2), 90)
await kare('gecmis', s.getByText('talebindeki düzene göre işaretlendi'), 900)

const anahtar = s.getByRole('switch', { name: 'Ayın son iş günü hatırlat' })
await anahtar.evaluate((e) => e.scrollIntoView({ block: 'center' }))
await kare('hatirlatma', anahtar)
await anahtar.click()
await s.getByText('Sıradaki:').waitFor()
await kare('hatirlatma', anahtar)

writeFileSync(join(import.meta.dirname, 'assets', 'sahneler.json'), JSON.stringify({ yapayZeka: !!ayar.geminiAnahtar, sahneler }, null, 2))
await form.kapat()
await t.close()
sunucu.close()
sunucu.closeAllConnections()
console.log('Ekranlar hazır:', Object.entries(sahneler).map(([a, l]) => `${a} ${l.length}`).join(', '))
