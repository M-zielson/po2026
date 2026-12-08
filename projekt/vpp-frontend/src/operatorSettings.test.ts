import { describe, expect, it } from 'vitest'
import estateJson from '../../data/estate.json'
import {
  addOutage, changeOutage, clearSettings, comparisonRequest, OUTAGE_STARTS, outageAssets, outageEnds,
  parseExportLimit, removeOutage, settingsCaption,
} from './operatorSettings'
import type { AssetConfig, AssetOutage, SimulationRequest } from './types'

// estate.json pomija pola równe 0 – tu liczą się tylko id, rodzaj i nazwa
const assets = estateJson.assets as unknown as AssetConfig[]
const wind: AssetOutage = { assetId: 'wind-1', from: '14:00', to: '18:00' }

describe('godziny awarii', () => {
  it('początek to każdy kwadrans doby', () => {
    expect(OUTAGE_STARTS).toHaveLength(96)
    expect(OUTAGE_STARTS[0]).toBe('00:00')
    expect(OUTAGE_STARTS.at(-1)).toBe('23:45')
  })

  it('koniec jest zawsze po początku, a ostatni to koniec doby (00:00)', () => {
    expect(outageEnds('23:15')).toEqual(['23:30', '23:45', '00:00'])
    expect(outageEnds('23:45')).toEqual(['00:00'])
    expect(outageEnds('00:00')).toHaveLength(96)
    expect(outageEnds('00:00')[0]).toBe('00:15')
  })
})

describe('lista awarii', () => {
  it('przyłącza sieci nie ma do wyboru', () => {
    expect(outageAssets(assets).map(a => a.id)).not.toContain('grid')
    expect(outageAssets(assets)).toHaveLength(assets.length - 1)
  })

  it('budynku bez paneli nie ma do wyboru, bo awaria budynku wyłącza same panele', () => {
    const noPv = assets.map(a => (a.id === 'block-1' ? { ...a, pvPeakKw: 0 } : a))
    expect(outageAssets(noPv).map(a => a.id)).not.toContain('block-1')
    expect(outageAssets(noPv).map(a => a.id)).toEqual(expect.arrayContaining(['block-2', 'wind-1', 'battery']))
  })

  it('pierwsza dodana awaria to wiatrak, następna to inny element', () => {
    const one = addOutage([], assets)
    expect(one).toEqual([wind])
    expect(addOutage(one, assets).map(o => o.assetId)).toEqual(['wind-1', 'block-1'])
  })

  it('gdy każdy element ma awarię, nowa trafia na pierwszy, a osiedle z samą siecią jej nie dostaje', () => {
    const onlyWind = assets.filter(a => a.type === 'WIND_TURBINE' || a.type === 'GRID')
    expect(addOutage([wind], onlyWind)).toHaveLength(2)
    expect(addOutage([], assets.filter(a => a.type === 'GRID'))).toEqual([])
  })

  it('zmienia i usuwa tylko wskazaną awarię, bez zmiany poprzedniej listy', () => {
    const block: AssetOutage = { assetId: 'block-1', from: '08:00', to: '10:00' }
    const list = [wind, block]
    expect(changeOutage(list, 1, { assetId: 'block-2' })).toEqual([wind, { ...block, assetId: 'block-2' }])
    expect(removeOutage(list, 0)).toEqual([block])
    expect(list).toEqual([wind, block])
  })

  it.each([
    ['początek przed końcem zostawia koniec', '15:00', '18:00'],
    ['początek równy końcowi przesuwa koniec', '18:00', '19:00'],
    ['początek po końcu przesuwa koniec', '20:30', '21:30'],
    ['pod koniec doby koniec to 00:00', '23:30', '00:00'],
  ])('%s', (_, from, to) => {
    expect(changeOutage([wind], 0, { from })).toEqual([{ ...wind, from, to }])
  })

  it('awaria do końca doby zostaje do końca doby po zmianie początku', () => {
    expect(changeOutage([{ ...wind, to: '00:00' }], 0, { from: '22:00' })[0].to).toBe('00:00')
  })
})

describe('limit eksportu', () => {
  it.each([['', null], ['  ', null], ['0', 0], ['50', 50], ['12.5', 12.5], ['-5', -5], ['abc', null]])(
    '„%s” → %s', (text, expected) => expect(parseExportLimit(text)).toBe(expected))
})

describe('ustawienia w zapytaniu', () => {
  const request: SimulationRequest = {
    date: '2025-06-21', weather: 'openmeteo', prices: 'pse', strategy: 'PRICE_BASED',
    batteryMode: 'CHARGE_NOW', outages: [wind], exportLimitKw: 0,
  }

  it('wyczyszczenie zostawia dzień, pogodę, ceny i strategię', () => {
    expect(clearSettings(request)).toEqual({ ...request, batteryMode: 'AUTO', outages: [], exportLimitKw: null })
  })

  it('porównanie bierze awarie i limit (także 0), a pomija strategię i tryb magazynu', () => {
    expect(comparisonRequest(request)).toEqual({
      date: '2025-06-21', weather: 'openmeteo', prices: 'pse', outages: [wind], exportLimitKw: 0,
    })
  })
})

describe('opis ustawień', () => {
  it('ustawienia domyślne nie mają opisu', () => {
    expect(settingsCaption({}, assets)).toBeNull()
    expect(settingsCaption({ batteryMode: 'AUTO', outages: [], exportLimitKw: null }, assets)).toBeNull()
  })

  it('wszystkie ustawienia, godziny w formacie z serwera', () => {
    expect(settingsCaption({
      batteryMode: 'CHARGE_NOW', outages: [{ assetId: 'wind-1', from: '14:00:00', to: '18:00:00' }], exportLimitKw: 50,
    }, assets)).toBe('magazyn: ładuj teraz · awaria: Wiatrak 14:00–18:00 · limit eksportu 50,0 kW')
  })

  it('kilka awarii, koniec doby jako 24:00, nieznany element pod swoim id', () => {
    expect(settingsCaption({ outages: [{ ...wind, to: '00:00' }, { assetId: 'x-1', from: '08:00', to: '09:00' }] }, assets))
      .toBe('awarie: Wiatrak 14:00–24:00, x-1 08:00–09:00')
  })

  it('awaria budynku to awaria paneli, a trzymanie ładunku ma godzinę końca', () => {
    expect(settingsCaption({ batteryMode: 'HOLD_FOR_EVENING', outages: [{ ...wind, assetId: 'block-1' }] }, assets))
      .toBe('magazyn: trzymaj na wieczór (do 17:00) · awaria: Blok 1 (panele) 14:00–18:00')
  })

  it('limit 0 to zakaz eksportu, a nie brak limitu', () => {
    expect(settingsCaption({ exportLimitKw: 0 }, assets)).toBe('bez eksportu do sieci')
  })
})
