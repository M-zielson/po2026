import { describe, expect, it } from 'vitest'
import { DARK, LIGHT, SCENE, themeCss, type Theme } from './palette'

/** Kontrast dwóch kolorów według WCAG: od 1 (takie same) do 21 (czarny na białym). */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5]
      .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (light + 0.05) / (dark + 0.05)
}

const ENERGY = ['production', 'import', 'export', 'battery', 'outage'] as const

describe.each<[string, Theme]>([['jasny', LIGHT], ['ciemny', DARK]])('motyw %s', (_, theme) => {
  it('tekst jest czytelny na każdym tle', () => {
    for (const background of [theme.bg, theme.surface]) {
      for (const text of [theme.text, theme.muted, theme.error]) {
        expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5)
      }
    }
    expect(contrast(theme.text, theme.track)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(theme.muted, theme.track)).toBeGreaterThanOrEqual(4.5)
  })

  it('linie wykresów odcinają się od tła', () => {
    const lines = [theme.import, theme.export, theme.battery, theme.outage, theme.ruleStrategy, theme.priceStrategy]
    for (const line of lines) expect(contrast(line, theme.bg)).toBeGreaterThanOrEqual(3)
    // żółty na jasnym tle nie osiągnie 3, dlatego produkcja ma też wypełnienie pod linią
    expect(contrast(theme.production, theme.bg)).toBeGreaterThanOrEqual(2)
  })

  it('każde znaczenie ma własny kolor', () => {
    const colors = [...ENERGY.map(name => theme[name]), theme.text, theme.ruleStrategy, theme.priceStrategy]
    expect(new Set(colors).size).toBe(colors.length)
  })
})

it('makieta ma osobny kolor dla każdego znaczenia', () => {
  expect(new Set(Object.values(SCENE)).size).toBe(Object.keys(SCENE).length)
})

it('zmienne CSS mają kolory obu motywów', () => {
  const [light, dark] = themeCss().split('@media (prefers-color-scheme:dark)')
  expect(light).toContain(`--production:${LIGHT.production}`)
  expect(light).toContain(`--rule-strategy:${LIGHT.ruleStrategy}`)
  expect(dark).toContain(`--production:${DARK.production}`)
})
