import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, LegendComponent, MarkAreaComponent, MarkLineComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

// Tylko potrzebne części ECharts – mniejsza strona niż przy imporcie całej biblioteki.
echarts.use([LineChart, GridComponent, LegendComponent, MarkAreaComponent, MarkLineComponent, TooltipComponent, CanvasRenderer])

/**
 * Wykres Apache ECharts w React: tworzy wykres przy pierwszym wyświetleniu, podmienia dane
 * przy każdej zmianie opcji, dopasowuje się do szerokości okna i sprząta po sobie.
 */
export function Chart({ option, overlay, height = 280, label }: {
  option: echarts.EChartsCoreOption
  /**
   * Część zmieniana często (linia wybranego kwadransa). Dokładana do wykresu bez jego przebudowy,
   * więc serie ukryte w legendzie zostają ukryte.
   */
  overlay?: echarts.EChartsCoreOption
  height?: number
  label: string
}) {
  const container = useRef<HTMLDivElement>(null)
  const chart = useRef<echarts.ECharts | null>(null)

  useEffect(() => {
    if (!container.current) {
      return
    }
    const instance = echarts.init(container.current)
    chart.current = instance
    const onResize = () => instance.resize()
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      instance.dispose()
      chart.current = null
    }
  }, [])

  useEffect(() => {
    chart.current?.setOption(option, true)
  }, [option])

  // Po efekcie wyżej: nowa opcja zastępuje cały wykres, więc nakładkę trzeba wtedy dołożyć ponownie.
  useEffect(() => {
    if (overlay) chart.current?.setOption(overlay)
  }, [option, overlay])

  return <div ref={container} role="img" aria-label={label} style={{ width: '100%', height }} />
}
