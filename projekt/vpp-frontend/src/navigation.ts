/**
 * Nawigacja między widokami przez adres z #, bez dodatkowej biblioteki: /#/doba – ustawienia, makieta i oś doby,
 * /#/porownanie – porównanie strategii. Odświeżenie strony i przycisk „wstecz” w przeglądarce działają, bo widok
 * wynika z adresu.
 */

export type View = 'doba' | 'porownanie'

export const VIEWS: readonly { view: View; label: string }[] = [
  { view: 'doba', label: 'Doba' },
  { view: 'porownanie', label: 'Porównanie strategii' },
]

export const DEFAULT_VIEW: View = 'doba'

/** Widok z części adresu po #; nieznany adres → widok domyślny, więc dawne #/panel i #/osiedle otwierają dobę. */
export function viewFromHash(hash: string): View {
  const name = hash.replace(/^#\/?/, '')
  return VIEWS.some((v) => v.view === name) ? (name as View) : DEFAULT_VIEW
}

export function hashFor(view: View): string {
  return `#/${view}`
}
