import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { skyLook, smoothstep, sunDirection, sunPosition } from './sky'

/** Osiedle z data/estate.json (Kraków). */
const LAT = 50.0717
const LON = 20.0377

describe('pozycja słońca nad osiedlem', () => {
  // Wartości oczekiwane z geometrii: wysokość w górowaniu = 90° − szerokość ± 23,44° (przesilenia),
  // górowanie w Krakowie ok. 10:42 UTC w czerwcu i 10:38 UTC w grudniu (równanie czasu).
  it('przesilenie letnie, górowanie: ok. 63,4° nad horyzontem, dokładnie na południu', () => {
    const sun = sunPosition('2025-06-21T10:42:00Z', LAT, LON)
    expect(sun.elevationDeg).toBeCloseTo(63.4, 0)
    expect(sun.azimuthDeg).toBeGreaterThan(178)
    expect(sun.azimuthDeg).toBeLessThan(182)
  })

  it('przesilenie letnie, północ słoneczna: ok. 16,5° pod horyzontem', () => {
    expect(sunPosition('2025-06-21T22:42:00Z', LAT, LON).elevationDeg).toBeCloseTo(-16.5, 0)
  })

  it('przesilenie zimowe, górowanie: tylko ok. 16,5° nad horyzontem', () => {
    expect(sunPosition('2025-12-21T10:38:00Z', LAT, LON).elevationDeg).toBeCloseTo(16.5, 0)
  })

  it('wschód 21 czerwca (4:32 czasu polskiego): słońce na horyzoncie, na północnym wschodzie', () => {
    const sun = sunPosition('2025-06-21T02:32:00Z', LAT, LON)
    expect(sun.elevationDeg).toBeGreaterThan(-2)
    expect(sun.elevationDeg).toBeLessThan(0.5)
    expect(sun.azimuthDeg).toBeGreaterThan(48)
    expect(sun.azimuthDeg).toBeLessThan(56)
  })

  it('kierunek w układzie makiety: południe to +z, wschód to +x, zenit to +y', () => {
    const south = sunDirection({ elevationDeg: 0, azimuthDeg: 180 })
    const east = sunDirection({ elevationDeg: 0, azimuthDeg: 90 })
    const zenith = sunDirection({ elevationDeg: 90, azimuthDeg: 0 })
    expect(south.z).toBeCloseTo(1)
    expect(east.x).toBeCloseTo(1)
    expect(zenith.y).toBeCloseTo(1)
    expect(south.length()).toBeCloseTo(1)
  })
})

describe('niebo i światło', () => {
  const luminance = (hex: string) => {
    const c = new THREE.Color(hex)
    return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
  }

  it('dzień: pełne światło słońca, bez księżyca', () => {
    const day = skyLook({ elevationDeg: 60, azimuthDeg: 180 })
    expect(day.daylight).toBe(1)
    expect(day.sunIntensity).toBeCloseTo(2.6)
    expect(day.moonIntensity).toBe(0)
  })

  it('noc: słońce zgaszone, świeci księżyc, niebo ciemniejsze niż w dzień', () => {
    const night = skyLook({ elevationDeg: -16, azimuthDeg: 0 })
    const day = skyLook({ elevationDeg: 60, azimuthDeg: 180 })
    expect(night.daylight).toBe(0)
    expect(night.sunIntensity).toBe(0)
    expect(night.moonIntensity).toBeCloseTo(0.5)
    expect(luminance(night.sky)).toBeLessThan(luminance(day.sky))
  })

  it('zmierzch: niebo cieplejsze (więcej czerwieni) niż w dzień i w nocy', () => {
    const red = (hex: string) => new THREE.Color(hex).r
    const dusk = skyLook({ elevationDeg: 1, azimuthDeg: 300 })
    expect(red(dusk.sky)).toBeGreaterThan(red(skyLook({ elevationDeg: 60, azimuthDeg: 180 }).sky))
    expect(red(dusk.sky)).toBeGreaterThan(red(skyLook({ elevationDeg: -16, azimuthDeg: 0 }).sky))
  })

  it('smoothstep: 0 przed, 1 za krawędzią, połowa w środku', () => {
    expect(smoothstep(0, 10, -5)).toBe(0)
    expect(smoothstep(0, 10, 15)).toBe(1)
    expect(smoothstep(0, 10, 5)).toBe(0.5)
  })
})
