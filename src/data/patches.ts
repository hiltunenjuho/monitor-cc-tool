import type { Patch } from '../types/calibration'
import { translations, type Lang } from '../i18n/translations'

export const patches: Patch[] = [
    { id: 'white', name: 'Pure White', target: { r: 255, g: 255, b: 255 }, category: 'neutral' },
    { id: 'near-white', name: 'Near-White Highlight Check', target: { r: 242, g: 242, b: 242 }, category: 'neutral' },
    { id: 'light-gray', name: 'Light Gray', target: { r: 204, g: 204, b: 204 }, category: 'neutral' },
    { id: 'mid-gray', name: '50% Neutral Gray', target: { r: 128, g: 128, b: 128 }, category: 'neutral' },
    { id: 'red', name: 'Pure Red', target: { r: 255, g: 0, b: 0 }, category: 'primary' },
    { id: 'green', name: 'Pure Green', target: { r: 0, g: 255, b: 0 }, category: 'primary' },
    { id: 'blue', name: 'Pure Blue', target: { r: 0, g: 0, b: 255 }, category: 'primary' },
    { id: 'cyan', name: 'Cyan', target: { r: 0, g: 255, b: 255 }, category: 'secondary' },
    { id: 'magenta', name: 'Magenta', target: { r: 255, g: 0, b: 255 }, category: 'secondary' },
]

export const refinementPatchIds = patches.map((patch) => patch.id)

export const refinementPatches = patches.filter((patch) => refinementPatchIds.includes(patch.id))

export function getPatchName(id: string, lang: Lang): string {
    const names = translations[lang].patchNames
    return names[id as keyof typeof names] ?? patches.find((patch) => patch.id === id)?.name ?? id
}
