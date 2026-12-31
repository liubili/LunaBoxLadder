import * as ui from 'lunabox'

// 2.2 没有导出 Modal，直接按名称导入会导致整个插件无法加载。
const nativeModal: typeof ui.Modal | undefined = Reflect.get(ui, 'Modal')
const legacyDialog = { modal: true }
export const Dialog: typeof ui.Modal = nativeModal ?? ((props) => ui.Box({ ...legacyDialog, ...props }))
