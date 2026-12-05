/**
 * Nawigacja między widokami przez adres z #, bez dodatkowej biblioteki:
 * /#/panel – panel operatora, /#/osiedle – widok osiedla, /#/porownanie – porównanie strategii. Odświeżenie strony i przycisk
 * „wstecz” w przeglądarce działają, bo widok wynika z adresu.
 */

export type View = 'panel' | 'osiedle' | 'porownanie'

export const VIEWS: readonly { view: View; label: string }[] = [
  { view: 'panel', label: 'Panel operatora' },
  { view: 'osiedle', label: 'Widok osiedla' },
  { view: 'porownanie', label: 'Porównanie strategii' },
]

export const DEFAULT_VIEW: View = 'panel'

/** Widok z części adresu po #; nieznany adres → widok domyślny. */
export function viewFromHash(hash: string): View {
  const name = hash.replace(/^#\/?/, '')
  return VIEWS.some((v) => v.view === name) ? (name as View) : DEFAULT_VIEW
}

export function hashFor(view: View): string {
  return `#/${view}`
}
