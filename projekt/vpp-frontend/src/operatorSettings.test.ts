import { describe, expect, it } from 'vitest'
import estateJson from '../../data/estate.json'
import {
  addOutage, changeOutage, clearSettings, comparisonRequest, exportLimitLabel, failedAssets, limitFromSlider, OUTAGE_STARTS,
  outageAssets, outageEnds, outageLanes, outageStatus, removeOutage, runHours, settingsCaption, unlimitedExportKw,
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

  it('pierwsza dodana awaria to panele bloku w południe, następna to inny element', () => {
    const one = addOutage([], assets)
    expect(one).toEqual([{ assetId: 'block-1', from: '10:00', to: '14:00' }])
    expect(addOutage(one, assets).map(o => o.assetId)).toEqual(['block-1', 'block-2'])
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

describe('awarie w kwadransach doby', () => {
  const block: AssetOutage = { assetId: 'block-1', from: '10:00', to: '14:00' }

  it.each([
    ['13:45', []], ['14:00', ['wind-1']], ['17:45', ['wind-1']], ['18:00', []],
  ])('początek się wlicza, koniec nie: %s → %j', (label, failed) => {
    expect([...failedAssets([wind], label)]).toEqual(failed)
    // serwer odsyła godziny z sekundami
    expect([...failedAssets([{ ...wind, from: '14:00:00', to: '18:00:00' }], label)]).toEqual(failed)
  })

  const lanes = (outages: AssetOutage[], labels = OUTAGE_STARTS) =>
    outageLanes(outages, labels, assets).map(({ name, runs }) => [name, ...runs.map(run => runHours(run, labels))])

  it('koniec 00:00 to koniec doby, a 00:00–00:00 to cała doba', () => {
    expect(outageLanes([{ ...wind, to: '00:00:00' }], OUTAGE_STARTS, assets))
      .toEqual([{ assetId: 'wind-1', name: 'Wiatrak', runs: [{ first: 56, last: 95 }] }])
    expect(lanes([{ ...wind, from: '00:00', to: '00:00' }])).toEqual([['Wiatrak', '00:00–24:00']])
  })

  it('bez awarii nie ma wierszy', () => {
    expect(lanes([])).toEqual([])
  })

  it('każdy element ma swój wiersz, także gdy awarie trwają jednocześnie', () => {
    expect(lanes([block, { ...wind, from: '12:00', to: '16:00' }]))
      .toEqual([['Blok 1 (panele)', '10:00–14:00'], ['Wiatrak', '12:00–16:00']])
  })

  it('kilka awarii jednego elementu to jeden wiersz', () => {
    expect(lanes([wind, block, { ...wind, from: '20:00', to: '21:00' }]))
      .toEqual([['Wiatrak', '14:00–18:00', '20:00–21:00'], ['Blok 1 (panele)', '10:00–14:00']])
  })

  it('zmiana czasu na letni: godziny 02:xx nie ma, więc awaria tylko w niej nie ma wiersza', () => {
    const labels = OUTAGE_STARTS.filter(label => !label.startsWith('02'))
    expect(lanes([{ ...wind, from: '02:00', to: '03:00' }], labels)).toEqual([])
    expect(outageLanes([{ ...wind, from: '01:00', to: '04:00' }], labels, assets)[0].runs).toEqual([{ first: 4, last: 11 }])
  })

  it('zmiana czasu na zimowy: awaria w powtórzonej godzinie trwa za każdym razem', () => {
    const second = ['02:00 (2)', '02:15 (2)', '02:30 (2)', '02:45 (2)']
    const labels = [...OUTAGE_STARTS.slice(0, 12), ...second, ...OUTAGE_STARTS.slice(12)]
    expect(outageLanes([{ ...wind, from: '02:00', to: '02:30' }], labels, assets)[0].runs)
      .toEqual([{ first: 8, last: 9 }, { first: 12, last: 13 }])
    expect(lanes([{ ...wind, from: '02:00', to: '03:00' }], labels)).toEqual([['Wiatrak', '02:00–03:00']])
  })

  it('stan obiektu: w budynku awaria paneli, poza godzinami awarii brak stanu', () => {
    const asset = (id: string) => assets.find(a => a.id === id)!
    expect(outageStatus(asset('block-1'), [block, wind], '10:00')).toBe('awaria paneli 10:00–14:00')
    expect(outageStatus(asset('wind-1'), [block, { ...wind, to: '00:00:00' }], '23:45')).toBe('awaria 14:00–24:00')
    expect(outageStatus(asset('block-1'), [block, wind], '14:00')).toBeNull()
    expect(outageStatus(asset('block-2'), [block, wind], '10:00')).toBeNull()
  })
})

describe('limit eksportu', () => {
  it('prawy koniec suwaka to łączna moc paneli i wiatraka, a bez źródeł 0', () => {
    expect(unlimitedExportKw(assets)).toBe(230)
    expect(unlimitedExportKw([{ ...assets[0], pvPeakKw: 41 }])).toBe(50)
    expect(unlimitedExportKw(assets.filter(a => a.type === 'GRID' || a.type === 'BATTERY'))).toBe(0)
  })

  it.each([[0, 0, 'zakaz eksportu'], [50, 50, '50 kW'], [220, 220, '220 kW'], [230, null, 'bez limitu']])(
    'suwak na %s → limit %s, „%s”', (value, limit, label) => {
      expect(limitFromSlider(value, 230)).toBe(limit)
      expect(exportLimitLabel(limit)).toBe(label)
    })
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
      .toBe('magazyn: trzymaj do 17:00 · awaria: Blok 1 (panele) 14:00–18:00')
  })

  it('limit 0 to zakaz eksportu, a nie brak limitu', () => {
    expect(settingsCaption({ exportLimitKw: 0 }, assets)).toBe('bez eksportu do sieci')
  })
})
