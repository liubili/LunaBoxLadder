import {
  Box,
  Button,
  Column,
  DropdownMenu,
  Icon,
  IconButton,
  Input,
  Row,
  Spacer,
  Text,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'lunabox'
import type { Context } from 'lunabox'
import {
  geometry,
  constrain,
  type MoveMode,
  overview,
  clamp,
  library,
  place,
  poolRows,
  matchesPool,
  value,
  lip,
  readBook,
  putBoard,
  members,
  type Book,
  type Board,
  type LibraryGame,
  type Point,
  type Geometry,
  type View,
} from './model'
import { at, axes, gameCard, ladderGlyph, markers, type Grab } from './chart'
import { layoutMarkers } from './layout'
import { dialog, type Editor } from './edit'

import { useQuick } from './quick'
import { useFit } from './fit'
import { displayLibrary, type TitleBook } from './titles'
import { createPreview, usePan, useShelf, pulse, type Preview, type Motion } from './motion'
import { useAppearance, appearanceForm } from './settings'
const storageKey = 'boards.v2'

export function apply(ctx: Context) {
  const t = ctx.i18n.t
  const preview = createPreview(ctx)
  ctx.ui.slot('settings.section', {
    id: 'appearance',
    title: t('settings'),
    render: () => appearanceForm(ctx, useAppearance(ctx)),
  })
  ctx.ui.slot('sidebar.page', {
    id: 'chart',
    group: 'main',
    icon: ladderGlyph,
    title: t('title'),
    render: (props: { safeTop?: number }) => page(ctx, preview, Number(props?.safeTop) || 0),
  })
}

function ladderIcon() {
  return (
    <Column width={20} height={18} gap={3} align="start" shrink={0} pointerEvents="none">
      <Box width={20} height={4} radius={2} background="#E9AB21" />
      <Box width={14} height={4} radius={2} background="#9CAEC3" />
      <Box width={8} height={4} radius={2} background="#BD7343" />
    </Column>
  )
}

function page(ctx: Context, preview: Preview, safeTop: number) {
  const t = ctx.i18n.t
  const [start] = useState(() => {
    try {
      return {
        book: readBook(ctx.storage.get<Book>(storageKey), ctx.storage.get<Board>('board.v1'), t('title')),
      }
    } catch (err) {
      return { error: String(err) }
    }
  })
  if (!start.book)
    return (
      <Column padding={24}>
        <Text text={start.error} tone="danger" />
      </Column>
    )
  const [book, setBook] = useState(start.book)
  const sheet = book.sheets.find((s) => s.id === book.active)!
  const b = sheet.board
  const [originals, setGames] = useState(new Map<string, LibraryGame>())
  const [titles, setTitles] = useState(() => ctx.storage.get<TitleBook>('titles.v1') ?? {})
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [reload, refresh] = useState(0)
  const shelf = useShelf()
  const appearance = useAppearance(ctx)
  const games = useMemo(
    () => displayLibrary(originals, titles, appearance.look.nameMode),
    [originals, titles, appearance.look.nameMode],
  )
  const [armed, arm] = useState('')
  const { bounds, probes, area, sizing, resize } = useFit()
  const [mounted, mount] = useState(false)
  useEffect(() => {
    if (!sizing && !mounted) mount(true)
  }, [sizing])
  const [query, search] = useState('')
  const [filter, choose] = useState('all')
  const [pageNum, turn] = useState(0)
  const [editor, setEditor] = useState<Editor | undefined>(undefined)
  const editCount = useRef(0)
  const histories = useRef(new Map<string, Board[]>())
  const undo = histories.current.get(sheet.id) ?? []
  const drag = useRef<Motion | undefined>(undefined)
  const [view, setView] = useState(overview)
  const [moveMode, setMoveMode] = useState<MoveMode>(() => {
    const saved = ctx.storage.get<string>('move-mode')
    return saved === 'x' || saved === 'y' ? saved : 'free'
  })
  const panning = usePan(preview, setView)
  const geo = geometry(area, shelf.progress, appearance.look, view)
  // 临时展开时盖住图底部，收起时保留刚才的落点。固定后再给游戏库留出空间。
  const plot = shelf.pinned ? geo : geometry(area, 0, appearance.look, view)
  const { w, h, count } = geo
  const targetAt = (p: Point, id: string) => {
    const target = p.y > h ? undefined : plot.drop(p)
    return target && constrain(target, moveMode, ranked.get(id))
  }
  const stop = () => {
    panning.finish()
    if (drag.current?.timer) clearTimeout(drag.current.timer)
    drag.current = undefined
    preview.clear()
    arm('')
  }
  useEffect(() => {
    if (!mounted) return
    let alive = true
    setLoading(true)
    library(ctx).then(
      (list) => {
        if (alive) {
          setGames(list)
          setLoading(false)
          setFailed(false)
        }
      },
      () => {
        if (alive) {
          setLoading(false)
          setFailed(true)
        }
      },
    )
    return () => {
      alive = false
    }
  }, [reload, mounted])
  useEffect(() => {
    const sync = () => refresh((n) => n + 1)
    const off = [ctx.on('game/updated', sync), ctx.on('game/added', sync), ctx.on('game/deleted', sync)]
    return () => {
      stop()
      off.forEach((fn) => fn())
    }
  }, [])
  const ranked = useMemo(() => new Map(b.points.flatMap((p) => members(p).map((id) => [id, p] as const))), [b])
  const pending = useMemo(() => (filter === 'new' ? poolRows(book, games, false) : []), [filter, book, games])
  const collections = useMemo(
    () => new Map(pending.flatMap((p) => (p.series ? [[p.id, p.series] as const] : []))),
    [pending],
  )
  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (filter === 'new')
      return pending
        .filter((p) => matchesPool(p, games, q))
        .flatMap((p) => {
          if (p.series)
            return [
              {
                id: p.id,
                name: p.series.name,
                company: t('collectionCount', { n: p.series.ids.length }),
              } as LibraryGame,
            ]
          const g = games.get(p.id)
          return g ? [g] : []
        })
    return [...games.values()].filter(
      (g) =>
        (filter === 'all' || (filter === 'ranked' ? ranked.has(g.id) : g.status === filter)) &&
        (!q ||
          [g.name, g.company, ranked.get(g.id)?.series?.name, ...(g.aliases || [])].some((n) =>
            n?.toLowerCase().includes(q),
          )),
    )
  }, [games, query, filter, ranked, pending])
  const pages = Math.max(1, Math.ceil(list.length / count))
  const index = Math.min(pageNum, pages - 1)
  const edit = (v?: Editor) => {
    stop()
    if (v && quick.active) quick.clear()
    if (v && editor?.mode !== v.mode) editCount.current++
    setEditor(v)
  }
  const editAxes = () => edit({ mode: 'axes', zx: b.zx, zy: b.zy })
  const write = (next: Book) => {
    ctx.storage.set(storageKey, next)
    setBook(next)
  }
  const commit = (next: Book) => {
    write(next)
    for (const id of histories.current.keys())
      if (!next.sheets.some((s) => s.id === id)) histories.current.delete(id)
    if (next.active !== sheet.id) {
      setView(overview)
      turn(0)
      search('')
      choose('all')
      shelf.close()
      quick.reset()
    }
    edit()
  }
  const persist = (next: Board, previous?: Board) => {
    if (next.points.flatMap(members).length > 180) {
      ctx.ui.toast(t('full'), 'info')
      return false
    }
    write(putBoard(book, next))
    if (previous) {
      undo.push(previous)
      if (undo.length > 50) undo.shift()
      histories.current.set(sheet.id, undo)
    }
    return true
  }

  const quick = useQuick(
    ctx,
    b,
    book,
    games,
    ranked,
    area,
    (v) => persist(v, b),
    stop,
    (id) => edit({ mode: 'game', id }),
    (ids, pool, initialName) =>
      edit({ mode: 'series', ids, pool, initialName, page: 0, query: '', selected: true }),
  )
  const narrow = w < 810
  const selectMove = (key: MoveMode) => {
    stop()
    ctx.storage.set('move-mode', key)
    setMoveMode(key)
  }
  const wideChart = quick.progress === 0
  const chartWidth = Math.round(w * (1 - 0.55 * quick.progress))
  const animatedPlot = wideChart ? plot : geometry({ ...area, w: chartWidth }, 0, appearance.look, view)
  const zoom = (anchor: Point) => (e: { dy: number; precise?: boolean; scale?: number }) => {
    if (drag.current || editor || !wideChart || quick.active) return
    const factor = e.scale ?? (e.precise ? Math.exp(clamp(-e.dy / 300, -0.25, 0.25)) : 1.25 ** -Math.sign(e.dy))
    if (Number.isFinite(factor) && factor > 0 && factor !== 1) {
      const end = panning.finish()
      const base = end ? geometry(area, shelf.pinned ? shelf.progress : 0, appearance.look, end) : plot
      setView(base.zoomAt(anchor, factor))
    }
  }
  const pan = (delta: { dx: number; dy: number }) => {
    if (drag.current || editor || !wideChart || quick.active || sizing) return
    panning.move(plot, delta, (next: View) => (
      <Box
        k="moving-chart"
        position="absolute"
        right={0}
        bottom={geo.drawer}
        width={w}
        height={h}
        background="appBg"
        clip
      >
        {renderChart(geometry(area, shelf.pinned ? shelf.progress : 0, appearance.look, next), false)}
      </Box>
    ))
  }

  function finish(key: string) {
    const d = drag.current
    if (!d || d.key !== key) return
    const end = { x: d.pos.x + d.dx, y: d.pos.y + d.dy }
    if (quick.active) {
      const target = quick.drop(end, d.id)
      stop()
      if (target) quick.insert(d.id, target.slot)
      return
    }
    const target = targetAt(end, d.id)
    stop()
    if (target) persist(place(b, d.id, target, collections.get(d.id)), b)
    if (end.y < h || end.x < 0 || end.x > w || end.y > area.h) shelf.leave()
  }

  const grab: Grab = (id, source, pos, cw, ch, fromLibrary, marker) => {
    const collection = fromLibrary ? collections.get(id) : undefined
    const series = ranked.get(id)?.series ?? collection
    const covers = (series?.ids ?? [id])
      .map((mid) => games.get(mid))
      .filter((g): g is LibraryGame => !!g)
      .slice(0, 3)
    const isRow = source === 'pool' || source === 'order'
    const cols = isRow
      ? source === 'pool'
        ? Math.min(9, Math.ceil(cw / 44))
        : 1
      : fromLibrary
        ? b.points.length > 80
          ? 3
          : 5
        : 1
    const lines = isRow ? 3 : fromLibrary ? (b.points.length > 100 ? 4 : 5) : 1
    return (
      <>
        {Array.from({ length: cols * lines }, (_, i) => {
          const col = i % cols,
            row = Math.floor(i / cols)
          const left = Math.round((cw * col) / cols),
            top = Math.round((ch * row) / lines)
          const sw = Math.round((cw * (col + 1)) / cols) - left,
            sh = Math.round((ch * (row + 1)) / lines) - top
          const key = source + id + '-' + i
          const move = ({ dx, dy }: { dx: number; dy: number }) => {
            if (marker && ((moveMode === 'x' && !dx) || (moveMode === 'y' && !dy))) return
            if (panning.active) panning.finish()
            if (drag.current?.key !== key) {
              if (drag.current) stop()
              drag.current = {
                key,
                id,
                pos: marker ? plot.coord(marker.entry) : { x: pos.x + left + sw / 2, y: pos.y + top + sh / 2 },
                dx: 0,
                dy: 0,
                last: 0,
              }
            }
            const d = drag.current!
            if (!marker || moveMode !== 'y') d.dx += dx
            if (!marker || moveMode !== 'x') d.dy += dy
            if (Math.abs(d.dx) + Math.abs(d.dy) < 3 && !d.timer) return
            const x = d.pos.x + d.dx,
              y = d.pos.y + d.dy
            if (isRow) {
              const target = quick.drop({ x, y }, id)
              preview.move({
                games: [],
                name: quick.name(id),
                right: Math.round(w - x),
                bottom: Math.round(area.h - y),
                look: display,
                row: true,
                line: target?.line,
                valid: !!target,
                label: target ? '#' + (target.index + 1) : t('cancel'),
              })
            } else {
              const target = targetAt({ x, y }, id)
              const ghost = target && moveMode !== 'free' ? plot.coord(target) : { x, y }
              preview.move({
                games: covers,
                name: series?.name,
                right: Math.round(w - ghost.x),
                bottom: Math.round(area.h - ghost.y),
                look: marker ? { ...display, style: marker.kind === 'strip' ? 'small' : marker.kind } : display,
                valid: !!target,
                label: target ? value(target.x, b.zx) + '  ·  ' + value(target.y, b.zy) : t('cancel'),
              })
            }
            // 按住时宿主保持按下节点的悬停状态。松手在原区域内会发 press，在外部会切换 hideOnHover。
            // 只在位移间歇挂载离开通知，预览帧始终独立更新。
            d.last = Date.now()
            if (!d.timer) {
              const releaseCheck = () => {
                if (drag.current !== d) return
                const wait = 32 - (Date.now() - d.last)
                if (wait > 0) d.timer = setTimeout(releaseCheck, wait)
                else arm(key)
              }
              d.timer = setTimeout(releaseCheck, 32)
            }
          }
          const click = () => {
            const d = drag.current
            if (d?.key === key && d.timer) {
              finish(key)
              return
            }
            if (isRow) {
              quick.click(id)
              return
            }
            if (fromLibrary) shelf.pin()
            edit({ mode: 'game', id, collection })
          }
          // 2.2 仍支持右键编辑，2.3 已移除 Box 的 contextMenu 事件。
          const legacyMenu = {
            onContextMenu: () => {
              if (source === 'pool') return quick.open(id)
              if (fromLibrary) shelf.pin()
              edit({ mode: 'game', id, collection })
            },
          }
          return (
            <Box
              k={key}
              {...at(left, top, sw, sh)}
              label={series?.name ?? games.get(id)?.name}
              onWheel={
                isRow
                  ? ({ dy }) => quick.wheel(source === 'pool', dy)
                  : fromLibrary
                    ? wheel
                    : zoom(plot.coord(ranked.get(id)!))
              }
              onPan={move}
              onPress={click}
              {...legacyMenu}
            >
              {armed === key && pulse('release', false, () => finish(key))}
            </Box>
          )
        })}
      </>
    )
  }

  const stripLeft = Math.round((w - geo.stride) / 2)
  const strip = (position: number, moving: boolean) =>
    list.slice(Math.floor(position) * count, (Math.ceil(position) + 1) * count).map((g, i) => {
      const page = Math.floor(position) + Math.floor(i / count)
      const offset = Math.round((page - position) * geo.stride) - stripLeft
      const slot = i % count
      const x = geo.origin(slot).x + offset
      if (x + geo.card <= 0 || x >= geo.stride) return null
      return gameCard(
        geo,
        g,
        slot,
        ranked.has(g.id),
        moving || sizing || editor ? undefined : grab,
        ranked.get(g.id)?.series?.name,
        collections
          .get(g.id)
          ?.ids.map((mid) => games.get(mid))
          .filter((game): game is LibraryGame => !!game),
        offset,
      )
    })
  const filterItems = [
    { key: 'all', label: t('all') },
    { key: 'new', label: t('new') },
    { key: 'ranked', label: t('ranked') },
    { key: 'completed', label: t('completed') },
    { key: 'playing', label: t('playing') },
  ]
  const step = (n: number) => {
    const target = clamp(index + n, 0, pages - 1)
    if (target === index) return
    const from = preview.position ?? index
    shelf.pin()
    stop()
    turn(target)
    if (shelf.progress === 1) {
      preview.slide(from, target, (position) => (
        <Box
          k="moving-library"
          position="absolute"
          right={w - stripLeft - geo.stride}
          bottom={geo.drawer - 56 - geo.ch}
          width={geo.stride}
          height={geo.ch}
          clip
          background="appBg"
        >
          {strip(position, true)}
        </Box>
      ))
    }
  }
  const wheelAt = useRef(0)
  const wheel = ({ dx, dy }: { dx: number; dy: number }) => {
    const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy
    if (!delta || drag.current || Date.now() - wheelAt.current < 150) return
    wheelAt.current = Date.now()
    step(delta > 0 ? 1 : -1)
  }

  const hovering = shelf.mode === 'peek'
  const pin = () => {
    if (!drag.current) shelf.pin()
  }
  const close = () => {
    stop()
    shelf.close()
  }
  const toggle = () => (shelf.pinned ? close() : pin())
  const animating = shelf.progress > 0 && shelf.progress < 1
  const open = shelf.progress > 0
  const countTitle = t('count', { n: b.points.length })
  const showCompact = b.points.length > 110 || (b.points.length > 80 && (sizing || !wideChart))
  const display = {
    ...appearance.look,
    style: showCompact && appearance.look.style !== 'smart' ? ('title' as const) : appearance.look.style,
    scale: appearance.look.scale * Math.min(1.5, Math.sqrt(view.zoom)),
  }
  // 坐标在整张图上排一次。拖动画布只改变可见范围，不重算引线与卡片位置。
  const layout = useMemo(
    () => (quick.progress === 1 ? [] : layoutMarkers(b, animatedPlot, games, display)),
    [
      b,
      games,
      appearance.look,
      display.style,
      display.scale,
      animatedPlot.pw,
      animatedPlot.ph,
      quick.progress === 1,
    ],
  )
  function renderChart(frame: Geometry, interactive: boolean) {
    const { canvas } = frame
    return (
      <>
        <Box {...at(canvas.left, canvas.top, canvas.w, canvas.h)}>
          {axes(
            b,
            frame,
            interactive ? editAxes : undefined,
            t,
            interactive ? zoom : undefined,
            interactive && view.zoom > 1 ? pan : undefined,
          )}
        </Box>
        {markers(b, frame, games, layout, interactive ? grab : undefined, t, display.leadStyle)}
      </>
    )
  }
  return (
    <Column k="ladder" width="full" height="full" paddingTop={safeTop} clip>
      <Row width="full" height={38} paddingX={12} align="center" gap={6} shrink={0}>
        <Row
          k="boards"
          align="center"
          gap={5}
          height={32}
          paddingX={5}
          radius={6}
          hoverBackground="accentSoft"
          onPress={() => edit({ mode: 'sheets', page: Math.floor(book.sheets.indexOf(sheet) / 6) })}
        >
          {ladderIcon()}
          <Box maxWidth={Math.max(80, Math.min(300, w - 746))}>
            <Text text={sheet.name} weight="bold" tone="strong" size="lg" maxLines={1} />
          </Box>
          <Icon name="chevron-down" size={16} tone="muted" />
        </Row>
        {!narrow && (
          <Button
            k="ranking"
            label={countTitle}
            size="sm"
            variant="ghost"
            icon="format-list-numbered"
            disabled={!b.points.length}
            onPress={() => edit({ mode: 'ranking', page: 0 })}
          />
        )}
        {narrow && !quick.active && (
          <IconButton
            icon="format-list-numbered"
            k="ranking"
            label={countTitle}
            disabled={!b.points.length}
            onPress={() => edit({ mode: 'ranking', page: 0 })}
          />
        )}
        <Spacer />
        <IconButton
          k="undo"
          icon="restore"
          label={t('undo')}
          disabled={!undo.length}
          onPress={() => {
            stop()
            if (quick.active) quick.reset()
            const old = undo.pop()
            if (old) persist(old)
          }}
        />
        {quick.active ? (
          quick.controls
        ) : (
          <>
            {w < 700 ? (
              <Row align="center" gap={2}>
                <Text
                  text={moveMode === 'free' ? t('move.xy') : moveMode.toUpperCase()}
                  size="sm"
                  weight="semibold"
                  tone="accent"
                />
                <DropdownMenu
                  k="move-mode"
                  icon="chevron-down"
                  size="sm"
                  align="end"
                  label={t('move.' + moveMode)}
                  items={['free', 'x', 'y'].map((key) => ({
                    key,
                    label: t('move.' + key),
                    icon: key === moveMode ? 'check' : undefined,
                  }))}
                  onSelect={(key) => {
                    if (key === 'free' || key === 'x' || key === 'y') selectMove(key)
                  }}
                />
              </Row>
            ) : (
              <Row align="center" gap={2}>
                {(['free', 'x', 'y'] as const).map((key) => (
                  <Button
                    k={'move-' + key}
                    size="sm"
                    label={t('move.' + key)}
                    variant={moveMode === key ? 'secondary' : 'ghost'}
                    onPress={() => selectMove(key)}
                  />
                ))}
              </Row>
            )}
            <Button
              k="quick"
              label={t('quick')}
              icon="sort-descending"
              size="sm"
              variant="ghost"
              onPress={() => {
                shelf.close()
                quick.toggle()
              }}
            />
            <IconButton
              k="palette"
              icon="palette"
              label={t('palette')}
              onPress={() => edit({ mode: 'palette', target: 'start', palette: b.palette ?? {}, revision: 0 })}
            />
            {narrow ? (
              <>
                <IconButton k="axes" icon="tune-variant" label={t('axes')} onPress={editAxes} />
                <IconButton
                  k="settings"
                  icon="cog-outline"
                  label={t('settings')}
                  onPress={() => edit({ mode: 'settings' })}
                />
              </>
            ) : (
              <>
                <Button
                  k="axes"
                  variant="ghost"
                  size="sm"
                  label={t('axes')}
                  icon="tune-variant"
                  onPress={editAxes}
                />
                <Button
                  k="settings"
                  variant="ghost"
                  size="sm"
                  label={t('settings')}
                  icon="cog-outline"
                  onPress={() => edit({ mode: 'settings' })}
                />
              </>
            )}
          </>
        )}
      </Row>
      <Column {...bounds} width="full" grow={1} basis={0} minHeight={0} align="center" justify="center" clip>
        {probes}
        <Box k="workspace" width={w} height={area.h} shrink={0} clip>
          {quick.progress < 1 && (
            <Box
              k="chart"
              {...at(0, 0, chartWidth, animatedPlot.h)}
              opacity={Math.max(0.01, 1 - quick.progress)}
              pointerEvents={wideChart ? 'auto' : 'none'}
              clip
            >
              {renderChart(animatedPlot, wideChart && !sizing)}
              {!b.points.length && wideChart && (
                <Column
                  {...at(w / 2 - 140, plot.h / 2 - 65, 280, 44)}
                  align="center"
                  justify="center"
                  gap={4}
                  onPress={pin}
                >
                  {ladderIcon()}
                  <Text text={open ? t('drop') : t('first')} weight="medium" tone="muted" size="sm" />
                </Column>
              )}
              {wideChart && view.zoom > 1 && (
                <Box position="absolute" top={10} right={12}>
                  <Button
                    k="reset-view"
                    size="sm"
                    variant="secondary"
                    label={t('resetView', { n: Math.round(view.zoom * 100) })}
                    onPress={() => {
                      stop()
                      setView(overview)
                    }}
                  />
                </Box>
              )}
            </Box>
          )}
          {quick.progress > 0 && (
            <Box
              {...at(w * (1 - quick.progress), 0, w, area.h)}
              opacity={quick.progress}
              pointerEvents={quick.progress === 1 ? 'auto' : 'none'}
            >
              {quick.render(grab)}
            </Box>
          )}
          {wideChart && !quick.active && (
            <Box
              k="shelf"
              {...at(0, h, w, geo.drawer)}
              background="appBg"
              onPress={pin}
              onWheel={open ? wheel : undefined}
              clip
            >
              {!editor &&
                !sizing &&
                !animating &&
                shelf.mode === 'closed' &&
                pulse('in', true, () => {
                  if (!drag.current && !panning.active) shelf.enter()
                })}
              {!editor &&
                !animating &&
                (hovering || shelf.mode === 'blocked') &&
                pulse('out', false, () => {
                  if (!drag.current) shelf.leave()
                })}
              {!open ? (
                <Row k="drawer" height={lip} width="full" justify="center" align="center" gap={7} onPress={pin}>
                  <Icon name="gamepad-variant-outline" size={16} tone="muted" />
                  <Text text={t('library')} weight="semibold" size="sm" />
                  <Text text={String(list.length)} size="xs" tone="muted" />
                  <Icon name="chevron-up" size={16} tone="muted" />
                </Row>
              ) : (
                <>
                  <Row {...at(12, 3, w - 24, 46)} align="center" gap={7}>
                    <Row
                      k="drawer"
                      align="center"
                      gap={6}
                      onPress={toggle}
                      paddingX={4}
                      height={34}
                      radius={6}
                      hoverBackground="accentSoft"
                    >
                      <Icon
                        name={shelf.pinned ? 'lock' : 'gamepad-variant-outline'}
                        size={16}
                        tone={shelf.pinned ? 'accent' : 'muted'}
                      />
                      <Text
                        text={
                          filter === 'all' ? t('library') : filterItems.find((f) => f.key === filter)?.label
                        }
                        weight="semibold"
                        size="sm"
                      />
                      <Text text={String(list.length)} size="xs" tone="muted" />
                    </Row>
                    {shelf.pinned ? (
                      <>
                        <Box width={w > 800 ? 230 : w < 600 ? 108 : 144}>
                          <Input
                            k="search"
                            value={query}
                            placeholder={t('search')}
                            onChange={(v) => {
                              stop()
                              search(v)
                              turn(0)
                            }}
                          />
                        </Box>
                        <DropdownMenu
                          k="filter"
                          icon="filter-variant"
                          items={filterItems}
                          onSelect={(v) => {
                            stop()
                            choose(v)
                            turn(0)
                          }}
                        />
                      </>
                    ) : (
                      <Button
                        k="browse"
                        icon="magnify"
                        size="sm"
                        variant="ghost"
                        label={query ? query.slice(0, 12) : t('browse')}
                        onPress={pin}
                      />
                    )}
                    {w >= 600 && (
                      <IconButton
                        icon="refresh"
                        size="sm"
                        label={t('refresh')}
                        onPress={() => {
                          pin()
                          refresh((n) => n + 1)
                        }}
                      />
                    )}
                    <Spacer />
                    <IconButton
                      k="prev"
                      icon="chevron-left"
                      label={t('prev')}
                      disabled={index === 0}
                      onPress={() => step(-1)}
                    />
                    <Text text={index + 1 + ' / ' + pages} tone="muted" size="sm" />
                    <IconButton
                      k="next"
                      icon="chevron-right"
                      label={t('next')}
                      disabled={index === pages - 1}
                      onPress={() => step(1)}
                    />
                    <IconButton
                      k="pin"
                      icon="bookmark-outline"
                      active={shelf.pinned}
                      label={shelf.pinned ? t('pinned') : t('pin')}
                      onPress={toggle}
                    />
                    <IconButton k="close" icon="chevron-down" label={t('fold')} onPress={close} />
                  </Row>
                  <Box {...at(stripLeft, geo.origin(0).y - h, geo.stride, geo.ch)} clip>
                    {strip(index, false)}
                  </Box>
                  {!list.length && (
                    <Box {...at(0, 57, w, geo.ch)} align="center" justify="center">
                      <Text
                        text={
                          loading ? t('loading') : failed ? t('failed') : games.size ? t('none') : t('empty')
                        }
                        tone="muted"
                      />
                    </Box>
                  )}
                </>
              )}
            </Box>
          )}
        </Box>
      </Column>
      {editor &&
        dialog(
          ctx,
          b,
          games,
          editor,
          'edit' + editCount.current,
          edit,
          (v) => {
            if (persist(v, b)) edit()
          },
          appearance,
          book,
          commit,
          originals,
          titles,
          (next) => {
            ctx.storage.set('titles.v1', next)
            setTitles(next)
            edit()
          },
          resize,
        )}
    </Column>
  )
}
