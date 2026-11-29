type PickerResponse = { action: string; docs?: { id: string }[] }
type PickerBuilder = {
  addView(view: string): PickerBuilder
  setOAuthToken(token: string): PickerBuilder
  setDeveloperKey(key: string): PickerBuilder
  setAppId(id: string): PickerBuilder
  setOrigin(origin: string): PickerBuilder
  setCallback(callback: (data: PickerResponse) => void): PickerBuilder
  build(): { setVisible(visible: boolean): void }
}
type PickerWindow = Window & {
  gapi?: { load(name: string, callback: () => void): void }
  google?: { picker: { PickerBuilder: new () => PickerBuilder; ViewId: { DOCUMENTS: string } } }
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

export async function pick(options: { accessToken: string; pickerKey: string; project: string }) {
  await ready()
  const picker = (window as PickerWindow).google!.picker
  return new Promise<string | undefined>(resolve => {
    new picker.PickerBuilder().addView(picker.ViewId.DOCUMENTS)
      .setOAuthToken(options.accessToken).setDeveloperKey(options.pickerKey)
      .setAppId(options.project).setOrigin(location.origin)
      .setCallback(data => {
        if (data.action === 'picked') resolve(data.docs?.[0]?.id)
        if (data.action === 'cancel') resolve(undefined)
      }).build().setVisible(true)
  })
}
