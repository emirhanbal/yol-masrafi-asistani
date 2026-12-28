import { randomUUID } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import express, { type NextFunction, type Request, type Response } from 'express'
import multer from 'multer'
import { z } from 'zod'
import { formVerisi, hesapla } from '../shared/masraf.ts'
import { bugun } from '../shared/takvim.ts'
import { belgeOku, type ModelCagrisi } from './agent.ts'
import { ayar, GORSELLER, KOK } from './ayar.ts'
import { gecmiseEkle, gecmisOku, gecmistenSil, hafizaGuncelle, hafizaOku, izleriOku, projeListesiOku, projeListesiYaz } from './depo.ts'
import { FormDoldurucu } from './form.ts'
import { SAAT, sonrakiGun, windowsZamanlayici, type Zamanlayici } from './hatirlatma.ts'
import { adresAra, rotaHesapla } from './harita.ts'
import { ilceler, yakitFiyatlari } from './yakit.ts'

const MIME: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.pdf': 'application/pdf' }

const Tarih = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const Tur = z.enum(['hgs', 'otopark'])
const AyAlani = { yil: z.coerce.number().int().min(2011).max(2100), ay: z.coerce.number().int().min(1).max(12) }
const Girdi = z.object({
  ...AyAlani,
  projeler: z.array(z.string().trim().min(1).max(120)).max(10),
  gunler: z.array(Tarih).max(31),
  km: z.string().max(20),
  tuketim: z.string().max(20),
  litreKurus: z.number().int().min(0).max(1_000_000),
  kalemler: z.array(z.object({ tur: Tur, tutarKurus: z.number().int().min(0).max(100_000_000), onayli: z.boolean() })).max(100),
})
const NoktaAlani = z.object({ ad: z.string().max(300), lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) })

const gorselYolu = (id: string) => {
  if (!/^[0-9a-f-]{36}\.(png|jpg|jpeg|webp|pdf)$/.test(id)) throw new Error('Geçersiz görsel')
  const yol = join(GORSELLER, id)
  if (!existsSync(yol)) throw new Error('Görsel bulunamadı; yeniden yükle')
  return yol
}

/** Fişler kişisel veridir: 60 günden eski yüklemeler silinir. */
function eskiGorselleriSil() {
  for (const ad of readdirSync(GORSELLER)) {
    const yol = join(GORSELLER, ad)
    if (Date.now() - statSync(yol).mtimeMs > 60 * 86_400_000) rmSync(yol)
  }
}

export function uygulamaKur(secenek: { cagri?: ModelCagrisi; gorunmezForm?: boolean; zamanlayici?: Zamanlayici } = {}) {
  const zamanlayici = secenek.zamanlayici ?? windowsZamanlayici
  eskiGorselleriSil()
  const app = express()
  // Sahte formdaki örnek projeler gerçek listeye karışmaz.
  const form = new FormDoldurucu((l, sahte) => { if (!sahte) projeListesiYaz(l) })
  app.disable('x-powered-by')

  // Yalnızca bu bilgisayardaki uygulama konuşabilsin (DNS rebinding ve başka sitelerden istek engeli).
  app.use((q, s, n) => {
    const yerel = /^(localhost|127\.0\.0\.1)(:\d+)?$/
    const kaynak = q.headers.origin
    if (!yerel.test(q.headers.host ?? '') || (kaynak && !yerel.test(kaynak.replace(/^https?:\/\//, '')))) {
      s.status(403).json({ hata: 'Yalnızca yerel erişim' })
      return
    }
    n()
  })
  app.use(express.json({ limit: '200kb' }))

  app.get('/api/durum', (_q, s) => {
    s.json({ okumaVar: !!(ayar.geminiAnahtar || secenek.cagri), formUrlVar: !!ayar.formUrl, model: ayar.model })
  })
  app.get('/api/hafiza', (_q, s) => void s.json(hafizaOku()))
  app.put('/api/hafiza', (q, s) => void s.json(hafizaGuncelle(q.body)))
  app.get('/api/projeler', (_q, s) => void s.json(projeListesiOku()))
  app.get('/api/gecmis', (_q, s) => void s.json(gecmisOku()))
  app.post('/api/gecmis', (q, s) => void s.json(gecmiseEkle(Girdi.parse(q.body))))
  app.delete('/api/gecmis/:id', (q, s) => void s.json(gecmistenSil(q.params.id)))
  const hatirlatma = async () => ({ destek: zamanlayici.destek, acik: zamanlayici.destek && (await zamanlayici.acikMi()), sonraki: sonrakiGun(bugun()), saat: SAAT })
  app.get('/api/hatirlatma', async (_q, s) => void s.json(await hatirlatma()))
  app.put('/api/hatirlatma', async (q, s) => {
    const { acik } = z.object({ acik: z.boolean() }).parse(q.body)
    if (!zamanlayici.destek) throw new Error('Hatırlatma yalnızca Windows’ta çalışır')
    if (acik !== (await zamanlayici.acikMi())) await (acik ? zamanlayici.ac() : zamanlayici.kapat())
    s.json(await hatirlatma())
  })
  app.post('/api/hatirlatma/dene', async (_q, s) => {
    if (!(await hatirlatma()).acik) throw new Error('Önce hatırlatmayı aç')
    await zamanlayici.dene()
    s.json(await hatirlatma())
  })
  app.get('/api/izler', (_q, s) => void s.json(izleriOku()))

  app.get('/api/ilceler', async (q, s) => {
    s.json(await ilceler(z.string().regex(/^\d\d$/).parse(q.query.il)))
  })
  app.get('/api/yakit', async (q, s) => {
    const p = z.object({ ...AyAlani, il: z.string().regex(/^\d\d$/), ilce: z.string().regex(/^\d{3,8}$/), yakit: z.string().max(60) }).parse(q.query)
    s.json(await yakitFiyatlari(p))
  })
  app.get('/api/adres', async (q, s) => {
    s.json(await adresAra(z.string().trim().min(3).max(200).parse(q.query.q)))
  })
  app.post('/api/rota', async (q, s) => {
    const p = z.object({ noktalar: z.array(NoktaAlani).min(2).max(10), donus: z.boolean() }).parse(q.body)
    s.json(await rotaHesapla(p.noktalar, p.donus))
  })

  const yukle = multer({
    storage: multer.diskStorage({ destination: GORSELLER, filename: (_q, f, cb) => cb(null, randomUUID() + extname(f.originalname).toLowerCase()) }),
    limits: { fileSize: 10 * 1024 * 1024, files: 20 },
    fileFilter: (_q, f, cb) => {
      if (MIME[extname(f.originalname).toLowerCase()] === f.mimetype) cb(null, true)
      else cb(new Error('Yalnızca PNG, JPG, WEBP ya da PDF yükle'))
    },
  })
  app.post('/api/gorsel', yukle.array('dosya', 20), (q, s) => {
    s.json((q.files as Express.Multer.File[]).map((f) => ({ id: f.filename, ad: Buffer.from(f.originalname, 'latin1').toString('utf8') })))
  })
  app.get('/api/gorsel/:id', (q, s) => s.sendFile(gorselYolu(q.params.id), { dotfiles: 'allow' }))
  app.delete('/api/gorsel/:id', (q, s) => {
    rmSync(gorselYolu(q.params.id))
    s.json({ tamam: true })
  })

  app.post('/api/oku', async (q, s) => {
    const p = z.object({ ...AyAlani, gorselId: z.string(), tur: Tur, gunler: z.array(Tarih).max(31) }).parse(q.body)
    const yol = gorselYolu(p.gorselId)
    s.json(await belgeOku({ ...p, veri: readFileSync(yol), mime: MIME[extname(yol)]! }, secenek.cagri ? { cagri: secenek.cagri } : {}))
  })

  app.post('/api/form/baslat', (q, s) => {
    const p = z.object({ girdi: Girdi, gorselId: z.string().nullable(), hedef: z.enum(['gercek', 'sahte']) }).parse(q.body)
    if (form.mesgul) throw new Error('Form zaten dolduruluyor')
    const { eksikler } = hesapla(p.girdi)
    if (eksikler.length) throw new Error(`Önce tamamla: ${eksikler.join(', ')}`)
    if (p.hedef === 'gercek' && !ayar.formUrl) throw new Error('.env dosyasında FORM_URL tanımlı değil')
    const port = (q.socket.localPort ?? ayar.port).toString()
    // Toplam istemciden alınmaz, burada yeniden hesaplanır.
    void form.baslat({
      url: p.hedef === 'gercek' ? ayar.formUrl : `http://localhost:${port}/sahte-form/`,
      ...(p.hedef === 'gercek' && ayar.formGirisUrl ? { girisUrl: ayar.formGirisUrl } : {}),
      veri: formVerisi(p.girdi),
      gorselYolu: p.gorselId ? gorselYolu(p.gorselId) : null,
      sahte: p.hedef === 'sahte',
      gorunmez: !!secenek.gorunmezForm,
    })
    // Talep, düğmeye basılınca geçmişe girer; form yarıda kalsa da şablon kaybolmaz.
    if (p.hedef === 'gercek') gecmiseEkle(p.girdi)
    s.json(form.durum)
  })
  app.get('/api/form/durum', (_q, s) => void s.json(form.durum))
  app.post('/api/form/proje', (q, s) => {
    form.projeSec(z.object({ secim: z.string().max(200).nullable() }).parse(q.body).secim)
    s.json(form.durum)
  })
  app.post('/api/form/kapat', async (_q, s) => {
    await form.kapat()
    s.json(form.durum)
  })

  app.use('/api', (_q, s) => void s.status(404).json({ hata: 'Bulunamadı' }))
  app.use('/sahte-form', express.static(join(KOK, 'mock-form')))
  app.use(express.static(join(KOK, 'dist')))

  app.use((h: unknown, _q: Request, s: Response, _n: NextFunction) => {
    const mesaj = h instanceof z.ZodError ? `Geçersiz bilgi: ${h.issues.map((i) => i.path.join('.')).join(', ')}` : ((h as Error).message ?? 'Beklenmeyen hata')
    s.status(h instanceof z.ZodError ? 400 : 502).json({ hata: mesaj.slice(0, 300) })
  })
  return { app, form }
}
