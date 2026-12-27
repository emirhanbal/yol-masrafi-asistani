import { motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { hesapla, projeleriAyir, type MasrafGirdisi } from '../../shared/masraf.ts'
import { kurusOku, kurusYaz, ondalikOku } from '../../shared/para.ts'
import { sablonGunleri, sonrakiAy, type GecmisTalep } from '../../shared/sablon.ts'
import { AYLAR, bugun } from '../../shared/takvim.ts'
import { api, type Hafiza, type ProjeListesi } from './api.ts'
import { Fisler, gecerliOnay, type FisKalemi } from './Fisler.tsx'
import { Gecmis } from './Gecmis.tsx'
import { Izler } from './Izler.tsx'
import { Mesafe } from './Mesafe.tsx'
import { Ozet } from './Ozet.tsx'
import { ProjeAlani } from './ProjeAlani.tsx'
import { Takvim } from './Takvim.tsx'
import { Yakit } from './Yakit.tsx'

type Taslak = {
  yil: number; ay: number; proje: string; gunler: string[]; km: string; tuketim: string; litre: string; kalemler: FisKalemi[]; ilkGorsel: string | null
  /** Bu taslağın hazırlandığı geçmiş talep; gün ve fiyat değiştirilene kadar "ondan geldi" diye belirtilir. */
  sablon: GecmisTalep | null; gunSablondan: boolean; litreSablondan: boolean
  /** Gerçek forma yazıldığı gün; ay değişince yeni taslak açılır. */
  bitti: string | null
  /** Kullanıcı bilgileri temizledi; sayfa yenilense de geçen talepten doldurulmaz. */
  temiz: boolean
}

const TASLAK = 'yol-masrafi-taslak'
const simdi = new Date()
const BOS: Taslak = { yil: simdi.getFullYear(), ay: simdi.getMonth() + 1, proje: '', gunler: [], km: '', tuketim: '', litre: '', kalemler: [], ilkGorsel: null, sablon: null, gunSablondan: false, litreSablondan: false, bitti: null, temiz: false }

/** Geçen talep, bu ay için hazır taslağa dönüşür. Fişler taşınmaz: tutarlar o aya aittir. */
function sablondan(g: GecmisTalep, ayIcin = sonrakiAy(g.yil, g.ay)): Taslak {
  const gunler = sablonGunleri(g, ayIcin.yil, ayIcin.ay)
  return { ...BOS, ...ayIcin, proje: g.projeler.join(' ve '), gunler, km: g.km, tuketim: g.tuketim, litre: kurusYaz(g.litreKurus), sablon: g, gunSablondan: gunler.length > 0, litreSablondan: true }
}

function taslakOku(): Taslak {
  try {
    const t = { ...BOS, ...JSON.parse(localStorage.getItem(TASLAK) ?? '{}') } as Taslak
    // Sayfa kapanınca yarım kalan okuma sürmez.
    t.kalemler = t.kalemler.map((k) => (k.okunuyor ? { ...k, okunuyor: false, hata: 'Okuma yarım kaldı' } : k))
    return t
  } catch {
    return BOS
  }
}

export function App() {
  const [t, setT] = useState(taslakOku)
  const [hafiza, setHafiza] = useState<Hafiza | null>(null)
  const [gecmis, setGecmis] = useState<GecmisTalep[]>([])
  const [projeListesi, setProjeListesi] = useState<ProjeListesi | null>(null)
  const [durum, setDurum] = useState<{ okumaVar: boolean; formUrlVar: boolean; model: string } | null>(null)
  const [hata, setHata] = useState('')
  const basladi = useRef(Date.now())
  const yaz = (d: Partial<Taslak>) => setT((e) => ({ ...e, ...d }))

  useEffect(() => {
    Promise.all([api.hafiza(), api.durum(), api.gecmis(), api.projeler()])
      .then(([h, d, g, p]) => {
        setHafiza(h)
        setDurum(d)
        setGecmis(g)
        setProjeListesi(p)
        // Geçen aydan bilinenler hazır gelsin.
        const yeniGerek = (e: Taslak) => !e.temiz && (e.bitti ? e.bitti.slice(0, 7) !== bugun().slice(0, 7) : !e.gunler.length && !e.kalemler.length && !e.litre && !e.sablon)
        setT((e) => (g[0] && yeniGerek(e) ? sablondan(g[0]) : e.temiz ? e : { ...e, km: e.km || h.km, tuketim: e.tuketim || h.tuketim, proje: e.proje || h.sonProjeler.join(' ve ') }))
      })
      .catch((h: Error) => setHata(h.message))
  }, [])
  useEffect(() => localStorage.setItem(TASLAK, JSON.stringify(t)), [t])

  // Önce kullanılmış projeler, sonra sitedeki listenin kalanı.
  const projeSecenekleri = useMemo(() => [...new Set([...(hafiza?.projeler ?? []), ...(projeListesi?.projeler ?? [])])], [hafiza?.projeler, projeListesi])
  const girdi: MasrafGirdisi = useMemo(
    () => ({
      yil: t.yil,
      ay: t.ay,
      projeler: projeleriAyir(t.proje, projeSecenekleri),
      gunler: t.gunler,
      km: t.km,
      tuketim: t.tuketim,
      litreKurus: kurusOku(t.litre) ?? 0,
      kalemler: t.kalemler.map((k) => ({ tur: k.tur, tutarKurus: kurusOku(k.tutar) ?? 0, onayli: gecerliOnay(k, t.gunler) })),
    }),
    [t, projeSecenekleri],
  )
  const sonuc = useMemo(() => hesapla(girdi), [girdi])
  const hafizaYaz = (d: Partial<Hafiza>) => void api.hafizaYaz(d).then(setHafiza).catch(() => {})

  const tamam = [
    girdi.projeler.length > 0,
    t.gunler.length > 0,
    !!ondalikOku(t.km, 3),
    !!ondalikOku(t.tuketim, 5) && girdi.litreKurus > 0,
    t.kalemler.length > 0 && t.kalemler.every((k) => gecerliOnay(k, t.gunler)),
  ]
  const ayDegis = (yil: number, ay: number) => yaz({
    yil, ay,
    gunler: t.sablon && t.gunSablondan ? sablonGunleri(t.sablon, yil, ay) : [],
    litre: t.litreSablondan ? t.litre : '',
  })
  const ayKaydir = (n: number) => {
    const d = new Date(t.yil, t.ay - 1 + n, 1)
    ayDegis(d.getFullYear(), d.getMonth() + 1)
  }
  const uygula = (y: Taslak) => {
    basladi.current = Date.now()
    setT(y)
  }
  const gecmisIsi = (is: Promise<GecmisTalep[]>) => void is.then(setGecmis).catch((h: Error) => setHata(h.message))

  return (
    <>
      <Yol tamam={tamam} />
      <main className="duzen">
        <div className="adimlar">
          {hata && <p className="uyari kirmizi" role="alert">{hata}</p>}
          <Gecmis
            liste={gecmis}
            kullanilan={t.sablon?.id ?? null}
            kullan={(g) => (!t.kalemler.length || window.confirm('Eklediğin fişler silinip bu talep şablon yapılsın mı?')) && uygula(sablondan(g))}
            sil={(g) => window.confirm(`${AYLAR[g.ay - 1]} ${g.yil} talebi geçmişten silinsin mi?`) && gecmisIsi(api.gecmisSil(g.id))}
            kaydet={sonuc.eksikler.length ? null : () => gecmisIsi(api.gecmisEkle(girdi))}
          />
          <Bolum no={1} ad="Ay ve proje" tamam={tamam[0]!}>
            <div className="satir">
              <div className="ay-secici">
                <button type="button" className="ikon" onClick={() => ayKaydir(-1)} aria-label="Önceki ay">‹</button>
                <strong aria-live="polite">{AYLAR[t.ay - 1]} {t.yil}</strong>
                <button type="button" className="ikon" onClick={() => ayKaydir(1)} aria-label="Sonraki ay">›</button>
              </div>
              <ProjeAlani
                deger={t.proje}
                degis={(proje) => yaz({ proje })}
                secenekler={projeSecenekleri}
              />
            </div>
            {girdi.projeler.length > 1 && <p className="ipucu">Formdaki listede ilk proje seçilir: {girdi.projeler[0]}</p>}
          </Bolum>
          <Bolum no={2} ad="Ofis günleri" tamam={tamam[1]!}>
            <Takvim yil={t.yil} ay={t.ay} secili={t.gunler} degis={(gunler) => yaz({ gunler, gunSablondan: false })} />
            {t.gunSablondan && t.sablon && <p className="uyari">Günler {AYLAR[t.sablon.ay - 1]} talebindeki düzene göre işaretlendi. Gitmediğin günleri kaldır.</p>}
          </Bolum>
          <Bolum no={3} ad="Mesafe" tamam={tamam[2]!}>
            <Mesafe km={t.km} kmYaz={(km) => yaz({ km })} hafiza={hafiza} hafizaYaz={hafizaYaz} />
          </Bolum>
          <Bolum no={4} ad="Yakıt" tamam={tamam[3]!}>
            <Yakit yil={t.yil} ay={t.ay} gunler={t.gunler} tuketim={t.tuketim} litre={t.litre} yaz={(d) => yaz(d.litre === undefined ? d : { ...d, litreSablondan: false })} hafiza={hafiza} hafizaYaz={hafizaYaz} />
            {t.litreSablondan && t.sablon && <p className="uyari">Litre fiyatı {AYLAR[t.sablon.ay - 1]} talebinden geldi. Bu ayın fiyatı için “Ayın fiyatlarını getir”e bas.</p>}
          </Bolum>
          <Bolum no={5} ad="HGS ve otopark" tamam={tamam[4]!}>
            <Fisler
              kalemler={t.kalemler}
              degis={(f) => setT((e) => ({ ...e, kalemler: f(e.kalemler) }))}
              ilkGorsel={t.ilkGorsel}
              ilkSec={(ilkGorsel) => yaz({ ilkGorsel })}
              baglam={{ yil: t.yil, ay: t.ay, gunler: t.gunler }}
              okumaVar={durum?.okumaVar ?? false}
            />
          </Bolum>
          <Izler />
        </div>
        <Ozet
          girdi={girdi}
          sonuc={sonuc}
          bekleyen={t.kalemler.filter((k) => !gecerliOnay(k, t.gunler)).length}
          gorselId={ilkGorselId(t)}
          formUrlVar={durum?.formUrlVar ?? false}
          hafiza={hafiza}
          hafizaYaz={hafizaYaz}
          basladi={basladi}
          gercekBasladi={() => gecmisIsi(api.gecmis())}
          gercekBitti={() => {
            yaz({ bitti: bugun() })
            void api.projeler().then(setProjeListesi).catch(() => {})
          }}
          temizle={() => uygula({ ...BOS, yil: t.yil, ay: t.ay, temiz: true })}
          sifirla={() => uygula(gecmis[0] ? sablondan(gecmis[0]) : { ...BOS, km: hafiza?.km ?? '', tuketim: hafiza?.tuketim ?? '' })}
        />
      </main>
    </>
  )
}

/** Forma, seçilmişse o; seçilmemişse ilk yüklenen görsel gider. */
export const ilkGorselId = (t: { kalemler: FisKalemi[]; ilkGorsel: string | null }) => {
  const l = t.kalemler.flatMap((k) => (k.gorselId ? [k.gorselId] : []))
  return t.ilkGorsel && l.includes(t.ilkGorsel) ? t.ilkGorsel : (l[0] ?? null)
}

function Bolum({ no, ad, tamam, children }: { no: number; ad: string; tamam: boolean; children: ReactNode }) {
  return (
    <motion.section className="bolum" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: no * 0.06, type: 'spring', stiffness: 160, damping: 22 }}>
      <h2 className={`levha ${tamam ? 'tamam' : ''}`}>
        <span className="levha-no">{no}</span>
        {ad}
        {tamam && <motion.span className="levha-tik" initial={{ scale: 0 }} animate={{ scale: 1 }} aria-label="tamam">✓</motion.span>}
      </h2>
      <div className="bolum-ic">{children}</div>
    </motion.section>
  )
}

function Yol({ tamam }: { tamam: boolean[] }) {
  const biten = tamam.filter(Boolean).length
  const oran = biten / tamam.length
  return (
    <header className="ust">
      <div className="ust-ic">
        <h1>Yol Masrafı Asistanı</h1>
        <p>{biten === tamam.length ? 'Vardın. Sağdaki fişi kontrol et ve formu doldur.' : `${tamam.length} duraktan ${biten} tanesi tamam`}</p>
      </div>
      <div className="yol" aria-hidden="true">
        {tamam.map((b, i) => <span key={i} className={`durak ${b ? 'gecildi' : ''}`} style={{ left: `${((i + 1) / tamam.length) * 90 + 3}%` }} />)}
        <motion.div className="araba" initial={false} animate={{ left: `${oran * 90 + 1}%` }} transition={{ type: 'spring', stiffness: 40, damping: 12 }}>
          <svg viewBox="0 0 64 30" width="64" height="30">
            <path d="M4 20c0-5 3-7 9-8l8-7c2-2 4-2 7-2h9c4 0 6 1 9 4l5 5c7 1 10 3 10 8v2H4z" fill="#ff5b45" />
            <path d="M22 11l5-5h6v5zM36 6h3c2 0 3 1 5 3l2 2H36z" fill="#d8f0ff" />
            <g className="teker"><circle cx="17" cy="23" r="6" fill="#1c2733" /><path d="M17 19v8M13 23h8" stroke="#cfd8e0" strokeWidth="1.6" /></g>
            <g className="teker"><circle cx="48" cy="23" r="6" fill="#1c2733" /><path d="M48 19v8M44 23h8" stroke="#cfd8e0" strokeWidth="1.6" /></g>
          </svg>
        </motion.div>
      </div>
    </header>
  )
}
