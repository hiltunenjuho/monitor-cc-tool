import { patches } from '../data/patches'
import type { CalibrationResult, Channel, Measurements, Patch, RGB, SliderGroup, SliderSettings } from '../types/calibration'
import { compensateMeasurements } from './phoneProfiles'

export const DEFAULT_SETTINGS: SliderSettings = {
    brightness: { r: 38, g: 38, b: 38 },
    contrast: { r: 17, g: 17, b: 17 },
}

const channels: Channel[] = ['r', 'g', 'b']
const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)))
const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
const luma = (rgb: { r: number; g: number; b: number }) => 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b

const copySettings = (settings: SliderSettings): SliderSettings => ({
    brightness: { ...settings.brightness },
    contrast: { ...settings.contrast },
})

export function calibrate(
    measurements: Measurements,
    current: SliderSettings = DEFAULT_SETTINGS,
    brightnessBoost = false,
    phoneProfile?: string,
): CalibrationResult {
    const compensatedMeasurements = compensateMeasurements(measurements, phoneProfile)
    const settings = copySettings(current)
    const issues: string[] = []
    let clipping = false
    let crushing = false

    // Ignore minor camera sensor noise (<= 2.2% channel deviation)
    const DEADZONE = 0.022

    const balance = (ids: string[], group: SliderGroup, baseGain: number, label: string) => {
        const samples = ids.flatMap((id) => (compensatedMeasurements[id] ? [compensatedMeasurements[id]] : []))
        if (!samples.length) return

        const correction = { r: 0, g: 0, b: 0 }
        samples.forEach((sample) => {
            const mean = average(channels.map((channel) => sample[channel]))
            if (mean <= 0) return
            channels.forEach((channel) => {
                const relError = (mean - sample[channel]) / mean
                const absErr = Math.abs(relError)
                if (absErr > DEADZONE) {
                    const multiplier = absErr > 0.15 ? 1.55 : absErr > 0.08 ? 1.25 : 0.85
                    correction[channel] += Math.max(-14, Math.min(14, relError * baseGain * multiplier))
                }
            })
        })

        channels.forEach((channel) => {
            const delta = Math.round(correction[channel] / samples.length)
            if (delta !== 0) {
                settings[group][channel] = clamp(settings[group][channel] + delta)
                const dir = delta > 0 ? 'low' : 'elevated'
                issues.push(`${channel.toUpperCase()} channel ${dir} in ${label}; ${group} adjusted by ${delta > 0 ? `+${delta}` : delta}.`)
            }
        })
    }

    balance(['dark-gray', 'mid-gray'], 'brightness', 24, 'shadows/midtones')
    balance(['light-gray', 'white'], 'contrast', 22, 'highlights')

    // Check tonal curve separation between dark-gray (64) and mid-gray (128)
    const midGray = compensatedMeasurements['mid-gray']
    const darkGray = compensatedMeasurements['dark-gray']
    if (midGray && darkGray) {
        channels.forEach((channel) => {
            if (midGray[channel] <= 0) return
            const tonalRatio = darkGray[channel] / midGray[channel]
            if (tonalRatio < 0.22) {
                settings.brightness[channel] = clamp(settings.brightness[channel] + 1)
                issues.push(`${channel.toUpperCase()} low-tone separation is compressed. Brightness lifted by +1.`)
            } else if (tonalRatio > 0.78) {
                settings.brightness[channel] = clamp(settings.brightness[channel] - 1)
                issues.push(`${channel.toUpperCase()} low-tone separation is washed out. Brightness lowered by -1.`)
            }
        })
    }

    // Highlight clipping check (accounting for smartphone auto-exposure compression)
    const white = compensatedMeasurements.white
    const nearWhite = compensatedMeasurements['near-white']
    if (white && nearWhite) {
        const whiteLuma = luma(white)
        const separation = whiteLuma > 0 ? 1 - luma(nearWhite) / whiteLuma : 0
        if (separation < 0.012) {
            clipping = true
            issues.push('Highlight clipping detected between near-white and white. Contrast reduced to preserve highlight detail.')
            channels.forEach((channel) => {
                settings.contrast[channel] = clamp(settings.contrast[channel] - 2)
            })
        }
    }

    // Primary & secondary channel crosstalk guard (per-channel bleed correction)
    const activeChannels: Record<string, Channel[]> = {
        red: ['r'],
        green: ['g'],
        blue: ['b'],
        cyan: ['g', 'b'],
        magenta: ['r', 'b'],
        yellow: ['r', 'g'],
    }
    let severeBleed = false
    Object.entries(activeChannels).forEach(([id, active]) => {
        const sample = compensatedMeasurements[id]
        if (!sample) return

        const activeLevel = average(active.map((channel) => sample[channel]))
        if (activeLevel <= 0) return

        channels.forEach((channel) => {
            if (active.includes(channel)) return

            const bleedRatio = sample[channel] / activeLevel
            if (bleedRatio <= 0.22) return

            severeBleed = true
            const drop = Math.max(1, Math.min(8, Math.round((bleedRatio - 0.18) * 22)))
            settings.contrast[channel] = clamp(settings.contrast[channel] - drop)
            issues.push(`${channel.toUpperCase()} bleed on ${id} is ${Math.round(bleedRatio * 100)}%. Contrast reduced by ${drop}.`)

            if (settings.contrast[channel] <= 3) {
                const brightnessDrop = Math.max(1, Math.round(drop / 2))
                settings.brightness[channel] = clamp(settings.brightness[channel] - brightnessDrop)
                issues.push(`${channel.toUpperCase()} contrast is already low; brightness reduced by ${brightnessDrop}.`)
            }
        })
    })
    if (severeBleed) {
        clipping = true
    }

    // Shadow crush guard (near-black 16 vs pure black 0)
    const nearBlack = compensatedMeasurements['near-black']
    const black = compensatedMeasurements.black
    if (nearBlack && black) {
        const delta = luma(nearBlack) - luma(black)
        if (delta < 1.5) {
            crushing = true
            issues.push('Shadow crush detected (near-black indistinguishable from black). Brightness lifted by +2.')
            channels.forEach((channel) => {
                settings.brightness[channel] = clamp(settings.brightness[channel] + 2)
            })
        }
    }

    // Optional overall perceived brightness boost
    if (brightnessBoost) {
        channels.forEach((channel) => {
            settings.brightness[channel] = clamp(settings.brightness[channel] + (clipping ? 1 : 3))
            if (!clipping) {
                settings.contrast[channel] = clamp(settings.contrast[channel] + 2)
            }
        })
        issues.push(
            clipping
                ? 'Brightness boost was limited to +1 brightness step to avoid highlight clipping.'
                : 'Balanced brightness and contrast boost applied while preserving highlight headroom.',
        )
    }

    const changed: string[] = []
        ; (['brightness', 'contrast'] as SliderGroup[]).forEach((group) => {
            channels.forEach((channel) => {
                if (settings[group][channel] !== current[group][channel]) changed.push(`${group}-${channel}`)
            })
        })

    if (!issues.length && !changed.length) {
        issues.push('No correction needed. Measured channels are balanced within tolerance.')
    }

    return { settings, issues, changed, clipping, crushing }
}

export function patchRatioDeviation(target: RGB, measured: RGB): number {
    const targetMean = average(channels.map((channel) => target[channel]))
    const measuredMean = average(channels.map((channel) => measured[channel]))
    if (targetMean <= 0 || measuredMean <= 0) return 0

    return Math.max(...channels.map((channel) =>
        Math.abs(measured[channel] / measuredMean - target[channel] / targetMean),
    ))
}

export function buildDynamicPatchQueue(measurements: Measurements): Patch[] {
    const requiredIds = new Set(['white', 'mid-gray', 'dark-gray'])
    const scored = patches
        .map((patch, index) => ({ patch, index, deviation: measurements[patch.id] ? patchRatioDeviation(patch.target, measurements[patch.id]) : 0 }))
        .filter(({ patch, deviation }) => patch.id !== 'black' && !requiredIds.has(patch.id) && deviation > 0.04)
        .sort((a, b) => b.deviation - a.deviation || a.index - b.index)
        .slice(0, 4)

    const selectedIds = new Set(scored.map(({ patch }) => patch.id))
    const extras = patches.filter((patch) => selectedIds.has(patch.id))

    return [...patches.filter((patch) => requiredIds.has(patch.id)), ...extras]
}

export function neutralDeviation(measured: { r: number; g: number; b: number }) {
    const mean = average(channels.map((channel) => measured[channel]))
    return mean === 0 ? 0 : Math.max(...channels.map((channel) => Math.abs(measured[channel] - mean) / mean))
}
