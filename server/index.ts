import { spawn } from 'node:child_process'
import { ayar } from './ayar.ts'
import { uygulamaKur } from './uygulama.ts'

const { app, form } = uygulamaKur()
const adres = `http://localhost:${ayar.port}`

const sunucu = app.listen(ayar.port, '127.0.0.1', (hata?: Error) => {
  if (hata) {
    console.error((hata as NodeJS.ErrnoException).code === 'EADDRINUSE' ? `${adres} zaten açık. Tarayıcıda bu adrese git ya da .env içinde PORT değiştir.` : hata)
    process.exit(1)
  }
  console.log(`\n  Yol Masrafı Asistanı hazır: ${adres}\n  Kapatmak için bu pencerede Ctrl+C\n`)
  if (!process.argv.includes('--acma')) {
    const [komut, ...arg] = process.platform === 'win32' ? ['cmd', '/c', 'start', '', adres] : process.platform === 'darwin' ? ['open', adres] : ['xdg-open', adres]
    spawn(komut!, arg, { stdio: 'ignore', detached: true }).on('error', () => {}).unref()
  }
})

for (const s of ['SIGINT', 'SIGTERM'] as const) {
  process.on(s, () => {
    void form.kapat().finally(() => {
      sunucu.close()
      process.exit(0)
    })
  })
}
