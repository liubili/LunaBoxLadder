import type { Context, Game } from 'lunabox'
import type { TitleMode } from './titles'

export type Zero = 0 | 50 | 100
export type Point = { x: number; y: number }
export type Axis = keyof Point
export type Series = { name: string; ids: string[] }
export type Entry = Point & { id: string; series?: Series }
export type Labels = { left: string; right: string; top: string; bottom: string }
export type Palette = Partial<Labels & { start: string; end: string; axis: string }> & { strength?: number }
export type Board = Labels & { zx: Zero; zy: Zero; points: Entry[]; unranked?: Series[]; palette?: Palette }
// 排行对象由榜单定义。当前只支持游戏，系列是游戏榜内的组合。
export type Sheet = { id: string; name: string; kind: 'games'; board: Board }
export type Book = { active: string; sheets: Sheet[] }
export const members = (p: Pick<Entry, 'id' | 'series'>) => p.series?.ids ?? [p.id]
// X 从左到右，Y 从上到下，和天梯图的阅读方向一致。
const distance = (p: Point, axis: Axis) => (axis === 'x' ? p.x : 100 - p.y)
export function ordered(board: Board, axis: Axis) {
  return board.points
    .slice()
    .sort((a, b) => distance(a, axis) - distance(b, axis) || (axis === 'x' ? b.y - a.y : a.x - b.x))
}
// 按整榜名次计算，保留小数坐标。首尾落在轴的两端，零点只影响显示读数。
export function distribute(board: Board, axis: Axis): Board {
  const last = board.points.length - 1
  if (last < 1) return board
  const updates = new Map<string, Entry>()
  ordered(board, axis).forEach((p, i) => {
    const position = ((axis === 'x' ? i : last - i) * 100) / last
    if (p[axis] !== position) updates.set(p.id, { ...p, [axis]: position })
  })
  if (!updates.size) return board
  return { ...board, points: board.points.map((p) => updates.get(p.id) ?? p) }
}
// slot 是移动前的行间位置，移除上方的选中行后才是实际插入位置。
export function insertionIndex(rows: Entry[], slot: number, selected: ReadonlySet<string>) {
  let index = 0
  for (let i = 0; i < slot; i++) if (!selected.has(rows[i].id)) index++
  return index
}
export function insertAt(board: Board, axis: Axis, id: string, slot: number) {
  const old = board.points.find((p) => members(p).includes(id))
  return insertMany(board, axis, [old ?? { id, x: 50, y: 50 }], slot)
}
// 左边按原名次移动，右边按游戏库的顺序插入。整批只生成一份新榜单。
export function insertMany(board: Board, axis: Axis, items: Entry[], slot: number): Board {
  if (!items.length) return board
  const original = ordered(board, axis)
  const selected = new Set(items.map((p) => p.id))
  const existing = new Set(original.map((p) => p.id))
  const added = items.filter((p) => !existing.has(p.id))
  const moving = original.filter((p) => selected.has(p.id)).concat(added)
  const index = insertionIndex(original, clamp(Math.round(slot), 0, original.length), selected)
  const rows = original.filter((p) => !selected.has(p.id))
  rows.splice(index, 0, ...moving)
  if (!added.length && rows.every((p, i) => p === original[i])) return board
  let lo = index,
    hi = index + moving.length - 1
  const before = () => (lo === 0 ? 0 : distance(rows[lo - 1], axis))
  const after = () => (hi === rows.length - 1 ? 100 : distance(rows[hi + 1], axis))
  const center = (before() + after()) / 2
  while (after() - before() < 0.001 * (hi - lo + 2)) {
    if (lo > 0) lo--
    if (hi < rows.length - 1) hi++
    if (lo === 0 && hi === rows.length - 1) break
  }
  // 正常间隔内等分。两侧同分时只给相邻项让出少量空间。
  const gap = (after() - before()) / (hi - lo + 2)
  const step = hi - lo + 1 === moving.length ? gap : Math.min(0.5, gap)
  const start = clamp(
    center - step * (index - lo + (moving.length - 1) / 2),
    before() + step,
    after() - step * (hi - lo + 1),
  )
  const updates = new Map<string, Entry>()
  for (let i = lo; i <= hi; i++) {
    const pos = start + step * (i - lo)
    updates.set(rows[i].id, { ...rows[i], [axis]: axis === 'x' ? pos : 100 - pos })
  }
  const points = board.points.concat(added).map((p) => updates.get(p.id) ?? p)
  return { ...consumeGroups(board, added.flatMap(members)), points }
}
function consumeGroups(b: Board, ids: string[]) {
  if (!b.unranked?.length || !ids.length) return b
  const used = new Set(ids)
  const unranked = b.unranked.flatMap((s) => {
    const rest = s.ids.filter((id) => !used.has(id))
    return rest.length >= 2 ? [{ ...s, ids: rest }] : []
  })
  return { ...b, unranked }
}
export function unrank(b: Board, selected: ReadonlySet<string>): Board {
  const points = b.points.filter((p) => !selected.has(p.id))
  const groups = b.points.flatMap((p) => (selected.has(p.id) && p.series ? [p.series] : []))
  if (points.length === b.points.length) return b
  return groups.length ? { ...b, points, unranked: [...(b.unranked ?? []), ...groups] } : { ...b, points }
}
// 本榜移出的系列优先。其他榜的系列只有在成员都可用时才复用，不改动来源榜。
export function poolRows(
  book: Book,
  games: Map<string, LibraryGame>,
  separate: boolean,
  folder?: Series,
): Entry[] {
  const current = book.sheets.find((s) => s.id === book.active)!.board
  const taken = new Set(current.points.flatMap(members))
  const allowed = folder ? new Set(folder.ids) : undefined
  const free = [...games.keys()].filter((id) => !taken.has(id) && (!allowed || allowed.has(id)))
  const available = new Set(free)
  const rows: Entry[] = []
  function add(series: Series, local = false) {
    if (series.ids.length < 2 || series.ids.some((id) => taken.has(id) || (!local && !available.has(id))))
      return
    series.ids.forEach((id) => taken.add(id))
    rows.push({ id: series.ids[0], series, x: 50, y: 50 })
  }
  if (!separate) {
    if (folder) add({ name: folder.name, ids: free })
    else {
      current.unranked?.forEach((s) => add(s, true))
      for (const sheet of book.sheets) {
        if (sheet.id === book.active) continue
        for (const p of sheet.board.points) if (p.series) add(p.series)
        sheet.board.unranked?.forEach((s) => add(s))
      }
    }
  }
  for (const id of free) if (!taken.has(id)) rows.push({ id, x: 50, y: 50 })
  return rows
}
export const colorPattern = /^#[0-9a-f]{6}$/i
export const defaults: Board = {
  left: '剧情',
  right: '萌',
  top: '榜首',
  bottom: '榜尾',
  zx: 50,
  zy: 50,
  points: [],
}
export const clamp = (n: number, min = 0, max = 100) => Math.min(max, Math.max(min, n))
const directions = ['left', 'right', 'top', 'bottom'] as const
export function readBoard(raw?: Board): Board {
  if (raw == null) return defaults
  if (
    !Array.isArray(raw.points) ||
    ![0, 50, 100].includes(raw.zx) ||
    ![0, 50, 100].includes(raw.zy) ||
    directions.some((k) => typeof raw[k] !== 'string') ||
    raw.points.some((p) => !p || typeof p.id !== 'string' || !Number.isFinite(p.x) || !Number.isFinite(p.y))
  )
    throw new Error('天梯数据格式有误，已暂停写入。请备份后检查插件存档。')
  if (
    raw.palette &&
    Object.entries(raw.palette).some(
      ([key, v]) =>
        v !== undefined &&
        (key === 'strength'
          ? typeof v !== 'number' || v < 0 || v > 100
          : typeof v !== 'string' || !colorPattern.test(v)),
    )
  )
    throw new Error('榜单配色数据有误，已暂停写入。')
  const seen = new Set<string>()
  if (raw.unranked !== undefined && !Array.isArray(raw.unranked)) throw new Error('未上榜的合集数据有误。')
  for (const p of [
    ...raw.points,
    ...(raw.unranked ?? []).map((series) => ({ id: series?.ids?.[0], series })),
  ]) {
    if (!p.id) throw new Error('合集缺少主作品。')
    if (
      p.series &&
      (!Array.isArray(p.series.ids) ||
        p.series.ids.length < 2 ||
        p.series.ids[0] !== p.id ||
        typeof p.series.name !== 'string' ||
        !p.series.name.trim())
    )
      throw new Error('系列信息有误，已暂停写入。')
    for (const id of members(p)) {
      if (typeof id !== 'string' || !id || seen.has(id))
        throw new Error('榜单中有重复或无效的游戏，已暂停写入。')
      seen.add(id)
    }
  }
  return { ...raw, points: raw.points.map((p) => ({ ...p, x: clamp(p.x), y: clamp(p.y) })) }
}

export function readBook(raw: Book | undefined, legacy: Board | undefined, title: string): Book {
  if (raw == null)
    return { active: 'first', sheets: [{ id: 'first', kind: 'games', name: title, board: readBoard(legacy) }] }
  if (
    !Array.isArray(raw.sheets) ||
    !raw.sheets.some((s) => s.id === raw.active) ||
    new Set(raw.sheets.map((s) => s.id)).size !== raw.sheets.length ||
    raw.sheets.some(
      (s) =>
        s.kind !== 'games' ||
        !s.board ||
        typeof s.id !== 'string' ||
        typeof s.name !== 'string' ||
        !s.name.trim(),
    )
  )
    throw new Error('排行榜数据有误，已暂停写入。请检查 boards.v2。')
  return { ...raw, sheets: raw.sheets.map((s) => ({ ...s, board: readBoard(s.board) })) }
}
export function putBoard(book: Book, board: Board): Book {
  return { ...book, sheets: book.sheets.map((s) => (s.id === book.active ? { ...s, board } : s)) }
}
export function addSheet(book: Book, name: string, copy?: Sheet): Book {
  let n = 1
  while (book.sheets.some((s) => s.id === 'sheet' + n)) n++
  const id = 'sheet' + n
  return { active: id, sheets: [...book.sheets, { id, name, kind: 'games', board: copy?.board ?? defaults }] }
}
export function removeSheet(book: Book, id: string): Book {
  const sheets = book.sheets.filter((s) => s.id !== id)
  if (!sheets.length) return book
  return { active: book.active === id ? sheets[0].id : book.active, sheets }
}
export function place(b: Board, id: string, pos?: Point, collection?: Series): Board {
  if (pos && collection) return place(group(b, collection.name, collection.ids), collection.ids[0], pos)
  const old = b.points.find((p) => members(p).includes(id))
  if (!pos) return old ? unrank(b, new Set([old.id])) : b
  const points = b.points.filter((p) => p !== old)
  points.push({ ...(old ?? { id }), x: clamp(pos.x), y: clamp(pos.y) })
  return { ...consumeGroups(b, [id]), points }
}

function spread(ids: string[], anchor: Point): Entry[] {
  const cols = Math.min(ids.length, Math.max(7, Math.ceil(Math.sqrt(ids.length * 1.5))))
  const rows = Math.ceil(ids.length / cols)
  const dx = Math.min(12, 88 / Math.max(1, cols - 1)),
    dy = Math.min(14, 86 / Math.max(1, rows - 1))
  const start = clamp(anchor.x - ((cols - 1) * dx) / 2, 6, 94 - (cols - 1) * dx)
  const base = rows === 1 ? anchor.y : clamp(anchor.y - ((rows - 1) * dy) / 2, 7, 93 - (rows - 1) * dy)
  return ids.map((id, i) => ({ id, x: start + (i % cols) * dx, y: base + Math.floor(i / cols) * dy }))
}
export function group(b: Board, name: string, ids: string[]): Board {
  const chosen = new Set(ids)
  const id = ids[0]
  if (
    !name.trim() ||
    ids.length < 2 ||
    chosen.size !== ids.length ||
    b.points.some((p) => p.series && p.id !== id && members(p).some((m) => chosen.has(m)))
  )
    throw new Error('系列成员有冲突')
  const prev = b.points.find((p) => p.id === id)
  const anchor = prev ?? b.points.find((p) => chosen.has(p.id))
  const points = b.points.filter((p) => !chosen.has(p.id))
  if (prev?.series) {
    const detached = prev.series.ids.filter((mid) => !chosen.has(mid))
    if (detached.length) points.push(...spread(detached, { x: prev.x, y: prev.y + (prev.y > 50 ? -14 : 14) }))
  }
  points.push({ id, x: anchor?.x ?? 50, y: anchor?.y ?? 50, series: { name: name.trim(), ids: [...ids] } })
  return { ...consumeGroups(b, ids), points }
}
export function split(b: Board, p: Entry): Board {
  if (!p.series) return b
  const points = b.points.filter((q) => q.id !== p.id)
  points.push(...spread(p.series.ids, p))
  return { ...b, points }
}

// 图内存百分比。改零点只修改读数，纵向百分比从下往上增加。
export function value(p: number, zero: Zero) {
  return Math.round((p - zero) * (zero === 50 ? 2 : 1))
}
export function percent(v: number, zero: Zero) {
  return clamp(zero + v / (zero === 50 ? 2 : 1))
}

export type MoveMode = 'free' | Axis
export function constrain(target: Point, mode: MoveMode, original?: Point): Point {
  if (mode === 'x') return { x: target.x, y: original?.y ?? 50 }
  if (mode === 'y') return { x: original?.x ?? 50, y: target.y }
  return target
}

export type Appearance = {
  style: 'small' | 'full' | 'title' | 'smart'
  level?: 'low' | 'medium' | 'high'
  titleStyle?: 'text' | 'card'
  leadStyle?: 'diagonal' | 'square'
  nameMode?: TitleMode
  scale: number
  library: number
}
export const normal: Appearance = { style: 'small', scale: 100, library: 120 }
export const lip = 30
// 以可见区域的宽高为单位记录偏移，窗口和抽屉改变大小时保留视图中心。
export type View = Point & { zoom: number }
export const overview: View = { x: 0, y: 0, zoom: 1 }
export function geometry(
  area: { w: number; h: number },
  expansion: boolean | number,
  look: Appearance = normal,
  view: View = overview,
) {
  const w = area.w
  const card = Math.min(look.library, Math.max(80, Math.floor((area.h - 252) / 1.2)))
  const cw = Math.round(card * 1.2),
    ch = cw + 39
  const count = clamp(Math.floor((w - 12) / (card + 12)), 2, 12)
  const gap = clamp(Math.floor((w - 24 - count * card) / (count - 1)), 8, 22)
  const offset = Math.round((w - count * card - (count - 1) * gap) / 2)
  const drawer = Math.round(lip + Number(expansion) * (ch + 70 - lip))
  const h = area.h - drawer
  const px = 5,
    py = 5
  const width = w - 2 * px,
    height = h - 2 * py
  const pw = width * view.zoom,
    ph = height * view.zoom
  const left = -Math.round(width * view.x),
    top = -Math.round(height * view.y)
  const canvas = {
    left,
    top,
    w: pw + 2 * px,
    h: ph + 2 * py,
    px,
    py,
    pw,
    ph,
    coord: (p: Point) => ({ x: px + (p.x * pw) / 100, y: py + ((100 - p.y) * ph) / 100 }),
  }
  const coord = (p: Point) => {
    const c = canvas.coord(p)
    return { x: c.x + left, y: c.y + top }
  }
  const zoomAt = (anchor: Point, factor: number): View => {
    const zoom = clamp(view.zoom * factor, 1, 8)
    if (zoom <= 1.00001) return overview
    if (zoom === view.zoom) return view
    const delta = zoom / view.zoom - 1
    return {
      zoom,
      x: clamp(view.x + (view.x + (anchor.x - px) / width) * delta, 0, zoom - 1),
      y: clamp(view.y + (view.y + (anchor.y - py) / height) * delta, 0, zoom - 1),
    }
  }
  const pan = ({ dx, dy }: { dx: number; dy: number }, base = view): View => {
    const x = clamp(base.x - dx / width, 0, base.zoom - 1)
    const y = clamp(base.y - dy / height, 0, base.zoom - 1)
    return x === base.x && y === base.y ? base : { x, y, zoom: base.zoom }
  }
  const drop = (p: Point): Point | undefined => {
    if (p.x < 0 || p.x > w || p.y < 0 || p.y > h) return
    return {
      x: clamp(Math.round(((p.x - left - px) * 200) / pw) / 2),
      y: clamp(Math.round(((top + py + ph - p.y) * 200) / ph) / 2),
    }
  }
  const origin = (i: number) => ({ x: offset + (card + gap) * i, y: h + 56 })
  const stride = (card + gap) * count
  return { w, h, pw, ph, card, cw, ch, drawer, count, coord, drop, origin, canvas, zoomAt, pan, stride, view }
}
export type Geometry = ReturnType<typeof geometry>
export type LibraryGame = Pick<Game, 'id' | 'name' | 'cover_url' | 'status' | 'company' | 'aliases' | 'is_nsfw'>

export function matchesPool(p: Entry, games: Map<string, LibraryGame>, q: string) {
  return (
    !q ||
    p.series?.name.toLowerCase().includes(q) ||
    members(p).some((id) => {
      const g = games.get(id)
      return g && [g.name, g.company, ...(g.aliases ?? [])].some((s) => s?.toLowerCase().includes(q))
    })
  )
}

export async function library(ctx: Context) {
  const games = new Map<string, LibraryGame>()
  for (let offset = 0; ; ) {
    const page = await ctx.games.list({ offset, limit: 100, sort_by: 'name', sort_order: 'asc' })
    const batch = page.games ?? []
    if (!batch.length) break
    for (const { id, name, cover_url, status, company, aliases, is_nsfw } of batch)
      games.set(id, { id, name, cover_url, status, company, aliases, is_nsfw })
    offset += batch.length
    if (offset >= page.total || !page.total) break
  }
  return games
}
