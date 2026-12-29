import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const repository = 'liubili/LunaBoxLadder'
const pluginId = 17
const assetName = 'LunaBox-Ladder.zip'
const sha256 = (zip) => createHash('sha256').update(zip).digest('hex')
const json = (file) => JSON.parse(readFileSync(file, 'utf8'))

// 事件来自标签，必须在 main 上重新判断。缺失的布尔字段也不能视为正式版。
export function candidate(event, record) {
  const run = event.workflow_run
  const release = record.release
  if (
    event.action !== 'completed' || run?.event !== 'release' || run.conclusion !== 'success' ||
    run.path !== '.github/workflows/release.yml' || run.head_repository?.full_name !== repository ||
    !/^[0-9a-f]{40}$/.test(run.head_sha) || record.repository !== repository ||
    record.action !== 'published' || !Number.isSafeInteger(release?.id) || release.id < 1 ||
    release.draft !== false || release.prerelease !== false || !release.published_at ||
    typeof release.tag_name !== 'string' || release.tag_name.length > 65 ||
    !/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(release.tag_name)
  ) return null
  return { sha: run.head_sha, version: release.tag_name.slice(1), release }
}

function github(path, binary = false) {
  const data = execFileSync('gh', [
    'api', 'repos/' + repository + '/' + path, '-H',
    'Accept: ' + (binary ? 'application/octet-stream' : 'application/vnd.github+json'),
  ], { maxBuffer: 32 * 1024 * 1024 })
  return binary ? data : JSON.parse(data)
}

export function verifyRelease({ sha, version, release }, file, api = github) {
  const current = api('releases/' + release.id)
  if (
    current.id !== release.id || current.tag_name !== release.tag_name ||
    current.draft !== false || current.prerelease !== false || current.published_at !== release.published_at
  ) throw new Error('Release 已撤回、已变更或属于预发布')

  const assets = current.assets.filter((a) => a.name === assetName)
  const asset = assets[0]
  if (
    assets.length !== 1 || asset.state !== 'uploaded' || !Number.isSafeInteger(asset.id) ||
    release.assets?.length !== 1 || release.assets[0].id !== asset.id || release.assets[0].digest !== asset.digest
  ) throw new Error('正式发布时需附带原始安装包 ' + assetName)

  if (
    api('commits/' + release.tag_name).sha !== sha ||
    !['identical', 'ahead'].includes(api('compare/' + sha + '...main').status)
  ) throw new Error('标签已移动或提交尚未合入 main')

  const zip = api('releases/assets/' + asset.id, true)
  const digest = sha256(zip)
  if (asset.digest !== 'sha256:' + digest) throw new Error('GitHub 安装包 SHA-256 不一致')
  writeFileSync(file, zip)
  const manifest = JSON.parse(process.platform === 'win32'
    ? execFileSync('tar', ['-xOf', file, 'plugin.json'])
    : execFileSync('unzip', ['-p', file, 'plugin.json']))
  if (manifest.id !== 'game-ladder' || manifest.version !== version) {
    throw new Error('安装包的插件 ID 或版本与正式标签不符')
  }
  return { version, digest, changelog: (current.body ?? '').trim() }
}

export async function upload({ version, digest, changelog }, zip, env, request = fetch) {
  if (env.UMBRA_API_URL !== 'https://api.umbrae.cc' || !env.UMBRA_PUBLISH_TOKEN?.startsWith('umbra_mpt_')) {
    throw new Error('请检查 umbra 环境的 UMBRA_API_URL 和 UMBRA_PUBLISH_TOKEN')
  }
  if (sha256(zip) !== digest) throw new Error('已验证的安装包发生变化')
  const form = new FormData()
  form.set('package', new Blob([zip], { type: 'application/zip' }), assetName)
  form.set('changelog', changelog)
  const response = await request(env.UMBRA_API_URL + '/api/v1/market/author/plugins/' + pluginId + '/versions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.UMBRA_PUBLISH_TOKEN },
    body: form,
    redirect: 'error',
    signal: AbortSignal.timeout(120_000),
  })
  const result = await response.json().catch(() => null)
  const data = result?.data
  if (
    !response.ok || result?.code !== 0 || data?.plugin_id !== pluginId ||
    data.version !== version || data.sha256 !== digest || !['published', 'pending'].includes(data.status)
  ) throw new Error('Umbra 未确认上传结果，HTTP ' + response.status + '。请先核对市场版本记录。')
  return data.status
}

if (import.meta.main) {
  const env = process.env
  if (env.GITHUB_EVENT_NAME !== 'workflow_run' || env.GITHUB_REPOSITORY !== repository ||
      env.GITHUB_REF !== 'refs/heads/main') throw new Error('仅允许在游戏天梯 main 的发布工作流中运行')
  const info = candidate(json(env.GITHUB_EVENT_PATH), json(join(env.RUNNER_TEMP, 'candidate/release.json')))
  const file = join(env.RUNNER_TEMP, assetName)
  const verified = join(env.RUNNER_TEMP, 'verified.json')
  if (!info) {
    appendFileSync(env.GITHUB_STEP_SUMMARY, '跳过同步。仅接收正式发布的 v主版本.次版本.修订号。\n')
  } else if (process.argv[2] === 'verify') {
    writeFileSync(verified, JSON.stringify(verifyRelease(info, file)))
    appendFileSync(env.GITHUB_OUTPUT, 'ready=true\n')
  } else if (process.argv[2] === 'upload') {
    const meta = json(verified)
    if (meta.version !== info.version) throw new Error('验证记录与事件不一致')
    const status = await upload(meta, readFileSync(file), env)
    const message = status === 'published' ? '已发布' : '等待市场审核'
    appendFileSync(env.GITHUB_STEP_SUMMARY, '游戏天梯 v' + meta.version + ' · ' + message + '\n')
  } else throw new Error('请选择 verify 或 upload')
}
