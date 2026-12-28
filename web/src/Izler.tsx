import { useState } from 'react'
import { api, type Iz } from './api.ts'

const AD: Record<Iz['tur'], string> = { agent: 'Fiş okuma', form: 'Form doldurma', yakit: 'Yakıt fiyatı', rota: 'Rota', hatirlatma: 'Hatırlatma' }

export function Izler() {
  const [izler, setIzler] = useState<Iz[] | null>(null)
  const yenile = () => void api.izler().then(setIzler).catch(() => setIzler([]))
  return (
    <details className="izler" onToggle={(e) => e.currentTarget.open && yenile()}>
      <summary>Çalışma izleri</summary>
      {izler?.length === 0 && <p className="ipucu">Henüz iz yok.</p>}
      {!!izler?.length && (
        <table className="tablo">
          <thead><tr><th>Zaman</th><th>İş</th><th>Sonuç</th><th>Süre</th><th>Token</th><th>Adımlar</th></tr></thead>
          <tbody>
            {izler.map((z, i) => (
              <tr key={i}>
                <td>{new Date(z.zaman).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'medium' })}</td>
                <td>{AD[z.tur]}</td>
                <td>{z.basarili ? 'Tamam' : 'Hata'}</td>
                <td>{(z.sureMs / 1000).toFixed(1).replace('.', ',')} sn</td>
                <td>{z.token ? String(z.token) : ''}</td>
                <td>{z.adimlar?.length ? <details><summary>{z.adimlar.length} adım</summary><pre>{JSON.stringify(z.adimlar, null, 1)}</pre></details> : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </details>
  )
}
