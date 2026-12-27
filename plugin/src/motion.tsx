import { Box, Column, ScrollArea, Text, useRef, useState, useEffect } from 'lunabox'
import type { Context } from 'lunabox'
import type { Appearance, LibraryGame, Point } from './model'
import { combinedCover } from './chart'

// 2.2.0 只有 showOnHover / hideOnHover，没有指针进出回调。
// 在条件节点首次显示时用一个空白滚动区的到底事件通知页面，不轮询鼠标。
export function pulse(id: string, inside: boolean, fire: () => void) {
  return (
    <Box
      k={'edge-' + id}
      position="absolute"
      left={0}
      top={0}
      width={8}
      height={6}
      showOnHover={inside}
      hideOnHover={!inside}
      pointerEvents="none"
      clip
    >
      <ScrollArea k={'signal-' + id} height={1} autoScrollBottom onReachBottom={fire}>
        <Box height={5} />
      </ScrollArea>
    </Box>
  )
}

type Ghost = {
  right: number
  bottom: number
  games: LibraryGame[]
  name?: string
  label: string
  valid: boolean
  look: Appearance
  line?: { right: number; bottom: number; width: number }
  row?: boolean
}
export function createPreview(ctx: Context) {
  let draw: ((g: Ghost | undefined) => void) | undefined
  let frame: ReturnType<typeof setTimeout> | undefined
  let pending: Ghost | undefined
  let last = 0
  const paintPending = () => {
    frame = undefined
    last = Date.now()
    draw?.(pending)
  }
  function clear() {
    if (frame) clearTimeout(frame)
    frame = undefined
    pending = undefined
    last = 0
    draw?.(undefined)
  }
  // 宿主按实例校验事件版本。只刷新前景层，让按下的卡片在整个拖动中保持原位和事件版本。
  ctx.ui.slot('app.decoration', {
    id: 'drag-preview',
    routes: ['/plugin/game-ladder/chart'],
    anchor: 'bottom-right',
    layer: 'foreground',
    pointerEvents: 'none',
    size: { width: 1, height: 1 },
    render: () => {
      const [ghost, paint] = useState<Ghost | undefined>(undefined)
      useEffect(() => {
        draw = paint
        return () => {
          draw = undefined
          clear()
        }
      }, [])
      if (!ghost) return <Box width={1} height={1} />
      if (ghost.row) {
        return (
          <Box width={1} height={1} pointerEvents="none">
            {ghost.line && (
              <Box
                k="insertion"
                position="absolute"
                {...ghost.line}
                height={3}
                radius="full"
                background="accent"
              >
                <Box
                  position="absolute"
                  left={0}
                  top={-3}
                  width={9}
                  height={9}
                  radius="full"
                  background="accent"
                />
              </Box>
            )}
            <Box
              k="moving-row"
              position="absolute"
              right={Math.max(4, ghost.right - 174)}
              bottom={ghost.bottom + 12}
              width={188}
              height={32}
              justify="center"
              paddingX={10}
              radius={7}
              background="textStrong"
              opacity={ghost.valid ? 0.95 : 0.65}
            >
              <Text
                text={ghost.label + '  ' + ghost.name}
                size="sm"
                weight="medium"
                maxLines={1}
                color="appBg"
              />
            </Box>
          </Box>
        )
      }
      const { scale, style } = ghost.look
      const full = style === 'full',
        title = style === 'title'
      const w = Math.round(((title ? 112 : full ? 78 : 52) * scale) / 100)
      const h = title ? Math.round((23 * scale) / 100) : full ? Math.round(w * 1.2) : w
      const width = Math.max(110, w)
      return (
        <Column
          k="ghost"
          position="absolute"
          right={ghost.right - width / 2}
          bottom={ghost.bottom - h / 2 - 28}
          width={width}
          height={h + 28}
          pointerEvents="none"
          align="center"
          gap={4}
          opacity={ghost.valid ? 0.96 : 0.6}
        >
          {title || !ghost.games.length ? (
            <Box height={h} width={width} align="center" justify="center">
              <Text
                text={ghost.name || ghost.games[0]?.name || '—'}
                size={Math.round((14 * scale) / 100)}
                weight="semibold"
                maxLines={1}
              />
            </Box>
          ) : (
            <Box width={w} height={h} radius={8} clip>
              {combinedCover(ghost.games, w, h)}
            </Box>
          )}
          <Box paddingX={6} paddingY={3} background="textStrong" radius={6}>
            <Text text={ghost.label} color="appBg" weight="medium" size="xs" maxLines={1} />
          </Box>
        </Column>
      )
    },
  })
  return {
    clear,
    move: (g: Ghost) => {
      pending = g
      if (frame) return
      const wait = 12 - (Date.now() - last)
      if (wait <= 0) paintPending()
      else frame = setTimeout(paintPending, wait)
    },
  }
}
export type Preview = ReturnType<typeof createPreview>

export type Motion = {
  key: string
  id: string
  pos: Point
  dx: number
  dy: number
  last: number
  timer?: ReturnType<typeof setTimeout>
}

// 翻页时只画相邻的两页。快速反向滚动时，从当前画面接着滑。
export function usePageSlide(index: number, list: LibraryGame[], count: number, open: boolean) {
  const current = useRef(index)
  const previous = useRef({ list, count, open })
  const [position, paint] = useState(index)
  const same =
    previous.current.list === list && previous.current.count === count && previous.current.open === open
  useEffect(() => {
    previous.current = { list, count, open }
    const from = same && open ? current.current : index
    const start = Date.now()
    let frame: ReturnType<typeof setTimeout>
    const tick = () => {
      const s = from === index ? 1 : Math.min(1, (Date.now() - start) / 210)
      current.current = s === 1 ? index : from + (index - from) * s * s * (3 - 2 * s)
      paint(current.current)
      if (s < 1) frame = setTimeout(tick, 16)
    }
    tick()
    return () => clearTimeout(frame)
  }, [index, list, count, open])
  return same && open ? position : index
}

export function useSlide(open: boolean) {
  const [progress, paint] = useState(0)
  const current = useRef(0)
  useEffect(() => {
    const from = current.current,
      to = open ? 1 : 0
    if (from === to) return
    const start = Date.now()
    let frame: ReturnType<typeof setTimeout>
    const tick = () => {
      const s = Math.min(1, (Date.now() - start) / (open ? 185 : 155))
      current.current = from + (to - from) * (1 - (1 - s) ** 3)
      paint(current.current)
      if (s < 1) frame = setTimeout(tick, 14)
    }
    tick()
    return () => clearTimeout(frame)
  }, [open])
  return progress
}

export function useShelf() {
  const [mode, setMode] = useState<'closed' | 'peek' | 'pinned' | 'blocked'>('closed')
  const open = mode === 'peek' || mode === 'pinned'
  const pinned = mode === 'pinned'
  const progress = useSlide(open)
  const pin = () => setMode('pinned')
  const close = () => setMode('blocked')
  const enter = () => setMode((m) => (m === 'closed' ? 'peek' : m))
  const leave = () => setMode((m) => (m === 'pinned' ? m : 'closed'))
  return { progress, pinned, open, mode, enter, leave, pin, close }
}
