import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const json = (path) => JSON.parse(readFileSync(path, 'utf8'))

test('插件和项目版本一致，保留既有插件 ID 和许可证', () => {
  const manifest = json('plugin/plugin.json')
  const project = json('package.json')
  assert.equal(manifest.id, 'game-ladder')
  assert.equal(project.version, manifest.version)
  assert.equal(project.license, 'AGPL-3.0-only')
  assert.ok(readFileSync('plugin/NOTICE', 'utf8').includes('SPDX-License-Identifier: ' + project.license))
})

test('中英文文案拥有相同的键和占位符', () => {
  const zh = json('plugin/locales/zh-CN.json')
  const en = json('plugin/locales/en-US.json')
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort())
  const fields = (value) => (value.match(/\{\w+\}/g) ?? []).sort()
  for (const key of Object.keys(zh)) {
    assert.ok(zh[key].trim() && en[key].trim(), key)
    assert.deepEqual(fields(zh[key]), fields(en[key]), key)
  }
})
