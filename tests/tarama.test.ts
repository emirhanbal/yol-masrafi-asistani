import { describe, expect, it } from 'vitest'
// @ts-expect-error tip tanımı olmayan betik
import { envDegerleri, projeAdlari, tara } from '../scripts/gizli-tara.mjs'

// Örnekler parçalı yazılır ki tarayıcı bu dosyayı gizli bilgi sanmasın.
const google = 'AIz' + 'aSy' + 'x'.repeat(33)

describe('gizli bilgi taraması', () => {
  it('anahtarları yakalar', () => {
    expect(tara('a.ts', `const k = "${google}"`)).toContain('Google anahtarı')
    expect(tara('a.env', 'GEMINI_API_' + 'KEY=abc')).toContain('Dolu gizli değişken')
  })
  it('.env değerlerini ve site alan adını yakalar', () => {
    const d = envDegerleri('FORM_' + 'URL=https://masraf.ornek.test/giris\nGIZLI_KELIMELER=Gizli Proje, X')
    expect(d).toEqual(['https://masraf.ornek.test/giris', 'masraf.ornek.test', 'Gizli Proje'])
    expect(tara('README.md', 'adres MASRAF.ornek.test', d)).toHaveLength(1)
    expect(tara('README.md', 'gizli proje', d)).toHaveLength(1)
  })
  it('yerelde saklanan proje adlarını yakalar, kısa adları atlar', () => {
    const d = projeAdlari('{"projeler":["Uydurma Tünel","Yol"]}', '', 'bozuk')
    expect(d).toEqual(['Uydurma Tünel'])
    expect(tara('README.md', 'uydurma tünel', d)).toHaveLength(1)
  })
  it('kişisel dosyaları ve izinsiz görselleri durdurur', () => {
    for (const y of ['.env', '.env.local', 'data/hafiza.json', 'fis.jpg', 'PROJE-TR.pdf']) expect(tara(y, '')).not.toEqual([])
    for (const y of ['.env.example', 'eval/gorseller/01.png', 'docs/demo.mp4', 'web/src/App.tsx']) expect(tara(y, 'GEMINI_API_KEY=\nFORM_URL=\n')).toEqual([])
  })
})
