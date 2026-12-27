import { motion } from 'motion/react'
import { ayGunleri, GUNLER, haftaGunu, isGunu, tatilBul, tatilVerisiVar, trTarih, tumGunler } from '../../shared/takvim.ts'

export function Takvim({ yil, ay, secili, degis }: { yil: number; ay: number; secili: string[]; degis: (g: string[]) => void }) {
  const gunler = ayGunleri(yil, ay)
  const kume = new Set(secili)
  const degistir = (g: string) => degis(kume.has(g) ? secili.filter((x) => x !== g) : [...secili, g].sort())
  const tatiller = gunler.flatMap((g) => tatilBul(g) ?? [])

  const tumunuDegistir = (gun: number) => {
    const l = tumGunler(yil, ay, gun)
    const hepsi = l.length > 0 && l.every((g) => kume.has(g))
    degis(hepsi ? secili.filter((g) => !l.includes(g)) : [...new Set([...secili, ...l])].sort())
  }

  return (
    <>
      <div className="secenekler" role="group" aria-label="Haftanın gününe göre seç">
        {GUNLER.slice(0, 5).map((ad, i) => {
          const l = tumGunler(yil, ay, i)
          return (
            <button type="button" key={ad} className="hap" aria-pressed={l.length > 0 && l.every((g) => kume.has(g))} onClick={() => tumunuDegistir(i)}>
              Tüm {COGUL[i]}
            </button>
          )
        })}
        {secili.length > 0 && <button type="button" className="hap sil" onClick={() => degis([])}>Temizle</button>}
      </div>
      <div className="takvim">
        {GUNLER.map((g, i) => <span key={g} className="gun-adi"><abbr title={g}>{KISA[i]}</abbr></span>)}
        {Array.from({ length: haftaGunu(gunler[0]!) }, (_, i) => <span key={`b${i}`} />)}
        {gunler.map((g) => {
          const tatil = tatilBul(g)
          const acik = kume.has(g)
          const sinif = ['gun', !isGunu(g) && 'kapali', tatil && (tatil.yarim ? 'yarim' : 'tatil')].filter(Boolean).join(' ')
          return (
            <motion.button
              type="button"
              key={g}
              className={sinif}
              aria-pressed={acik}
              aria-label={`${trTarih(g)} ${GUNLER[haftaGunu(g)]}${tatil ? `, ${tatil.ad}` : ''}`}
              title={tatil ? `${tatil.ad}${tatil.yarim ? ' (yarım gün, sayılır)' : ''}` : undefined}
              onClick={() => degistir(g)}
              whileTap={{ scale: 0.86 }}
              animate={{ scale: acik ? [1, 1.12, 1] : 1 }}
              transition={{ duration: 0.25 }}
            >
              {Number(g.slice(8))}
            </motion.button>
          )
        })}
      </div>
      {tatiller.length > 0 && (
        <ul className="tatil-listesi">
          {tatiller.map((x) => <li key={x.tarih} className={x.yarim ? 'yarim' : 'tatil'}><b>{trTarih(x.tarih).slice(0, 5)}</b> {x.ad}{x.yarim ? ' (yarım gün, sayılır)' : ''}</li>)}
        </ul>
      )}
      {!tatilVerisiVar(yil) && <p className="uyari">{yil} için tatil listesi yok. Resmi tatilleri elle kaldır.</p>}
    </>
  )
}

const KISA = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']
const COGUL = ['pazartesiler', 'salılar', 'çarşambalar', 'perşembeler', 'cumalar']
