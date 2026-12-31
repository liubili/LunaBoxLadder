import { Box, Button, Column, IconButton, Input, Row, Spacer, Tabs, Text } from 'lunabox'
import type { Context } from 'lunabox'
import { Dialog } from './dialog'
import { panel, type Panel } from './panels'
import {
  type Book,
  members,
  ordered,
  split,
  type Board,
  type Labels,
  type LibraryGame,
  type Series,
  type Zero,
  place,
  value,
  percent,
} from './model'

import { appearanceForm, type useAppearance } from './settings'
import { nameEditor, type NameEditor } from './nameEditor'
import type { TitleBook } from './titles'
export type Editor =
  | Panel
  | NameEditor
  | { mode: 'settings' }
  | { mode: 'axes'; zx: Zero; zy: Zero }
  | { mode: 'game'; id: string; collection?: Series }
  | { mode: 'ranking'; page: number }

export function dialog(
  ctx: Context,
  b: Board,
  games: Map<string, LibraryGame>,
  e: Editor,
  key: string,
  set: (v?: Editor) => void,
  save: (v: Board) => void,
  appearance: ReturnType<typeof useAppearance>,
  book: Book,
  commit: (v: Book) => void,
  originals: Map<string, LibraryGame>,
  titles: TitleBook,
  saveTitles: (titles: TitleBook) => void,
  resize: () => void,
) {
  const t = ctx.i18n.t
  const close = () => set()
  const header = (text: string) => (
    <Row align="center" gap={12}>
      <Column grow={1} minWidth={0} basis={0}>
        <Text text={text} size="lg" tone="strong" weight="bold" wrap selectable />
      </Column>
      <IconButton icon="close" label={t('close')} onPress={close} />
    </Row>
  )
  const field = (id: string, label: string, initial: string) => (
    <Column grow={1} basis={0} minWidth={0} gap={5}>
      <Text text={label} tone="muted" size="sm" />
      <Input k={key + id} value={initial} />
    </Column>
  )
  const fail = (s: string) => ctx.ui.toast(s, 'error')
  if (e.mode === 'titles') {
    const original = originals.get(e.id)
    if (original) return nameEditor(ctx, original, e, key, titles, set, saveTitles)
    return (
      <Dialog label={t('missing')} onClose={close}>
        {header(t('missing'))}
      </Dialog>
    )
  }
  if (e.mode === 'sheets' || e.mode === 'name' || e.mode === 'series' || e.mode === 'palette')
    return panel(ctx, b, games, e, key, set, save, book, commit)
  if (e.mode === 'settings')
    return (
      <Dialog k={key} label={t('settings')} maxWidth={512} gap={12} onClose={close}>
        {header(t('settings'))}
        {appearanceForm(ctx, appearance)}
        <Button
          k="fit-window"
          variant="ghost"
          size="sm"
          label={t('fitWindow')}
          onPress={() => {
            close()
            resize()
          }}
        />
      </Dialog>
    )
  if (e.mode === 'axes') {
    const directions: Array<keyof Labels> = ['left', 'right', 'top', 'bottom']
    const zero = (axis: 'zx' | 'zy', names: string[]) => (
      <Row gap={14} align="center">
        <Box width={86} shrink={0}>
          <Text text={axis === 'zx' ? t('horizontal') : t('vertical')} weight="medium" />
        </Box>
        <Column grow={1} basis={0}>
          <Tabs
            k={axis}
            value={String(e[axis])}
            items={names.map((label, i) => ({ label, key: String(50 * i) }))}
            onChange={(v) => set({ ...e, [axis]: Number(v) as Zero })}
          />
        </Column>
      </Row>
    )
    return (
      <Dialog k={key} label={t('axes')} maxWidth={464} onClose={close} gap={16}>
        {header(t('axes'))}
        <Row gap={14}>
          {field('left', t('left'), b.left)}
          {field('right', t('right'), b.right)}
        </Row>
        <Row gap={14}>
          {field('top', t('top'), b.top)}
          {field('bottom', t('bottom'), b.bottom)}
        </Row>
        {zero('zx', [t('left'), t('center'), t('right')])}
        {zero('zy', [t('lower'), t('center'), t('upper')])}
        <Row align="center" gap={8}>
          <Text text={t('keep')} size="xs" tone="muted" />
          <Spacer />
          <Button label={t('cancel')} variant="ghost" onPress={close} />
          <Button
            label={t('apply')}
            variant="primary"
            inputKeys={directions.map((d) => key + d)}
            onPress={(values) => {
              const next = { ...b, zx: e.zx, zy: e.zy }
              for (const d of directions) {
                const v = (values?.[key + d] ?? b[d]).trim()
                if (!v || Array.from(v).length > 12) return fail(t('length'))
                next[d] = v
              }
              save(next)
            }}
          />
        </Row>
      </Dialog>
    )
  }
  if (e.mode === 'ranking') {
    const sorted = ordered(b, 'y')
    const total = Math.max(1, Math.ceil(sorted.length / 8))
    return (
      <Dialog k={key} label={t('ranking')} maxWidth={476} gap={10} onClose={close}>
        {header(t('ranking') + ' · ' + t('count', { n: sorted.length }))}
        <Text text={t('order')} tone="muted" size="sm" />
        {sorted.slice(e.page * 8, e.page * 8 + 8).map((p, i) => (
          <Row
            k={'rank' + p.id}
            padding={8}
            gap={10}
            align="center"
            radius={7}
            hoverBackground="accentSoft"
            onPress={() => set({ mode: 'game', id: p.id })}
          >
            <Box width={32}>
              <Text text={String(e.page * 8 + i + 1).padStart(2, '0')} tone="accent" weight="bold" />
            </Box>
            <Column basis={0} grow={1} minWidth={0}>
              <Text
                text={
                  p.series
                    ? p.series.name + ' · ' + t('seriesCount', { n: p.series.ids.length })
                    : games.get(p.id)?.name || t('missing')
                }
                wrap
              />
            </Column>
            <Text text={'(' + value(p.x, b.zx) + ', ' + value(p.y, b.zy) + ')'} size="sm" tone="muted" />
          </Row>
        ))}
        {total > 1 && (
          <Row justify="center" align="center" gap={12}>
            <IconButton
              icon="chevron-left"
              disabled={!e.page}
              onPress={() => set({ ...e, page: e.page - 1 })}
            />
            <Text text={e.page + 1 + ' / ' + total} />
            <IconButton
              icon="chevron-right"
              disabled={e.page + 1 === total}
              onPress={() => set({ ...e, page: e.page + 1 })}
            />
          </Row>
        )}
      </Dialog>
    )
  }
  const pos = b.points.find((p) => members(p).includes(e.id))
  const id = pos?.id ?? e.id
  const series = pos?.series ?? e.collection
  const range = (z: Zero) => value(0, z) + t('to') + value(100, z)
  const x = String(value(pos?.x ?? 50, b.zx)),
    y = String(value(pos?.y ?? 50, b.zy))
  return (
    <Dialog k={key} maxWidth={454} label={t('position')} onClose={close} gap={16}>
      {header(series?.name || games.get(id)?.name || t('missing'))}
      {series && (
        <Text
          text={series.ids.map((mid) => games.get(mid)?.name ?? t('missing')).join(' · ')}
          wrap
          maxLines={3}
          tone="muted"
          size="sm"
        />
      )}
      <Row gap={8} align="center">
        {!series && originals.has(id) && (
          <Button
            k="edit-names"
            variant="ghost"
            size="sm"
            label={t('names.edit')}
            onPress={() => set({ mode: 'titles', id, draft: titles[id] ?? {} })}
          />
        )}
        <Button
          k="series"
          icon="folder-multiple"
          variant="ghost"
          size="sm"
          label={t(series ? 'editSeries' : 'series')}
          onPress={() =>
            set({
              mode: 'series',
              ids: series?.ids ?? [id],
              page: 0,
              query: '',
              selected: !!series,
              pool: !!e.collection,
              initialName: series?.name,
            })
          }
        />
        {pos?.series && (
          <Button k="split" variant="ghost" size="sm" label={t('split')} onPress={() => save(split(b, pos))} />
        )}
      </Row>
      <Row gap={16}>
        {field('x', t('x') + range(b.zx), x)}
        {field('y', t('y') + range(b.zy), y)}
      </Row>
      <Row gap={8}>
        {pos && (
          <Button
            label={t(pos?.series ? 'removeSeries' : 'remove')}
            icon="delete-outline"
            variant="ghost"
            onPress={() => save(place(b, e.id))}
          />
        )}
        <Spacer />
        <Button label={t('cancel')} variant="ghost" onPress={close} />
        <Button
          label={pos ? t('save') : t('add')}
          variant="primary"
          inputKeys={[key + 'x', key + 'y']}
          onPress={(v) => {
            const a = (v?.[key + 'x'] ?? x).trim(),
              c = (v?.[key + 'y'] ?? y).trim()
            const valid = (s: string, z: Zero) => /^-?\d+$/.test(s) && +s >= value(0, z) && +s <= value(100, z)
            if (!valid(a, b.zx) || !valid(c, b.zy)) return fail(t('range'))
            save(place(b, e.id, { x: percent(+a, b.zx), y: percent(+c, b.zy) }, e.collection))
          }}
        />
      </Row>
    </Dialog>
  )
}
