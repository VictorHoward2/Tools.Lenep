import type { DocumentPageLayout } from './docs.ts'

export const ptPerCm = 72 / 2.54
export const paperSizes = {
  A4: [21 * ptPerCm, 29.7 * ptPerCm],
  A3: [29.7 * ptPerCm, 42 * ptPerCm],
  A5: [14.8 * ptPerCm, 21 * ptPerCm],
  Letter: [612, 792],
  Legal: [612, 1008],
} as const
export const pageMargins = {
  marginTopPt: 'marginTop', marginBottomPt: 'marginBottom',
  marginLeftPt: 'marginLeft', marginRightPt: 'marginRight',
} as const
export const marginKeys = Object.keys(pageMargins) as Array<keyof typeof pageMargins>
export type PageSetup = Required<Omit<DocumentPageLayout, 'pageless'>>

export function samePageDimension(a: number | undefined, b: number) {
  // Docs can round page dimensions. Half a hundredth of a centimetre is below the UI precision.
  return a !== undefined && Math.abs(a - b) < 0.005 * ptPerCm
}

export function pageSetupOf(page?: DocumentPageLayout): PageSetup {
  const channels = page?.backgroundColor?.match(/^rgb\((\d+), (\d+), (\d+)\)$/)?.slice(1)
  return {
    widthPt: page?.widthPt ?? paperSizes.A4[0],
    heightPt: page?.heightPt ?? paperSizes.A4[1],
    marginTopPt: page?.marginTopPt ?? 72,
    marginBottomPt: page?.marginBottomPt ?? 72,
    marginLeftPt: page?.marginLeftPt ?? 72,
    marginRightPt: page?.marginRightPt ?? 72,
    backgroundColor: channels ? '#' + channels.map(channel => Number(channel).toString(16).padStart(2, '0')).join('') : '#ffffff',
  }
}

export function validPageSetup(setup: PageSetup) {
  return [setup.widthPt, setup.heightPt].every(value => Number.isFinite(value) && value > 0) &&
    marginKeys.every(key => Number.isFinite(setup[key]) && setup[key] >= 0) &&
    setup.marginLeftPt + setup.marginRightPt < setup.widthPt &&
    setup.marginTopPt + setup.marginBottomPt < setup.heightPt &&
    /^#[0-9a-f]{6}$/i.test(setup.backgroundColor)
}
