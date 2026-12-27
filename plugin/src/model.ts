import type { Context, Game } from 'lunabox'

export type Zero = 0 | 50 | 100
export type Point = { x: number; y: number }
export type Axis = keyof Point
export type Series = { name: string; ids: string[] }
export type Entry = Point & { id: string; series?: Series }
export type Labels = { left: string; right: string; top: string; bottom: string }
export type Palette = Partial<Labels & { start: string; end: string; axis: string }> & { strength?: number }
export type Board = Labels & { zx: Zero; zy: Zero; points: Entry[]; palette?: Palette }
// 排行对象由榜单定义。当前只支持游戏，系列是游戏榜内的组合。
export type Sheet = { id: string; name: string; kind: 'games'; board: Board }
export type Book = { active: string; sheets: Sheet[] }
export const members = (p: Entry) => p.series?.ids ?? [p.id]
// X 从左到右，Y 从上到下，和天梯图的阅读方向一致。
const distance = (p: Point, axis: Axis) => (axis === 'x' ? p.x : 100 - p.y)
export function ordered(board: Board, axis: Axis) {
  return board.points
    .slice()
    .sort((a, b) => distance(a, axis) - distance(b, axis) || (axis === 'x' ? b.y - a.y : a.x - b.x))
}
export function insertionIndex(slot: number, source: number) {
  return source >= 0 && source < slot ? slot - 1 : slot
}
// slot 是移走原行之前的行间空隙。优先取两邻项的中点，只有间距耗尽时才挪动附近的同分项。
export function insertAt(board: Board, axis: Axis, id: string, slot: number): Board {
  const rows = ordered(board, axis)
  const source = rows.findIndex((p) => members(p).includes(id))
  const index = insertionIndex(clamp(Math.round(slot), 0, rows.length), source)
  if (source === index) return board
  const item = source < 0 ? { id, x: 50, y: 50 } : rows.splice(source, 1)[0]
  rows.splice(index, 0, item)
  let lo = index,
    hi = index
  const before = () => (lo === 0 ? 0 : distance(rows[lo - 1], axis))
  const after = () => (hi === rows.length - 1 ? 100 : distance(rows[hi + 1], axis))
  const center = (before() + after()) / 2
  while (after() - before() < 0.001 * (hi - lo + 2)) {
    if (lo > 0) lo--
    if (hi < rows.length - 1) hi++
    if (lo === 0 && hi === rows.length - 1) break
  }
  // 榜首或榜尾同分时，只挪出需要的位置，避免把原来贴边的作品推到图中央。
  const step = Math.min(0.5, (after() - before()) / (hi - lo + 2))
  const start = clamp(center - step * (index - lo), before() + step, after() - step * (hi - lo + 1))
  const updates = new Map<string, Entry>()
  for (let i = lo; i <= hi; i++) {
    const pos = start + step * (i - lo)
    updates.set(rows[i].id, { ...rows[i], [axis]: axis === 'x' ? pos : 100 - pos })
  }
  // 保留其余卡片的绘制顺序，避免遮挡关系随排序改变。
  const points = board.points.map((p) => updates.get(p.id) ?? p)
  if (source < 0) points.push(updates.get(id)!)
  return { ...board, points }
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
  for (const p of raw.points) {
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
export function place(b: Board, id: string, pos?: Point): Board {
  const old = b.points.find((p) => members(p).includes(id))
  const points = b.points.filter((p) => p !== old)
  if (pos) points.push({ ...(old ?? { id }), x: clamp(pos.x), y: clamp(pos.y) })
  return { ...b, points }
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
  return { ...b, points }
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

export type Appearance = { style: 'small' | 'full' | 'title'; scale: number; library: number }
export const normal: Appearance = { style: 'small', scale: 100, library: 120 }
export const lip = 30
export function geometry(
  area: { w: number; h: number },
  expansion: boolean | number,
  look: Appearance = normal,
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
    py = 5,
    pw = w - 2 * px,
    ph = h - 2 * py
  const coord = (p: Point) => ({ x: px + (p.x * pw) / 100, y: py + ((100 - p.y) * ph) / 100 })
  const drop = (p: Point): Point | undefined => {
    if (p.x < 0 || p.x > w || p.y < 0 || p.y > h) return
    return {
      x: clamp(Math.round(((p.x - px) * 200) / pw) / 2),
      y: clamp(Math.round(((h - p.y - py) * 200) / ph) / 2),
    }
  }
  const origin = (i: number) => ({ x: offset + (card + gap) * i, y: h + 56 })
  return { w, h, px, py, pw, ph, card, cw, ch, drawer, count, coord, drop, origin }
}
export type Geometry = ReturnType<typeof geometry>
export type LibraryGame = Pick<Game, 'id' | 'name' | 'cover_url' | 'status' | 'company' | 'aliases' | 'is_nsfw'>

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
