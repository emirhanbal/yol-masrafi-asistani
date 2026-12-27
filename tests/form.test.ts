import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { writeFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { formVerisi } from '../shared/masraf.ts'
import { VERI } from '../server/ayar.ts'
import { FormDoldurucu, tiklanabilir, yerinde } from '../server/form.ts'
import { uygulamaKur } from '../server/uygulama.ts'

const { app } = uygulamaKur()
let taban = ''
let sunucu: ReturnType<typeof app.listen>
const gorsel = join(VERI, 'ornek.png')

beforeAll(async () => {
  writeFileSync(gorsel, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'))
  await new Promise<void>((r) => (sunucu = app.listen(0, '127.0.0.1', () => r())))
  taban = `http://localhost:${(sunucu.address() as AddressInfo).port}/sahte-form/`
})
afterAll(() => void sunucu.close())

const veri = (proje: string) =>
  formVerisi(
    {
      yil: 2026, ay: 8, projeler: [proje], gunler: ['2026-08-05', '2026-08-12', '2026-08-19', '2026-08-26'], km: '50', tuketim: '0,08', litreKurus: 9610,
      kalemler: [{ tur: 'hgs', tutarKurus: 174200, onayli: true }],
    },
    '2026-09-01',
  )

const bekle = async (kosul: () => boolean | Promise<boolean>) => {
  for (let i = 0; i < 100; i++) {
    if (await kosul()) return
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('Beklenen durum oluşmadı')
}

async function calistir(url: string, proje: string, projeSecimi?: string, projelerGeldi?: (l: string[]) => void, girisUrl?: string) {
  const f = new FormDoldurucu(projelerGeldi)
  const is = f.baslat({ url, ...(girisUrl ? { girisUrl } : {}), veri: veri(proje), gorselYolu: gorsel, sahte: true, gorunmez: true })
  await bekle(() => f.durum.asama === 'giris-bekliyor')
  // Girişi "kullanıcı" yapar; otomasyon giriş düğmesine basmaz.
  await new Promise((r) => setTimeout(r, 1200))
  expect(f.durum.asama).toBe('giris-bekliyor')
  await f.sayfa!.click('#giris button')
  if (projeSecimi) {
    await bekle(() => f.durum.asama === 'proje-sor')
    expect(f.durum.projeSecenekleri).toContain(projeSecimi)
    f.projeSec(projeSecimi)
  }
  const d = await is
  const sayfa = await f.sayfa!.evaluate(() => {
    const v = (id: string) => (document.getElementById(id) as HTMLInputElement).value
    const liste = (ad: string) => {
      const k = document.querySelector(`[data-liste=${ad}]`)!
      return k.querySelector('select')?.value ?? (k.querySelector('.acilir') as HTMLElement).dataset.deger
    }
    return {
      baslik: v('f1'), belgeNo: v('f5'), firma: v('f6'), tarih: v('f7'), tutar: v('f9'), aciklama: v('f11'),
      grup: liste('grup'), tip: liste('tip'), proje: liste('proje'), para: liste('para'),
      dosya: (document.getElementById('f10') as HTMLInputElement).files!.length,
      yasak: (window as unknown as { yasakTiklama: number }).yasakTiklama,
      acik: (document.getElementById('pencere') as HTMLDialogElement).open,
    }
  })
  await f.kapat()
  return { d, sayfa }
}

describe.concurrent('form doldurucu', () => {
  it('normal listelerle bütün alanları doldurur ve durur', async () => {
    const { d, sayfa } = await calistir(taban, 'örnek proje')
    expect(d, d.mesaj).toMatchObject({ asama: 'bitti' })
    expect(d.alanlar.filter((a) => a.durum === 'bulunamadi')).toEqual([])
    expect(sayfa).toMatchObject({
      baslik: 'Ağustos ayı örnek proje Ofis Günü Masrafı', grup: 'Ulaşım', tip: 'Aylık yol masrafı', proje: 'ÖRNEK PROJE', para: 'TL',
      belgeNo: '', firma: '', tarih: '2026-09-01', tutar: '3279,60', dosya: 1, yasak: 0, acik: true,
    })
    expect(sayfa.aciklama).toContain('TOPLAM = 3.279,60 TL')
  })
  it('özel açılır listeler ve metin tarih alanıyla da çalışır', async () => {
    const { d, sayfa } = await calistir(`${taban}?varyant=ozel`, 'DEMO KÖPRÜ')
    expect(d.alanlar.filter((a) => a.durum === 'bulunamadi')).toEqual([])
    expect(sayfa).toMatchObject({ proje: 'DEMO KÖPRÜ', grup: 'Ulaşım', tip: 'Aylık yol masrafı', para: 'TL', tarih: '01.09.2026', yasak: 0 })
  })
  it('ana sayfaya atan, seçimi silen ve listeyi parça parça yükleyen sitede de tamamlar', async () => {
    const { d, sayfa } = await calistir(`${taban}?varyant=zor#/masraf`, 'Sahil Yolu')
    expect(d, d.mesaj).toMatchObject({ asama: 'bitti' })
    expect(d.alanlar.filter((a) => a.durum === 'bulunamadi')).toEqual([])
    expect(sayfa).toMatchObject({ grup: 'Ulaşım', tip: 'Aylık yol masrafı', proje: 'Sahil Yolu', para: 'TL', yasak: 0 })
  })
  it('yalnızca menü bağlantısıyla geçilen sitede de masraf sayfasını kendisi açar', async () => {
    let liste: string[] = []
    const { d, sayfa } = await calistir(`${taban}?varyant=menu#/masraf`, 'Sahil Yolu', undefined, (l) => (liste = l))
    expect(d, d.mesaj).toMatchObject({ asama: 'bitti' })
    expect(sayfa).toMatchObject({ tip: 'Aylık yol masrafı', proje: 'Sahil Yolu', yasak: 0 })
    // Proje listesi doldururken sessizce öğrenilir; parça parça yüklense de tamdır.
    expect(liste).toHaveLength(76)
  })
  it('giriş ekranı arkada kalsa ve ana sayfada yüklenmeyen video olsa da takılmaz', async () => {
    const { d, sayfa } = await calistir(`${taban}?varyant=cerceve#/masraf`, 'Sahil Yolu')
    expect(d, d.mesaj).toMatchObject({ asama: 'bitti' })
    expect(sayfa).toMatchObject({ tip: 'Aylık yol masrafı', proje: 'Sahil Yolu', yasak: 0 })
  })
  it('sitenin yönlendiren giriş bağlantısıyla başlayınca da tamamlar', async () => {
    const { d, sayfa } = await calistir(`${taban}?varyant=cerceve#/masraf`, 'Sahil Yolu', undefined, undefined, `${taban}?varyant=cerceve#/login`)
    expect(d, d.mesaj).toMatchObject({ asama: 'bitti' })
    expect(sayfa).toMatchObject({ proje: 'Sahil Yolu', yasak: 0 })
  })
  it('proje listede yoksa kullanıcıya sorar', async () => {
    const { d, sayfa } = await calistir(taban, 'Olmayan', 'Onay Merkezi')
    expect(d, d.mesaj).toMatchObject({ asama: 'bitti' })
    expect(sayfa).toMatchObject({ proje: 'Onay Merkezi', yasak: 0 })
  })
})

describe('form uç noktası', () => {
  it('ilk yanıtta açılıyor der, ikinci isteği reddeder, vazgeçilebilir', async () => {
    const { app: a, form } = uygulamaKur({ gorunmezForm: true })
    const s = await new Promise<ReturnType<typeof a.listen>>((r) => { const x = a.listen(0, '127.0.0.1', () => r(x)) })
    const adres = `http://127.0.0.1:${(s.address() as AddressInfo).port}/api/form`
    const govde = { hedef: 'sahte', gorselId: null, girdi: { yil: 2026, ay: 8, projeler: ['A'], gunler: ['2026-08-05'], km: '50', tuketim: '0,08', litreKurus: 9610, kalemler: [] } }
    const gonder = (yol: string, g: unknown) => fetch(adres + yol, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(g) })
    expect((await (await gonder('/baslat', govde)).json()).asama).toBe('aciliyor')
    expect((await gonder('/baslat', govde)).ok).toBe(false)
    await bekle(() => form.durum.asama === 'giris-bekliyor')
    await gonder('/kapat', {})
    await new Promise((r) => setTimeout(r, 800))
    expect(form.durum.asama).toBe('bos')
    s.close()
  })
})

describe('tıklama kapısı', () => {
  it.each(['Ekle', '+ Ekle', 'Kaydet', 'Kaydet ve Çık', 'Onayla', 'Onaya Gönder', 'ONAY', 'Yeni Ekle', 'Submit', 'addEkle', 'saveKaydet', 'sendOnaya Gönder'])('"%s" yasak', (m) => expect(tiklanabilir(m)).toBe(false))
  it.each(['Talep Ekle', '+ Talep Ekle', 'addTalep Ekle', 'Masraf Talepleri'])('"%s" serbest', (m) => expect(tiklanabilir(m)).toBe(true))
  it('masraf sayfasında olup olmadığını # adreslerinde de anlar', () => {
    const hedef = 'https://ornek.test/#/talep/masraf'
    expect(yerinde('https://ornek.test/#/home', hedef)).toBe(false)
    expect(yerinde('https://ornek.test/#/talep/masraf?sayfa=1', hedef)).toBe(true)
    expect(yerinde('https://giris.ornek.test/#/talep/masraf', hedef)).toBe(false)
  })
})
