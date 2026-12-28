// Ayın son iş gününde masaüstü bildirimi. Uygulama kapalıyken de çalışsın diye Windows Görev Zamanlayıcı kullanılır.
import { execFile } from 'node:child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { AYLAR, sonIsGunu } from '../shared/takvim.ts'
import { KOK, VERI } from './ayar.ts'

export const SAAT = '10:00'
const GOREV = process.env.HATIRLATMA_GOREV?.trim() || 'Yol Masrafi Asistani Hatirlatma'
const KIMLIK = 'YolMasrafiAsistani'
const durumYolu = () => join(VERI, 'hatirlatma.json')
const deneYolu = () => join(VERI, 'hatirlatma-dene')

type Ay = { yil: number; ay: number }
const ayAdi = (a: Ay) => `${a.yil}-${String(a.ay).padStart(2, '0')}`

/** Bugün hatırlatılması gereken ay. Bilgisayar son iş günü kapalıysa sonraki ayın ilk haftasında telafi edilir. */
export function hatirlatilacakAy(bugun: string, talepler: Ay[], sonGosterilen: string): Ay | null {
  const [yil, ay, gun] = bugun.split('-').map(Number) as [number, number, number]
  const adaylar: Ay[] = []
  if (bugun >= sonIsGunu(yil, ay)) adaylar.push({ yil, ay })
  if (gun <= 7) adaylar.push(ay === 1 ? { yil: yil - 1, ay: 12 } : { yil, ay: ay - 1 })
  // Talebi zaten hazırlanmış ya da bir kez hatırlatılmış ay için rahatsız edilmez.
  return adaylar.find((a) => ayAdi(a) > sonGosterilen && !talepler.some((t) => t.yil === a.yil && t.ay === a.ay)) ?? null
}

/** Sıradaki hatırlatma günü */
export function sonrakiGun(bugun: string): string {
  const [yil, ay] = bugun.split('-').map(Number) as [number, number]
  const son = sonIsGunu(yil, ay)
  return son >= bugun ? son : ay === 12 ? sonIsGunu(yil + 1, 1) : sonIsGunu(yil, ay + 1)
}

export function gosterilenOku(): string {
  try {
    return String(JSON.parse(readFileSync(durumYolu(), 'utf8')).gosterilen ?? '')
  } catch {
    return ''
  }
}
export const gosterilenYaz = (a: Ay) => writeFileSync(durumYolu(), JSON.stringify({ gosterilen: ayAdi(a) }))

/** "Bildirimi dene" isteği varsa bir kez döner. */
export function denemeIstendi(): boolean {
  const var_ = existsSync(deneYolu())
  rmSync(deneYolu(), { force: true })
  return var_
}

const tirnak = (s: string) => `'${s.replaceAll("'", "''")}'`

/** Windows PowerShell'i görünmeden çalıştırır; komut kodlanarak verilir ki Türkçe karakterler bozulmasın. */
function powershell(komut: string): Promise<string> {
  const kod = Buffer.from(`$ErrorActionPreference='Stop';$ProgressPreference='SilentlyContinue';${komut}`, 'utf16le').toString('base64')
  return new Promise((c, r) =>
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', kod], { windowsHide: true, timeout: 20_000 }, (h, cikti) => (h ? r(new Error('Windows hatırlatma işlemini tamamlayamadı')) : c(cikti.trim()))),
  )
}

export type Zamanlayici = { destek: boolean; acikMi: () => Promise<boolean>; ac: () => Promise<unknown>; kapat: () => Promise<unknown>; dene: () => Promise<unknown> }

export const windowsZamanlayici: Zamanlayici = {
  destek: process.platform === 'win32',
  acikMi: async () => (await powershell(`if (Get-ScheduledTask -TaskName ${tirnak(GOREV)} -ErrorAction SilentlyContinue) { 'acik' }`)) === 'acik',
  ac: () => {
    // conhost --headless: her sabah siyah pencere açılıp kapanmasın.
    const arg = `--headless "${process.execPath}" "${join(KOK, 'scripts', 'hatirlat.ts')}"`
    return powershell(`$e = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument ${tirnak(arg)} -WorkingDirectory ${tirnak(KOK)}
$z = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday,Tuesday,Wednesday,Thursday,Friday -At ${tirnak(SAAT)}
$a = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 2)
Register-ScheduledTask -TaskName ${tirnak(GOREV)} -Action $e -Trigger $z -Settings $a -Description 'Ayin son is gunu masraf talebi hatirlatmasi' -Force | Out-Null`)
  },
  kapat: () => powershell(`Unregister-ScheduledTask -TaskName ${tirnak(GOREV)} -Confirm:$false`),
  dene: () => {
    writeFileSync(deneYolu(), '')
    return powershell(`Start-ScheduledTask -TaskName ${tirnak(GOREV)}`)
  },
}

const xml = (s: string) => s.replace(/[&<>"']/g, (k) => `&#${k.charCodeAt(0)};`)

export function bildirimXml(a: Ay): string {
  const ac = pathToFileURL(join(KOK, 'baslat.cmd')).href
  return `<toast activationType="protocol" launch="${xml(ac)}"><visual><binding template="ToastGeneric"><text>Masraf talebi zamanı</text><text>${AYLAR[a.ay - 1]} ${a.yil} yol masrafını girmeyi unutma.</text></binding></visual><actions><action content="Uygulamayı aç" activationType="protocol" arguments="${xml(ac)}"/><action content="Kapat" activationType="system" arguments="dismiss"/></actions></toast>`
}

export const bildirimGoster = (a: Ay) =>
  powershell(`$k = 'HKCU:\\Software\\Classes\\AppUserModelId\\${KIMLIK}'
if (-not (Test-Path $k)) { New-Item $k -Force | Out-Null }
Set-ItemProperty $k DisplayName 'Yol Masrafı Asistanı'
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom, ContentType = WindowsRuntime] | Out-Null
$x = New-Object Windows.Data.Xml.Dom.XmlDocument
$x.LoadXml(${tirnak(bildirimXml(a))})
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('${KIMLIK}').Show((New-Object Windows.UI.Notifications.ToastNotification $x))
Start-Sleep -Seconds 2`)
