import { describe, expect, it } from 'vitest'
import { DEFAULT_VIEW, hashFor, viewFromHash } from './navigation'

describe('nawigacja przez adres z #', () => {
  it('rozpoznaje wszystkie widoki', () => {
    expect(viewFromHash('#/panel')).toBe('panel')
    expect(viewFromHash('#/osiedle')).toBe('osiedle')
    expect(viewFromHash('#/porownanie')).toBe('porownanie')
  })

  it('akceptuje adres bez ukośnika', () => {
    expect(viewFromHash('#osiedle')).toBe('osiedle')
  })

  it('pusty lub nieznany adres to widok domyślny', () => {
    expect(viewFromHash('')).toBe(DEFAULT_VIEW)
    expect(viewFromHash('#/nie-ma-takiego')).toBe(DEFAULT_VIEW)
  })

  it('adres widoku wraca do tego samego widoku', () => {
    expect(viewFromHash(hashFor('osiedle'))).toBe('osiedle')
    expect(hashFor('panel')).toBe('#/panel')
  })
})
