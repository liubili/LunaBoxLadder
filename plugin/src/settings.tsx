import { Box, Button, Column, IconButton, Row, Spacer, Tabs, Text, useState } from 'lunabox'
import type { Context } from 'lunabox'
import { clamp, type Appearance, normal } from './model'

export function readAppearance(ctx: Context): Appearance {
  const old = ctx.storage.get<Appearance>('appearance')
  return {
    style:
      old && ['small', 'full', 'title'].includes(old.style)
        ? old.style
        : ctx.storage.get('compact') === true
          ? 'title'
          : 'small',
    scale: clamp(Number(old?.scale) || normal.scale, 60, 160),
    library: clamp(Number(old?.library) || normal.library, 80, 170),
  }
}

export function useAppearance(ctx: Context) {
  const [look, update] = useState(() => readAppearance(ctx))
  const set = (a: Appearance) => {
    ctx.storage.set('appearance', a)
    update(a)
  }
  return { look, set }
}

export function appearanceForm(ctx: Context, state: ReturnType<typeof useAppearance>) {
  const { look, set } = state,
    t = ctx.i18n.t
  const adjust = (key: 'scale' | 'library', label: string, min: number, max: number, unit: string) => (
    <Row align="center" gap={8}>
      <Text text={label} weight="medium" />
      <Spacer />
      <IconButton
        k={key + '-less'}
        icon="minus"
        label={t('smaller')}
        disabled={look[key] <= min}
        onPress={() => set({ ...look, [key]: Math.max(min, look[key] - 10) })}
      />
      <Box width={68} align="center">
        <Text text={look[key] + unit} weight="semibold" tone="accent" />
      </Box>
      <IconButton
        k={key + '-more'}
        icon="plus"
        label={t('larger')}
        disabled={look[key] >= max}
        onPress={() => set({ ...look, [key]: Math.min(max, look[key] + 10) })}
      />
    </Row>
  )
  return (
    <Column width="full" gap={12}>
      <Tabs
        k="card-style"
        value={look.style}
        items={['full', 'small', 'title'].map((key) => ({ key, label: t('style.' + key) }))}
        onChange={(style) => set({ ...look, style: style as Appearance['style'] })}
      />
      {adjust('scale', t('chartSize'), 60, 160, '%')}
      {adjust('library', t('libSize'), 80, 170, ' px')}
      <Row align="center">
        <Text text={t('autoSave')} tone="muted" size="xs" />
        <Spacer />
        <Button k="restore-look" label={t('reset')} variant="ghost" size="sm" onPress={() => set(normal)} />
      </Row>
    </Column>
  )
}
