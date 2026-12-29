import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { candidate, upload, verifyRelease } from '../scripts/umbra.mjs'

const repo = 'liubili/LunaBoxLadder'
const sha = 'a'.repeat(40)
const version = JSON.parse(readFileSync('plugin/plugin.json')).version
const zip = readFileSync('LunaBox-Ladder.zip')
const digest = createHash('sha256').update(zip).digest('hex')
const asset = { id: 42, name: 'LunaBox-Ladder.zip', state: 'uploaded', digest: 'sha256:' + digest }
const run = {
  event: 'release', conclusion: 'success', path: '.github/workflows/release.yml',
  head_sha: sha, head_repository: { full_name: repo },
}
const release = {
  id: 123, tag_name: 'v' + version, draft: false, prerelease: false,
  published_at: '2026-01-01T00:00:00Z', assets: [asset],
}
const event = { action: 'completed', workflow_run: run }
const record = { action: 'published', repository: repo, release }
const info = candidate(event, record)
const env = { UMBRA_API_URL: 'https://api.umbrae.cc', UMBRA_PUBLISH_TOKEN: 'umbra_mpt_test' }
const changelog = '中文说明\n$(echo "literal")'

test('只有本仓库正式 Release 的成功任务可进入验证', () => {
  assert.deepEqual(info, { sha, version, release })
  for (const event of ['push', 'create', 'pull_request', 'workflow_dispatch', 'schedule']) {
    assert.equal(candidate({ action: 'completed', workflow_run: { ...run, event } }, record), null)
  }
  for (const change of [
    { conclusion: 'skipped' }, { conclusion: 'failure' }, { head_repository: { full_name: 'fork/test' } },
    { path: '.github/workflows/ci.yml' }, { head_sha: '' },
  ]) {
    assert.equal(candidate({ ...event, workflow_run: { ...run, ...change } }, record), null)
  }
  for (const action of ['created', 'edited', 'unpublished', 'prereleased', 'deleted']) {
    assert.equal(candidate(event, { ...record, action }), null)
  }
  for (const change of [
    { draft: true }, { prerelease: true }, { prerelease: undefined }, { published_at: null },
    ...['v1.2.3-rc.1', 'v1.2.3-beta', 'v1.2.3+test', 'nightly', 'v01.2.3', 'v1.2'].map(tag_name => ({ tag_name })),
  ]) {
    assert.equal(candidate(event, { ...record, release: { ...release, ...change } }), null)
  }
})

function verify(t, { current = {}, commit = sha, status = 'ahead', bytes = zip, input = info } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ladder-release-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const responses = {
    'releases/123': { ...release, body: changelog, ...current },
    ['commits/' + release.tag_name]: { sha: commit },
    ['compare/' + sha + '...main']: { status },
    'releases/assets/42': bytes,
  }
  return verifyRelease(input, join(dir, asset.name), (path) => {
    assert.ok(Object.hasOwn(responses, path))
    return responses[path]
  })
}

test('拦截撤回、替换附件、错误标签、未合入 main 和包内版本不符', (t) => {
  for (const current of [
    { draft: true }, { prerelease: true }, { published_at: null }, { tag_name: 'v0.0.0' },
    { assets: [] }, { assets: [{ ...asset, id: 43 }] }, { assets: [{ ...asset, name: 'source.zip' }] },
  ]) assert.throws(() => verify(t, { current }), /Release|安装包/)
  assert.throws(() => verify(t, { commit: 'b'.repeat(40) }), /标签/)
  assert.throws(() => verify(t, { status: 'diverged' }), /main/)
  assert.throws(() => verify(t, { bytes: Buffer.from('changed') }), /SHA-256/)
  assert.throws(() => verify(t, { input: { ...info, version: '9.0.0-test' } }), /插件 ID/)
})

test('仅向模拟接口传入原包和更新说明，核对市场的版本、编号、摘要和状态', async (t) => {
  const meta = verify(t)
  assert.deepEqual(meta, { version, digest, changelog })
  const mock = (change) => async (url, options) => {
    assert.equal(url, 'https://api.umbrae.cc/api/v1/market/author/plugins/17/versions')
    assert.equal(options.method, 'POST')
    assert.equal(options.redirect, 'error')
    assert.equal(options.body.get('changelog'), changelog)
    assert.deepEqual(Buffer.from(await options.body.get('package').arrayBuffer()), zip)
    return Response.json({ code: 0, data: { plugin_id: 17, version, sha256: digest, status: 'published', ...change } })
  }
  for (const status of ['published', 'pending']) assert.equal(await upload(meta, zip, env, mock({ status })), status)
  for (const change of [{ plugin_id: 18 }, { version: 'test' }, { sha256: 'wrong' }, { status: 'unknown' }]) {
    await assert.rejects(upload(meta, zip, env, mock(change)), /未确认/)
  }
  await assert.rejects(upload(meta, zip, {}, assert.fail), /UMBRA/)
  await assert.rejects(upload(meta, zip, { ...env, UMBRA_API_URL: 'https://example.org' }, assert.fail), /UMBRA/)
  await assert.rejects(upload(meta, Buffer.alloc(0), env, assert.fail), /安装包/)
})
