import type { LibraryGame } from './model'

export const titleKinds = ['custom', 'official', 'ja', 'en'] as const
export const titleModes = ['library', ...titleKinds] as const
export type TitleMode = (typeof titleModes)[number]
export type GameTitles = Partial<Record<(typeof titleKinds)[number], string>> & { prefer?: TitleMode }
export type TitleBook = Record<string, GameTitles>

export function candidates(game: LibraryGame) {
  return [...new Set([game.name, ...(game.aliases ?? [])].map((s) => s.trim()).filter(Boolean))]
}

// 宿主只返回主名称和别名。假名和拉丁字母可提供候选，官方译名由用户指定。
export function suggested(names: string[], mode: TitleMode) {
  if (mode === 'ja') return names.find((s) => /[ぁ-ゖァ-ヺｦ-ﾝ]/.test(s))
  if (mode === 'en') return names.find((s) => /[a-z]/i.test(s) && !/[ぁ-ヺｦ-ﾝ一-鿿]/.test(s))
}

export function displayLibrary(games: Map<string, LibraryGame>, titles: TitleBook, mode: TitleMode = 'custom') {
  const result = new Map<string, LibraryGame>()
  for (const [id, g] of games) {
    const saved = titles[id] ?? {}
    const choice = saved.prefer ?? mode
    const names = candidates(g)
    const name = choice === 'library' ? g.name : saved[choice] || suggested(names, choice) || g.name
    const aliases = new Set(names)
    for (const kind of titleKinds) if (saved[kind]) aliases.add(saved[kind])
    aliases.delete(name)
    result.set(id, { ...g, name, aliases: [...aliases] })
  }
  return result
}
