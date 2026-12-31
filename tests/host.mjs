// 2.2 的 SDK 内嵌在 Go 源码中，2.3 改成了独立的 JS 文件。
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

const read = (p) => readFileSync(p, 'utf8')
const data = (s) => 'data:text/javascript;base64,' + Buffer.from(s).toString('base64')
const runtime = join(process.env.LUNABOX_SOURCE || '.lunabox', 'packages/backend/plugin/sdk_runtime')
const nativeLayout = existsSync(runtime + '.js')
if (!nativeLayout && !existsSync(runtime + '.go')) {
  throw new Error('请按 CONTRIBUTING.md 设置 LUNABOX_SOURCE，指向可信的 LunaBox 源码目录。')
}
const sdk = nativeLayout ? read(runtime + '.js') : read(runtime + '.go').match(/const lunaboxRuntimeJS = `([^`]+)`/)?.[1]
assert.ok(sdk, '未找到内嵌 SDK，请检查 LunaBox 源码版本。')
const { apply } = await import(
  data(read('plugin/main.js').replace(/"lunabox(?:\/jsx-runtime)?"/g, JSON.stringify(data(sdk))))
)
const locale = JSON.parse(read('plugin/locales/zh-CN.json'))
const slots = {}
let overlay = [],
  settings = [],
  tree,
  version,
  errors = [],
  peak = 0,
  store = {}
const games = Array.from({ length: 200 }, (_, i) => ({
  id: String(i),
  name: '游戏' + i,
  aliases: ['alias' + i],
  company: '厂商' + i,
  status: 'completed',
  cover_url: 'cover' + i + '.jpg',
}))
const ctx = {
  storage: {
    get: (k) => store[k],
    set: (k, v) => {
      store[k] = structuredClone(v)
    },
  },
  games: {
    list: async ({ offset, limit }) => ({ games: games.slice(offset, offset + limit), total: games.length }),
  },
  categories: {
    list: async () => [{ id: 'abc', name: '收藏夹' }],
    games: async () => [games[0], games[4], games[5]],
  },
  ui: {
    slot: (name, def) => {
      slots[name] = def
    },
    toast: (s) => errors.push(s),
  },
  i18n: { t: (k, v) => locale[k]?.replace('{n}', v?.n) },
  on: () => () => {},
}
const flatten = (n) => (n ? [n, ...(n.c || []).flatMap(flatten)] : [])
globalThis.__lunabox_commitTree = (instance, v, json, error) => {
  if (error) errors.push(error)
  if (instance === 'overlay') {
    overlay = flatten(JSON.parse(json))
    return
  }
  if (instance === 'settings') {
    settings = flatten(JSON.parse(json))
    return
  }
  tree = flatten(JSON.parse(json))
  peak = Math.max(peak, tree.length)
  version = v
}
apply(ctx)
const mount = async () => {
  globalThis.__lunabox_ui_mount('chart', slots['sidebar.page'].render, '{}')
  await sleep(5)
  await measure()
}
async function measure() {
  if (nativeLayout) {
    await fire('bounds', 'layout', { width: 2304, height: 1373 })
    await sleep(20)
    return
  }
  for (const phase of ['coarse', 'fine']) {
    for (let wait = 0; wait < 20 && !node(phase + '-ready'); wait++) await sleep(10)
    await fire(phase + '-ready', 'reachBottom')
    await sleep(85)
  }
}
const node = (key) => tree.find((n) => n.k === key || n.p?.label === key)
async function fire(key, event = 'press', payload) {
  const id = node(key)?.on?.[event]
  assert.ok(id, key + ' / ' + event + ' ' + errors.join(' '))
  globalThis.__lunabox_ui_dispatch('chart', version, id, JSON.stringify(payload))
  await sleep(1)
}
const book = () => store['boards.v2']
const board = () => book()?.sheets.find((s) => s.id === book().active)?.board
test('原生 SDK 的侧栏、抽屉、搜索、拖动、编辑、移出、撤销与重载', async () => {
  await mount()
  assert.equal(slots['sidebar.page'].id, 'chart')
  assert.equal(slots['app.decoration'].pointerEvents, 'none')
  globalThis.__lunabox_ui_mount('overlay', slots['app.decoration'].render, '{}')
  assert.ok(!node('search'))
  const height = node('chart').p.height
  await fire('signal-in', 'reachBottom')
  await sleep(230)
  assert.equal(node('chart').p.height, height)
  assert.ok(node('browse'))
  const draggingVersion = version
  for (let i = 0; i < 20; i++) await fire('lib0-12', 'pan', { dx: 3, dy: -20 })
  assert.equal(version, draggingVersion, '连续拖动期间不刷新整页')
  await sleep(70)
  assert.ok(overlay.find((n) => n.k === 'ghost'))
  assert.equal(board(), undefined)
  await fire('signal-release', 'reachBottom')
  const first = node('point0').p.top
  await sleep(200)
  assert.equal(node('point0').p.top, first)
  assert.ok(!node('browse'))
  assert.ok(!node('search'))
  await fire('undo')
  await fire('signal-in', 'reachBottom')
  await sleep(230)
  await fire('signal-out', 'reachBottom')
  await sleep(200)
  assert.ok(!node('browse'))
  assert.ok(!node('search'))
  await fire('signal-in', 'reachBottom')
  await sleep(230)
  await fire('browse')
  await fire('search', 'change', 'alias133')
  assert.ok(node('lib133'))
  assert.ok(!node('lib0'))
  assert.ok(node('chart').p.height < height)
  assert.ok(!node('signal-out'))
  await fire('lib133-17', 'pan', { dx: 50, dy: -300 })
  await sleep(60)
  assert.ok(overlay.find((n) => n.k === 'ghost'))
  await fire('signal-release', 'reachBottom')
  assert.equal(board().points[0].id, '133')

  await fire('pin133-0', 'pan', { dx: 70, dy: -40 })
  await sleep(60)
  assert.ok(overlay.find((n) => n.k === 'ghost'))
  await fire('signal-release', 'reachBottom')
  assert.equal(board().points.length, 1)
  const pos = board().points[0]
  await fire('axes')
  await fire('zy', 'change', '0')
  await fire('应用', 'press', { edit1left: '叙事', edit1right: '角色', edit1top: '最爱', edit1bottom: '起点' })
  assert.equal(board().zy, 0)
  assert.equal(board().left, '叙事')
  assert.deepEqual(board().points[0], pos)
  await fire('pin133-0', nativeLayout ? 'press' : 'contextMenu')
  await fire('移出天梯')
  assert.equal(board().points.length, 0)
  await fire('undo')
  assert.deepEqual(board().points, [pos])
  await fire('settings')
  await fire('card-style', 'change', 'full')
  await fire('scale-more')
  await fire('library-more')
  assert.deepEqual(store.appearance, { style: 'full', scale: 110, library: 130 })
  globalThis.__lunabox_ui_unmount('chart')
  await mount()
  assert.equal(node('point133').p.width, 110)
  globalThis.__lunabox_ui_mount('settings', slots['settings.section'].render, '{}')
  await sleep(10)
  assert.ok(settings.find((n) => n.p?.text === '130 px'))
  globalThis.__lunabox_ui_unmount('settings')
  await fire('settings')
  await fire('card-style', 'change', 'title')
  await fire('restore-look')
  assert.deepEqual(store.appearance, { style: 'small', scale: 100, library: 120 })
  assert.deepEqual(board().points, [pos])
  globalThis.__lunabox_ui_unmount('chart')
  globalThis.__lunabox_ui_unmount('overlay')
  assert.ok(!node('search'))
  assert.deepEqual(errors, [])
})
test('合集名优先显示，滚轮放大、拖动画布和还原不修改榜单，抽屉独立滑动翻页', async () => {
  const series = { name: '在月之彼岸邂逅', ids: ['0', '1'] }
  store = {
    appearance: { style: 'title', scale: 100, library: 120 },
    'board.v1': {
      zx: 50,
      zy: 50,
      left: '左',
      right: '右',
      top: '上',
      bottom: '下',
      points: [
        { id: '0', x: 50, y: 81, series },
        { id: '2', x: 0, y: 0 },
        { id: '3', x: 50, y: 100 },
        { id: '4', x: 50, y: 0 },
      ],
    },
  }
  const original = structuredClone(store)
  globalThis.__lunabox_ui_mount('overlay', slots['app.decoration'].render, '{}')
  await mount()
  const pin = () => node('point0').p
  for (const [axis, game] of [
    ['axis-top', 'point3'],
    ['axis-bottom', 'point4'],
  ]) {
    const a = node(axis).p
    const g = node(game).p
    assert.ok(Math.abs(a.left + a.width / 2 - node('chart').p.width / 2) < 1)
    assert.ok(a.left + a.width < g.left || g.left + g.width < a.left)
  }
  assert.ok(flatten(node('point0')).some((n) => n.p?.text === series.name))
  assert.ok(tree.some((n) => n.p?.content?.startsWith(series.name + '\n合集 · 2 部')))
  const before = pin()
  await fire('pin0-0', 'wheel', { dx: 0, dy: -120 })
  assert.equal(node('reset-view').p.label, '125% · 还原')
  assert.ok(pin().width > before.width)
  assert.ok(Math.abs(pin().left + pin().width / 2 - before.left - before.width / 2) < 2)
  assert.ok(!node('point2'))
  const last = pin()
  const panStart = version
  for (let i = 0; i < 10; i++) await fire('zoom-18', 'pan', { dx: 3, dy: 1 })
  await sleep(25)
  assert.equal(version, panStart, '平移时不重建接收鼠标事件的页面')
  assert.ok(overlay.some((n) => n.k === 'moving-chart'))
  assert.ok(!overlay.some((n) => n.on?.pan))
  await sleep(80)
  assert.equal(version, panStart + 1)
  assert.ok(!overlay.some((n) => n.k === 'moving-chart'))
  assert.equal(pin().left, last.left + 30)
  assert.equal(pin().top, last.top + 10)
  await fire('zoom-18', 'wheel', { dx: 0, dy: 120 })
  assert.ok(!node('reset-view') && node('point2'))
  assert.equal(pin().top, before.top)
  await fire('zoom-18', 'wheel', { dx: 0, dy: 0, scale: 2 })
  assert.equal(node('reset-view').p.label, '200% · 还原')
  await fire('reset-view')
  assert.deepEqual(pin(), before)
  assert.ok(node('undo').p.disabled)
  await fire('drawer')
  await sleep(230)
  const slotsX = tree.filter((n) => /^lib\d+$/.test(n.k)).map((n) => n.p.left)
  const flipStart = version
  await fire('lib0-12', 'wheel', { dx: 0, dy: 120 })
  await sleep(55)
  assert.ok(!node('reset-view'))
  const sliding = overlay.filter((n) => /^lib\d+$/.test(n.k))
  assert.ok(overlay.some((n) => n.k === 'moving-library'))
  assert.ok(!overlay.some((n) => n.k === 'chart' || n.on?.pan))
  assert.ok(
    sliding.some((n) => {
      const id = Number(n.k.slice(3))
      return id < slotsX.length ? n.p.left < slotsX[id] : n.p.left > slotsX[id - slotsX.length]
    }),
    JSON.stringify({ slotsX, moving: sliding.map((n) => [n.k, n.p.left]) }),
  )
  await sleep(215)
  assert.equal(version, flipStart + 1, '翻页只提交一次主页面')
  assert.ok(!overlay.some((n) => n.k === 'moving-library'))
  assert.ok(!node('lib0') && node('lib' + slotsX.length + '-12'))
  await fire('prev')
  await sleep(265)
  assert.equal(node('lib0').p.left, slotsX[0])
  assert.ok(node('lib0-12'))
  assert.deepEqual(store, original)
  globalThis.__lunabox_ui_unmount('chart')
  globalThis.__lunabox_ui_unmount('overlay')
  assert.deepEqual(errors, [])
})
test('合并系列、配色和多榜单保留原始单作榜，操作能撤销', async () => {
  store = {
    'board.v1': {
      zx: 50,
      zy: 50,
      left: '叙事',
      right: '萌',
      top: '榜首',
      bottom: '榜尾',
      points: [{ id: '133', x: 60, y: 75 }],
    },
  }
  const legacy = structuredClone(store['board.v1'])
  globalThis.__lunabox_ui_mount('overlay', slots['app.decoration'].render, '{}')
  const old = structuredClone(legacy)
  await mount()
  await fire('boards')
  await fire('copy-first')
  await fire('confirm-board', 'press', { edit2name: '系列总榜' })
  assert.equal(book().sheets.length, 2)
  assert.equal(book().sheets[1].name, '系列总榜')
  assert.deepEqual(board(), old)
  await fire('pin133-0')
  await fire('series')
  await fire('member-1')
  await fire('member-2')
  await fire('save-series', 'press', { edit4series: '我的系列' })
  assert.deepEqual(board().points[0].series, { name: '我的系列', ids: ['133', '1', '2'] })
  await fire('drawer')
  await sleep(240)
  await fire('lib1-12', 'pan', { dx: 82, dy: -590 })
  await sleep(65)
  assert.equal(overlay.filter((n) => n.p?.src).length, 3)
  await fire('signal-release', 'reachBottom')
  assert.equal(board().points.length, 1)
  assert.equal(board().points[0].id, '133')
  assert.notEqual(board().points[0].y, old.points[0].y)
  await fire('close')
  await sleep(200)
  await fire('palette')
  await fire('swatch#4cba8e')
  await fire('color-left')
  await fire('strength', 'change', '40')
  await fire('apply-colors', 'press', { edit5hex2: '#123456' })
  assert.equal(board().palette.start, '#4cba8e')
  assert.equal(board().palette.left, '#123456')
  assert.equal(board().palette.strength, 40)
  await fire('boards')
  await fire('switch-first')
  assert.deepEqual(board(), old)
  assert.ok(node('undo').p.disabled)
  await fire('boards')
  await fire('switch-sheet1')
  await fire('pin133-0')
  await fire('split')
  assert.equal(board().points.length, 3)
  await fire('undo')
  assert.equal(board().points.length, 1)
  assert.equal(board().points[0].series.ids.length, 3)
  globalThis.__lunabox_ui_unmount('chart')
  await mount()
  assert.equal(book().active, 'sheet1')
  assert.ok(node('point133'))
  await fire('boards')
  await fire('new-board')
  await fire('confirm-board', 'press', { edit2name: '新榜' })
  assert.equal(board().points.length, 0)
  await fire('boards')
  await fire('delete-sheet2')
  await fire('confirm-board')
  assert.equal(book().sheets.length, 2)
  assert.deepEqual(board(), old)
  assert.deepEqual(store['board.v1'], legacy)
  globalThis.__lunabox_ui_unmount('overlay')
  assert.deepEqual(errors, [])
  globalThis.__lunabox_ui_unmount('chart')
})
test('快速排序支持拖入、预览、换轴、把手重排、撤销和搜索插入', async () => {
  store = {
    'board.v1': {
      zx: 50,
      zy: 50,
      left: '左',
      right: '右',
      top: '上',
      bottom: '下',
      points: [
        { id: '0', x: 10, y: 85 },
        { id: '1', x: 83, y: 20 },
      ],
    },
  }
  globalThis.__lunabox_ui_mount('overlay', slots['app.decoration'].render, '{}')
  await mount()
  await fire('quick')
  await sleep(255)
  assert.ok(node('quick-view') && !node('chart') && !node('shelf'))
  const before = version
  for (let i = 0; i < 11; i++) await fire('pool2-13', 'pan', { dx: -60, dy: 2 })
  assert.equal(version, before)
  await sleep(70)
  assert.ok(overlay.find((n) => n.k === 'insertion'))
  assert.equal(board(), undefined)
  await fire('signal-release', 'reachBottom')
  assert.deepEqual(board().points[2], { id: '2', x: 50, y: 52.5 })
  assert.ok(!node('pool-row-2'))
  await fire('sort-x')
  await fire('order0-1', 'pan', { dx: 24, dy: 117 })
  await sleep(70)
  await fire('signal-release', 'reachBottom')
  assert.deepEqual(board().points[0], { id: '0', x: 91.5, y: 85 })
  await fire('undo')
  assert.equal(board().points[0].x, 10)
  await fire('pool-search', 'change', 'alias133')
  await fire('pool133-13')
  await fire('insert-end')
  assert.deepEqual(board().points[3], { id: '133', x: 91.5, y: 50 })
  await fire('back-chart')
  await sleep(230)
  assert.ok(node('point133') && node('shelf') && !node('quick-view'))
  globalThis.__lunabox_ui_unmount('overlay')
  globalThis.__lunabox_ui_unmount('chart')
  assert.deepEqual(errors, [])
})
test('快排均分处理所有页，保留当前页，换轴后可分别撤销', async () => {
  const points = games.slice(0, 27).map((g, i) => ({ id: g.id, x: 40 - i, y: 95 - i }))
  store = { 'board.v1': { zx: 0, zy: 50, left: '左', right: '右', top: '上', bottom: '下', points } }
  await mount()
  await fire('quick')
  await sleep(255)
  await fire('sort-next')
  await fire('check-26')
  assert.ok(!node('distribute'))
  await fire('clear-picked')
  await fire('distribute')
  assert.ok(node('rank-row-26') && node('distribute').p.disabled)
  const vertical = points.map((p, i) => ({ ...p, y: ((26 - i) * 100) / 26 }))
  assert.deepEqual(board().points, vertical)
  await fire('sort-x')
  await fire('distribute')
  assert.deepEqual(
    board().points,
    vertical.map((p) => ({ ...p, x: p.y })),
  )
  await fire('undo')
  assert.deepEqual(board().points, vertical)
  await fire('undo')
  assert.deepEqual(board().points, points)
  assert.ok(node('undo').p.disabled)
  globalThis.__lunabox_ui_unmount('chart')
  assert.deepEqual(errors, [])
})
test('快排多选可以跨页拖入、整体调序、批量移出或撤销，合集移出和重载后仍可搜索', async () => {
  store = {
    'board.v1': {
      zx: 50,
      zy: 50,
      left: '左',
      right: '右',
      top: '上',
      bottom: '下',
      points: [
        { id: '0', x: 10, y: 90 },
        { id: '1', x: 30, y: 10 },
        { id: '2', x: 40, y: 40, series: { name: '星空', ids: ['2', '3'] } },
      ],
    },
  }
  globalThis.__lunabox_ui_mount('overlay', slots['app.decoration'].render, '{}')
  await mount()
  await fire('quick')
  await sleep(255)
  await fire('remove-row-2')
  assert.ok(node('pool-row-2') && !node('pool-row-3'))
  await fire('pool-search', 'change', 'alias3')
  assert.ok(node('pool-row-2') && !node('pool-row-4'))
  await fire('pool2-13')
  await fire('pool-search', 'change', '')
  await fire('pool-next')
  await fire('pool24-13')
  await fire('pool24-13', 'pan', { dx: -630, dy: 22 })
  await sleep(70)
  assert.ok(overlay.find((n) => n.k === 'insertion'))
  await fire('signal-release', 'reachBottom')
  const ids = () =>
    board()
      .points.slice()
      .sort((a, b) => b.y - a.y)
      .map((p) => p.id)
  assert.deepEqual(ids(), ['0', '2', '24', '1'])
  assert.deepEqual(board().points.find((p) => p.id === '2').series.ids, ['2', '3'])
  await fire('check-1')
  await fire('check-2')
  await fire('order2-1', 'pan', { dx: 40, dy: -66 })
  await sleep(70)
  await fire('signal-release', 'reachBottom')
  assert.deepEqual(ids(), ['2', '1', '0', '24'])
  await fire('undo')
  assert.deepEqual(ids(), ['0', '2', '24', '1'])
  await fire('check-2')
  await fire('check-24')
  await fire('remove-picked')
  assert.deepEqual(ids(), ['0', '1'])
  globalThis.__lunabox_ui_unmount('chart')
  await mount()
  await fire('quick')
  await sleep(260)
  await fire('pool-search', 'change', '星空')
  assert.ok(node('pool-row-2') && !node('pool-row-3'))
  await fire('collections', 'select', 'folder-abc')
  assert.ok(node('pool-row-4') && !node('pool-row-5') && !node('pool-row-0'))
  await fire('collections', 'select', 'singles')
  assert.ok(node('pool-row-4') && node('pool-row-5'))
  await fire('select-pool')
  await fire('merge-picked')
  await fire('save-series', 'press', { edit1series: '星河' })
  assert.deepEqual(ids(), ['0', '1'])
  assert.ok(node('pool-row-4') && !node('pool-row-5'))
  await fire('pool4-13')
  await fire('target-0')
  assert.deepEqual(ids(), ['4', '0', '1'])
  assert.deepEqual(board().points.find((p) => p.id === '4').series, { name: '星河', ids: ['4', '5'] })
  await fire('undo')
  assert.ok(node('pool-row-4') && !node('pool-row-5'))
  await fire('back-chart')
  await sleep(200)
  await fire('drawer')
  await sleep(230)
  await fire('filter', 'select', 'new')
  await fire('search', 'change', 'alias5')
  assert.ok(node('lib4') && !node('lib5'))
  await fire('lib4-12', 'pan', { dx: 80, dy: -260 })
  await sleep(70)
  await fire('signal-release', 'reachBottom')
  assert.deepEqual(board().points.find((p) => p.id === '4').series, { name: '星河', ids: ['4', '5'] })
  assert.ok(!node('lib4') && !node('lib5'))
  globalThis.__lunabox_ui_unmount('chart')
  globalThis.__lunabox_ui_unmount('overlay')
  assert.deepEqual(errors, [])
})
test('切换引线只改变走线，重载后保留直角，恢复默认后使用斜角', async () => {
  store = {
    'board.v1': {
      zx: 50,
      zy: 50,
      left: '左',
      right: '右',
      top: '上',
      bottom: '下',
      points: games.slice(0, 6).map((g) => ({ id: g.id, x: 50, y: 50 })),
    },
    appearance: { style: 'smart', level: 'medium', scale: 100, library: 120 },
  }
  const traces = () => tree.filter((n) => [45, 135].includes(n.p?.gradient?.angle))
  const positions = () => tree.filter((n) => /^(point|dot-)\d+$/.test(n.k)).map((n) => [n.k, n.p.left, n.p.top])
  await mount()
  await fire('settings')
  assert.equal(node('lead-style').p.value, 'diagonal')
  const before = positions()
  assert.equal(before.length, 12)
  assert.ok(traces().length > 0)
  for (const { p } of traces()) {
    assert.equal(p.width, p.height)
    assert.equal(p.pointerEvents, 'none')
  }
  await fire('lead-style', 'change', 'square')
  assert.deepEqual(positions(), before)
  assert.equal(traces().length, 0)
  globalThis.__lunabox_ui_unmount('chart')
  await mount()
  await fire('settings')
  assert.equal(node('lead-style').p.value, 'square')
  await fire('lead-style', 'change', 'diagonal')
  assert.ok(traces().length > 0)
  assert.deepEqual(positions(), before)
  await fire('lead-style', 'change', 'square')
  await fire('restore-look')
  assert.equal(node('lead-style').p.value, 'diagonal')
  assert.equal(board(), undefined)
  globalThis.__lunabox_ui_unmount('chart')
  assert.deepEqual(errors, [])
})
test('智能样式和标题卡片可切换，拖引线旁的合集只改变指定轴，重载后保留选择', async () => {
  const original = { id: '0', x: 100 / 3, y: 200 / 3, series: { name: '示例合集', ids: ['0', '1'] } }
  store = {
    'board.v1': {
      zx: 50,
      zy: 50,
      left: '左',
      right: '右',
      top: '上',
      bottom: '下',
      points: [original, { id: '2', x: 34, y: 66 }],
    },
  }
  globalThis.__lunabox_ui_mount('overlay', slots['app.decoration'].render, '{}')
  await mount()
  await fire('settings')
  await fire('card-style', 'change', 'smart')
  assert.equal(node('smart-level').p.value, 'low')
  await fire('smart-level', 'change', 'medium')
  assert.ok(node('dot-0'))
  await fire('title-style', 'change', 'card')
  assert.equal(node('point0').p.background, 'cardBg')
  await fire('smart-level', 'change', 'high')
  assert.ok(flatten(node('point0')).some((n) => n.p?.src))
  await fire('card-style', 'change', 'title')
  await fire('title-style', 'change', 'text')
  assert.equal(node('point0').p.background, undefined)
  await fire('card-style', 'change', 'smart')
  await fire('关闭')
  assert.equal(board(), undefined)
  for (const mode of ['x', 'y']) {
    await fire('move-' + mode)
    await fire('pin0-0', 'pan', { dx: 115, dy: 72 })
    await sleep(65)
    await fire('signal-release', 'reachBottom')
    const edited = board().points.find((p) => p.id === '0')
    const other = mode === 'x' ? 'y' : 'x'
    assert.equal(edited[other], original[other])
    assert.notEqual(edited[mode], original[mode])
    assert.deepEqual(edited.series, original.series)
    await fire('undo')
    assert.deepEqual(board().points[0], original)
  }
  globalThis.__lunabox_ui_unmount('chart')
  await mount()
  assert.equal(node('move-y').p.variant, 'secondary')
  assert.ok(node('dot-0'))
  await fire('move-free')
  globalThis.__lunabox_ui_unmount('chart')
  globalThis.__lunabox_ui_unmount('overlay')
  assert.deepEqual(errors, [])
})
test('2.3 容器占满可用宽度，侧栏切换、最小化和最大化时跟随真实布局', { skip: !nativeLayout }, async () => {
  store = {}
  await mount()
  assert.equal(node('bounds').p.width, 'full')
  assert.equal(node('workspace').p.width, 2304)
  assert.equal(node('chart').p.width, 2304)
  assert.equal(node('chart').p.height, 1343)
  assert.ok(node('move-free'))
  assert.ok(!node('viewport'))
  const layout = (width, height) => fire('bounds', 'layout', { x: 256, y: 66, width, height })
  await layout(684, 516)
  assert.equal(node('workspace').p.width, 684)
  await layout(0, 0)
  assert.equal(node('workspace').p.width, 684)
  await layout(2304, 1373)
  await layout(2527.8, 1373)
  await sleep(200)
  assert.equal(node('chart').p.width, 2528)
  assert.equal(node('chart').p.height, 1343)
  await fire('settings')
  await fire('fit-window')
  await fire('bounds-1', 'layout', { width: 4096, height: 2200 })
  assert.equal(node('workspace').p.width, 4096)
  assert.ok(!node('viewport'))
  assert.equal(board(), undefined)
  globalThis.__lunabox_ui_unmount('chart')
})

test('迟到的原生尺寸覆盖旧探测结果，后续计时器不会把宽度改回 448', async () => {
  store = {}
  globalThis.__lunabox_ui_mount('chart', slots['sidebar.page'].render, '{}')
  await sleep(150)
  await fire('coarsew0', 'reachBottom')
  await fire('viewport', 'reachBottom')
  await fire('bounds', 'layout', { width: 2304, height: 1373 })
  await sleep(230)
  assert.equal(node('workspace').p.width, 2304)
  assert.ok(!node('viewport'))
  globalThis.__lunabox_ui_unmount('chart')
})

test('2.2 小窗测量期间最大化时丢弃过期尺寸，单独调整宽度也会重排', { skip: nativeLayout }, async () => {
  store = {}
  await mount()
  const resize = async (signal) => {
    await fire(signal, 'reachBottom')
    await sleep(105)
    assert.ok(!node('coarsew0')?.on?.reachBottom)
    await sleep(55)
    assert.ok(node('coarse-ready'))
  }
  const report = async (phase, w, h) => {
    await fire(phase + '-ready', 'reachBottom')
    await fire(phase + 'w' + w, 'reachBottom')
    await fire(phase + 'h' + h, 'reachBottom')
    await sleep(125)
  }
  await resize('viewport')
  await report('coarse', 2, 3)
  await report('fine', 11, 1)
  assert.equal(node('workspace').p.width, 684)
  assert.equal(node('workspace').p.height, 516)
  await resize('viewport')
  await fire('coarsew2', 'reachBottom')
  await fire('coarseh3', 'reachBottom')
  await resize('viewport')
  await report('coarse', 19, 16)
  await report('fine', 6, 7)
  assert.equal(node('workspace').p.width, 2296)
  assert.equal(node('workspace').p.height, 1372)
  assert.ok(node('move-free'))
  await resize('viewport-width')
  await report('coarse', 19, 16)
  await report('fine', 13, 7)
  assert.equal(node('workspace').p.width, 2324)
  assert.equal(node('workspace').p.height, 1372)
  assert.equal(board(), undefined)
  globalThis.__lunabox_ui_unmount('chart')
  assert.deepEqual(errors, [])
})

test('可指定官方译名、库内别名或自定义名，切换和重载不修改排名或库名', async () => {
  const original = games[0]
  games[0] = { ...original, name: '库中改过的标题', aliases: ['君の物語', '译名候选', 'A Tale'] }
  store = {
    'board.v1': {
      zx: 50,
      zy: 50,
      left: '左',
      right: '右',
      top: '上',
      bottom: '下',
      points: [{ id: '0', x: 32, y: 75 }],
    },
  }
  const label = () => node('pin0-0').p.label
  await mount()
  assert.equal(label(), games[0].name)
  await fire('settings')
  await fire('name-mode', 'change', 'ja')
  assert.equal(label(), '君の物語')
  await fire('name-mode', 'change', 'en')
  assert.equal(label(), 'A Tale')
  await fire('name-mode', 'change', 'official')
  assert.equal(label(), games[0].name)
  await fire('关闭')
  await fire('pin0-0')
  await fire('edit-names')
  await fire('alias-official', 'select', '2')
  const input = tree.find((n) => n.k?.endsWith('-custom-0'))
  await fire(input.k, 'change', '我的简称')
  await fire('save-names')
  assert.equal(label(), '译名候选')
  await fire('pin0-0')
  await fire('edit-names')
  await fire('prefer-name', 'change', 'custom')
  await fire('save-names')
  globalThis.__lunabox_ui_unmount('chart')
  await mount()
  assert.equal(label(), '我的简称')
  await fire('drawer')
  await sleep(225)
  for (const term of ['译名候选', '我的简称', '库中改过的标题', '君の物語']) {
    await fire('search', 'change', term)
    assert.ok(node('lib0'))
  }
  assert.equal(board(), undefined)
  assert.equal(games[0].name, '库中改过的标题')
  games[0] = original
  globalThis.__lunabox_ui_unmount('chart')
  assert.deepEqual(errors, [])
})
test('大榜单与宽屏抽屉同时打开时在宿主的 2000 节点预算内', async () => {
  store = {
    'board.v1': {
      zx: 50,
      zy: 50,
      left: '剧情',
      right: '萌',
      top: '榜首',
      bottom: '榜尾',
      points: games.slice(0, 180).map((g, i) => ({ id: g.id, x: i % 100, y: Math.floor(i / 4) })),
    },
    appearance: { style: 'smart', level: 'high', scale: 100, library: 120, titleStyle: 'card' },
  }
  await mount()
  await fire('quick')
  await sleep(260)
  await fire('select-pool')
  await fire('insert-end')
  assert.equal(board(), undefined)
  assert.deepEqual(errors.splice(0), [locale.full])
  await fire('clear-picked')
  await fire('ranking')
  await resizeLargeChart()
  globalThis.__lunabox_ui_unmount('chart')
  await mount()
  await fire('drawer')
  await sleep(230)
  await fire('ranking')
  await resizeLargeChart()
  assert.ok(peak <= 2000, 'peak=' + peak)
  assert.deepEqual(errors, [])
  globalThis.__lunabox_ui_unmount('chart')
  console.log('最大节点数', peak)
})

async function resizeLargeChart() {
  if (nativeLayout) return fire('bounds', 'layout', { width: 3708, height: 2108 })
  await fire('viewport', 'reachBottom')
  await sleep(110)
  await measure()
}
