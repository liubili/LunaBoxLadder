import { Box, Button, Column, IconButton, Row, Select, Spacer, Tabs, Text, useState } from 'lunabox'
import { titleModes, type TitleMode } from './titles'
import type { Context } from 'lunabox'
import { clamp, type Appearance, normal } from './model'

export function readAppearance(ctx: Context): Appearance {
  const old = ctx.storage.get<Appearance>('appearance')
  return {
    style:
      old && ['small', 'full', 'title', 'smart'].includes(old.style)
        ? old.style
        : ctx.storage.get('compact') === true
          ? 'title'
          : 'small',
    ...(old?.level === 'medium' || old?.level === 'high' ? { level: old.level } : {}),
    ...(old?.titleStyle === 'card' ? { titleStyle: old.titleStyle } : {}),
    ...(old?.leadStyle === 'square' ? { leadStyle: old.leadStyle } : {}),
    ...(old?.nameMode && titleModes.includes(old.nameMode) ? { nameMode: old.nameMode } : {}),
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
        items={['full', 'small', 'title', 'smart'].map((key) => ({ key, label: t('style.' + key) }))}
        onChange={(style) => set({ ...look, style: style as Appearance['style'] })}
      />
      {look.style === 'smart' && (
        <Column gap={6}>
          <Tabs
            k="smart-level"
            value={look.level ?? 'low'}
            items={['low', 'medium', 'high'].map((key) => ({ key, label: t('level.' + key) }))}
            onChange={(level) => set({ ...look, level: level as Appearance['level'] })}
          />
          <Text text={t('hint.' + (look.level ?? 'low'))} tone="muted" size="xs" wrap />
        </Column>
      )}
      {(look.style === 'title' || look.style === 'smart') && (
        <Row align="center" gap={10}>
          <Text text={t('titleLook')} weight="medium" />
          <Spacer />
          <Box width={222}>
            <Tabs
              k="title-style"
              value={look.titleStyle ?? 'text'}
              items={['text', 'card'].map((key) => ({ key, label: t('title.' + key) }))}
              onChange={(titleStyle) => set({ ...look, titleStyle: titleStyle as Appearance['titleStyle'] })}
            />
          </Box>
        </Row>
      )}
      <Row align="center" gap={10}>
        <Text text={t('leadLook')} weight="medium" />
        <Spacer />
        <Box width={222}>
          <Tabs
            k="lead-style"
            value={look.leadStyle ?? 'diagonal'}
            items={['diagonal', 'square'].map((key) => ({ key, label: t('lead.' + key) }))}
            onChange={(leadStyle) => set({ ...look, leadStyle: leadStyle as Appearance['leadStyle'] })}
          />
        </Box>
      </Row>
      <Row align="center" gap={10}>
        <Text text={t('nameMode')} weight="medium" />
        <Spacer />
        <Box width={222}>
          <Select
            k="name-mode"
            value={look.nameMode ?? 'custom'}
            options={titleModes.map((value) => ({ value, label: t('names.' + value) }))}
            onChange={(value) => set({ ...look, nameMode: value as TitleMode })}
          />
        </Box>
      </Row>
      <Text text={t('names.hint')} wrap size="xs" tone="muted" />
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
