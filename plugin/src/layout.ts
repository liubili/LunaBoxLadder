import type { Appearance, Board, Entry, Geometry, LibraryGame, Point } from './model'

export type Bounds = Point & { w: number; h: number }
type Canvas = Geometry['canvas']

// 点和卡片之间最多三段。大榜单省掉一段平直线，给卡片留出渲染节点。
export function leadPath(from: Point, to: Point, style: Appearance['leadStyle'], dense: boolean) {
  const dx = to.x - from.x,
    dy = to.y - from.y
  const points = [from]
  function add(x: number, y: number) {
    const last = points[points.length - 1]
    if (x !== last.x || y !== last.y) points.push({ x, y })
  }
  if (dx && dy) {
    if (style === 'square') {
      const bend = dense ? to.x : from.x + Math.round(dx * 0.42)
      add(bend, from.y)
      add(bend, to.y)
    } else {
      // 斜段的水平和竖直距离相等，余量留给直线段。
      const run = Math.min(Math.abs(dx), Math.abs(dy))
      const start = dense ? 0 : Math.round((Math.abs(dx) - run) * 0.42)
      const x = from.x + Math.sign(dx) * start
      add(x, to.y - Math.sign(dy) * run)
      add(x + Math.sign(dx) * run, to.y)
    }
  }
  add(to.x, to.y)
  return points
}

const limit = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
const overlap = (a: Bounds, b: Bounds, gap = 0) =>
  a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y

// 先确定四个轴名，所有排版都以同一组矩形为准。
export function axisLayout(b: Board, canvas: Canvas) {
  const { w, h, px, py, pw, coord } = canvas
  const origin = coord({ x: b.zx, y: b.zy })
  const x = Math.round(origin.x),
    y = Math.round(origin.y)
  const width = (s: string) => Math.min(Math.floor(pw / 3.4), Math.max(60, Array.from(s).length * 17 + 16))
  const l = width(b.left),
    r = width(b.right),
    top = width(b.top),
    bottom = width(b.bottom)
  const corner = b.zy === 50 ? 0 : (b.zy === 0 ? bottom : top) + 8
  const leftSpace = l + 6 + (b.zx === 0 ? corner : 0)
  const rightSpace = r + 6 + (b.zx === 100 ? corner : 0)
  const vertical = (size: number, center: number) => ({
    x: limit(x - Math.floor(size / 2), px + 4, w - size - px - 4),
    y: center - 22,
    w: size,
    h: 44,
  })
  const row = limit(y, py + 24, h - py - 24) - 22
  const labels = {
    top: vertical(top, py + 24),
    bottom: vertical(bottom, h - py - 24),
    left: { x: px + leftSpace - l - 3, y: row, w: l, h: 44 },
    right: { x: w - px - rightSpace + 3, y: row, w: r, h: 44 },
  }
  return { x, y, top, bottom, leftSpace, rightSpace, labels }
}

type Kind = 'title' | 'small' | 'full' | 'strip'
export type Marker = Bounds & {
  anchor: Point
  entry: Entry
  kind: Kind
  font: number
  lines: number
  textWidth: number
  cover: number
  link: boolean
  card: boolean
}

// 中文和假名按全角估算，让没有空格的长标题也能分行。
const units = (ch: string) =>
  ch.charCodeAt(0) < 128 ? (/[ ilI.,!'|]/.test(ch) ? 0.36 : /[WM@]/.test(ch) ? 0.98 : 0.69) : 1.04
export function titleWidth(name: string, size: number) {
  return Math.ceil(Array.from(name).reduce((n, ch) => n + units(ch), 0) * size)
}
export function wrapTitle(name: string, width: number, size: number, lines: number) {
  const chars = Array.from(name)
  const result: string[] = []
  let start = 0
  while (start < chars.length && result.length < lines) {
    let n = 0,
      end = start,
      space = -1
    while (end < chars.length && (n + units(chars[end])) * size <= width) {
      if (chars[end] === ' ') space = end
      n += units(chars[end++])
    }
    if (end === chars.length) return [...result, chars.slice(start).join('')].join('\n')
    if (result.length === lines - 1) {
      while (end > start && (n + 1.1) * size > width) n -= units(chars[--end])
      result.push(chars.slice(start, end).join('').trimEnd() + '…')
      break
    }
    if (space > start && space - start > (end - start) * 0.65 && /[A-Za-z]/.test(chars[end])) end = space
    end = Math.max(start + 1, end)
    result.push(chars.slice(start, end).join('').trimEnd())
    start = end
    while (chars[start] === ' ') start++
  }
  return result.join('\n')
}

function shape(kind: Kind, scale: number, name: string, card: boolean, canvas: Canvas, smart: boolean) {
  const full = kind === 'full',
    strip = kind === 'strip'
  const font = Math.max(10, Math.round((full || strip ? 13 : 14) * scale))
  const cover = strip
    ? Math.round(32 * scale)
    : full
      ? Math.round(100 * scale)
      : kind === 'small'
        ? Math.round(52 * scale)
        : 0
  const padding = card ? 18 : 4
  const desired = titleWidth(name, font) + padding + 4
  const base = Math.round(112 * scale)
  const width = full
    ? cover
    : strip
      ? Math.round(204 * scale)
      : smart
        ? limit(desired, Math.max(cover, Math.round(68 * scale)), Math.round(210 * scale))
        : limit(desired, base + (card ? padding : 0), Math.round(246 * scale))
  const w = Math.min(width, Math.floor(canvas.w - 12))
  const textWidth = w - (full ? 14 : strip ? cover + 24 : padding)
  const lines = Math.min(full ? 3 : 2, Math.max(1, Math.ceil((desired - padding) / Math.max(1, textWidth))))
  const textHeight = Math.ceil(font * 1.55) * lines
  const h = full
    ? Math.round(cover * 1.2) + Math.max(40, textHeight + 4)
    : strip
      ? Math.max(cover + 8, 32, textHeight + 4)
      : cover + textHeight + (card ? 8 : 2)
  return { w, h, font, cover, lines, kind, card, textWidth }
}

// 按从上到下的顺序找离圆点最近的空位。高档让相邻游戏共用列边，减少引线交叉。
function freeSlot(
  anchor: Point,
  w: number,
  h: number,
  canvas: Canvas,
  occupied: Bounds[],
  columns: boolean,
  axis?: Bounds,
) {
  const xMax = Math.floor(canvas.w - w - 6),
    yMax = Math.floor(canvas.h - h - 6)
  if (xMax < 6 || yMax < 6) return
  const y = limit(Math.round(anchor.y - h / 2), 6, yMax)
  const stride = w + 18
  const start = columns
    ? Math.round((canvas.w - Math.floor((canvas.w - 12 + 18) / stride) * stride + 18) / 2)
    : 6
  const xs: number[] = []
  if (!columns) {
    xs.push(Math.round(anchor.x + 18), Math.round(anchor.x - w - 18))
    // 端点就在轴名下方时，优先在轴名两侧找同一高度的空位。
    if (axis) xs.push(axis.x + axis.w + 6, axis.x - w - 6)
  }
  for (let x = start; x <= xMax; x += stride) xs.push(x)
  xs.sort((a, b) => Math.abs(a + w / 2 - anchor.x) - Math.abs(b + w / 2 - anchor.x))
  let best: Bounds | undefined,
    cost = Infinity
  for (const x of xs) {
    if (x < 6 || x > xMax || (x < anchor.x + 8 && x + w > anchor.x - 8)) continue
    const dist = Math.abs(x + w / 2 - anchor.x)
    if (dist >= cost) break
    let above = y,
      below = y
    // 已占区域按列求空隙，避免按像素搜索。
    const blocked = occupied.filter((r) => x < r.x + r.w + 5 && x + w + 5 > r.x)
    for (const r of blocked) {
      if (below + h + 4 > r.y && below < r.y + r.h + 4) below = r.y + r.h + 4
    }
    for (let i = blocked.length - 1; i >= 0; i--) {
      const r = blocked[i]
      if (above + h + 4 > r.y && above < r.y + r.h + 4) above = r.y - h - 4
    }
    for (const row of [above, below]) {
      if (row < 6 || row > yMax) continue
      const score = dist + 2 * Math.abs(row - y)
      if (score < cost) {
        best = { x, y: row, w, h }
        cost = score
      }
    }
  }
  return best
}

export function layoutMarkers(b: Board, geo: Geometry, games: Map<string, LibraryGame>, look: Appearance) {
  const { canvas } = geo
  const axes = axisLayout(b, canvas)
  const fixed = Object.values(axes.labels)
  const smart = look.style === 'smart'
  const leads = smart && (look.level === 'medium' || look.level === 'high')
  const columns = leads && look.level === 'high'
  const scale = look.scale / 100
  const dense = b.points.length > 100
  const entries = b.points.map((entry) => ({ entry, anchor: canvas.coord(entry) }))
  if (smart) entries.sort((a, b) => a.anchor.y - b.anchor.y || a.anchor.x - b.anchor.x)
  const occupied: Bounds[] = [...fixed]
  if (leads)
    for (const { anchor } of entries)
      occupied.push({ x: Math.round(anchor.x) - 4, y: Math.round(anchor.y) - 4, w: 8, h: 8 })
  occupied.sort((a, b) => a.y - b.y)
  const result: Marker[] = []
  for (const row of entries) {
    const { entry, anchor } = row
    const name = entry.series?.name ?? games.get(entry.id)?.name ?? ''
    let kind: Kind = look.style === 'smart' ? 'title' : look.style
    let size = scale
    if (smart && !dense && !leads) {
      let space = 1
      for (const other of entries) {
        if (other === row) continue
        const dx = Math.abs(anchor.x - other.anchor.x),
          dy = Math.abs(anchor.y - other.anchor.y)
        space = Math.min(space, Math.max((dx - 6) / (100 * scale), (dy - 46) / (120 * scale)))
      }
      if (space >= 0.7) {
        kind = 'full'
        size *= space
      } else if (space >= 0.46) {
        kind = 'small'
        size *= 0.8
      }
    } else if (columns && !dense) kind = 'strip'
    const make = (style: Kind, factor: number) =>
      shape(style, factor, name, style === 'title' && look.titleStyle === 'card', canvas, smart)
    let spec = make(kind, size)
    if (spec.h > canvas.h - 12) spec = make('title', Math.min(1, size))
    const centered = () => ({
      x: Math.round(limit(anchor.x - spec.w / 2, 6, canvas.w - spec.w - 6)),
      y: Math.round(limit(anchor.y - spec.h / 2, 6, canvas.h - spec.h - 6)),
      w: spec.w,
      h: spec.h,
    })
    let rect = centered()
    const collision = () => occupied.some((r) => overlap(rect, r, 3))
    if (smart && !leads && spec.kind !== 'title' && collision()) {
      spec = make('title', scale)
      rect = centered()
    }
    const axis = fixed.find((r) => overlap(rect, r, 3))
    const link = leads || (smart ? collision() : !!axis)
    if (link) {
      let slot = freeSlot(anchor, spec.w, spec.h, canvas, occupied, columns, axis)
      if (!slot && smart) {
        spec = make('title', Math.min(size, 0.86))
        slot = freeSlot(anchor, spec.w, spec.h, canvas, occupied, false, axis)
      }
      rect = slot ?? centered()
    }
    const marker = { ...spec, ...rect, entry, anchor, link }
    result.push(marker)
    const index = occupied.findIndex((r) => r.y > marker.y)
    occupied.splice(index < 0 ? occupied.length : index, 0, marker)
  }
  return result
}
