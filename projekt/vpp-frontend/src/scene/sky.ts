import * as THREE from 'three'

/**
 * Słońce i niebo nad makietą w danej chwili doby – czyste funkcje.
 * Pozycja słońca: uproszczony algorytm NOAA / Almanac (dokładność ok. 0,5°, wystarczy do makiety).
 */

/** Wysokość nad horyzontem i azymut (od północy, zgodnie ze wskazówkami zegara) w stopniach. */
export interface SunPosition {
  elevationDeg: number
  azimuthDeg: number
}

const RAD = Math.PI / 180

function wrap360(degrees: number): number {
  return ((degrees % 360) + 360) % 360
}

export function sunPosition(time: string | Date, latitude: number, longitude: number): SunPosition {
  const ms = typeof time === 'string' ? Date.parse(time) : time.getTime()
  const n = ms / 86_400_000 + 2440587.5 - 2451545.0 // dni od epoki J2000
  const meanLongitude = wrap360(280.46 + 0.9856474 * n)
  const anomaly = wrap360(357.528 + 0.9856003 * n) * RAD
  const eclipticLongitude = (meanLongitude + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RAD
  const obliquity = (23.439 - 0.0000004 * n) * RAD

  const rightAscension = Math.atan2(Math.cos(obliquity) * Math.sin(eclipticLongitude), Math.cos(eclipticLongitude))
  const declination = Math.asin(Math.sin(obliquity) * Math.sin(eclipticLongitude))
  const siderealDeg = wrap360((18.697374558 + 24.06570982441908 * n) * 15 + longitude)
  const hourAngle = siderealDeg * RAD - rightAscension

  const lat = latitude * RAD
  const elevation = Math.asin(Math.sin(lat) * Math.sin(declination) +
    Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle))
  const azimuth = Math.atan2(-Math.sin(hourAngle),
    Math.tan(declination) * Math.cos(lat) - Math.sin(lat) * Math.cos(hourAngle))
  return { elevationDeg: elevation / RAD, azimuthDeg: wrap360(azimuth / RAD) }
}

/**
 * Kierunek do słońca w układzie makiety (x – wschód, y – w górę, z – południe), wektor jednostkowy.
 */
export function sunDirection({ elevationDeg, azimuthDeg }: SunPosition): THREE.Vector3 {
  const el = elevationDeg * RAD
  const az = azimuthDeg * RAD
  return new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az))
}

/** Gładkie przejście 0 → 1 między krawędziami (jak smoothstep w GLSL). */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

/** Wygląd nieba i światła; kolory jako „#rrggbb”. */
export interface SkyLook {
  /** 0 – noc, 1 – pełny dzień (zmierzch cywilny przy −6°). */
  daylight: number
  sky: string
  sunColor: string
  sunIntensity: number
  moonIntensity: number
  hemiIntensity: number
}

/** Styl „dyspozytorni”: także w dzień niebo jest granatowe, żeby świecące kable były widoczne. */
const COLORS = {
  night: new THREE.Color('#050913'),
  day: new THREE.Color('#1b2d4f'),
  dusk: new THREE.Color('#40284a'),
  sunLow: new THREE.Color('#ff9a5a'),
  sunHigh: new THREE.Color('#fff1dc'),
}

export function skyLook({ elevationDeg }: SunPosition): SkyLook {
  const daylight = smoothstep(-6, 12, elevationDeg)
  // zorza wieczorna / poranna: najmocniej, gdy słońce jest tuż przy horyzoncie
  const twilight = THREE.MathUtils.clamp(1 - Math.abs(elevationDeg - 1) / 9, 0, 1)
  const sky = COLORS.night.clone().lerp(COLORS.day, daylight).lerp(COLORS.dusk, twilight * 0.6)
  const sunColor = COLORS.sunLow.clone().lerp(COLORS.sunHigh, smoothstep(0, 25, elevationDeg))
  return {
    daylight,
    sky: `#${sky.getHexString()}`,
    sunColor: `#${sunColor.getHexString()}`,
    sunIntensity: 2.6 * smoothstep(-2, 15, elevationDeg),
    moonIntensity: 0.5 * (1 - daylight),
    hemiIntensity: 0.55 + 1.05 * daylight,
  }
}

/** Niebo bez wyniku symulacji: popołudnie, słońce wysoko na południowym zachodzie. */
export const DEFAULT_SUN: SunPosition = { elevationDeg: 45, azimuthDeg: 210 }
