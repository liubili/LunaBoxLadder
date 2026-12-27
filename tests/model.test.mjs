import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  group,
  ordered,
  insertAt,
  split,
  readBook,
  addSheet,
  removeSheet,
  putBoard,
  members,
  defaults,
  geometry,
  library,
  percent,
  place,
  readBoard,
  value,
} from '../plugin/src/model.ts'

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
