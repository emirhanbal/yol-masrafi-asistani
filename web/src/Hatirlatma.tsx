import { useEffect, useState } from 'react'
import { GUNLER, haftaGunu, trTarih } from '../../shared/takvim.ts'
import { api, type HatirlatmaDurumu } from './api.ts'

export function Hatirlatma() {
  const [d, setD] = useState<HatirlatmaDurumu | null>(null)
  const [mesgul, setMesgul] = useState(false)
  const [mesaj, setMesaj] = useState('')
  useEffect(() => void api.hatirlatma().then(setD).catch(() => {}), [])
  if (!d?.destek) return null

  const yap = async (is: () => Promise<HatirlatmaDurumu>, sonuc = '') => {
    setMesgul(true)
    setMesaj('')
    try {
      setD(await is())
      setMesaj(sonuc)
    } catch (h) {
      setMesaj((h as Error).message)
    }
    setMesgul(false)
  }
  return (
    <div className="hatirlatma">
      <label>
        <input type="checkbox" role="switch" checked={d.acik} disabled={mesgul} onChange={(e) => { const acik = e.target.checked; void yap(() => api.hatirlatmaYaz(acik)) }} />
        Ayın son iş günü hatırlat
      </label>
      {d.acik
        ? <p>Sıradaki: <b>{trTarih(d.sonraki)} {GUNLER[haftaGunu(d.sonraki)]}, {d.saat}</b>. Uygulama kapalıyken de bildirim gelir. <button type="button" className="baglanti" disabled={mesgul} onClick={() => void yap(api.hatirlatmaDene, 'Bildirim gönderildi.')}>Bildirimi dene</button></p>
        : <p className="ipucu">Açarsan Windows, uygulama kapalıyken de masaüstü bildirimi gösterir.</p>}
      {mesaj && <p role="status">{mesaj}</p>}
    </div>
  )
}
