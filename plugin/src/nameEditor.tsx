import { Box, Button, Column, DropdownMenu, IconButton, Input, Row, Select, Spacer, Text } from 'lunabox'
import type { Context } from 'lunabox'
import { Dialog } from './dialog'
import type { LibraryGame } from './model'
import {
  candidates,
  suggested,
  titleKinds,
  titleModes,
  type GameTitles,
  type TitleBook,
  type TitleMode,
} from './titles'

export type NameEditor = {
  mode: 'titles'
  id: string
  draft: GameTitles
  // 选择别名时才重建输入框，避免普通输入时光标跳动。
  revisions?: Partial<Record<keyof GameTitles, number>>
}

export function nameEditor(
  ctx: Context,
  game: LibraryGame,
  e: NameEditor,
  key: string,
  titles: TitleBook,
  set: (e?: NameEditor) => void,
  save: (next: TitleBook) => void,
) {
  const t = ctx.i18n.t
  const names = candidates(game)
  const fieldKey = (kind: keyof GameTitles) => key + '-' + kind + '-' + (e.revisions?.[kind] ?? 0)
  return (
    <Dialog k={key} label={t('names.edit')} maxWidth={540} gap={12} onClose={() => set()}>
      <Row align="center">
        <Text text={t('names.edit')} weight="bold" size="lg" />
        <Spacer />
        <IconButton icon="close" label={t('close')} onPress={() => set()} />
      </Row>
      <Text text={game.name} wrap selectable weight="semibold" />
      <Row align="center" gap={10}>
        <Box width={96}>
          <Text text={t('names.prefer')} size="sm" />
        </Box>
        <Column grow={1} basis={0}>
          <Select
            k="prefer-name"
            value={e.draft.prefer ?? 'follow'}
            options={['follow', ...titleModes].map((value) => ({ value, label: t('names.' + value) }))}
            onChange={(v) =>
              set({ ...e, draft: { ...e.draft, prefer: v === 'follow' ? undefined : (v as TitleMode) } })
            }
          />
        </Column>
      </Row>
      {titleKinds.map((kind) => (
        <Row align="center" gap={10}>
          <Box width={96}>
            <Text text={t('names.' + kind)} size="sm" />
          </Box>
          <Column grow={1} basis={0} minWidth={0}>
            <Input
              k={fieldKey(kind)}
              value={e.draft[kind] ?? ''}
              placeholder={suggested(names, kind) || t('names.enter')}
              onChange={(value) => set({ ...e, draft: { ...e.draft, [kind]: value } })}
            />
          </Column>
          <DropdownMenu
            k={'alias-' + kind}
            icon="chevron-down"
            label={t('names.choose')}
            align="end"
            items={names.map((label, i) => ({ key: String(i), label }))}
            onSelect={(v) =>
              set({
                ...e,
                draft: { ...e.draft, [kind]: names[Number(v)] },
                revisions: { ...e.revisions, [kind]: (e.revisions?.[kind] ?? 0) + 1 },
              })
            }
          />
        </Row>
      ))}
      <Text text={t('names.local')} tone="muted" size="xs" wrap />
      <Row align="center" gap={8}>
        <Button
          k="clear-names"
          label={t('reset')}
          variant="ghost"
          onPress={() => {
            const next = { ...titles }
            delete next[game.id]
            save(next)
          }}
        />
        <Spacer />
        <Button label={t('cancel')} variant="ghost" onPress={() => set()} />
        <Button
          k="save-names"
          label={t('save')}
          variant="primary"
          inputKeys={titleKinds.map(fieldKey)}
          onPress={(values) => {
            const saved: GameTitles = {}
            if (e.draft.prefer) saved.prefer = e.draft.prefer
            for (const kind of titleKinds) {
              const v = (values?.[fieldKey(kind)] ?? e.draft[kind] ?? '').trim()
              if (v) saved[kind] = v
            }
            save({ ...titles, [game.id]: saved })
          }}
        />
      </Row>
    </Dialog>
  )
}
