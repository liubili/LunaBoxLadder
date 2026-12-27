import { Box, Button, Column, IconButton, Input, Row, Text, useState, useMemo, useRef } from 'lunabox'
import type { Context } from 'lunabox'
import { at, type Grab } from './chart'
import {
  clamp,
  insertAt,
  insertionIndex,
  ordered,
  place,
  value,
  type Axis,
  type Board,
  type Entry,
  type LibraryGame,
  type Point,
} from './model'
import { useSlide } from './motion'

const head = 60,
  lineHeight = 44,
  foot = 46
function grip() {
  return (
    <Column gap={3} width={30} align="center" justify="center">
      {[0, 1, 2].map(() => (
        <Row gap={3}>
          <Box width={3} height={3} radius="full" background="textMuted" />
          <Box width={3} height={3} radius="full" background="textMuted" />
        </Row>
      ))}
    </Column>
  )
}
export function useQuick(
  ctx: Context,
  b: Board,
  games: Map<string, LibraryGame>,
  ranked: Map<string, Entry>,
  area: { w: number; h: number },
  save: (next: Board) => boolean,
  stop: () => void,
  editGame: (id: string) => void,
) {
  const t = ctx.i18n.t
  const [active, enable] = useState(false)
  const progress = useSlide(active)
  const [axis, change] = useState<Axis>('y')
  const [query, search] = useState('')
  const [start, scroll] = useState(0)
  const [poolStart, browse] = useState(0)
  const [picked, pick] = useState('')
  const lastWheel = useRef(0)
  const { w, h } = area
  const split = w - clamp(Math.round(w * 0.36), 192, 510)
  // 转场时两种视图同时存在，仅绘制前几行。限制分页大小，给缩放探测和弹窗留出节点。
  const ready = active && progress === 1
  const capacity = Math.min(ready ? 22 : 6, Math.max(1, Math.floor((h - head - foot) / lineHeight)))
  const rows = useMemo(() => (active || progress > 0 ? ordered(b, axis) : []), [active, progress > 0, b, axis])
  const pool = useMemo(() => {
    if (!active && progress === 0) return []
    const q = query.trim().toLowerCase()
    return [...games.values()].filter(
      (g) =>
        !ranked.has(g.id) &&
        (!q || [g.name, g.company, ...(g.aliases ?? [])].some((s) => s?.toLowerCase().includes(q))),
    )
  }, [active, progress > 0, games, ranked, query])
  const left = clamp(start, 0, Math.max(0, rows.length - capacity))
  const right = clamp(poolStart, 0, Math.max(0, pool.length - capacity))
  const visible = rows.slice(left, left + capacity)
  const end = left + visible.length
  const reset = () => {
    stop()
    pick('')
    scroll(0)
    browse(0)
    search('')
  }
  const toggle = () => {
    reset()
    enable(!active)
  }
  const select = (next: Axis) => {
    stop()
    pick('')
    scroll(0)
    change(next)
  }
  const name = (id: string) => ranked.get(id)?.series?.name || games.get(id)?.name || t('missing')
  const drop = (p: Point, id: string) => {
    if (p.x < 0 || p.x >= split || p.y < head - 12 || p.y > h - foot + 3) return
    const gap = clamp(Math.round((p.y - head) / lineHeight), 0, visible.length)
    const slot = left + gap
    const index = insertionIndex(
      slot,
      rows.findIndex((e) => e.id === id),
    )
    return {
      slot,
      index,
      line: { right: w - split + 12, bottom: h - head - gap * lineHeight - 1, width: split - 24 },
    }
  }
  const insert = (id: string, slot: number) => {
    const next = insertAt(b, axis, id, slot)
    if (next !== b && save(next)) {
      const index = insertionIndex(
        slot,
        rows.findIndex((e) => e.id === id),
      )
      if (index < left) scroll(index)
      if (index >= left + capacity) scroll(index - capacity + 1)
    }
    pick('')
  }
  const click = (id: string) => {
    stop()
    pick(picked === id ? '' : id)
  }
  const step = (fromPool: boolean, n: number) => {
    stop()
    if (fromPool) browse(clamp(right + n, 0, Math.max(0, pool.length - capacity)))
    else scroll(clamp(left + n, 0, Math.max(0, rows.length - capacity)))
  }
  const wheel = (fromPool: boolean, dy: number) => {
    if (!dy || Date.now() - lastWheel.current < 65) return
    lastWheel.current = Date.now()
    step(fromPool, Math.sign(dy) * Math.min(3, capacity))
  }
  const pager = (fromPool: boolean) => {
    const count = fromPool ? pool.length : rows.length
    const offset = fromPool ? right : left
    if (count <= capacity) return null
    return (
      <Row align="center" gap={4}>
        <IconButton
          k={fromPool ? 'pool-prev' : 'sort-prev'}
          size="sm"
          icon="chevron-left"
          disabled={offset === 0}
          onPress={() => step(fromPool, -capacity)}
        />
        <Text
          size="xs"
          tone="muted"
          text={offset + 1 + '–' + Math.min(count, offset + capacity) + ' / ' + count}
        />
        <IconButton
          k={fromPool ? 'pool-next' : 'sort-next'}
          size="sm"
          icon="chevron-right"
          disabled={offset + capacity >= count}
          onPress={() => step(fromPool, capacity)}
        />
      </Row>
    )
  }
  const controls = (
    <Row align="center" gap={5}>
      {(['x', 'y'] as const).map((k) => (
        <Button
          k={'sort-' + k}
          size="sm"
          variant={k === axis ? 'primary' : 'ghost'}
          label={t('sort.' + k)}
          onPress={() => select(k)}
        />
      ))}
      <Button
        k="back-chart"
        size="sm"
        variant="ghost"
        icon="chart-line"
        label={t('backChart')}
        onPress={toggle}
      />
    </Row>
  )
  function render(grab: Grab) {
    const direction = axis === 'x' ? b.left + '  →  ' + b.right : b.top + '  →  ' + b.bottom
    return (
      <Box k="quick-view" {...at(0, 0, w, h)} clip background="appBg">
        <Box {...at(0, 0, split, h)} background="cardBg" onWheel={({ dy }) => wheel(false, dy)}>
          <Row {...at(17, 0, split - 34, head - 1)} align="center" gap={10}>
            <Text text={t('quick')} size="lg" weight="bold" tone="strong" />
            <Column grow={1} basis={0} minWidth={0}>
              <Text text={direction} tone="accent" weight="medium" size="sm" maxLines={1} />
            </Column>
            <Text text={t('count', { n: rows.length })} tone="muted" size="sm" />
          </Row>
          <Box {...at(0, head - 1, split, 1)} background="textMuted@0.18" />
          {visible.map((p, i) => {
            const y = head + i * lineHeight
            const score = value(p[axis], axis === 'x' ? b.zx : b.zy)
            return (
              <Box
                k={'rank-row-' + p.id}
                {...at(0, y, split, lineHeight)}
                background={picked === p.id ? 'accentSoft' : undefined}
                hoverBackground="accentSoft"
                onWheel={({ dy }) => wheel(false, dy)}
              >
                <Row {...at(5, 0, split - 10, lineHeight)} align="center" gap={6}>
                  {grip()}
                  <Box width={32}>
                    <Text
                      text={String(left + i + 1).padStart(2, '0')}
                      weight="semibold"
                      tone={left + i < 3 ? 'accent' : 'muted'}
                      size="sm"
                    />
                  </Box>
                  <Column grow={1} basis={0} minWidth={0}>
                    <Text text={name(p.id)} weight="medium" maxLines={1} tone="strong" />
                    {p.series && (
                      <Text text={t('seriesCount', { n: p.series.ids.length })} size="xs" tone="muted" />
                    )}
                  </Column>
                  <Box width={42} align="end">
                    <Text text={String(score)} size="sm" tone="muted" />
                  </Box>
                  <IconButton
                    k={'remove-row-' + p.id}
                    icon="close"
                    label={t('remove')}
                    size="sm"
                    onPress={() => {
                      stop()
                      pick('')
                      save(place(b, p.id))
                    }}
                  />
                </Row>
                <Box
                  {...at(42, 0, split - 88, lineHeight)}
                  onPress={() => (picked ? insert(picked, left + i) : editGame(p.id))}
                />
                <Box
                  {...at(42, lineHeight - 1, split - 60, 1)}
                  background="textMuted@0.1"
                  pointerEvents="none"
                />
                {ready && grab(p.id, 'order', { x: 0, y }, 42, lineHeight, false)}
              </Box>
            )
          })}
          {!rows.length && (
            <Column
              {...at(16, head, split - 32, h - head - foot)}
              align="center"
              justify="center"
              onPress={() => {
                if (picked) insert(picked, 0)
              }}
            >
              <Text text={t('quickEmpty')} tone="muted" size="sm" wrap />
            </Column>
          )}
          <Row {...at(10, h - foot, split - 20, foot)} align="center" gap={4}>
            {picked ? (
              <>
                <IconButton icon="close" size="sm" label={t('cancel')} onPress={() => pick('')} />
                <Button
                  k="insert-end"
                  label={t('insertEnd')}
                  size="sm"
                  variant="ghost"
                  onPress={() => insert(picked, end)}
                />
              </>
            ) : null}
            <Column grow={1} basis={0} minWidth={0}>
              <Text
                text={picked ? name(picked) + ' · ' + t('pickHint') : t('handleHint')}
                tone={picked ? 'accent' : 'muted'}
                size="xs"
                maxLines={1}
              />
            </Column>
            {pager(false)}
          </Row>
        </Box>
        <Box {...at(split, 0, 1, h)} background="textMuted@0.20" />
        <Box {...at(split + 1, 0, w - split - 1, h)} onWheel={({ dy }) => wheel(true, dy)}>
          <Row {...at(12, 0, w - split - 24, head)} align="center" gap={10}>
            {w - split >= 266 && <Text text={t('new') + ' ' + pool.length} size="sm" weight="semibold" />}
            <Column grow={1} basis={0} minWidth={0}>
              <Input
                k="pool-search"
                value={query}
                placeholder={t('quickSearch')}
                onChange={(q) => {
                  stop()
                  search(q)
                  browse(0)
                }}
              />
            </Column>
          </Row>
          {pool.slice(right, right + capacity).map((g, i) => {
            const y = head + i * lineHeight
            return (
              <Box
                k={'pool-row-' + g.id}
                {...at(0, y, w - split - 1, lineHeight)}
                background={picked === g.id ? 'accentSoft' : undefined}
                hoverBackground="accentSoft"
              >
                <Row {...at(5, 0, w - split - 17, lineHeight)} gap={6} align="center">
                  {grip()}
                  <Column grow={1} minWidth={0} basis={0}>
                    <Text text={g.name} weight="medium" size="sm" maxLines={1} />
                    {g.company && <Text text={g.company} size="xs" tone="muted" maxLines={1} />}
                  </Column>
                </Row>
                {ready && grab(g.id, 'pool', { x: split + 1, y }, w - split - 1, lineHeight, false)}
              </Box>
            )
          })}
          {pool.length === 0 && (
            <Box {...at(12, head, w - split - 24, h - head - foot)} align="center" justify="center">
              <Text text={t(query ? 'none' : 'noPool')} tone="muted" size="sm" />
            </Box>
          )}
          <Row {...at(12, h - foot, w - split - 24, foot)} align="center" justify="center">
            {pager(true) ?? <Text text={t('poolHint')} tone="muted" size="xs" maxLines={1} />}
          </Row>
        </Box>
      </Box>
    )
  }
  return {
    active,
    progress,
    toggle,
    clear: () => pick(''),
    controls,
    render,
    drop,
    insert,
    click,
    wheel,
    name,
    reset,
  }
}
