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
export function axes(b: Board, geo: Geometry, edit: () => void, t: (key: string) => string) {
  const { w, h, px, py, pw, ph, coord } = geo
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
  const title = (dir: keyof typeof colors, n: number) => {
    const vertical = dir === 'top' || dir === 'bottom'
    const size = width(dir)
    const left = vertical
      ? clamp(x - Math.floor(size / 2), px + 4, w - size - px - 4)
      : dir === 'left'
        ? px + leftSpace - size - 3
        : w - px - rightSpace + 3
    const center = dir === 'top' ? py + 24 : dir === 'bottom' ? h - py - 24 : clamp(y, py + 24, h - py - 24)
    const bottom = dir === 'bottom'
    const num = <Text text={String(n)} size="xs" tone="muted" color={b.palette?.axis} maxLines={1} />
    return (
      <Box
        k={'axis-' + dir}
        {...at(left, center - 22, size, 44)}
        align="center"
        justify="center"
        onPress={edit}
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
      {Array.from({ length: 9 }, (_, i) => {
        const a = i * 12.5,
          p = coord({ x: a, y: a })
        return (
          <>
            {a !== b.zx && (
              <Box {...at(p.x, py, 1, ph)} background={(b.palette?.axis ?? 'textMuted') + '@0.105'} />
            )}
            {a !== b.zy && (
              <Box {...at(px, p.y, pw, 1)} background={(b.palette?.axis ?? 'textMuted') + '@0.105'} />
            )}
            {i > 0 &&
              i < 8 &&
              i % 2 === 0 &&
              a !== b.zx &&
              p.x > px + leftSpace + 18 &&
              p.x < w - px - rightSpace - 18 &&
              (midY || Math.abs(p.x - x) > (b.zy === 0 ? bottom : top) / 2 + 18) && (
                <Box {...at(p.x - 18, y + (b.zy === 0 ? -22 : 5), 36, 17)} align="center">
                  <Text text={String(value(a, b.zx))} size="xs" tone="faint" color={b.palette?.axis} />
                </Box>
              )}
            {i > 0 && i < 8 && i % 2 === 0 && a !== b.zy && ph >= 228 && (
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
  grab: Grab,
  groupName?: string,
  collection?: LibraryGame[],
) {
  const { card: w, cw, ch, origin } = geo,
    pos = origin(i)
  return (
    <Tooltip content={g.name + (g.company ? ' · ' + g.company : '')}>
      <Box k={'lib' + g.id} {...at(pos.x, pos.y - geo.h, w, ch)} radius={10} background="cardBg">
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
        {grab(g.id, 'lib', pos, w, ch, true)}
      </Box>
    </Tooltip>
  )
}

export function markers(
  b: Board,
  geo: Geometry,
  games: Map<string, LibraryGame>,
  look: Appearance,
  grab: Grab,
  t: (key: string, params?: Record<string, number>) => string,
) {
  const scale = look.scale / 100
  const style = look.style
  const full = style === 'full',
    text = style === 'title'
  const side = Math.round(52 * scale)
  const font = Math.round(14 * scale)
  const w = Math.round((full ? 100 : 112) * scale)
  const ch = full ? Math.min(Math.round(w * 1.2), geo.h - 54) : side
  const h = (text ? 0 : ch) + (full ? 40 : Math.ceil(font * 1.5) + 2)
  return b.points.map((p) => {
    const series = p.series
    const batch = series?.ids.map((id) => games.get(id)).filter((g): g is LibraryGame => !!g)
    const g = batch?.[0] ?? games.get(p.id)
    const c = geo.coord(p)
    const pos = {
      x: Math.round(clamp(c.x - w / 2, 6, geo.w - w - 6)),
      y: Math.round(clamp(c.y - h / 2, 6, geo.h - h - 6)),
    }
    const name = series?.name || g?.name || t('missing')
    const hint =
      name +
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
            .join(' · ') +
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
              <Text text={name} size="sm" weight="semibold" maxLines={1} />
              <Text
                text={series ? t('seriesCount', { n: series.ids.length }) : g?.company || '—'}
                size="xs"
                tone="muted"
                maxLines={1}
              />
            </Column>
          ) : (
            <Text
              text={series ? t('nGames', { n: series.ids.length }) + ' · ' + name : name}
              size={font}
              weight="semibold"
              tone="strong"
              maxLines={1}
            />
          )}
          {grab(p.id, 'pin', pos, w, h, false)}
        </Box>
      </Tooltip>
    )
  })
}
