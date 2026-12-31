import { Box, Button, Column, Icon, IconButton, Input, Row, Spacer, Tabs, Text } from 'lunabox'
import type { Context } from 'lunabox'
import { Dialog } from './dialog'
import {
  addSheet,
  removeSheet,
  group,
  unrank,
  colorPattern,
  members,
  type Board,
  type Book,
  type LibraryGame,
  type Palette,
} from './model'
import { cover, background, colors, ladderGlyph } from './chart'

type ColorKey = Exclude<keyof Palette, 'strength'>
export type Panel =
  | { mode: 'sheets'; page: number }
  | { mode: 'name'; action: 'create' | 'copy' | 'rename' | 'delete'; id: string }
  | {
      mode: 'series'
      ids: string[]
      query: string
      page: number
      selected: boolean
      pool?: boolean
      initialName?: string
    }
  | { mode: 'palette'; palette: Palette; target: ColorKey; revision: number }

const swatches = [
  '#4eb6c3',
  '#4cba8e',
  '#538ce2',
  '#8871cf',
  '#d9799e',
  '#de785b',
  '#e2af45',
  '#46566e',
  '#1f2937',
  '#ffffff',
]
export function panel(
  ctx: Context,
  b: Board,
  games: Map<string, LibraryGame>,
  e: Panel,
  key: string,
  set: (next?: Panel) => void,
  save: (next: Board) => void,
  book: Book,
  commit: (next: Book) => void,
) {
  const t = ctx.i18n.t
  const close = () => set()
  const fail = (s: string) => ctx.ui.toast(t(s), 'error')
  const header = (title: string) => (
    <Row align="center" gap={10}>
      <Column grow={1} basis={0} minWidth={0}>
        <Text text={title} size="lg" weight="bold" tone="strong" maxLines={1} />
      </Column>
      <IconButton icon="close" label={t('close')} onPress={close} />
    </Row>
  )
  const pages = (page: number, total: number, turn: (v: number) => void) =>
    total > 1 ? (
      <Row gap={6} align="center">
        <IconButton k="page-prev" icon="chevron-left" disabled={page <= 0} onPress={() => turn(page - 1)} />
        <Text text={page + 1 + ' / ' + total} size="sm" tone="muted" />
        <IconButton
          k="page-next"
          icon="chevron-right"
          disabled={page >= total - 1}
          onPress={() => turn(page + 1)}
        />
      </Row>
    ) : null
  if (e.mode === 'sheets') {
    return (
      <Dialog k={key} maxWidth={514} label={t('boards')} gap={10} onClose={close}>
        {header(t('boards'))}
        {book.sheets.slice(e.page * 6, e.page * 6 + 6).map((s) => (
          <Row
            k={'row-' + s.id}
            align="center"
            gap={4}
            paddingX={6}
            radius={8}
            background={s.id === book.active ? 'accentSoft' : undefined}
          >
            <Row
              k={'switch-' + s.id}
              align="center"
              gap={8}
              grow={1}
              basis={0}
              minWidth={0}
              height={46}
              onPress={() => commit({ ...book, active: s.id })}
            >
              <Icon
                name={s.id === book.active ? 'check-circle' : ladderGlyph}
                size={17}
                tone={s.id === book.active ? 'accent' : 'muted'}
              />
              <Column grow={1} basis={0} minWidth={0}>
                <Text text={s.name} weight="medium" maxLines={1} />
              </Column>
              <Text text={t('count', { n: s.board.points.length })} size="xs" tone="muted" />
            </Row>
            {(['rename', 'copy', 'delete'] as const).map((action, i) => (
              <IconButton
                k={action + '-' + s.id}
                icon={['pencil-outline', 'content-copy', 'delete-outline'][i]}
                label={t(action)}
                disabled={action === 'delete' && book.sheets.length === 1}
                onPress={() => set({ mode: 'name', action, id: s.id })}
              />
            ))}
          </Row>
        ))}
        <Row align="center">
          {pages(e.page, Math.ceil(book.sheets.length / 6), (page) => set({ ...e, page }))}
          <Spacer />
          <Button
            k="new-board"
            icon="plus"
            label={t('create')}
            variant="primary"
            onPress={() => set({ mode: 'name', action: 'create', id: book.active })}
          />
        </Row>
      </Dialog>
    )
  }
  if (e.mode === 'name') {
    const s = book.sheets.find((s) => s.id === e.id)!
    const deleting = e.action === 'delete'
    const initial =
      e.action === 'rename'
        ? s.name
        : e.action === 'copy'
          ? Array.from(s.name).slice(0, 17).join('') + t('copySuffix')
          : ''
    return (
      <Dialog k={key} maxWidth={410} gap={14} label={t(e.action)} onClose={close}>
        {header(t(e.action))}
        {deleting ? (
          <Text text={t('deleteAsk', { name: s.name })} wrap />
        ) : (
          <Input k={key + 'name'} value={initial} placeholder={t('boardName')} />
        )}
        <Row gap={8}>
          <Spacer />
          <Button
            label={t('cancel')}
            variant="ghost"
            onPress={() => set({ mode: 'sheets', page: Math.floor(book.sheets.indexOf(s) / 6) })}
          />
          <Button
            k="confirm-board"
            label={t(deleting ? 'delete' : 'save')}
            variant={deleting ? 'danger' : 'primary'}
            inputKeys={deleting ? [] : [key + 'name']}
            onPress={(values) => {
              if (deleting) return commit(removeSheet(book, s.id))
              const name = (values?.[key + 'name'] ?? initial).trim()
              if (
                !name ||
                Array.from(name).length > 24 ||
                book.sheets.some((other) => (e.action !== 'rename' || other.id !== s.id) && other.name === name)
              )
                return fail('nameError')
              if (e.action === 'rename')
                return commit({
                  ...book,
                  sheets: book.sheets.map((old) => (old.id === s.id ? { ...old, name } : old)),
                })
              commit(addSheet(book, name, e.action === 'copy' ? s : undefined))
            }}
          />
        </Row>
      </Dialog>
    )
  }
  if (e.mode === 'palette') {
    const { target, palette } = e
    const field = key + 'hex' + e.revision
    const value = palette[target] ?? ''
    const updated = (hex: string) => {
      const next = { ...palette }
      if (hex) next[target] = hex
      else delete next[target]
      return next
    }
    const apply = (hex: string) => set({ ...e, palette: updated(hex), revision: e.revision + 1 })
    const targets: ColorKey[] = ['start', 'end', 'axis', 'left', 'right', 'top', 'bottom']
    const fallback = {
      start: '#4eb6c3',
      end: '#d9799e',
      axis: '#8992a2',
      left: colors.left.light,
      right: colors.right.light,
      top: colors.top.light,
      bottom: colors.bottom.light,
    }
    const read = (v?: Record<string, string>) => (v?.[field] ?? value).trim()
    return (
      <Dialog k={key} label={t('palette')} maxWidth={510} gap={12} onClose={close}>
        {header(t('palette'))}
        <Row
          height={66}
          radius={8}
          gradient={background(palette)}
          align="center"
          justify="between"
          paddingX={18}
        >
          <Box maxWidth={128}>
            <Text text={b.left} weight="bold" color={palette.left ?? colors.left} maxLines={1} />
          </Box>
          <Column maxWidth={144} align="center">
            <Text text={b.top} color={palette.top ?? colors.top} maxLines={1} />
            <Text text="0" size="xs" color={palette.axis} tone="muted" />
            <Text text={b.bottom} color={palette.bottom ?? colors.bottom} maxLines={1} />
          </Column>
          <Box maxWidth={128}>
            <Text text={b.right} weight="bold" color={palette.right ?? colors.right} maxLines={1} />
          </Box>
        </Row>
        <Row gap={5} justify="between">
          {targets.map((id) => (
            <Column
              align="center"
              gap={4}
              k={'color-' + id}
              radius={6}
              padding={6}
              background={target === id ? 'accentSoft' : undefined}
              onPress={() => set({ ...e, target: id, revision: e.revision + 1 })}
            >
              <Box
                width={28}
                height={20}
                radius={5}
                background={palette[id] ?? fallback[id]}
                border={1}
                borderColor="textMuted@0.3"
              />
              <Text text={t('tint.' + id)} size="xs" tone={target === id ? 'accent' : 'muted'} />
            </Column>
          ))}
        </Row>
        <Row justify="between">
          {swatches.map((hex) => (
            <Box
              k={'swatch' + hex}
              width={30}
              height={30}
              align="center"
              justify="center"
              radius="full"
              border={1}
              borderColor="textMuted@0.2"
              background={hex}
              onPress={() => apply(hex)}
            >
              {value === hex && (
                <Icon name="check" color={hex === '#ffffff' ? '#222222' : '#ffffff'} size={17} />
              )}
            </Box>
          ))}
        </Row>
        <Row gap={8} align="center">
          <Text text={t('tint.' + target)} weight="medium" />
          <Column grow={1} basis={0}>
            <Input
              k={field}
              value={value}
              placeholder={fallback[target]}
              onSubmit={(s) => (!s.trim() || colorPattern.test(s.trim()) ? apply(s.trim()) : fail('badColor'))}
            />
          </Column>
          <Button
            label={t('preview')}
            size="sm"
            variant="ghost"
            inputKeys={[field]}
            onPress={(v) => (!read(v) || colorPattern.test(read(v)) ? apply(read(v)) : fail('badColor'))}
          />
        </Row>
        <Row gap={12} align="center">
          <Text text={t('strength')} size="sm" tone="muted" />
          <Column grow={1} basis={0}>
            <Tabs
              k="strength"
              value={String(palette.strength ?? 8)}
              items={[8, 20, 40, 70, 100].map((n) => ({ key: String(n), label: n + '%' }))}
              onChange={(v) => set({ ...e, palette: { ...palette, strength: Number(v) } })}
            />
          </Column>
        </Row>
        <Row gap={8}>
          <Button
            variant="ghost"
            label={t('reset')}
            onPress={() => set({ ...e, palette: {}, revision: e.revision + 1 })}
          />
          <Spacer />
          <Button variant="ghost" label={t('cancel')} onPress={close} />
          <Button
            k="apply-colors"
            variant="primary"
            label={t('apply')}
            inputKeys={[field]}
            onPress={(values) => {
              const hex = read(values)
              if (hex && !colorPattern.test(hex)) return fail('badColor')
              save({ ...b, palette: updated(hex) })
            }}
          />
        </Row>
      </Dialog>
    )
  }
  const id = e.ids[0]
  const current = b.points.find((p) => p.id === id)
  const taken = new Set(b.points.filter((p) => e.pool || (p.series && p.id !== id)).flatMap(members))
  const q = e.query.trim().toLowerCase()
  const options = e.selected
    ? e.ids
    : [...games.values()]
        .filter(
          (g) =>
            !taken.has(g.id) &&
            (!q || [g.name, g.company, ...(g.aliases || [])].some((v) => v?.toLowerCase().includes(q))),
        )
        .map((g) => g.id)
  const total = Math.max(1, Math.ceil(options.length / 5)),
    page = Math.min(total - 1, e.page)
  const title = t(e.pool ? 'poolGroup' : current?.series ? 'editSeries' : 'series')
  const initial =
    e.initialName ??
    current?.series?.name ??
    Array.from(games.get(id)?.name ?? '')
      .slice(0, 64)
      .join('')
  return (
    <Dialog k={key} maxWidth={508} label={title} gap={10} onClose={close}>
      {header(title + ' · ' + t('nGames', { n: e.ids.length }))}
      <Row gap={12} align="center">
        <Text text={t('seriesName')} />
        <Column grow={1} basis={0}>
          <Input k={key + 'series'} value={initial} />
        </Column>
      </Row>
      <Row gap={10} align="center">
        <Column grow={1} basis={0}>
          <Input
            k="find-member"
            value={e.query}
            placeholder={t('search')}
            onChange={(query) => set({ ...e, query, page: 0, selected: false })}
          />
        </Column>
        <Button
          k="selected"
          variant={e.selected ? 'primary' : 'ghost'}
          size="sm"
          label={e.selected ? t('showAll') : t('selected', { n: e.ids.length })}
          onPress={() => set({ ...e, selected: !e.selected, page: 0 })}
        />
      </Row>
      <Text text={t(e.pool ? 'poolGroupHint' : 'seriesHint')} size="xs" tone="muted" wrap />
      {options.slice(page * 5, page * 5 + 5).map((gid) => {
        const g = games.get(gid),
          checked = e.ids.includes(gid)
        return (
          <Row
            k={'member-' + gid}
            height={42}
            radius={7}
            align="center"
            paddingX={8}
            gap={9}
            background={checked ? 'accentSoft' : undefined}
            hoverBackground="accentSoft"
            onPress={() => {
              if (gid !== id) set({ ...e, ids: checked ? e.ids.filter((k) => k !== gid) : [...e.ids, gid] })
            }}
          >
            {g && (
              <Box width={30} height={34} radius={4} clip>
                {cover(g, 30, 34)}
              </Box>
            )}
            <Column grow={1} basis={0} minWidth={0}>
              <Text text={g?.name ?? t('missing')} maxLines={1} size="sm" />
            </Column>
            {gid === id && <Text text={t('mainCover')} size="xs" tone="muted" />}
            <Icon
              name={checked ? 'check-circle' : 'circle-outline'}
              tone={checked ? 'accent' : 'muted'}
              size={18}
            />
          </Row>
        )
      })}
      {!options.length && <Text text={t('none')} tone="muted" />}
      <Row align="center" gap={6}>
        {pages(page, total, (page) => set({ ...e, page }))}
        <Spacer />
        <Button label={t('cancel')} variant="ghost" onPress={close} />
        <Button
          k="save-series"
          label={t('saveSeries')}
          variant="primary"
          disabled={e.ids.length < 2}
          inputKeys={[key + 'series']}
          onPress={(values) => {
            const name = (values?.[key + 'series'] ?? initial).trim()
            if (!name || Array.from(name).length > 64) return fail('seriesError')
            const source =
              e.pool && e.initialName && b.unranked
                ? { ...b, unranked: b.unranked.filter((s) => s.ids[0] !== id) }
                : b
            const next = group(source, name, e.ids)
            save(e.pool ? unrank(next, new Set([id])) : next)
          }}
        />
      </Row>
    </Dialog>
  )
}
