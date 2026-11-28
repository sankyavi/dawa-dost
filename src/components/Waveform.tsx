import { useEffect, useRef } from 'react'
import { getAnalyser } from '../audio/recorder'

/** Live mic level bars while listening. */
export function Waveform({ active }: { active: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!active) return
    const canvas = ref.current
    const g = canvas?.getContext('2d')
    if (!canvas || !g) return
    const analyser = getAnalyser()
    const data = new Uint8Array(analyser?.fftSize ?? 512)
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    let t = 0
    const BARS = 28
    const draw = () => {
      const dpr = window.devicePixelRatio || 1
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      if (canvas.width !== w * dpr) {
        canvas.width = w * dpr
        canvas.height = h * dpr
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, w, h)
      let levels: number[]
      if (analyser) {
        analyser.getByteTimeDomainData(data)
        const step = Math.floor(data.length / BARS)
        levels = Array.from({ length: BARS }, (_, i) => {
          let peak = 0
          for (let j = 0; j < step; j++) peak = Math.max(peak, Math.abs((data[i * step + j] ?? 128) - 128))
          return Math.min(1, peak / 64)
        })
      } else {
        t += 0.12
        levels = Array.from({ length: BARS }, (_, i) => 0.25 + 0.2 * Math.sin(t + i * 0.6))
      }
      const bw = w / BARS
      g.fillStyle = '#0e5e47'
      levels.forEach((l, i) => {
        const bh = Math.max(4, l * h)
        g.beginPath()
        g.roundRect(i * bw + bw * 0.2, (h - bh) / 2, bw * 0.6, bh, 3)
        g.fill()
      })
      if (!reduce) raf = requestAnimationFrame(draw)
      else raf = window.setTimeout(draw, 250) as unknown as number
    }
    draw()
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(raf)
    }
  }, [active])
  return <canvas ref={ref} className="h-14 w-full" aria-hidden />
}
