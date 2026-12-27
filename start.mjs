// Tek komut: gerekirse kütüphaneleri kurar, arayüzü derler, sunucuyu başlatır.
import { execSync } from 'node:child_process'
import { copyFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const [ana, alt] = process.versions.node.split('.').map(Number)
if (ana < 22 || (ana === 22 && alt < 18)) {
  console.error(`Node.js 22.18 ya da yenisi gerekli (sende ${process.versions.node}). https://nodejs.org adresinden LTS sürümünü kur.`)
  process.exit(1)
}
process.chdir(import.meta.dirname)
const calistir = (k) => execSync(k, { stdio: 'inherit' })

if (!existsSync('node_modules/express')) {
  console.log('İlk açılış: kütüphaneler kuruluyor...')
  calistir('npm install --no-audit --no-fund')
}
if (!existsSync('.env')) copyFileSync('.env.example', '.env')
// Commit öncesi gizli bilgi taraması
if (existsSync('.git')) {
  try {
    execSync('git config core.hooksPath .githooks', { stdio: 'ignore' })
  } catch {}
}

const enYeni = (k) => Math.max(0, ...readdirSync(k, { recursive: true }).map((d) => statSync(join(k, d)).mtimeMs))
if (!existsSync('dist/index.html') || Math.max(enYeni('web'), enYeni('shared')) > statSync('dist/index.html').mtimeMs) {
  console.log('Arayüz hazırlanıyor...')
  calistir('npm run build --silent')
}
await import('./server/index.ts')
