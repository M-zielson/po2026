import { describe, expect, it } from 'vitest'
import { DEFAULT_VIEW, hashFor, viewFromHash } from './navigation'

describe('nawigacja przez adres z #', () => {
  it('rozpoznaje wszystkie widoki', () => {
    expect(viewFromHash('#/doba')).toBe('doba')
    expect(viewFromHash('#/porownanie')).toBe('porownanie')
  })

  it('akceptuje adres bez ukośnika', () => {
    expect(viewFromHash('#porownanie')).toBe('porownanie')
  })

  it('dawne adresy panelu i makiety otwierają dobę', () => {
    expect(viewFromHash('#/panel')).toBe('doba')
    expect(viewFromHash('#/osiedle')).toBe('doba')
  })

  it('pusty lub nieznany adres to widok domyślny', () => {
    expect(viewFromHash('')).toBe(DEFAULT_VIEW)
    expect(viewFromHash('#/nie-ma-takiego')).toBe(DEFAULT_VIEW)
  })

  it('adres widoku wraca do tego samego widoku', () => {
    expect(viewFromHash(hashFor('porownanie'))).toBe('porownanie')
    expect(hashFor('doba')).toBe('#/doba')
  })
})
