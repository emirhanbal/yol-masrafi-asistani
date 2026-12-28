// Görev Zamanlayıcı hafta içi her gün çalıştırır; yalnızca gerektiğinde bildirim gösterir.
import { gecmisOku, izYaz } from '../server/depo.ts'
import { bildirimGoster, denemeIstendi, gosterilenOku, gosterilenYaz, hatirlatilacakAy } from '../server/hatirlatma.ts'
import { bugun } from '../shared/takvim.ts'

const gun = bugun()
const deneme = denemeIstendi()
const [yil, ay] = gun.split('-').map(Number) as [number, number]
const hedef = deneme ? { yil, ay } : hatirlatilacakAy(gun, gecmisOku(), gosterilenOku())
if (hedef) {
  const bas = performance.now()
  let basarili = true
  try {
    await bildirimGoster(hedef)
    if (!deneme) gosterilenYaz(hedef)
  } catch {
    basarili = false
  }
  izYaz({ tur: 'hatirlatma', sureMs: Math.round(performance.now() - bas), basarili, deneme })
}
