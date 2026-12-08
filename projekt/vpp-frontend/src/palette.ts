/**
 * Jedyne miejsce z kolorami strony, wykresów i makiety. Kolor ma wszędzie to samo znaczenie:
 * żółty – produkcja, grafitowy – zużycie, pomarańczowy – pobór z sieci, zielony – oddawanie do sieci,
 * fioletowy – magazyn, czerwony – wyłącznie awaria i błąd.
 *
 * Odcienie są dobrane tak, żeby każda para różniła się także dla osób z daltonizmem. Przy zmianie
 * trzeba to sprawdzić ponownie, osobno dla jasnego i ciemnego motywu.
 */

export interface Theme {
  bg: string
  surface: string
  /** Tło przełącznika i najechanego przycisku. */
  track: string
  border: string
  text: string
  muted: string
  production: string
  import: string
  export: string
  battery: string
  outage: string
  /** Awaria i błąd jako tekst: w ciemnym motywie jaśniejszy niż pas awarii. */
  error: string
  /** Strategie w porównaniu: kolory, które nie znaczą żadnego rodzaju energii. */
  ruleStrategy: string
  priceStrategy: string
}

export const LIGHT: Theme = {
  bg: '#EEF1F0',
  surface: '#FFFFFF',
  track: '#DBE2E1',
  border: '#C5CFCE',
  text: '#1B2529',
  muted: '#55646A',
  production: '#C99E1E',
  import: '#D75A21',
  export: '#269573',
  battery: '#4E40A0',
  outage: '#A0003A',
  error: '#A0003A',
  ruleStrategy: '#135298',
  priceStrategy: '#C46B90',
}

export const DARK: Theme = {
  bg: '#141B1E',
  surface: '#1E272B',
  track: '#2C383D',
  border: '#3A484E',
  text: '#E6ECEC',
  muted: '#9DADB2',
  production: '#F7CC4B',
  import: '#EB7C33',
  export: '#37B08A',
  battery: '#7F79D1',
  outage: '#D21D53',
  error: '#FF7A93',
  ruleStrategy: '#7AC8F5',
  priceStrategy: '#B84379',
}

/**
 * Makieta jest zawsze ciemna i świeci, więc ma jaśniejsze odcienie tych samych barw.
 * Własna energia płynie na zielono, nie na żółto: żółty kabel zlewałby się z pomarańczowym poborem.
 */
export const SCENE = {
  own: '#22C55E',
  import: '#FD9320',
  battery: '#A78BFA',
  idle: '#64748B',
  panel: '#1D9BF0',
  window: '#FFC46B',
  outage: '#FF2448',
}

function variables(theme: Theme): string {
  return Object.entries(theme)
    .map(([name, color]) => `--${name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}:${color}`)
    .join(';')
}

/** Kolory motywu jako zmienne CSS (np. ruleStrategy → --rule-strategy); main.tsx dodaje je do strony. */
export function themeCss(): string {
  return `:root{${variables(LIGHT)}}@media (prefers-color-scheme:dark){:root{${variables(DARK)}}}`
}
