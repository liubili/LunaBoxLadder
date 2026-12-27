import { Box, Grid, ScrollArea, useEffect, useRef, useState } from 'lunabox'

// 2.2 的侧栏没有尺寸回调。按 Grid 的原生列数规则检测换行，两次测量把边距误差缩小到 4 个逻辑像素以内。
const widths = Array.from({ length: 34 }, (_, i) => 448 + 96 * i)
const heights = Array.from({ length: 28 }, (_, i) => 320 + 64 * i)
const initial = () => ({ w: widths.at(-1)!, h: heights.at(-1)! })
function gauge(n: number) {
  return (
    <Grid minColWidth={(n - 64 - 2) / 2} gap={2}>
      <Box height={14} />
      <Box height={14} />
    </Grid>
  )
}
export function useFit() {
  const [area, update] = useState({ w: 960, h: 640 })
  type Phase = 'coarse' | 'fine' | 'ready'
  const [pass, advance] = useState({ phase: 'coarse' as Phase, warm: false, round: 0 })
  const { phase, warm, round } = pass
  const candidate = useRef(initial())
  const lower = useRef({ w: 0, h: 0 })
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current)
  }
  const schedule = () => {
    cancel()
    timer.current = setTimeout(() => {
      if (phase === 'coarse') {
        lower.current = candidate.current
        candidate.current = { w: lower.current.w + 92, h: lower.current.h + 60 }
        advance({ phase: 'fine', warm: round > 0, round })
      } else {
        update({ ...candidate.current })
        advance({ phase: 'ready', warm: false, round })
      }
    }, 65)
  }
  const fit = (axis: 'w' | 'h', max: number) => {
    if (max >= candidate.current[axis]) return
    candidate.current[axis] = max
    schedule()
  }
  const resize = () => {
    // 测量过程中也可能再次最大化。单独防抖，避免切换测量阶段时丢掉最后一次变化。
    if (pending.current) clearTimeout(pending.current)
    pending.current = setTimeout(() => {
      cancel()
      candidate.current = initial()
      advance((last) => ({ phase: 'coarse', warm: true, round: last.round + 1 }))
    }, 90)
  }
  useEffect(
    () => () => {
      if (pending.current) clearTimeout(pending.current)
    },
    [],
  )
  useEffect(() => {
    // 宿主复用同名 ScrollArea 的上一帧滚动范围。先布局，再接收探测结果。
    if (warm) timer.current = setTimeout(() => advance({ ...pass, warm: false }), 40)
    return cancel
  }, [pass])
  const ws = phase === 'coarse' ? widths : Array.from({ length: 24 }, (_, i) => lower.current.w + 4 * i)
  const hs = phase === 'coarse' ? heights : Array.from({ length: 16 }, (_, i) => lower.current.h + 4 * i)
  const probes = (
    <Box position="absolute" left={0} top={0} bottom={0} width={4} pointerEvents="none" opacity={0.001} clip>
      <ScrollArea k="viewport" grow={1} autoScrollBottom onReachBottom={resize}>
        <Box height={4100} shrink={0} />
      </ScrollArea>
      <Box position="absolute" inset={0} clip>
        <ScrollArea k="viewport-width" height={8} autoScrollBottom onReachBottom={resize}>
          {gauge(area.w)}
          {gauge(area.w + 4)}
        </ScrollArea>
      </Box>
      {phase !== 'ready' && !warm && (
        <Box position="absolute" inset={0} clip>
          <ScrollArea k={phase + '-ready'} height={1} autoScrollBottom onReachBottom={schedule}>
            <Box height={5} />
          </ScrollArea>
        </Box>
      )}
      {phase !== 'ready' &&
        ws.slice(1).map((n, i) => (
          <Box position="absolute" inset={0} clip>
            <ScrollArea
              k={phase + 'w' + i}
              height={16}
              onReachBottom={warm ? undefined : () => fit('w', ws[i])}
            >
              {gauge(n)}
            </ScrollArea>
          </Box>
        ))}
      {phase !== 'ready' &&
        hs.slice(1).map((n, i) => (
          <Box position="absolute" inset={0} clip>
            <ScrollArea
              k={phase + 'h' + i}
              grow={1}
              autoScrollBottom
              onReachBottom={warm ? undefined : () => fit('h', hs[i])}
            >
              <Box height={n} shrink={0} />
            </ScrollArea>
          </Box>
        ))}
    </Box>
  )
  return { probes, area, sizing: phase !== 'ready', resize }
}
