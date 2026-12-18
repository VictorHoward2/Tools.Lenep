import { docsMime, docxMime, textMime } from '../core/document-formats.ts'

type PickerResponse = { action: string; docs?: { id: string }[] }
type PickerBuilder = {
  addView(view: string | PickerView): PickerBuilder
  setOAuthToken(token: string): PickerBuilder
  setDeveloperKey(key: string): PickerBuilder
  setAppId(id: string): PickerBuilder
  setOrigin(origin: string): PickerBuilder
  setCallback(callback: (data: PickerResponse) => void): PickerBuilder
  build(): { setVisible(visible: boolean): void }
}
type PickerView = {
  setIncludeFolders(value: boolean): PickerView
  setSelectFolderEnabled(value: boolean): PickerView
  setMimeTypes(mime: string): PickerView
}
type PickerWindow = Window & {
  gapi?: { load(name: string, callback: () => void): void }
  google?: { picker: { PickerBuilder: new () => PickerBuilder; DocsView: new () => PickerView } }
}

let loading: Promise<void> | undefined
function ready() {
  const browser = window as PickerWindow
  if (browser.google?.picker) return Promise.resolve()
  return loading ??= new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('Google Picker không phản hồi.')), 12_000)
    const script = document.createElement('script')
    script.src = 'https://apis.google.com/js/api.js'
    script.onload = () => browser.gapi?.load('picker', () => { clearTimeout(timer); resolve() })
    script.onerror = () => { clearTimeout(timer); reject(new Error('Không tải được Google Picker.')) }
    document.head.append(script)
  }).catch(error => { loading = undefined; throw error })
}

export async function pick(options: { accessToken: string; pickerKey: string; project: string },
  mode: 'document' | 'folder' | 'spreadsheet' = 'document', language: 'vi' | 'en' = 'vi') {
  try { await ready() } catch {
    throw new Error(language === 'en' ? 'Google Picker could not be loaded.' : 'Không tải được Google Picker.')
  }
  const picker = (window as PickerWindow).google!.picker
  return new Promise<string | undefined>(resolve => {
    const view = mode === 'folder' ? new picker.DocsView().setIncludeFolders(true).setSelectFolderEnabled(true)
      .setMimeTypes('application/vnd.google-apps.folder') : mode === 'spreadsheet' ?
        new picker.DocsView().setMimeTypes('application/vnd.google-apps.spreadsheet') :
        new picker.DocsView().setMimeTypes([docsMime, textMime, docxMime].join(','))
    new picker.PickerBuilder().addView(view)
      .setOAuthToken(options.accessToken).setDeveloperKey(options.pickerKey)
      .setAppId(options.project).setOrigin(location.origin)
      .setCallback(data => {
        if (data.action === 'picked') resolve(data.docs?.[0]?.id)
        if (data.action === 'cancel') resolve(undefined)
      }).build().setVisible(true)
  })
}
