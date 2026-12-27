import { Box, Row, Column, Icon, Image, Text, Tooltip } from 'lunabox'
import type { VNode } from 'lunabox'
import { axisLayout, leadPath, titleWidth, wrapTitle, type Marker } from './layout'
import {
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
export function axes(
  b: Board,
  geo: Geometry,
  edit: (() => void) | undefined,
  t: (key: string) => string,
  zoom?: (anchor: Point) => (e: { dy: number; precise?: boolean; scale?: number }) => void,
  pan?: (delta: { dx: number; dy: number }) => void,
) {
  const { w, px, py, pw, ph, coord, left, top: offsetY } = geo.canvas
  const divisions = 8 * 2 ** Math.floor(Math.log2(geo.view.zoom))
  const { x, y, top, bottom, leftSpace, rightSpace, labels } = axisLayout(b, geo.canvas)
  const midX = b.zx === 50,
    midY = b.zy === 50
  const title = (dir: keyof typeof colors, n: number) => {
    const label = labels[dir]
    const size = label.w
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
  marker?: Marker,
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
  const long = titleWidth(g.name, 12) > w - 16
  const card = (
    <Box k={'lib' + g.id} {...at(pos.x + offset, 0, w, ch)} radius={10} background="cardBg">
      {collection?.length ? combinedCover(collection, w, cw) : cover(g, w, cw)}
      <Column paddingX={7} paddingTop={2} gap={0}>
        <Text
          text={long ? wrapTitle(g.name, w - 16, 12, 2) : g.name}
          weight="semibold"
          tone="strong"
          wrap={long}
          maxLines={long ? 2 : 1}
          size={12}
        />
        {!long && (
          <Text text={groupName ? '↳ ' + groupName : g.company || '—'} tone="muted" size="xs" maxLines={1} />
        )}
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

// 先画所有引线再画标题，避免折线压在文字上。坐标圆点始终留在原处。
function lead(m: Marker, geo: Geometry, dense: boolean, style: Appearance['leadStyle']) {
  const x = Math.round(m.anchor.x + geo.canvas.left),
    y = Math.round(m.anchor.y + geo.canvas.top)
  const toRight = m.x + m.w / 2 > m.anchor.x
  const end = Math.round(m.x + geo.canvas.left + (toRight ? 0 : m.w))
  const row = Math.round(m.y + geo.canvas.top + m.h / 2)
  if (Math.max(x, end) < 0 || Math.min(x, end) > geo.w || Math.max(y, row) < 0 || Math.min(y, row) > geo.h)
    return null
  const color = toRight ? colors.right : colors.left
  const path = leadPath({ x, y }, { x: end, y: row }, style, dense)
  return (
    <>
      {path.slice(1).map((p, i) => {
        const a = path[i]
        const dx = p.x - a.x,
          dy = p.y - a.y
        const w = Math.abs(dx) + 1,
          h = Math.abs(dy) + 1
        // 宿主没有旋转组件，用一个方块的渐变画出细斜线，避免逐像素堆节点。
        const clear = { color, alpha: 0 }
        const gradient =
          dx && dy
            ? {
                angle: dx * dy > 0 ? 45 : 135,
                stops: [
                  { color: clear, at: 0.5 - 0.75 / w },
                  { color, at: 0.5 },
                  { color: clear, at: 0.5 + 0.75 / w },
                ],
              }
            : undefined
        return (
          <Box
            {...at(Math.min(a.x, p.x), Math.min(a.y, p.y), w, h)}
            background={gradient ? undefined : color}
            gradient={gradient}
            opacity={0.66}
            pointerEvents="none"
          />
        )
      })}
      <Box
        k={'dot-' + m.entry.id}
        {...at(x - 4, y - 4, 9, 9)}
        radius="full"
        background={color}
        border={1}
        borderColor="appBg"
        pointerEvents="none"
      />
    </>
  )
}

export function markers(
  b: Board,
  geo: Geometry,
  games: Map<string, LibraryGame>,
  layout: Marker[],
  grab: Grab | undefined,
  t: (key: string, params?: Record<string, number>) => string,
  leadStyle: Appearance['leadStyle'],
) {
  const dense = layout.length > 110
  const nodes = layout.map((m) => {
    const { entry: p, w, h, font, lines, kind, card } = m
    const series = p.series
    const pos = { x: m.x + geo.canvas.left, y: m.y + geo.canvas.top }
    if (pos.x + w <= 0 || pos.x >= geo.w || pos.y + h <= 0 || pos.y >= geo.h) return null
    const batch = series?.ids.map((id) => games.get(id)).filter((g): g is LibraryGame => !!g)
    const g = batch?.[0] ?? games.get(p.id)
    const name = series?.name || g?.name || t('missing')
    const full = kind === 'full',
      strip = kind === 'strip'
    const side = m.cover,
      ch = full ? Math.round(side * 1.2) : side
    const label = lines > 1 ? wrapTitle(name, m.textWidth, font, lines) : name
    const thumb = side > 0 && (
      <Box width={side} height={ch} radius={full ? undefined : 6} clip shrink={0}>
        {g ? combinedCover(batch ?? [g], side, ch) : <Icon name="image-off" tone="muted" size={20} />}
      </Box>
    )
    const accent = m.x + w / 2 > m.anchor.x ? colors.right : colors.left
    const node = (
      <Box
        k={'point' + p.id}
        {...at(pos.x, pos.y, w, h)}
        align="center"
        justify="center"
        gap={kind === 'small' ? 2 : 0}
        radius={full ? 10 : strip || card ? 7 : undefined}
        background={full || strip || card ? 'cardBg' : undefined}
        border={strip || card ? 1 : undefined}
        borderColor={m.link ? { color: accent, alpha: 0.32 } : 'textMuted@0.22'}
        paddingX={card ? 7 : 0}
        clip={full || strip || card}
      >
        {strip ? (
          <Row width="full" align="center" paddingX={4} gap={8}>
            {thumb}
            <Column grow={1} basis={0} minWidth={0} paddingRight={4}>
              <Text
                text={label}
                size={font}
                weight="semibold"
                tone="strong"
                wrap={lines > 1}
                maxLines={lines}
              />
            </Column>
          </Row>
        ) : (
          <>
            {thumb}
            {full ? (
              <Column width="full" paddingX={6} paddingTop={2} height={h - ch}>
                <Text text={label} size={font} weight="semibold" wrap={lines > 1} maxLines={lines} />
                {!series && lines === 1 && (
                  <Text text={g?.company || '—'} size="xs" tone="muted" maxLines={1} />
                )}
              </Column>
            ) : (
              <Text
                text={label}
                size={font}
                weight="semibold"
                tone="strong"
                wrap={lines > 1}
                maxLines={lines}
              />
            )}
          </>
        )}
        {grab?.(p.id, 'pin', pos, w, h, false, m)}
      </Box>
    )
    if (!grab) return node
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
    return <Tooltip content={hint}>{node}</Tooltip>
  })
  return (
    <>
      {layout.map((m) => m.link && lead(m, geo, dense, leadStyle))}
      {nodes}
    </>
  )
}
