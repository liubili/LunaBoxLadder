import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  group,
  ordered,
  distribute,
  insertAt,
  insertMany,
  poolRows,
  unrank,
  split,
  readBook,
  addSheet,
  removeSheet,
  putBoard,
  members,
  defaults,
  overview,
  geometry,
  library,
  percent,
  place,
  readBoard,
  value,
} from '../plugin/src/model.ts'

test('均分位置按当前名次覆盖整轴，同分、系列、零点和另一轴保持原有含义', () => {
  const board = {
    ...defaults,
    zx: 0,
    zy: 100,
    points: [
      { id: 'a', x: 80, y: 10 },
      { id: 'b', x: 20, y: 10, series: { name: '系列', ids: ['b', 'e'] } },
      { id: 'c', x: 20, y: 80 },
      { id: 'd', x: 20, y: 80 },
    ],
    unranked: [{ name: '候选', ids: ['f', 'g'] }],
  }
  const original = structuredClone(board)
  for (const axis of ['x', 'y']) {
    const other = axis === 'x' ? 'y' : 'x'
    const next = distribute(board, axis)
    const rows = ordered(next, axis)
    assert.deepEqual(
      rows.map((p) => p.id),
      ['c', 'd', 'b', 'a'],
    )
    const coords = [0, 100 / 3, 200 / 3, 100]
    assert.deepEqual(
      rows.map((p) => p[axis]),
      axis === 'x' ? coords : coords.reverse(),
    )
    assert.deepEqual(
      next.points.map((p) => [p.id, p[other]]),
      board.points.map((p) => [p.id, p[other]]),
    )
    assert.deepEqual(next.points[1].series, board.points[1].series)
    assert.deepEqual(next.unranked, board.unranked)
    assert.equal(distribute(next, axis), next)
    assert.equal(distribute(defaults, axis), defaults)
    const single = { ...board, points: board.points.slice(0, 1) }
    assert.equal(distribute(single, axis), single)
  }
  assert.deepEqual(board, original)
})

test('单轴排序覆盖首尾、同分、原位、插入及两个方向的所有行间落点', () => {
  for (const axis of ['x', 'y']) {
    const other = axis === 'x' ? 'y' : 'x'
    assert.deepEqual(insertAt(defaults, axis, 'first', 0).points, [{ id: 'first', x: 50, y: 50 }])
    for (const coords of [
      [0, 10, 30, 60, 100],
      [0, 0, 0, 0, 0],
      [50, 50, 50, 50, 50],
      [100, 100, 100, 100, 100],
    ]) {
      const points = coords.map((n, i) => ({ id: String(i), [axis]: n, [other]: i * 17 }))
      const original = { ...defaults, points }
      const backup = structuredClone(original)
      const ids = ordered(original, axis).map((p) => p.id)
      for (const id of [...ids, 'new'])
        for (let slot = 0; slot <= ids.length; slot++) {
          const result = insertAt(original, axis, id, slot)
          const expected = [
            ...ids.slice(0, slot).filter((k) => k !== id),
            id,
            ...ids.slice(slot).filter((k) => k !== id),
          ]
          assert.deepEqual(
            ordered(result, axis).map((p) => p.id),
            expected,
          )
          if (expected.join() === ids.join()) assert.equal(result, original)
          for (const p of result.points) {
            assert.ok(p[axis] >= 0 && p[axis] <= 100)
            assert.equal(p[other], points.find((a) => a.id === p.id)?.[other] ?? 50)
          }
        }
      assert.deepEqual(original, backup)
    }
  }
})
test('榜首已经顶到边界时，向前插入只将原榜首略微下移', () => {
  const board = {
    ...defaults,
    points: [
      { id: 'a', x: 2, y: 100 },
      { id: 'b', x: 28, y: 20 },
    ],
  }
  const rows = ordered(insertAt(board, 'y', 'first', 0), 'y')
  assert.ok(rows[1].y >= 99 && rows[0].y > rows[1].y)
  assert.equal(rows[2], board.points[1])
})
test('系列成员一起移动，保留另一轴坐标与相邻游戏位置', () => {
  const a = { id: 'a', x: 0, y: 95 },
    b = { id: 'b', x: 45, y: 25 }
  const series = { name: '系列', ids: ['c', 'd'] }
  const result = insertAt({ ...defaults, points: [a, b, { id: 'c', x: 43, y: 10, series }] }, 'y', 'd', 1)
  assert.deepEqual(ordered(result, 'y'), [a, { id: 'c', x: 43, y: 60, series }, b])
})
test('批量移动按原榜顺序插入，首尾同分、非连续选择与新游戏均保留另一轴', () => {
  for (const axis of ['x', 'y']) {
    const other = axis === 'x' ? 'y' : 'x'
    for (const coords of [
      [0, 15, 32, 60, 100],
      [0, 0, 0, 0, 0],
      [100, 100, 100, 100, 100],
      [30, 30, 30, 30, 30],
    ]) {
      const b = { ...defaults, points: coords.map((v, i) => ({ id: String(i), [axis]: v, [other]: 7 * i })) }
      const old = structuredClone(b)
      const rows = ordered(b, axis)
      for (let mask = 1; mask < 32; mask++)
        for (let i = 0; i <= 5; i++) {
          const batch = rows.filter((_, k) => mask & (1 << k))
          const others = (p) => !batch.includes(p)
          const result = insertMany(b, axis, batch.slice().reverse(), i)
          const expected = [...rows.slice(0, i).filter(others), ...batch, ...rows.slice(i).filter(others)]
          assert.deepEqual(
            ordered(result, axis).map((p) => p.id),
            expected.map((p) => p.id),
          )
          assert.deepEqual(
            result.points.map((p) => p[other]),
            b.points.map((p) => p[other]),
          )
          if (expected.every((p, k) => p === rows[k])) assert.equal(result, b)
        }
      const additions = Array.from({ length: 175 }, (_, k) => ({ id: 'n' + k, x: 50, y: 50 }))
      const result = insertMany(b, axis, additions, 2)
      assert.deepEqual(
        ordered(result, axis)
          .slice(2, 177)
          .map((p) => p.id),
        additions.map((p) => p.id),
      )
      assert.ok(result.points.every((p) => p[axis] >= 0 && p[axis] <= 100))
      assert.deepEqual(b, old)
    }
  }
})
test('合集离榜后保存，成员不重复，可独立复用别的榜单和收藏夹', () => {
  const games = new Map(['a', 'b', 'c', 'd'].map((id) => [id, { id, name: id }]))
  const series = { name: '合辑', ids: ['a', 'b'] }
  const first = group(defaults, series.name, series.ids)
  const saved = unrank(first, new Set(['a']))
  const book = readBook(undefined, JSON.parse(JSON.stringify(saved)), '原榜')
  const rows = poolRows(book, games, false)
  assert.deepEqual(
    rows.map((p) => p.id),
    ['a', 'c', 'd'],
  )
  assert.deepEqual(rows[0].series, series)
  assert.equal(poolRows(book, games, true).length, 4)
  const next = insertMany(saved, 'x', rows.slice(0, 2), 0)
  assert.equal(next.unranked.length, 0)
  assert.deepEqual(next.points[0].series, series)
  assert.deepEqual(
    poolRows(putBoard(book, next), games, false).map((p) => p.id),
    ['d'],
  )
  const two = addSheet(putBoard(book, first), '复用')
  assert.deepEqual(poolRows(two, games, false)[0].series, series)
  const partial = putBoard(two, place(defaults, 'a', { x: 1, y: 2 }))
  assert.deepEqual(
    poolRows(partial, games, false).map((p) => p.id),
    ['b', 'c', 'd'],
  )
  assert.deepEqual(poolRows(partial, games, false, { name: '收藏', ids: ['a', 'b', 'c'] })[0].series, {
    name: '收藏',
    ids: ['b', 'c'],
  })
  assert.throws(() => readBoard({ ...first, unranked: [series] }))
})
test('不同零点的 9 种组合都能往返换算', () => {
  for (const zx of [0, 50, 100])
    for (const zy of [0, 50, 100]) {
      for (let v = 0; v <= 100; v++) {
        assert.equal(percent(value(v, zx), zx), v)
        assert.equal(percent(value(v, zy), zy), v)
      }
    }
  assert.deepEqual(
    [0, 50, 100].map((n) => value(n, 50)),
    [-100, 0, 100],
  )
  assert.equal(value(0, 0), 0)
  assert.equal(value(100, 0), 100)
})
test('展开后保持全宽，所有卡片和坐标都在界内', () => {
  for (const w of [576, 640, 1024, 1536, 3072])
    for (const h of [384, 504, 704, 1784]) {
      const area = { w, h }
      const a = geometry(area, false),
        b = geometry(area, true)
      assert.equal(a.pw, b.pw)
      assert.ok(b.ph > 0 && a.ph > b.ph)
      assert.ok(b.origin(0).x >= 0 && b.origin(b.count - 1).x + b.card <= w)
      assert.ok(b.origin(0).y + b.ch <= h)
      assert.equal(b.drop(b.origin(0)), undefined)
      for (const view of [a, b])
        for (const x of [0, 13, 50, 75.5, 100])
          for (const y of [0, 27, 50, 89, 100]) {
            assert.deepEqual(view.drop(view.coord({ x, y })), { x, y })
          }
    }
})
test('缩放保持锚点，平移限制在图内，拖放能还原实际坐标', () => {
  for (const expanded of [true, false]) {
    const area = { w: 1480, h: 870 }
    const initial = geometry(area, expanded)
    for (const point of [
      { x: 0, y: 0 },
      { x: 100, y: 100 },
      { x: 23.5, y: 62 },
    ]) {
      const anchor = initial.coord(point)
      const view = initial.zoomAt(anchor, 1.25)
      const plot = geometry(area, expanded, undefined, view)
      assert.ok(Math.abs(plot.coord(point).x - anchor.x) <= 0.51)
      assert.ok(Math.abs(plot.coord(point).y - anchor.y) <= 0.51)
      assert.deepEqual(plot.drop(anchor), point)
      assert.deepEqual(plot.zoomAt(anchor, 0.8), overview)
      const max = plot.zoomAt(anchor, 20)
      assert.equal(max.zoom, 8)
      const large = geometry(area, expanded, undefined, max)
      assert.deepEqual(large.pan({ dx: 1e5, dy: -1e5 }), { x: 0, y: 7, zoom: 8 })
      assert.equal(large.drop({ x: -5, y: 23 }), undefined)
      const moved = geometry(area, expanded, undefined, large.pan({ dx: -24, dy: 15 }))
      const center = { x: moved.w / 2, y: moved.h / 2 }
      const result = moved.coord(moved.drop(center))
      assert.ok(Math.abs(result.x - center.x) <= moved.pw / 400 + 0.01)
      assert.ok(Math.abs(result.y - center.y) <= moved.ph / 400 + 0.01)
    }
  }
})
test('重复放置只更新原游戏，移除和撤销保持原记录不变', () => {
  const one = place(defaults, 'a', { x: 5, y: 18 })
  const two = place(one, 'a', { x: 90, y: 92 })
  assert.equal(two.points.length, 1)
  assert.equal(one.points[0].x, 5)
  assert.deepEqual(place(two, 'a'), defaults)
  assert.deepEqual(readBoard(JSON.parse(JSON.stringify(two))), two)
  assert.throws(() => readBoard({ bad: true }))
})
test('分批读取 232 款游戏，去除无关的启动路径', async () => {
  const source = Array.from({ length: 232 }, (_, n) => ({ id: String(n), name: 'G' + n, path: 'private' }))
  const calls = []
  const games = await library({
    games: {
      list: async ({ offset, limit }) => {
        calls.push(offset)
        return { games: source.slice(offset, offset + limit), total: source.length }
      },
    },
  })
  assert.deepEqual(calls, [0, 100, 200])
  assert.equal(games.size, 232)
  assert.equal('path' in games.get('110'), false)
})
test('旧存档迁移、复制和删除独立保存，保留原榜与最后一张榜单', () => {
  const legacy = place({ ...defaults, zy: 0, top: '最爱' }, 'a', { x: 17, y: 21 })
  const one = readBook(undefined, legacy, '原榜')
  const two = addSheet(one, '副本', one.sheets[0])
  const saved = putBoard(
    two,
    group({ ...two.sheets[1].board, palette: { left: '#333bee' } }, '系列', ['a', 'b']),
  )
  const next = readBook(JSON.parse(JSON.stringify(saved)), legacy, '原榜')
  assert.deepEqual(next.sheets[0].board, legacy)
  assert.equal(next.sheets[1].board.palette.left, '#333bee')
  assert.deepEqual(next.sheets[1].board.points[0].series.ids, ['a', 'b'])
  assert.deepEqual(removeSheet(next, next.active), one)
  assert.deepEqual(removeSheet(one, one.active), one)
  assert.throws(() => readBook({ active: 'missing', sheets: [] }, legacy, '原榜'))
})
test('组合、移动、编辑与拆分系列均不会重复计入成员', () => {
  const before = place(place(defaults, 'a', { x: 21, y: 45 }), 'b', { x: 40, y: 68 })
  const merged = group(before, '系列', ['a', 'b', 'c'])
  assert.equal(merged.points.length, 1)
  assert.equal(merged.points[0].x, 21)
  const moved = place(merged, 'b', { x: 33, y: 66 })
  assert.equal(moved.points[0].y, 66)
  assert.equal(moved.points[0].id, 'a')
  const edited = group(moved, '改名', ['a', 'c'])
  assert.equal(edited.points[0].id, 'b')
  const ungrouped = split(edited, edited.points[1])
  assert.deepEqual(ungrouped.points.flatMap(members).sort(), ['a', 'b', 'c'])
  assert.equal(place(moved, 'c').points.length, 0)
  assert.throws(() => group(moved, '另一组', ['d', 'c']))
  assert.throws(() => readBoard({ ...moved, points: [...moved.points, ...before.points] }))
})
