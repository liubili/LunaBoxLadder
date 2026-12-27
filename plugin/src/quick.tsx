import {
  Box,
  Button,
  Column,
  DropdownMenu,
  Icon,
  IconButton,
  useEffect,
  Input,
  Row,
  Text,
  Tooltip,
  useState,
  useMemo,
  useRef,
} from 'lunabox'
import type { Context, Category } from 'lunabox'
import { at, ladderGlyph, type Grab } from './chart'
import {
  clamp,
  distribute,
  insertMany,
  matchesPool,
  poolRows,
  unrank,
  members,
  type Book,
  type Series,
  insertionIndex,
  ordered,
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
  book: Book,
  games: Map<string, LibraryGame>,
  ranked: Map<string, Entry>,
  area: { w: number; h: number },
  save: (next: Board) => boolean,
  stop: () => void,
  editGame: (id: string) => void,
  merge: (ids: string[], pool: boolean, initialName?: string) => void,
) {
  const t = ctx.i18n.t
  const [active, enable] = useState(false)
  const progress = useSlide(active)
  const [axis, change] = useState<Axis>('y')
  const [query, search] = useState('')
  const [start, scroll] = useState(0)
  const [poolStart, browse] = useState(0)
  const [picked, pick] = useState<string[]>([])
  const [separate, setSeparate] = useState(false)
  const [folders, setFolders] = useState<Category[]>([])
  const [folder, setFolder] = useState<Series | undefined>(undefined)
  const [fetching, setFetching] = useState(false)
  const request = useRef(0)
  const lastWheel = useRef(0)
  const { w, h } = area
  const split = w - clamp(Math.round(w * 0.36), 192, 510)
  const ready = active && progress === 1
  const capacity = Math.min(ready ? 21 : 6, Math.max(1, Math.floor((h - head - foot) / lineHeight)))
  const showing = active || progress > 0
  const rows = useMemo(() => (showing ? ordered(b, axis) : []), [showing, b, axis])
  const all = useMemo(
    () => (showing ? poolRows(book, games, separate, folder) : []),
    [showing, book, games, separate, folder],
  )
  const pool = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return all
    return all.filter((p) => matchesPool(p, games, q))
  }, [all, query, games])
  const byId = useMemo(() => new Map([...rows, ...all].map((p) => [p.id, p])), [rows, all])
  const chosen = useMemo(() => new Set(picked.filter((id) => byId.has(id))), [picked, byId])
  const fromLeft = picked.length > 0 && ranked.has(picked[0])
  const batch = useMemo(
    () => (chosen.size ? (fromLeft ? rows : all).filter((p) => chosen.has(p.id)) : []),
    [chosen, fromLeft, rows, all],
  )
  const count = batch.length
  const spaced = useMemo(() => (ready && !count ? distribute(b, axis) : b), [ready, count, b, axis])
  const left = clamp(start, 0, Math.max(0, rows.length - capacity))
  const right = clamp(poolStart, 0, Math.max(0, pool.length - capacity))
  const visible = rows.slice(left, left + capacity)
  const candidates = pool.slice(right, right + capacity)
  const end = left + visible.length
  const clear = () => {
    if (picked.length) pick([])
  }
  function reset() {
    stop()
    clear()
    scroll(0)
    browse(0)
    search('')
    request.current++
    setFolder(undefined)
    setFetching(false)
    setSeparate(false)
  }
  useEffect(() => {
    if (!active || !ctx.categories) return
    let live = true
    ctx.categories.list().then(
      (list) => {
        if (live) setFolders(list ?? [])
      },
      () => {
        if (live) setFolders([])
      },
    )
    return () => {
      live = false
      request.current++
    }
  }, [active])
  function filter(key: string) {
    stop()
    clear()
    browse(0)
    search('')
    const seq = ++request.current
    setFetching(false)
    if (key === 'singles' || key === 'groups') {
      setSeparate(key === 'singles')
      return
    }
    setSeparate(false)
    const source = folders.find((c) => 'folder-' + c.id === key)
    if (!source) {
      setFolder(undefined)
      return
    }
    setFetching(true)
    ctx.categories.games(source.id).then(
      (list) => {
        if (request.current !== seq) return
        setFolder({ name: source.name, ids: (list ?? []).map((g) => g.id) })
        setFetching(false)
        pick([])
      },
      () => {
        if (request.current !== seq) return
        setFetching(false)
        ctx.ui.toast(t('failed'), 'error')
      },
    )
  }
  const toggle = () => {
    reset()
    enable(!active)
  }
  const select = (next: Axis) => {
    stop()
    clear()
    scroll(0)
    change(next)
  }
  const name = (id: string) => byId.get(id)?.series?.name || games.get(id)?.name || t('missing')
  const label = (id: string) => (chosen.has(id) && count > 1 ? t('pickCount', { n: count }) : name(id))
  const targetIndex = (slot: number, id: string) =>
    insertionIndex(rows, slot, chosen.has(id) ? chosen : new Set([id]))
  const drop = (p: Point, id: string) => {
    if (p.x < 0 || p.x >= split || p.y < head - 12 || p.y > h - foot + 3) return
    const gap = clamp(Math.round((p.y - head) / lineHeight), 0, visible.length)
    const slot = left + gap
    return {
      slot,
      index: targetIndex(slot, id),
      line: { right: w - split + 12, bottom: h - head - gap * lineHeight - 1, width: split - 24 },
    }
  }
  const insert = (id: string, slot: number) => {
    const entry = byId.get(id)
    if (!entry) return
    const items = chosen.has(id) ? batch : [entry]
    if (!ranked.has(id) && items.reduce((n, p) => n + members(p).length, ranked.size) > 180) {
      ctx.ui.toast(t('full'), 'info')
      return
    }
    const next = insertMany(b, axis, items, slot)
    if (next !== b) {
      if (!save(next)) return
      const index = targetIndex(slot, id)
      if (index < left) scroll(index)
      else if (index + items.length > left + capacity) scroll(Math.min(index, index + items.length - capacity))
    }
    clear()
  }
  const click = (id: string) => {
    stop()
    if (fromLeft !== ranked.has(id)) pick([id])
    else pick(chosen.has(id) ? picked.filter((k) => k !== id) : [...picked, id])
  }
  const selectPage = (page: Entry[], leftSide: boolean) => {
    const selected = page.every((p) => chosen.has(p.id))
    return (
      <IconButton
        k={leftSide ? 'select-ranked' : 'select-pool'}
        size="sm"
        icon={selected ? 'check-circle' : 'circle-outline'}
        active={selected}
        label={t(selected ? 'unselectPage' : 'selectPage')}
        onPress={() => {
          stop()
          const next = new Set(fromLeft === leftSide ? picked : [])
          for (const p of page)
            if (selected) next.delete(p.id)
            else next.add(p.id)
          pick([...next])
        }}
      />
    )
  }
  const remove = (ids: ReadonlySet<string>) => {
    stop()
    if (save(unrank(b, ids))) clear()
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
        icon={ladderGlyph}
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
          <Row
            {...at(split > 380 ? 41 : 5, 0, split - (split > 380 ? 53 : 10), head - 1)}
            align="center"
            gap={split > 380 ? 10 : 4}
          >
            {visible.length > 0 && selectPage(visible, true)}
            <Text
              text={count ? t('pickCount', { n: count }) : t('quick')}
              size={count ? 'sm' : 'lg'}
              weight="bold"
              tone={count ? 'accent' : 'strong'}
            />
            <Column grow={1} basis={0} minWidth={0}>
              <Text text={direction} tone="accent" weight="medium" size="sm" maxLines={1} />
            </Column>
            {count > 1 && !batch.some((p) => p.series) && (
              <Button
                k="merge-picked"
                size="sm"
                variant="ghost"
                icon={split > 380 ? 'folder-multiple' : undefined}
                label={t('mergePicked')}
                onPress={() => {
                  if (!fromLeft) filter('all')
                  merge(
                    batch.map((p) => p.id),
                    !fromLeft,
                  )
                }}
              />
            )}
            {count > 0 && fromLeft && (
              <Button
                k="remove-picked"
                size="sm"
                variant="ghost"
                label={t('removePicked')}
                onPress={() => remove(chosen)}
              />
            )}
            {!count && split > 480 && <Text text={t('count', { n: rows.length })} tone="muted" size="sm" />}
            {!count && (
              <Button
                k="distribute"
                size="sm"
                variant="secondary"
                label={t('distribute')}
                disabled={spaced === b}
                onPress={() => {
                  stop()
                  if (spaced !== b) save(spaced)
                }}
              />
            )}
          </Row>
          <Box {...at(0, head - 1, split, 1)} background="textMuted@0.18" />
          {visible.map((p, i) => {
            const y = head + i * lineHeight
            const score = value(p[axis], axis === 'x' ? b.zx : b.zy)
            return (
              <Box
                k={'rank-row-' + p.id}
                {...at(0, y, split, lineHeight)}
                background={chosen.has(p.id) ? 'accentSoft' : undefined}
                hoverBackground="accentSoft"
                onWheel={({ dy }) => wheel(false, dy)}
              >
                <Row {...at(5, 0, split - 10, lineHeight)} align="center" gap={6}>
                  {grip()}
                  <IconButton
                    k={'check-' + p.id}
                    active={chosen.has(p.id)}
                    icon={chosen.has(p.id) ? 'check-circle' : 'circle-outline'}
                    size="sm"
                    label={t('choose')}
                    onPress={() => click(p.id)}
                  />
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
                    onPress={() => remove(new Set([p.id]))}
                  />
                </Row>
                <Tooltip content={name(p.id)}>
                  <Box
                    k={'target-' + p.id}
                    {...at(78, 0, split - 124, lineHeight)}
                    onWheel={({ dy }) => wheel(false, dy)}
                    onPress={() => (count ? insert(batch[0].id, left + i) : editGame(p.id))}
                  />
                </Tooltip>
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
                if (count) insert(batch[0].id, 0)
              }}
            >
              <Text text={t('quickEmpty')} tone="muted" size="sm" wrap />
            </Column>
          )}
          <Row {...at(10, h - foot, split - 20, foot)} align="center" gap={4}>
            {count ? (
              <>
                <IconButton icon="close" size="sm" label={t('cancel')} k="clear-picked" onPress={clear} />
                <Button
                  k="insert-end"
                  label={t('insertEnd')}
                  size="sm"
                  variant="ghost"
                  onPress={() => insert(batch[0].id, end)}
                />
              </>
            ) : null}
            <Column grow={1} basis={0} minWidth={0}>
              <Text
                text={count ? t('dragBatch') : t('handleHint')}
                tone={count ? 'accent' : 'muted'}
                size="xs"
                maxLines={1}
              />
            </Column>
            {pager(false)}
          </Row>
        </Box>
        <Box {...at(split, 0, 1, h)} background="textMuted@0.20" />
        <Box {...at(split + 1, 0, w - split - 1, h)} onWheel={({ dy }) => wheel(true, dy)}>
          <Row {...at(4, 0, w - split - 12, head)} align="center" gap={6}>
            {!fetching && candidates.length > 0 && selectPage(candidates, false)}
            {w - split >= 308 && (
              <Box maxWidth={Math.min(106, w - split - 232)}>
                <Text
                  text={(folder?.name ?? t('new')) + ' ' + pool.length}
                  size="sm"
                  weight="semibold"
                  maxLines={1}
                />
              </Box>
            )}
            <Column grow={1} basis={0} minWidth={0}>
              <Input
                k="pool-search"
                value={query}
                placeholder={w - split >= 308 ? t('quickSearch') : (folder?.name ?? t('new'))}
                onChange={(q) => {
                  stop()
                  search(q)
                  browse(0)
                }}
              />
            </Column>
            <DropdownMenu
              k="collections"
              icon="folder-multiple"
              size="sm"
              align="end"
              items={[
                { key: 'all', label: t('allUnranked') },
                { key: separate ? 'groups' : 'singles', label: t(separate ? 'asGroups' : 'asSingles') },
                ...folders.map((f, i) => ({
                  key: 'folder-' + f.id,
                  label: f.name,
                  icon: 'folder',
                  dividerBefore: i === 0,
                })),
              ]}
              onSelect={filter}
            />
          </Row>
          {!fetching &&
            candidates.map((g, i) => {
              const sub = g.series ? t('collectionCount', { n: g.series.ids.length }) : games.get(g.id)?.company
              const y = head + i * lineHeight
              return (
                <Tooltip content={name(g.id)}>
                  <Box
                    k={'pool-row-' + g.id}
                    {...at(0, y, w - split - 1, lineHeight)}
                    background={chosen.has(g.id) ? 'accentSoft' : undefined}
                    hoverBackground="accentSoft"
                  >
                    <Row {...at(5, 0, w - split - 17, lineHeight)} gap={6} align="center">
                      <Box width={30} align="center">
                        <Icon
                          name={chosen.has(g.id) ? 'check-circle' : 'circle-outline'}
                          size={18}
                          tone={chosen.has(g.id) ? 'accent' : 'muted'}
                        />
                      </Box>
                      <Column grow={1} minWidth={0} basis={0}>
                        <Text text={name(g.id)} weight="medium" size="sm" maxLines={1} />
                        {sub && <Text text={sub} size="xs" tone="muted" maxLines={1} />}
                      </Column>
                    </Row>
                    {ready && grab(g.id, 'pool', { x: split + 1, y }, w - split - 1, lineHeight, false)}
                  </Box>
                </Tooltip>
              )
            })}
          {(fetching || pool.length === 0) && (
            <Box {...at(12, head, w - split - 24, h - head - foot)} align="center" justify="center">
              <Text
                text={t(fetching ? 'loading' : query || folder ? 'none' : 'noPool')}
                tone="muted"
                size="sm"
              />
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
    clear,
    controls,
    render,
    drop,
    insert,
    click,
    wheel,
    name: label,
    open: (id: string) => {
      const entry = byId.get(id)
      if (entry?.series) {
        filter('all')
        merge(entry.series.ids, true, entry.series.name)
      } else editGame(id)
    },
    reset,
  }
}
