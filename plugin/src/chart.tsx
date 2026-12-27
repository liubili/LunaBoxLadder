import { Box, Row, Column, Icon, Image, Text, Tooltip } from 'lunabox'
import type { VNode } from 'lunabox'
import {
  clamp,
  value,
  type Appearance,
  type Palette,
  type Board,
  type Geometry,
  type LibraryGame,
  type Point,
} from './model'

// LunaBox 2.2 的侧栏和按钮只能选择内置单色图标。三条横线由长到短，和插件图标对应。
export const ladderGlyph = 'filter-variant'

export const at = (x: number, y: number, width: number, height: number) => ({
  position: 'absolute' as const,
  left: Math.round(x),
  top: Math.round(y),
  width,
  height,
})
export function cover(g: LibraryGame, w: number, h: number) {
  return g.cover_url ? (
    <Image src={g.cover_url} width={w} height={h} fit="cover" blur={!!g.is_nsfw} />
  ) : (
    <Box width={w} height={h} align="center" justify="center" background="accentSoft">
      <Icon name="gamepad-variant-outline" color="accentSoftText" size={Math.min(32, w * 0.6)} />
    </Box>
  )
}

export function combinedCover(batch: LibraryGame[], width: number, height: number) {
  if (batch.length === 1) return cover(batch[0], width, height)
  const length = Math.min(batch.length, 3)
  return (
    <Row width={width} height={height}>
      {batch.slice(0, length).map((game, i) => {
        const start = Math.round((i * width) / length),
          end = Math.round(((i + 1) * width) / length)
        return cover(game, end - start, height)
      })}
    </Row>
  )
}
export const colors = {
  left: { light: '#197b83', dark: '#70d6d5' },
  right: { light: '#b35679', dark: '#faa3c5' },
  top: { light: '#485fa4', dark: '#abbcff' },
  bottom: { light: '#667184', dark: '#c1cad8' },
}

export function background(p: Palette = {}) {
  const opacity = (p.strength ?? 8) / 100
  const left = { color: (p.start ?? '#4eb6c3') + '@' + opacity }
  const right = { color: (p.end ?? '#d9799e') + '@' + opacity }
  return {
    angle: 90,
    stops: p.start || p.end || p.strength ? [left, right] : [left, { color: 'appBg@0.01' }, right],
  }
}
type Bounds = Point & { w: number; h: number }

// 轴名沿图边缘就近避开卡片，游戏本身仍在原来的坐标上。
function labelPosition(label: Bounds, vertical: boolean, limit: number, occupied: Bounds[]) {
  const start = vertical ? label.x : label.y
  const length = vertical ? label.w : label.h
  const obstacles = occupied
    .filter((r) =>
      vertical
        ? r.y < label.y + label.h && r.y + r.h > label.y
        : r.x < label.x + label.w && r.x + r.w > label.x,
    )
    .map((r) => (vertical ? [r.x, r.x + r.w] : [r.y, r.y + r.h]))
  const free = (at: number) =>
    at >= 6 && at + length <= limit - 6 && obstacles.every(([a, b]) => at + length + 6 <= a || at >= b + 6)
  if (free(start)) return label
  const at = obstacles
    .flatMap(([a, b]) => [a - length - 6, b + 6])
    .sort((a, b) => Math.abs(a - start) - Math.abs(b - start))
    .find(free)
  if (at === undefined) return label
  return vertical ? { ...label, x: at } : { ...label, y: at }
}

export function axes(
  b: Board,
  geo: Geometry,
  bounds: Bounds[],
  edit: (() => void) | undefined,
  t: (key: string) => string,
  zoom?: (anchor: Point) => (e: { dy: number; precise?: boolean; scale?: number }) => void,
  pan?: (delta: { dx: number; dy: number }) => void,
) {
  const { w, h, px, py, pw, ph, coord, left, top: offsetY } = geo.canvas
  const divisions = 8 * 2 ** Math.floor(Math.log2(pw / (geo.w - 2 * px)))
  const o = coord({ x: b.zx, y: b.zy })
  const x = Math.round(o.x),
    y = Math.round(o.y)
  const midX = b.zx === 50,
    midY = b.zy === 50
  const width = (dir: keyof typeof colors) =>
    Math.min(Math.floor(pw / 3.4), Math.max(60, Array.from(b[dir]).length * 17 + 16))
  const l = width('left'),
    r = width('right')
  const top = width('top'),
    bottom = width('bottom')
  const corner = midY ? 0 : (b.zy === 0 ? bottom : top) + 8
  const leftSpace = l + 6 + (b.zx === 0 ? corner : 0)
  const rightSpace = r + 6 + (b.zx === 100 ? corner : 0)
  const occupied = bounds.slice()
  const title = (dir: keyof typeof colors, n: number) => {
    const vertical = dir === 'top' || dir === 'bottom'
    const size = width(dir)
    const left = vertical
      ? clamp(x - Math.floor(size / 2), px + 4, w - size - px - 4)
      : dir === 'left'
        ? px + leftSpace - size - 3
        : w - px - rightSpace + 3
    const center = dir === 'top' ? py + 24 : dir === 'bottom' ? h - py - 24 : clamp(y, py + 24, h - py - 24)
    const label = labelPosition(
      { x: left, y: center - 22, w: size, h: 44 },
      vertical,
      vertical ? w : h,
      occupied,
    )
    occupied.push(label)
    const bottom = dir === 'bottom'
    const num = <Text text={String(n)} size="xs" tone="muted" color={b.palette?.axis} maxLines={1} />
    return (
      <Box
        k={'axis-' + dir}
        {...at(label.x, label.y, size, 44)}
        align="center"
        justify="center"
        onPress={edit}
        onWheel={zoom?.({ x: geo.canvas.left + label.x + size / 2, y: offsetY + label.y + 22 })}
        label={b[dir] + ' · ' + t('axes')}
        hoverBackground="accentSoft"
        radius={6}
      >
        {bottom && num}
        <Text text={b[dir]} color={b.palette?.[dir] ?? colors[dir]} weight="bold" size="base" maxLines={1} />
        {!bottom && num}
      </Box>
    )
  }
  return (
    <>
      <Box {...at(px, py, pw, ph)} gradient={background(b.palette)} />
      {Array.from({ length: divisions + 1 }, (_, i) => {
        const a = (i * 100) / divisions,
          p = coord({ x: a, y: a })
        const showX = p.x + left >= -18 && p.x + left <= geo.w + 18
        const showY = p.y + offsetY >= -9 && p.y + offsetY <= geo.h + 9
        if (!showX && !showY) return null
        return (
          <>
            {showX && a !== b.zx && (
              <Box {...at(p.x, py, 1, ph)} background={(b.palette?.axis ?? 'textMuted') + '@0.105'} />
            )}
            {showY && a !== b.zy && (
              <Box {...at(px, p.y, pw, 1)} background={(b.palette?.axis ?? 'textMuted') + '@0.105'} />
            )}
            {showX &&
              i > 0 &&
              i < divisions &&
              i % 2 === 0 &&
              a !== b.zx &&
              p.x > px + leftSpace + 18 &&
              p.x < w - px - rightSpace - 18 &&
              (midY || Math.abs(p.x - x) > (b.zy === 0 ? bottom : top) / 2 + 18) && (
                <Box {...at(p.x - 18, y + (b.zy === 0 ? -22 : 5), 36, 17)} align="center">
                  <Text text={String(value(a, b.zx))} size="xs" tone="faint" color={b.palette?.axis} />
                </Box>
              )}
            {showY && i > 0 && i < divisions && i % 2 === 0 && a !== b.zy && ph >= 228 && (
              <Box {...at(x + (b.zx === 0 ? 7 : -40), p.y - 9, 34, 18)} align={b.zx === 0 ? 'start' : 'end'}>
                <Text text={String(value(a, b.zy))} size="xs" tone="faint" color={b.palette?.axis} />
              </Box>
            )}
          </>
        )
      })}
      <Box
        {...at(x, py + (midX ? 48 : 0), 1, Math.max(1, ph - (midX ? 96 : 0)))}
        background={b.palette?.axis ?? 'textMuted@0.6'}
      />
      <Box
        {...at(px + (midY ? leftSpace : 0), y, pw - (midY ? leftSpace + rightSpace : 0), 1)}
        background={b.palette?.axis ?? 'textMuted@0.6'}
      />
      <Box {...at(x - 4, y - 4, 9, 9)} background="accent" border={2} borderColor="appBg" radius="full" />
      {midX && midY && (
        <Box {...at(x + 7, y + 4, 18, 18)}>
          <Text text="0" color={b.palette?.axis} tone="muted" size="xs" />
        </Box>
      )}
      {/* 2.2 的滚轮事件没有光标坐标。空白处按所在区域缩放，卡片用自己的坐标。 */}
      {zoom && (
        <Box {...at(-left, -offsetY, geo.w, geo.h)}>
          {Array.from({ length: 12 * 8 }, (_, i) => {
            const x = i % 12,
              y = Math.floor(i / 12)
            const x0 = Math.round((x * geo.w) / 12),
              y0 = Math.round((y * geo.h) / 8)
            const x1 = Math.round(((x + 1) * geo.w) / 12),
              y1 = Math.round(((y + 1) * geo.h) / 8)
            return (
              <Box
                k={'zoom-' + i}
                {...at(x0, y0, x1 - x0, y1 - y0)}
                onWheel={zoom({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 })}
                onPan={pan}
              />
            )
          })}
        </Box>
      )}
      {title('top', value(100, b.zy))}
      {title('bottom', value(0, b.zy))}
      {title('left', value(0, b.zx))}
      {title('right', value(100, b.zx))}
    </>
  )
}

export type Grab = (
  id: string,
  source: string,
  origin: Point,
  w: number,
  h: number,
  fromLibrary: boolean,
) => VNode
export function gameCard(
  geo: Geometry,
  g: LibraryGame,
  i: number,
  placed: boolean,
  grab: Grab | undefined,
  groupName?: string,
  collection?: LibraryGame[],
  offset = 0,
) {
  const { card: w, cw, ch, origin } = geo,
    pos = origin(i)
  const card = (
    <Box k={'lib' + g.id} {...at(pos.x + offset, 0, w, ch)} radius={10} background="cardBg">
      {collection?.length ? combinedCover(collection, w, cw) : cover(g, w, cw)}
      <Column paddingX={7} paddingTop={2} gap={0}>
        <Text text={g.name} weight="semibold" tone="strong" maxLines={1} size="sm" />
        <Text text={groupName ? '↳ ' + groupName : g.company || '—'} tone="muted" size="xs" maxLines={1} />
      </Column>
      {g.status === 'completed' && (
        <Box
          position="absolute"
          right={6}
          top={6}
          width={22}
          height={22}
          radius="full"
          background="#eab308"
          align="center"
          justify="center"
        >
          <Icon name="trophy" size={14} color="white" />
        </Box>
      )}
      {placed && (
        <Box {...at(6, 6, 22, 22)} radius="full" background="primary" align="center" justify="center">
          <Icon name="check" size={14} color="white" />
        </Box>
      )}
      {grab?.(g.id, 'lib', pos, w, ch, true)}
    </Box>
  )
  return grab ? <Tooltip content={g.name + (g.company ? ' · ' + g.company : '')}>{card}</Tooltip> : card
}

export function markers(
  b: Board,
  geo: Geometry,
  games: Map<string, LibraryGame>,
  look: Appearance,
  grab: Grab | undefined,
  t: (key: string, params?: Record<string, number>) => string,
) {
  const scale = look.scale / 100
  const style = look.style
  const full = style === 'full',
    text = style === 'title'
  const side = Math.round(52 * scale)
  const font = Math.round(14 * scale)
  const base = Math.round((full ? 100 : 112) * scale)
  const ch = full ? Math.min(Math.round(base * 1.2), geo.h - 54) : side
  const { left, top, w: worldWidth, h: worldHeight } = geo.canvas
  const bounds: Bounds[] = []
  const nodes = b.points.map((p) => {
    const series = p.series
    const titleWidth = series ? (Array.from(series.name).length + 1) * font : 0
    const w = series && !full ? clamp(titleWidth, base, Math.round(220 * scale)) : base
    const lines = series && titleWidth > w ? 2 : 1
    const h = (text ? 0 : ch) + (full ? 40 : Math.ceil(font * 1.5) * lines + 2)
    const c = geo.coord(p)
    const pos = {
      x: Math.round(clamp(c.x - w / 2, left + 6, left + worldWidth - w - 6)),
      y: Math.round(clamp(c.y - h / 2, top + 6, top + worldHeight - h - 6)),
    }
    bounds.push({ x: pos.x - left, y: pos.y - top, w, h })
    if (pos.x + w <= 0 || pos.x >= geo.w || pos.y + h <= 0 || pos.y >= geo.h) return null
    const batch = series?.ids.map((id) => games.get(id)).filter((g): g is LibraryGame => !!g)
    const g = batch?.[0] ?? games.get(p.id)
    const name = series?.name || g?.name || t('missing')
    if (!grab && text)
      return (
        <Box {...at(pos.x, pos.y, w, h)} align="center" justify="center">
          <Text text={name} size={font} weight="semibold" tone="strong" wrap={lines > 1} maxLines={lines} />
        </Box>
      )
    const hint =
      name +
      (series ? '\n' + t('collectionCount', { n: series.ids.length }) : '') +
      '   (' +
      value(p.x, b.zx) +
      ', ' +
      value(p.y, b.zy) +
      ')' +
      (batch
        ? '\n' +
          batch
            .slice(0, 6)
            .map((g) => g.name)
            .join('\n') +
          (batch.length > 6 ? ' …' : '')
        : '')
    return (
      <Tooltip content={hint}>
        <Box
          k={'point' + p.id}
          {...at(pos.x, pos.y, w, h)}
          align="center"
          justify="center"
          gap={full ? 0 : 2}
          radius={full ? 10 : undefined}
          background={full ? 'cardBg' : undefined}
        >
          {!text && (
            <Box width={full ? w : side} height={ch} radius={full ? undefined : 7} clip shrink={0}>
              {g ? (
                combinedCover(batch ?? [g], full ? w : side, ch)
              ) : (
                <Icon name="image-off" tone="muted" size={20} />
              )}
            </Box>
          )}
          {full ? (
            <Column width="full" paddingX={6} paddingTop={2} height={40}>
              <Text text={name} size="sm" weight="semibold" wrap={!!series} maxLines={series ? 2 : 1} />
              {!series && <Text text={g?.company || '—'} size="xs" tone="muted" maxLines={1} />}
            </Column>
          ) : (
            <Text text={name} size={font} weight="semibold" tone="strong" wrap={lines > 1} maxLines={lines} />
          )}
          {grab?.(p.id, 'pin', pos, w, h, false)}
        </Box>
      </Tooltip>
    )
  })
  return { nodes, bounds }
}
