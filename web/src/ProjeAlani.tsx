import { useEffect, useMemo, useRef, useState } from 'react'
import { projeleriAyir } from '../../shared/masraf.ts'
import { oner } from '../../shared/metin.ts'
import { trTarih } from '../../shared/takvim.ts'
import { api, type FormDurumu, type ProjeListesi } from './api.ts'

type P = {
  deger: string
  degis: (d: string) => void
  /** Önce daha önce kullanılanlar, sonra siteden gelenler. */
  secenekler: string[]
  liste: ProjeListesi | null
  listeGeldi: () => void
  formUrlVar: boolean
}

export function ProjeAlani({ deger, degis, secenekler, liste, listeGeldi, formUrlVar }: P) {
  const [acik, setAcik] = useState(false)
  const [sira, setSira] = useState(-1)
  // Alana girince yazılı değerle süzmeden tüm liste görünür; yazınca süzülür.
  const [yaziyor, setYaziyor] = useState(false)
  const kutu = useRef<HTMLUListElement>(null)

  const parcalar = projeleriAyir(deger, secenekler)
  const yeniBasliyor = /(\sve\s+|[,;]\s*)$/i.test(deger)
  const son = yeniBasliyor ? '' : (parcalar.at(-1) ?? '')
  const oncekiler = yeniBasliyor ? parcalar : parcalar.slice(0, -1)
  const uygun = useMemo(() => oner(yaziyor ? son : '', secenekler).filter((p) => !oncekiler.includes(p)), [yaziyor, son, secenekler, oncekiler.join('|')])
  const gorunur = acik && uygun.length > 0

  useEffect(() => {
    kutu.current?.children[sira]?.scrollIntoView({ block: 'nearest' })
  }, [sira])

  const sec = (p: string) => {
    degis([...oncekiler, p].join(' ve '))
    setAcik(false)
    setYaziyor(false)
    setSira(-1)
  }

  return (
    <div className="alan genis">
      <label htmlFor="proje">Proje adı</label>
      <div className="oneri-kutu">
        <input
          id="proje"
          role="combobox"
          aria-expanded={gorunur}
          aria-controls="proje-listesi"
          aria-autocomplete="list"
          aria-activedescendant={gorunur && sira >= 0 ? `proje-${sira}` : undefined}
          autoComplete="off"
          value={deger}
          placeholder="Yazmaya başla ya da listeden seç"
          onFocus={() => { setAcik(true); setYaziyor(false) }}
          onClick={() => setAcik(true)}
          onBlur={() => { setAcik(false); setSira(-1) }}
          onChange={(e) => { degis(e.target.value); setAcik(true); setYaziyor(true); setSira(-1) }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              setAcik(true)
              const n = uygun.length
              if (n) setSira((s) => (e.key === 'ArrowDown' ? (s + 1) % n : (s <= 0 ? n : s) - 1))
            } else if (e.key === 'Enter' && gorunur) {
              e.preventDefault()
              const p = uygun[sira < 0 ? 0 : sira]
              if (p) sec(p)
            } else if (e.key === 'Escape') setAcik(false)
          }}
        />
        {gorunur && (
          <ul id="proje-listesi" role="listbox" aria-label="Projeler" className="oneriler" ref={kutu}>
            {uygun.map((p, i) => (
              <li key={p} id={`proje-${i}`} role="option" aria-selected={i === sira} onPointerDown={(e) => e.preventDefault()} onClick={() => sec(p)}>{p}</li>
            ))}
          </ul>
        )}
      </div>
      <ListeGetir liste={liste} geldi={listeGeldi} formUrlVar={formUrlVar} />
    </div>
  )
}

function ListeGetir({ liste, geldi, formUrlVar }: { liste: ProjeListesi | null; geldi: () => void; formUrlVar: boolean }) {
  const [durum, setDurum] = useState<FormDurumu | null>(null)
  const [hata, setHata] = useState('')
  const suruyor = !!durum && !['bos', 'bitti', 'hata'].includes(durum.asama)
  useEffect(() => {
    if (!suruyor) return
    const z = setInterval(() => {
      api.formDurum().then((d) => {
        setDurum(d)
        if (d.asama === 'bitti') geldi()
      }).catch((h: Error) => { setHata(h.message); setDurum(null) })
    }, 700)
    return () => clearInterval(z)
  }, [suruyor])

  if (!formUrlVar) return null
  const basla = () => {
    setHata('')
    api.formProjeler().then(setDurum).catch((h: Error) => setHata(h.message))
  }
  return (
    <div className="liste-getir">
      {suruyor ? (
        <p role="status">{durum.mesaj} <button type="button" className="baglanti" onClick={() => void api.formKapat().then(() => setDurum(null))}>Vazgeç</button></p>
      ) : (
        <p>
          {liste?.projeler.length ? `Sitedeki ${liste.projeler.length} proje kayıtlı (${trTarih(liste.zaman.slice(0, 10))}).` : 'Sitedeki projeler henüz alınmadı.'}{' '}
          <button type="button" className="baglanti" onClick={basla}>{liste?.projeler.length ? 'Listeyi yenile' : 'Projeleri siteden getir'}</button>
        </p>
      )}
      {(hata || durum?.asama === 'hata') && <p className="uyari kirmizi" role="alert">{hata || durum?.mesaj}</p>}
    </div>
  )
}
