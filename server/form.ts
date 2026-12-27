// Playwright form doldurucu. Görünür tarayıcı açar, girişi kullanıcı yapar, alanları doldurur ve DURUR.
// Ekle / Kaydet / Onay düğmelerine basmaz, şifre alanının değerini okumaz.
import { chromium, type Browser, type ElementHandle, type Frame, type Page } from 'playwright'
import { kurusOku, kurusYaz } from '../shared/para.ts'
import { trTarih } from '../shared/takvim.ts'
import type { FormVerisi } from '../shared/masraf.ts'
import { izYaz } from './depo.ts'

export type AlanSonucu = { alan: string; durum: 'dolduruldu' | 'bos' | 'bulunamadi'; deger?: string; not?: string }
export type FormDurumu = {
  asama: 'bos' | 'aciliyor' | 'giris-bekliyor' | 'ilerliyor' | 'proje-sor' | 'bitti' | 'hata'
  mesaj: string
  alanlar: AlanSonucu[]
  projeSecenekleri: string[]
  sahte: boolean
  sureMs: number
}
export type FormGirdisi = { url: string; veri: FormVerisi; gorselYolu: string | null; sahte: boolean; gorunmez?: boolean }

export const sade = (s: string) =>
  s.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').replace(/[*:]/g, '').replace(/\s+/g, ' ').trim()

/** Tek güvenlik kapısı: bütün tıklamalar buradan geçer. */
const YASAK = /(^|\s)(ekle|kaydet|onay|onayla|onaya|gonder|submit|save|approve|add|tamamla|sil|delete)(\s|$)/
export function tiklanabilir(metin: string): boolean {
  const m = sade(metin).replace(/^\+\s*/, '')
  return m === 'talep ekle' || !YASAK.test(m)
}

async function guvenliTikla(el: ElementHandle<Element>, secenekMi = false) {
  const metinler = await el.evaluate((e) => {
    const d = e.closest('button, [role=button], a, input') ?? e
    const deger = d instanceof HTMLInputElement && /button|submit/.test(d.type) ? d.value : ''
    return [d.textContent, d.getAttribute('aria-label'), d.getAttribute('title'), deger].map((m) => (m ?? '').trim()).filter(Boolean)
  })
  // Liste seçeneğinin adı serbest metindir ("Onay Projesi" gibi); düğme değildir.
  if (!secenekMi && !metinler.every(tiklanabilir)) throw new Error(`Güvenlik: "${(metinler[0] ?? '').slice(0, 40)}" düğmesine basılmaz`)
  await el.click({ timeout: 5000 })
}

/** Sayfada, etiketi verilen metin olan alanın denetimini bulur. */
function alanBul({ etiketler, dosya }: { etiketler: string[]; dosya: boolean }): Element | null {
  const sade = (s: string | null) =>
    (s ?? '').toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').replace(/[*:]/g, '').replace(/\s+/g, ' ').trim()
  const gorunur = (e: Element) => {
    const k = e.getBoundingClientRect()
    return k.width > 0 && k.height > 0 && getComputedStyle(e).visibility !== 'hidden'
  }
  const DENETIM =
    'input:not([type=hidden]):not([type=password]):not([type=file]), select, textarea, [contenteditable=true], [role=combobox], [aria-haspopup=listbox], .select2-selection, .ant-select-selector, .ng-select-container, .k-dropdown, .k-picker, .dx-dropdowneditor, .choices, .ts-control'
  const uygun = (e: Element) => (dosya ? e.matches('input[type=file]') : e.matches(DENETIM) && gorunur(e))
  const denetimler = (k: Element) => [...k.querySelectorAll(dosya ? 'input[type=file]' : DENETIM)].filter(uygun)
  const hedef = etiketler.map(sade)

  // Liste sayfasındaki "Başlık", "Proje" sütunlarıyla karışmasın: DocumentNumber'ı içeren form alanına in.
  const hepsi = [...document.querySelectorAll('label, span, div, td, th, p, legend, dt, strong, b, h6')]
  const metniOlan = (kok: Element, m: string[]) =>
    hepsi.filter((e) => kok.contains(e) && gorunur(e) && e.childElementCount <= 2 && m.includes(sade(e.textContent)))
  let kok: Element = document.body
  const capa = metniOlan(document.body, ['documentnumber', 'document number'])[0] ?? [...document.querySelectorAll('[placeholder], [aria-label]')].find((e) => /document ?number/i.test(`${e.getAttribute('placeholder')} ${e.getAttribute('aria-label')}`))
  for (let e: Element | null | undefined = capa; e; e = e.parentElement) {
    if (e.querySelectorAll('input:not([type=hidden]), select, textarea').length >= 6) {
      const m = sade(e.textContent)
      if (e.tagName === 'FORM' || e.getAttribute('role') === 'dialog' || (m.includes('aciklama') && m.includes('baslik'))) {
        kok = e
        break
      }
    }
  }

  // 1) label for / içinde
  for (const l of metniOlan(kok, hedef)) {
    const lab = l.closest('label') ?? l
    const id = lab.getAttribute('for')
    const bagli = id ? document.getElementById(id) : lab.querySelector('input, select, textarea')
    if (bagli && uygun(bagli)) return bagli
    // 2) etiketten sonra gelen ilk denetim, en yakın ortak kutuda
    let ust: Element | null = l
    for (let i = 0; i < 6 && ust && kok.contains(ust); i++, ust = ust.parentElement) {
      const d = denetimler(ust).filter((x) => l.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING)
      if (d.length) return d[0]!
    }
  }
  // 3) aria-label / placeholder / name
  for (const d of denetimler(kok)) {
    if (['aria-label', 'placeholder', 'name', 'id', 'title'].some((a) => hedef.includes(sade(d.getAttribute(a))))) return d
  }
  const tek = dosya ? denetimler(kok) : []
  return tek.length === 1 ? tek[0]! : null
}

async function alan(kare: Frame, etiketler: string[], dosya = false) {
  const h = await kare.evaluateHandle(alanBul, { etiketler, dosya })
  return h.asElement() as ElementHandle<Element> | null
}

const SECENEK =
  '[role=option], .select2-results__option, .ant-select-item-option, .ng-option, .k-list-item, .dx-list-item, .dropdown-item, .choices__item--choice, .ts-dropdown .option, [role=listbox] li'

const eslesir = (metin: string, istenen: string[]) => {
  const m = sade(metin)
  const i = istenen.map(sade)
  return { tam: i.includes(m), kismi: i.some((x) => x.length > 2 && m.includes(x)) }
}

/** Açılır listeden seçer; bulamazsa görünen seçenekleri döner. */
async function listedenSec(kare: Frame, el: ElementHandle<Element>, istenen: string[], beklemeMs = 6000): Promise<{ secildi: string } | { secenekler: string[] }> {
  const son = Date.now() + beklemeMs
  if (await el.evaluate((e) => e.tagName === 'SELECT')) {
    let metinler: string[] = []
    do {
      const ham = await el.evaluate((e) => [...(e as HTMLSelectElement).options].map((o) => ({ v: o.index, m: o.text.trim(), bos: o.disabled || !o.value })))
      metinler = ham.filter((o) => !o.bos).map((o) => o.m)
      const s = ham.find((o) => eslesir(o.m, istenen).tam) ?? tekKismi(ham, (o) => o.m, istenen)
      if (s) {
        await el.selectOption({ index: s.v })
        return { secildi: s.m }
      }
      await kare.waitForTimeout(300)
    } while (Date.now() < son)
    return { secenekler: metinler }
  }

  await guvenliTikla(el, true)
  let metinler: string[] = []
  let arandi = false
  do {
    await kare.waitForTimeout(250)
    const adaylar: { h: ElementHandle<Element>; m: string }[] = []
    for (const h of await kare.$$(SECENEK)) {
      if (await h.isVisible()) adaylar.push({ h: h as ElementHandle<Element>, m: ((await h.textContent()) ?? '').trim() })
    }
    if (adaylar.length && !arandi) metinler = adaylar.map((a) => a.m)
    const s = adaylar.find((a) => eslesir(a.m, istenen).tam) ?? tekKismi(adaylar, (a) => a.m, istenen)
    if (s) {
      await guvenliTikla(s.h, true)
      return { secildi: s.m }
    }
    // Uzun listelerde arama kutusu: odaktaki metin alanına yaz (Enter'a basılmaz).
    if (!arandi && (adaylar.length || Date.now() > son - beklemeMs / 2)) {
      arandi = true
      const yazilabilir = await kare.evaluate(() => {
        const a = document.activeElement as HTMLInputElement | null
        return !!a && a.tagName === 'INPUT' && !a.readOnly && a.type !== 'password'
      })
      if (yazilabilir) await kare.page().keyboard.type(istenen[0]!, { delay: 25 })
    }
  } while (Date.now() < son)
  await kare.page().keyboard.press('Escape')
  return { secenekler: [...new Set(metinler)].filter(Boolean) }
}

/** Kısmi eşleşme yalnızca tek adaysa kabul edilir; belirsizse kullanıcıya sorulur. */
function tekKismi<T>(l: T[], metin: (x: T) => string, istenen: string[]): T | undefined {
  const k = l.filter((x) => eslesir(metin(x), istenen).kismi)
  return k.length === 1 ? k[0] : undefined
}

const degerOku = (el: ElementHandle<Element>) => el.evaluate((e) => ('value' in e ? String((e as HTMLInputElement).value) : (e.textContent ?? '')))

async function metinYaz(el: ElementHandle<Element>, adaylar: string[], dogru: (okunan: string) => boolean): Promise<string | null> {
  for (const a of adaylar) {
    try {
      await el.fill(a, { timeout: 3000 })
      await el.evaluate((e) => (e as HTMLElement).blur())
      if (dogru(await degerOku(el))) return a
      // Maskeli alanlar fill'i yok sayabilir: tuş tuş yaz.
      await el.fill('', { timeout: 3000 })
      await el.type(a, { delay: 20, timeout: 8000 })
      await el.evaluate((e) => (e as HTMLElement).blur())
      if (dogru(await degerOku(el))) return a
    } catch {
      // sıradaki biçimi dene
    }
  }
  return null
}

const metniGorunen = async (kare: Frame, metin: string) => {
  const hepsi = await kare.$$('a, button, [role=tab], [role=button], [role=menuitem], li, span, input[type=button]')
  for (const h of hepsi) {
    const m = await h.evaluate((e) => (e.tagName === 'INPUT' ? (e as HTMLInputElement).value : (e.textContent ?? ''))).catch(() => '')
    if (sade(m).replace(/^\+\s*/, '') === sade(metin) && (await h.isVisible().catch(() => false))) return h as ElementHandle<Element>
  }
  return null
}

export class FormDoldurucu {
  durum: FormDurumu = { asama: 'bos', mesaj: '', alanlar: [], projeSecenekleri: [], sahte: false, sureMs: 0 }
  sayfa: Page | null = null
  #tarayici: Browser | null = null
  #projeSecildi: ((s: string | null) => void) | null = null
  /** Kapatılıp yeniden başlatılan bir çalışmanın eskisi durumu ezmesin. */
  #sira = 0

  #ilerle(asama: FormDurumu['asama'], mesaj: string) {
    this.durum = { ...this.durum, asama, mesaj }
  }

  get mesgul() {
    return !['bos', 'bitti', 'hata'].includes(this.durum.asama)
  }

  projeSec(secim: string | null) {
    this.#projeSecildi?.(secim)
    this.#projeSecildi = null
  }

  async #tarayiciyiKapat() {
    this.projeSec(null)
    const t = this.#tarayici
    this.#tarayici = null
    this.sayfa = null
    await t?.close().catch(() => {})
  }

  async kapat() {
    this.#sira++
    await this.#tarayiciyiKapat()
    this.durum = { asama: 'bos', mesaj: '', alanlar: [], projeSecenekleri: [], sahte: false, sureMs: 0 }
  }

  async baslat(g: FormGirdisi): Promise<FormDurumu> {
    // Durum hemen değişir: arayüz ilk yanıtta "açılıyor" görmeli, ikinci tıklama da engellenmeli.
    const sira = ++this.#sira
    this.durum = { asama: 'aciliyor', mesaj: 'Tarayıcı açılıyor', alanlar: [], projeSecenekleri: [], sahte: g.sahte, sureMs: 0 }
    const bas = performance.now()
    let dolumBas = bas
    try {
      await this.#tarayiciyiKapat()
      this.#tarayici = await tarayiciAc(!!g.gorunmez)
      const baglam = await this.#tarayici.newContext({ viewport: null, locale: 'tr-TR' })
      this.sayfa = await baglam.newPage()
      await this.sayfa.goto(g.url, { waitUntil: 'domcontentloaded', timeout: 45_000 })
      this.#ilerle('giris-bekliyor', 'Açılan tarayıcıda giriş yap. Gerisini ben sürdüreceğim.')
      const kare = await this.#formaGit(g.url, () => (dolumBas = performance.now()))
      this.#ilerle('ilerliyor', 'Alanlar dolduruluyor')
      await this.#doldur(kare, g)
      const eksik = this.durum.alanlar.filter((a) => a.durum === 'bulunamadi').length
      this.#ilerle('bitti', eksik ? `${eksik} alanı dolduramadım; tarayıcıda elle tamamla. Kontrol edip "Ekle"ye sen bas.` : 'Form dolu. Kontrol et ve "Ekle"ye sen bas.')
    } catch (h) {
      if (sira !== this.#sira) return this.durum
      const kapandi = !this.#tarayici?.isConnected() || !this.sayfa || this.sayfa.isClosed()
      this.#ilerle('hata', kapandi ? 'Tarayıcı kapatıldı.' : (h as Error).message.split('\n')[0]!)
    } finally {
      if (sira === this.#sira) this.durum = { ...this.durum, sureMs: Math.round(performance.now() - dolumBas) }
      // Değerler değil, yalnızca alanların durumu ize yazılır.
      izYaz({
        tur: 'form',
        sureMs: this.durum.sureMs,
        basarili: this.durum.asama === 'bitti',
        sahte: g.sahte,
        adimlar: this.durum.alanlar.map(({ alan, durum }) => ({ alan, durum })),
      })
    }
    return this.durum
  }

  /** Giriş > masraf talepleri sayfası > sekme > Talep Ekle. Kullanıcı elle ilerlerse kaldığı yerden sürer. */
  async #formaGit(url: string, girisBitti: () => void): Promise<Frame> {
    const son = Date.now() + 10 * 60_000
    let sekmeZamani = 0
    let girisGoruldu = false
    let geriDonuldu = false
    let basildi = 0
    while (Date.now() < son) {
      const sayfa = this.sayfa
      if (!sayfa || sayfa.isClosed()) throw new Error('Tarayıcı kapatıldı')
      try {
        // Yalnızca şifre alanının görünüp görünmediğine bakılır; değeri okunmaz.
        const sifreVar = (await Promise.all(sayfa.frames().map((f) => f.locator('input[type=password]').first().isVisible().catch(() => false)))).some(Boolean)
        if (sifreVar) {
          girisGoruldu = true
        } else {
          for (const f of sayfa.frames()) {
            if (await alan(f, ['DocumentNumber', 'Document Number'])) {
              if (!basildi) girisBitti()
              return f
            }
          }
          if (Date.now() - basildi > 8000) {
            for (const f of sayfa.frames()) {
              const ekle = await metniGorunen(f, 'Talep Ekle')
              const sekme = Date.now() - sekmeZamani > 4000 ? await metniGorunen(f, 'Masraf Talepleri') : null
              // Önce sekme; sekme bir kez açıldıktan sonra Talep Ekle.
              if (sekme && !sekmeZamani) {
                girisBitti()
                this.#ilerle('ilerliyor', '"Masraf Talepleri" açılıyor')
                await guvenliTikla(sekme)
                sekmeZamani = Date.now()
                await sayfa.waitForTimeout(600)
                break
              }
              if (ekle) {
                this.#ilerle('ilerliyor', '"Talep Ekle" açılıyor')
                await guvenliTikla(ekle)
                basildi = Date.now()
                break
              }
              if (sekme) {
                await guvenliTikla(sekme)
                sekmeZamani = Date.now()
                break
              }
            }
            // Giriş sonrası ana sayfaya düşüldüyse masraf adresine bir kez dön.
            const ayniSite = new URL(sayfa.url()).origin === new URL(url).origin
            const kodIstiyor = await sayfa.locator('input[autocomplete=one-time-code], input[name*=otp i], input[name*=code i]').first().isVisible().catch(() => false)
            if (girisGoruldu && !geriDonuldu && !sekmeZamani && !basildi && ayniSite && !kodIstiyor) {
              geriDonuldu = true
              await sayfa.waitForTimeout(3000)
              if (!(await metniGorunen(sayfa.mainFrame(), 'Masraf Talepleri'))) await sayfa.goto(url, { waitUntil: 'domcontentloaded' })
            }
          }
        }
      } catch (h) {
        if (String(h).includes('Güvenlik')) throw h
        // Sayfa geçişi sırasında eleman kaybolabilir; yeniden dene.
      }
      await sayfa.waitForTimeout(500).catch(() => {})
    }
    throw new Error('Form 10 dakika içinde açılmadı')
  }

  async #doldur(kare: Frame, g: FormGirdisi) {
    const v = g.veri
    const ekle = (a: AlanSonucu) => (this.durum = { ...this.durum, alanlar: [...this.durum.alanlar, a] })

    const yaz = async (ad: string, etiketler: string[], adaylar: string[], dogru: (s: string) => boolean, gosterim = adaylar[0]!) => {
      const el = await alan(kare, etiketler)
      if (!el) return ekle({ alan: ad, durum: 'bulunamadi', not: 'Alan sayfada bulunamadı' })
      const y = await metinYaz(el, adaylar, dogru)
      ekle(y === null ? { alan: ad, durum: 'bulunamadi', deger: gosterim, not: 'Değer yazılamadı' } : { alan: ad, durum: 'dolduruldu', deger: gosterim })
    }
    const sec = async (ad: string, etiketler: string[], istenen: string[]) => {
      const el = await alan(kare, etiketler)
      if (!el) return ekle({ alan: ad, durum: 'bulunamadi', not: 'Alan sayfada bulunamadı' })
      const r = await listedenSec(kare, el, istenen)
      ekle('secildi' in r ? { alan: ad, durum: 'dolduruldu', deger: r.secildi } : { alan: ad, durum: 'bulunamadi', deger: istenen[0]!, not: 'Listede yok' })
    }

    await yaz('Başlık', ['Başlık'], [v.baslik], (s) => s === v.baslik)
    await sec('Masraf Grubu', ['Masraf Grubu'], [v.masrafGrubu])
    await sec('Masraf Tipi', ['Masraf Tipi'], [v.masrafTipi])
    await this.#projeAlani(kare, v.proje, ekle)
    // Boş kalması istenen alanlara dokunulmaz.
    ekle({ alan: 'DocumentNumber', durum: 'bos' })
    ekle({ alan: 'Firma Adı', durum: 'bos' })

    const tr = trTarih(v.tarih)
    const rakam = (s: string) => s.replace(/\D/g, '')
    await yaz('Tarih', ['Tarih'], [tr, v.tarih, tr.replaceAll('.', '/')], (s) => [rakam(tr), rakam(v.tarih)].includes(rakam(s).slice(0, 8)), tr)
    await sec('Para Birimi', ['Para Birimi'], [v.paraBirimi, 'TRY', '₺', 'Türk Lirası', 'TRL'])
    const tutar = kurusYaz(v.toplamKurus)
    await yaz('Toplam Tutar', ['Toplam Tutar'], [tutar.replaceAll('.', ''), (v.toplamKurus / 100).toFixed(2), tutar], (s) => kurusOku(s) === v.toplamKurus, `${tutar} TL`)

    if (!g.gorselYolu) ekle({ alan: 'Doküman', durum: 'bos', not: 'Görsel seçilmedi' })
    else {
      const el = await alan(kare, ['Doküman', 'Döküman', 'Dosya'], true)
      if (el) {
        await el.setInputFiles(g.gorselYolu)
        ekle({ alan: 'Doküman', durum: 'dolduruldu', deger: 'İlk seçilen görsel' })
      } else ekle({ alan: 'Doküman', durum: 'bulunamadi', not: 'Yükleme alanı bulunamadı' })
    }
    const duz = (s: string) => s.replace(/\s+/g, ' ').trim()
    await yaz('Açıklama', ['Açıklama'], [v.aciklama], (s) => duz(s) === duz(v.aciklama), v.aciklama)
  }

  async #projeAlani(kare: Frame, proje: string, ekle: (a: AlanSonucu) => void) {
    const el = await alan(kare, ['Proje', 'Proje Adı'])
    if (!el) return ekle({ alan: 'Proje', durum: 'bulunamadi', not: 'Alan sayfada bulunamadı' })
    let r = await listedenSec(kare, el, [proje])
    if (!('secildi' in r)) {
      const secenekler = r.secenekler
      this.durum = { ...this.durum, asama: 'proje-sor', mesaj: `"${proje}" listede yok. Hangisini seçeyim?`, projeSecenekleri: secenekler }
      const secim = await new Promise<string | null>((c) => (this.#projeSecildi = c))
      this.durum = { ...this.durum, asama: 'ilerliyor', mesaj: 'Alanlar dolduruluyor', projeSecenekleri: [] }
      if (secim) r = await listedenSec(kare, (await alan(kare, ['Proje', 'Proje Adı'])) ?? el, [secim])
    }
    ekle('secildi' in r ? { alan: 'Proje', durum: 'dolduruldu', deger: r.secildi } : { alan: 'Proje', durum: 'bulunamadi', deger: proje, not: 'Tarayıcıda elle seç' })
  }
}

/** Önce bilgisayardaki Chrome, sonra Edge, en son Playwright'ın kendi tarayıcısı. */
export async function tarayiciAc(gorunmez: boolean): Promise<Browser> {
  const ortak = { headless: gorunmez, args: gorunmez ? [] : ['--start-maximized'] }
  for (const channel of ['chrome', 'msedge', undefined]) {
    try {
      return await chromium.launch(channel ? { ...ortak, channel } : ortak)
    } catch {
      // sıradakini dene
    }
  }
  throw new Error('Tarayıcı bulunamadı. Google Chrome kur ya da "npx playwright install chromium" çalıştır.')
}
