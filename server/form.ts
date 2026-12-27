// Playwright form doldurucu. Görünür tarayıcı açar, girişi kullanıcı yapar, alanları doldurur ve DURUR.
// Ekle / Kaydet / Onay düğmelerine basmaz, şifre alanının değerini okumaz.
import { chromium, type Browser, type ElementHandle, type Frame, type Page } from 'playwright'
import { sade } from '../shared/metin.ts'
import { kurusOku, kurusYaz } from '../shared/para.ts'
import { trTarih } from '../shared/takvim.ts'
import type { FormVerisi } from '../shared/masraf.ts'
import { izYaz } from './depo.ts'

export type AlanSonucu = { alan: string; durum: 'dolduruldu' | 'bos' | 'bulunamadi'; deger?: string; not?: string; yapi?: string }
export type FormDurumu = {
  asama: 'bos' | 'aciliyor' | 'giris-bekliyor' | 'ilerliyor' | 'proje-sor' | 'bitti' | 'hata'
  mesaj: string
  alanlar: AlanSonucu[]
  projeSecenekleri: string[]
  sahte: boolean
  sureMs: number
}
export type FormGirdisi = {
  url: string
  /** Sitenin "girişten sonra masraf sayfasına git" bağlantısı; varsa ilk bu açılır. */
  girisUrl?: string
  veri: FormVerisi; gorselYolu: string | null; sahte: boolean; gorunmez?: boolean }

/** Baştaki "+" ya da simge yazısı ("add") atılmış düğme adı. Simge yalnızca "Talep Ekle"nin önündeyse atılır. */
const dugmeAdi = (metin: string) => sade(metin).replace(/^[^\p{L}\p{N}]+/u, '').replace(/^(add\w*|plus)\s*(?=talep ekle$)/, '')

/** Tek güvenlik kapısı: bütün tıklamalar buradan geçer. */
const YASAK = /(^|\s)(ekle|kaydet|onay|onayla|onaya|gonder|submit|save|approve|add|tamamla|sil|delete)(\s|$)|(ekle|kaydet|onayla|gonder|tamamla)$/
export function tiklanabilir(metin: string): boolean {
  const m = dugmeAdi(metin)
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

const gercekSecenek = (m: string) => !!m && !/^(-+|seciniz.*|sec|yukleniyor.*|loading.*|sonuc yok.*|no (data|results).*)$/.test(sade(m))

/** Açık listenin bütün seçenekleri; kaydırdıkça yüklenen listelerde sona kadar iner, sonra başa döner. */
const acikListeyiOku = async (kare: Frame): Promise<string[]> =>
  (await kare.evaluate(async (SECENEK) => {
    const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms))
    const gorulen = new Set<string>()
    const topla = () => document.querySelectorAll(SECENEK).forEach((e) => e.getClientRects().length && gorulen.add((e.textContent ?? '').replace(/\s+/g, ' ').trim()))
    topla()
    let k = [...document.querySelectorAll(SECENEK)].find((e) => e.getClientRects().length)?.parentElement ?? null
    while (k && k !== document.body && !(k.scrollHeight > k.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(k).overflowY))) k = k.parentElement
    if (k && k !== document.body) {
      const son = Date.now() + 15_000
      for (let ayni = 0; ayni < 4 && Date.now() < son; ) {
        const [n, y] = [gorulen.size, k.scrollTop]
        k.scrollTop += Math.max(40, k.clientHeight * 0.8)
        await bekle(110)
        topla()
        ayni = gorulen.size === n && k.scrollTop === y ? ayni + 1 : 0
      }
      k.scrollTop = 0
      await bekle(150)
    }
    return [...gorulen]
  }, SECENEK)).filter(gercekSecenek)

const acikSecenekVar = (kare: Frame) => kare.evaluate((s) => [...document.querySelectorAll(s)].some((e) => e.getClientRects().length), SECENEK)

/** Alanda şu an görünen değer. Liste açıkken okunmaz; açık listedeki seçenek seçilmiş sanılmasın. */
async function secimDuruyor(kare: Frame, etiketler: string[], secilen: string, beklemeMs = 2000): Promise<boolean> {
  const son = Date.now() + beklemeMs
  do {
    // Site alanı yeniden çizmiş olabilir: her seferinde baştan bulunur.
    const el = await alan(kare, etiketler)
    const metinler = el
      ? await el.evaluate((e, SECENEK) => {
          if (e instanceof HTMLSelectElement) return [e.selectedOptions[0]?.text ?? '']
          if ([...document.querySelectorAll(SECENEK)].some((s) => s.getClientRects().length)) return []
          const l: string[] = []
          let k: Element | null = e
          for (let i = 0; i < 4 && k; i++, k = k.parentElement) {
            if (i && k.querySelectorAll('label').length > 1) break
            const y = document.createTreeWalker(k, NodeFilter.SHOW_TEXT)
            let m = ''
            while (y.nextNode()) if (!y.currentNode.parentElement?.closest(`${SECENEK}, option, script, style`)) m += ` ${y.currentNode.nodeValue}`
            l.push(m, ...[k, ...k.querySelectorAll('input')].map((x) => (x instanceof HTMLInputElement && x.type !== 'password' ? x.value : '')))
          }
          return l
        }, SECENEK)
      : []
    if (metinler.some((m) => sade(m).includes(sade(secilen)))) return true
    await kare.waitForTimeout(200)
  } while (Date.now() < son)
  return false
}

/** Açılır listeden seçer; bulamazsa görünen seçenekleri döner. */
async function listedenSec(kare: Frame, el: ElementHandle<Element>, istenen: string[], hepsi?: (l: string[]) => void, beklemeMs = 6000): Promise<{ secildi: string } | { secenekler: string[] }> {
  const son = Date.now() + beklemeMs
  if (await el.evaluate((e) => e.tagName === 'SELECT')) {
    let metinler: string[] = []
    do {
      const ham = await el.evaluate((e) => [...(e as HTMLSelectElement).options].map((o) => ({ v: o.index, m: o.text.trim(), bos: o.disabled || !o.value })))
      metinler = ham.filter((o) => !o.bos).map((o) => o.m)
      const s = ham.find((o) => eslesir(o.m, istenen).tam) ?? tekKismi(ham, (o) => o.m, istenen)
      if (hepsi && metinler.length) hepsi(metinler.filter(gercekSecenek))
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
  let okundu = false
  do {
    await kare.waitForTimeout(250)
    const adaylar: { h: ElementHandle<Element>; m: string }[] = []
    if (hepsi && !okundu && (await acikSecenekVar(kare))) {
      okundu = true
      metinler = await acikListeyiOku(kare)
      if (metinler.length) hepsi(metinler)
    }
    for (const h of await kare.$$(SECENEK)) {
      if (await h.isVisible()) adaylar.push({ h: h as ElementHandle<Element>, m: ((await h.textContent()) ?? '').trim() })
    }
    if (adaylar.length && !arandi && !okundu) metinler = adaylar.map((a) => a.m)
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
  // Önce arama temizlenir ve liste başka alana geçilerek kapatılır; Escape bütün talep penceresini kapatabilir.
  if (arandi) {
    await kare.evaluate(() => {
      const a = document.activeElement
      if (a instanceof HTMLInputElement && a.type !== 'password') a.select()
    })
    await kare.page().keyboard.press('Delete')
  }
  const baska = await alan(kare, ['Başlık'])
  if (baska) await guvenliTikla(baska, true).catch(() => {})
  await kare.waitForTimeout(200)
  if (await acikSecenekVar(kare)) await kare.page().keyboard.press('Escape')
  return { secenekler: [...new Set(metinler)].filter(gercekSecenek) }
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
  // Menüde aynı adlı bağlantı olabilir: sekme önce gelir.
  const oku = (e: Element) => (e instanceof HTMLInputElement ? e.value : (e.textContent ?? ''))
  for (const secici of ['[role=tab], .nav-tabs a, .tabs a', 'a, button, [role=tab], [role=button], [role=menuitem], li, span, input[type=button]']) {
    // Önce bütün yazılar tek seferde okunur: uzun sayfada öğe öğe sormak çok yavaş.
    const metinler = await kare.$$eval(secici, (l) => l.map((e) => (e instanceof HTMLInputElement ? e.value : (e.textContent ?? '')).slice(0, 200)))
    if (!metinler.some((m) => dugmeAdi(m) === sade(metin))) continue
    const ogeler = await kare.$$(secici)
    for (const [i, m] of metinler.entries()) {
      const h = ogeler[i] as ElementHandle<Element> | undefined
      if (!h || dugmeAdi(m) !== sade(metin)) continue
      // Arada sayfa değişmiş olabilir: yazı yeniden denetlenir.
      if (dugmeAdi(await h.evaluate(oku).catch(() => '')) === sade(metin) && (await h.isVisible().catch(() => false))) return h
    }
  }
  return null
}

/** Yüklenmemiş gömülü çerçeve (duyurudaki video gibi) hiç yanıt vermez; beklenmeden geçilir. */
async function sinirli<T>(is: Promise<T>, yedek: T, gecikti: () => void = () => {}, ms = 2000): Promise<T> {
  let z: NodeJS.Timeout | undefined
  const sure = new Promise<T>((r) => { z = setTimeout(() => { gecikti(); r(yedek) }, ms) })
  try {
    return await Promise.race([is, sure])
  } finally {
    clearTimeout(z)
  }
}

const ANA_SAYFA = /(home|dashboard|anasayfa|main|index)\/?$/i
const GIRIS_SAYFASI = /login|sign-?in|giris|oauth|sso|otp|verify/i
const girisSayfasinda = (adres: string) => {
  const u = new URL(adres)
  return GIRIS_SAYFASI.test((u.pathname + u.hash).split('?')[0]!)
}
/** Yerel ize yazılacak sayfa adı: site adı, sorgu ve kod benzeri parçalar atılır. */
const sayfaAdi = (adres: string) => {
  const u = new URL(adres)
  return (u.pathname + u.hash).split('?')[0]!.split('/').filter((p) => /^[a-z-]{2,30}$/i.test(p)).slice(0, 4).join('/') || 'kok'
}
const anaSayfada = (adres: string) => {
  const u = new URL(adres)
  return ANA_SAYFA.test((u.pathname + u.hash).split('?')[0]!)
}

/** Adres masraf sayfasını mı gösteriyor? "#/yol" biçimindeki adresleri de karşılaştırır. */
export function yerinde(simdi: string, hedef: string): boolean {
  const yol = (u: URL) => (u.pathname + u.hash.split('?')[0]).replace(/\/+$/, '')
  const [a, b] = [new URL(simdi), new URL(hedef)]
  return a.origin === b.origin && yol(a).startsWith(yol(b))
}

export class FormDoldurucu {
  #projelerGeldi: (l: string[], sahte: boolean) => void
  constructor(projelerGeldi: (l: string[], sahte: boolean) => void = () => {}) {
    this.#projelerGeldi = projelerGeldi
  }
  durum: FormDurumu = { asama: 'bos', mesaj: '', alanlar: [], projeSecenekleri: [], sahte: false, sureMs: 0 }
  sayfa: Page | null = null
  #tarayici: Browser | null = null
  #projeSecildi: ((s: string | null) => void) | null = null
  /** Kapatılıp yeniden başlatılan bir çalışmanın eskisi durumu ezmesin. */
  #sira = 0
  /** Girişten masraf sayfasına geçiş adımları (adres yazılmaz); takılırsa nedeni izden anlaşılır. */
  #gecis: string[] = []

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
    this.#gecis = []
    try {
      await this.#tarayiciyiKapat()
      this.#tarayici = await tarayiciAc(!!g.gorunmez)
      const baglam = await this.#tarayici.newContext({ viewport: null, locale: 'tr-TR' })
      this.sayfa = await baglam.newPage()
      await this.sayfa.goto(g.girisUrl || g.url, { waitUntil: 'domcontentloaded', timeout: 45_000 })
      this.#ilerle('giris-bekliyor', 'Açılan tarayıcıda giriş yap. Gerisini ben sürdüreceğim.')
      const kare = await this.#formaGit(g.url, () => (dolumBas = performance.now()))
      this.#ilerle('ilerliyor', 'Alanlar dolduruluyor')
      await this.#doldur(kare, g, g.veri)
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
        gecis: this.#gecis,
        adimlar: this.durum.alanlar.map(({ alan, durum, not, yapi }) => ({ alan, durum, not, yapi })),
      })
    }
    return this.durum
  }

  /** Giriş > masraf talepleri sayfası > sekme > Talep Ekle. Kullanıcı elle ilerlerse kaldığı yerden sürer. */
  async #formaGit(url: string, girisBitti: () => void): Promise<Frame> {
    const son = Date.now() + 10 * 60_000
    let sekmeZamani = 0
    let girisGoruldu = false
    let donus = 0
    let sonDonus = 0
    let adres = ''
    let adresZamani = 0
    let basildi = 0
    let sifreAdresi = ''
    const yanitsiz = () => not('yanitsiz-cerceve')
    const bas = Date.now()
    const sonNotlar: string[] = []
    // Takılma olursa hangi sayfada ve kaçıncı saniyede olduğu izden okunur.
    const not = (s: string) => {
      const sayfa = this.sayfa && !this.sayfa.isClosed() ? sayfaAdi(this.sayfa.url()) : '-'
      if (sonNotlar.slice(-4).includes(s + sayfa) || this.#gecis.length >= 60) return
      sonNotlar.push(s + sayfa)
      this.#gecis.push(`${Math.round((Date.now() - bas) / 1000)}s ${sayfa}: ${s}`)
    }
    while (Date.now() < son) {
      const sayfa = this.sayfa
      if (!sayfa || sayfa.isClosed()) throw new Error('Tarayıcı kapatıldı')
      try {
        const simdi = sayfa.url()
        // Yalnızca şifre alanının görünüp görünmediğine bakılır; değeri okunmaz.
        const kareler = await Promise.all(sayfa.frames().map(async (f) => ({ f, sifre: await sinirli<boolean | null>(f.locator('input[type=password]').first().isVisible().catch(() => false), null, yanitsiz) })))
        if (sayfa.url() !== simdi) continue
        // Bazı siteler giriş ekranını sayfa değişince de arkada bırakır. Bu yüzden şifre kutusu tek başına yetmez, adrese de bakılır.
        const sifreVar = kareler.some((k) => k.sifre)
        const girisEkrani = sifreVar && (!girisGoruldu || girisSayfasinda(simdi) || (simdi === sifreAdresi && !anaSayfada(simdi)))
        if (girisEkrani) {
          if (!girisGoruldu || girisSayfasinda(simdi)) sifreAdresi = simdi
          girisGoruldu = true
          not('sifre-ekrani')
          // Yanlış şifre gibi durumlarda deneme hakkı giriş bitmeden tükenmesin.
          donus = 0
          // Girişten önce basılmış bir düğme, giriş sonrasında geçişi durdurmasın.
          basildi = 0
          sekmeZamani = 0
        } else {
          if (sifreVar) not('sifre-kutusu-kalmis')
          if (girisGoruldu && anaSayfada(simdi) && !yerinde(simdi, url)) {
            not('ana-sayfa')
            basildi = 0
          }
          const saglam = kareler.filter((k) => k.sifre !== null).map((k) => k.f)
          for (const f of saglam) {
            if (await sinirli(alan(f, ['DocumentNumber', 'Document Number']), null, yanitsiz)) {
              if (!basildi) girisBitti()
              not('form-acik')
              return f
            }
          }
          if (simdi !== adres) [adres, adresZamani] = [simdi, Date.now()]
          if (!basildi && donus < DONUS_SINIRI && !yerinde(simdi, url)) {
            // Giriş sonrası ana sayfaya düşüldü. Site oturumu kurarken bizi geri atabilir; bu yüzden birkaç kez denenir.
            if (Date.now() - adresZamani > 1000 && Date.now() - sonDonus > 2500) {
              const engel = await this.#gecisEngeli(sayfa, url)
              if (engel) not(`engel:${engel}`)
              else {
                sonDonus = Date.now()
                if (girisGoruldu) girisBitti()
                this.#ilerle('ilerliyor', 'Masraf sayfasına geçiliyor')
                not(await this.#masrafSayfasinaGec(sayfa, url, donus++).catch((h: Error) => `olmadi:${h.name}`))
                if (donus === DONUS_SINIRI) this.#ilerle('ilerliyor', 'Masraf sayfasını açamadım. Sen aç, gerisini sürdüreceğim.')
              }
            }
          } else if (Date.now() - basildi > 8000) {
            if (yerinde(simdi, url)) not('masraf-sayfasi')
            for (const f of saglam) {
              const ekle = await sinirli(metniGorunen(f, 'Talep Ekle'), null, yanitsiz, 5000)
              const sekme = Date.now() - sekmeZamani > 4000 ? await sinirli(metniGorunen(f, 'Masraf Talepleri'), null, yanitsiz, 5000) : null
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

  /** Sayfa değiştirmeye engel varsa adını döner. Giriş ya da kod ekranında kullanıcının işi bölünmez; ana sayfada engel aranmaz. */
  async #gecisEngeli(sayfa: Page, url: string): Promise<string | null> {
    const u = new URL(sayfa.url())
    if (u.origin !== new URL(url).origin) return 'baska-site'
    if (girisSayfasinda(sayfa.url())) return 'giris-sayfasi'
    if (anaSayfada(sayfa.url())) return null
    return sayfa.evaluate(() => {
      const a = document.activeElement
      const kod = document.querySelector('input[autocomplete=one-time-code], input[name*=otp i]')
      if (kod?.getClientRects().length) return 'kod-alani'
      return a instanceof HTMLInputElement && a.value && a.getClientRects().length ? 'yaziyor' : null
    })
  }

  /** Masraf sayfasına geçmenin yolları; biri tutmazsa sıradaki denenir. Kullanılan yolun adını döner. */
  async #masrafSayfasinaGec(sayfa: Page, url: string, deneme: number): Promise<string> {
    const yol = deneme % 4
    if (yol === 0) {
      // Kullanıcının yaptığı gibi menü bağlantısı; menü kapalıysa bağlantı görünmez ama yine çalışır.
      const h = await sayfa.evaluateHandle((hedef) => [...document.querySelectorAll('a[href]')].find((a) => (a as HTMLAnchorElement).href.replace(/\/+$/, '') === hedef.replace(/\/+$/, '')) ?? null, url)
      const bag = h.asElement() as ElementHandle<Element> | null
      if (bag) {
        if (await bag.isVisible()) await guvenliTikla(bag)
        else if (tiklanabilir((await bag.textContent()) ?? '')) await bag.evaluate((e) => (e as HTMLElement).click())
        return 'menu-baglantisi'
      }
    }
    if (yol <= 1) {
      await sayfa.evaluate((hedef) => { location.href = hedef }, url)
      return 'adres'
    }
    if (yol === 2) {
      const menu = await metniGorunen(sayfa.mainFrame(), 'Masraf Talepleri')
      if (menu) {
        await guvenliTikla(menu)
        return 'menu-yazisi'
      }
    }
    await sayfa.goto(url, { waitUntil: 'domcontentloaded' })
    await sayfa.reload({ waitUntil: 'domcontentloaded' })
    return 'yeniden-yukleme'
  }

  async #doldur(kare: Frame, g: FormGirdisi, v: FormVerisi) {
    // Aynı alan yeniden yazılırsa eski sonucun yerine geçer.
    const ekle = (a: AlanSonucu) => {
      const l = this.durum.alanlar
      this.durum = { ...this.durum, alanlar: l.some((x) => x.alan === a.alan) ? l.map((x) => (x.alan === a.alan ? a : x)) : [...l, a] }
    }
    // Site, bir alan değişince başka alanı sıfırlayabilir: en sonda hepsi yeniden denetlenir.
    const denetle: { ad: string; duruyor: () => Promise<boolean>; yeniden: () => Promise<unknown> }[] = []

    const yaz = async (ad: string, etiketler: string[], adaylar: string[], dogru: (s: string) => boolean, gosterim = adaylar[0]!) => {
      const el = await alan(kare, etiketler)
      if (!el) return ekle({ alan: ad, durum: 'bulunamadi', not: 'Alan sayfada bulunamadı' })
      const y = await metinYaz(el, adaylar, dogru)
      if (y !== null && !denetle.some((x) => x.ad === ad)) {
        denetle.push({
          ad,
          duruyor: async () => { const e = await alan(kare, etiketler); return !!e && dogru(await degerOku(e)) },
          yeniden: () => yaz(ad, etiketler, adaylar, dogru, gosterim),
        })
      }
      ekle(y === null ? { alan: ad, durum: 'bulunamadi', deger: gosterim, not: 'Değer yazılamadı' } : { alan: ad, durum: 'dolduruldu', deger: gosterim })
    }
    const sec = async (ad: string, etiketler: string[], istenen: string[]) => {
      const r = await this.#secVeDogrula(kare, etiketler, istenen)
      ekle({ alan: ad, ...r.sonuc })
      if (r.secildi && !denetle.some((x) => x.ad === ad)) {
        denetle.push({ ad, duruyor: () => secimDuruyor(kare, etiketler, r.secildi!, 600), yeniden: () => sec(ad, etiketler, [r.secildi!]) })
      }
    }

    await yaz('Başlık', ['Başlık'], [v.baslik], (s) => s === v.baslik)
    await sec('Masraf Grubu', ['Masraf Grubu'], [v.masrafGrubu])
    await sec('Masraf Tipi', ['Masraf Tipi', 'Masraf Türü'], [v.masrafTipi])
    const proje = await this.#projeAlani(kare, v.proje, ekle, (l) => this.#projelerGeldi(l, g.sahte))
    if (proje) denetle.push({ ad: 'Proje', duruyor: () => secimDuruyor(kare, PROJE, proje, 600), yeniden: () => sec('Proje', PROJE, [proje]) })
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

    this.#ilerle('ilerliyor', 'Alanlar son kez denetleniyor')
    for (let tur = 0; tur < 3; tur++) {
      await kare.waitForTimeout(700)
      let bozuk = 0
      for (const a of denetle) {
        if (await a.duruyor()) continue
        bozuk++
        await a.yeniden()
      }
      if (!bozuk) return
    }
    for (const a of denetle) {
      if (!(await a.duruyor())) ekle({ alan: a.ad, durum: 'bulunamadi', not: 'Site değeri sildi; elle gir' })
    }
  }

  /** Seçer, sonra alanda gerçekten göründüğünü denetler; görünmüyorsa yeniden dener. */
  async #secVeDogrula(kare: Frame, etiketler: string[], istenen: string[], hepsi?: (l: string[]) => void): Promise<{ sonuc: Omit<AlanSonucu, 'alan'>; secildi?: string; secenekler?: string[] }> {
    let yapi = ''
    let deger = istenen[0]!
    for (let deneme = 0; deneme < 3; deneme++) {
      const el = await alan(kare, etiketler)
      if (!el) return { sonuc: { durum: 'bulunamadi', not: 'Alan sayfada bulunamadı' } }
      // Yalnızca HTML yapısı (etiket, sınıf, rol); sorun olursa yerel ize yazılır.
      yapi = await el.evaluate((e) => [e.tagName, e.className, e.getAttribute('role')].map(String).join(' | ').slice(0, 160))
      const r = await listedenSec(kare, el, istenen, deneme ? undefined : hepsi)
      if (!('secildi' in r)) return { sonuc: { durum: 'bulunamadi', deger, not: 'Listede yok', yapi }, secenekler: r.secenekler }
      deger = r.secildi
      if (await secimDuruyor(kare, etiketler, r.secildi)) return { sonuc: { durum: 'dolduruldu', deger }, secildi: r.secildi }
    }
    return { sonuc: { durum: 'bulunamadi', deger, not: 'Seçim sitede görünmüyor; kontrol et', yapi } }
  }

  async #projeAlani(kare: Frame, proje: string, ekle: (a: AlanSonucu) => void, hepsi: (l: string[]) => void): Promise<string | undefined> {
    let r = await this.#secVeDogrula(kare, PROJE, [proje], hepsi)
    if (r.secenekler) {
      this.durum = { ...this.durum, asama: 'proje-sor', mesaj: `"${proje}" listede yok. Hangisini seçeyim?`, projeSecenekleri: r.secenekler }
      const secim = await new Promise<string | null>((c) => (this.#projeSecildi = c))
      this.durum = { ...this.durum, asama: 'ilerliyor', mesaj: 'Alanlar dolduruluyor', projeSecenekleri: [] }
      r = secim ? await this.#secVeDogrula(kare, PROJE, [secim]) : { sonuc: { durum: 'bulunamadi', deger: proje, not: 'Tarayıcıda elle seç' } }
    }
    ekle({ alan: 'Proje', ...r.sonuc })
    return r.secildi
  }
}

const PROJE = ['Proje', 'Proje Adı']
const DONUS_SINIRI = 8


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
