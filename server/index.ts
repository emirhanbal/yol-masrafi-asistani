import { spawn } from 'node:child_process'
import { ayar } from './ayar.ts'
import { uygulamaKur } from './uygulama.ts'

const { app, form } = uygulamaKur()
const adres = `http://localhost:${ayar.port}`

const tarayicidaAc = () => {
  const [komut, ...arg] = process.platform === 'win32' ? ['cmd', '/c', 'start', '', adres] : process.platform === 'darwin' ? ['open', adres] : ['xdg-open', adres]
  spawn(komut!, arg, { stdio: 'ignore', detached: true }).on('error', () => {}).unref()
}

const sunucu = app.listen(ayar.port, '127.0.0.1', (hata?: Error) => {
  if (hata) {
    // Uygulama zaten açıksa (ör. bildirimden gelindiğinde) yalnızca sayfası açılır.
    if ((hata as NodeJS.ErrnoException).code === 'EADDRINUSE' && !process.argv.includes('--acma')) {
      fetch(`${adres}/api/durum`).then((y) => y.json()).then((d) => {
        if (!('formUrlVar' in d)) throw new Error()
        console.log(`\n  Uygulama zaten açık: ${adres}\n`)
        tarayicidaAc()
        setTimeout(() => process.exit(0), 500)
      }).catch(() => {
        console.error(`${ayar.port} kapısını başka bir program kullanıyor. .env içinde PORT değiştir.`)
        process.exit(1)
      })
      return
    }
    console.error((hata as NodeJS.ErrnoException).code === 'EADDRINUSE' ? `${adres} zaten açık. Tarayıcıda bu adrese git ya da .env içinde PORT değiştir.` : hata)
    process.exit(1)
  }
  console.log(`\n  Yol Masrafı Asistanı hazır: ${adres}\n  Kapatmak için bu pencerede Ctrl+C\n`)
  if (!process.argv.includes('--acma')) tarayicidaAc()
})

for (const s of ['SIGINT', 'SIGTERM'] as const) {
  process.on(s, () => {
    void form.kapat().finally(() => {
      sunucu.close()
      process.exit(0)
    })
  })
}
