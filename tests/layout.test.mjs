import { test } from 'node:test'
import assert from 'node:assert/strict'
import { layoutMarkers, axisLayout, leadPath, wrapTitle } from '../plugin/src/layout.ts'
import { constrain, defaults, geometry, normal } from '../plugin/src/model.ts'

const area = { w: 1664, h: 1010 }
const geo = geometry(area, false)
const games = new Map(Array.from({ length: 180 }, (_, i) => [String(i), { name: '游戏名称 ' + i }]))
const conflict = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const smart = { ...normal, style: 'smart' }

test('完整卡片、分栏、小卡片与纯标题会按长名称扩展或换行', () => {
  const name = '在月之彼岸邂逅与春天的约定特别版'
  const lib = new Map([['0', { name }]])
  const b = { ...defaults, points: [{ id: '0', x: 70, y: 70 }] }
  for (const style of ['full', 'smart', 'small', 'title']) {
    const [row] = layoutMarkers(b, geo, lib, { ...normal, style, level: 'high' })
    assert.equal(wrapTitle(name, row.textWidth, row.font, row.lines).replaceAll('\n', ''), name)
    if (style === 'full' || style === 'smart') assert.ok(row.lines > 1)
    else assert.ok(row.w > 112)
  }
  const preview = wrapTitle(name.repeat(20), 128, 13, 2)
  assert.ok(preview.endsWith('…'))
  assert.equal(preview.split('\n').length, 2)
})

test('引线在各方向准确连接两端，斜角只转 45°，直角只走水平和垂直线', () => {
  const from = { x: 35, y: 24 }
  for (const dense of [true, false]) {
    for (const style of [undefined, 'diagonal', 'square']) {
      for (const dx of [-73, -5, -1, 0, 1, 5, 73]) {
        for (const dy of [-32, -5, -1, 0, 1, 5, 32]) {
          const to = { x: from.x + dx, y: from.y + dy }
          const points = leadPath(from, to, style, dense)
          assert.deepEqual(points[0], from)
          assert.deepEqual(points.at(-1), to)
          assert.ok(points.length <= (dense ? 3 : 4))
          let diagonal = 0
          for (let i = 1; i < points.length; i++) {
            const x = points[i].x - points[i - 1].x
            const y = points[i].y - points[i - 1].y
            assert.ok((x || y) && x * dx >= 0 && y * dy >= 0)
            if (x && y) {
              assert.equal(Math.abs(x), Math.abs(y))
              diagonal++
            }
          }
          assert.equal(diagonal, dx && dy && style !== 'square' ? 1 : 0)
        }
      }
    }
  }
})

test('低档根据局部空间分别显示大卡片、缩小的卡片和标题', () => {
  const points = [100, 400, 488, 800, 804].map((x, i) => ({ id: String(i), x: (x * 100) / geo.pw, y: 70 }))
  const rows = layoutMarkers({ ...defaults, points }, geo, games, smart)
  assert.equal(rows[0].kind, 'full')
  assert.equal(rows[0].w, 100)
  for (const item of rows.slice(1, 3)) {
    assert.ok(item.kind !== 'title' && item.w < 100)
  }
  assert.ok(rows.slice(3).every((r) => r.kind === 'title'))
})

test('中轴上的 27 项避开固定轴名，平移后排布不跳动', () => {
  const points = Array.from({ length: 27 }, (_, i) => ({ id: String(i), x: 50, y: ((26 - i) * 100) / 26 }))
  const board = { ...defaults, points }
  const copy = structuredClone(board)
  const { labels } = axisLayout(board, geo.canvas)
  for (const label of [labels.top, labels.bottom]) assert.equal(label.x + label.w / 2, geo.w / 2)
  for (const level of ['low', 'medium', 'high']) {
    const look = { ...smart, level, titleStyle: 'card' }
    const rows = layoutMarkers(board, geo, games, look)
    assert.equal(rows.length, 27)
    for (const [i, r] of rows.entries()) {
      assert.deepEqual(r.anchor, geo.canvas.coord(points[i]))
      assert.ok(!Object.values(labels).some((l) => conflict(l, r)))
      assert.ok(!rows.slice(0, i).some((other) => conflict(other, r)))
      if (level !== 'low') assert.ok(r.link)
    }
    if (level === 'high') {
      assert.ok(rows.every((r) => r.kind === 'strip'))
      assert.equal(new Set(rows.map((r) => r.x)).size, 2)
    }
    const zoom = (x, y) => layoutMarkers(board, geometry(area, false, look, { zoom: 2, x, y }), games, look)
    assert.deepEqual(zoom(0, 0), zoom(1, 1))
  }
  assert.deepEqual(board, copy)
})

test('引线把重合的点分开放置，系列只占一个名次', () => {
  const points = Array.from({ length: 12 }, (_, i) => ({ id: String(i), x: 50, y: 50 }))
  points[0].series = { name: '测试合集', ids: ['0', '23'] }
  for (const level of ['medium', 'high']) {
    const rows = layoutMarkers({ ...defaults, points }, geo, games, { ...smart, level })
    assert.equal(rows.length, points.length)
    for (const [i, row] of rows.entries()) {
      assert.ok(!rows.slice(0, i).some((other) => conflict(row, other)))
      assert.ok(row.x >= 0 && row.x + row.w <= geo.w && row.y >= 0 && row.y + row.h <= geo.h)
    }
  }
})

test('轴约束保留另一轴的小数，新游戏使用图中央', () => {
  const target = { x: 45, y: 62 }
  const p = { x: 100 / 3, y: 200 / 3 }
  assert.deepEqual(constrain(target, 'x', p), { x: 45, y: p.y })
  assert.deepEqual(constrain(target, 'y', p), { x: p.x, y: 62 })
  assert.deepEqual(constrain(target, 'x'), { x: 45, y: 50 })
  assert.deepEqual(constrain(target, 'y'), { x: 50, y: 62 })
  assert.deepEqual(constrain(target, 'free', p), target)
})
