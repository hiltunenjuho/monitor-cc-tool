import { getPatchName, patches } from '../data/patches'
import type { CalibrationResult, Channel, Measurements, Patch, RGB, SliderGroup, SliderSettings } from '../types/calibration'
import { formatTranslation, translations, type Lang } from '../i18n/translations'
import { compensateMeasurements } from './phoneProfiles'

export const DEFAULT_SETTINGS: SliderSettings = {
    brightness: { r: 38, g: 38, b: 38 },
    contrast: { r: 17, g: 17, b: 17 },
}

const channels: Channel[] = ['r', 'g', 'b']
const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)))
const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
const luma = (rgb: RGB) => 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b

const copySettings = (settings: SliderSettings): SliderSettings => ({
    brightness: { ...settings.brightness },
    contrast: { ...settings.contrast },
})

const stepSize = (error: number, group: SliderGroup): number => {
    if (error <= 0.025) return 0
    if (group === 'brightness') {
        if (error <= 0.05) return error < 0.038 ? 1 : 2
        if (error <= 0.12) return 4 + Math.round(((error - 0.05) / 0.07) * 3)
        return Math.min(18, 8 + Math.round(((error - 0.12) / 0.2) * 10))
    }
    if (error <= 0.05) return 1
    if (error <= 0.12) return 2 + Math.round((error - 0.05) / 0.07)
    return Math.min(6, 3 + Math.round(((error - 0.12) / 0.2) * 3))
}

export function calibrate(
    measurements: Measurements,
    current: SliderSettings = DEFAULT_SETTINGS,
    brightnessBoost = false,
    phoneProfile?: string,
    lang: Lang = 'en',
): CalibrationResult {
    const compensatedMeasurements = compensateMeasurements(measurements, phoneProfile)
    const settings = copySettings(current)
    const issues: string[] = []
    const text = translations[lang]
    const engine = text.engine
    let clipping = false
    const crushing = false

    const balanceNeutralPatches = (ids: string[], group: SliderGroup, label: string) => {
        const samples = ids.flatMap((id) => (compensatedMeasurements[id] ? [compensatedMeasurements[id]] : []))
        if (!samples.length) return

        const relativeErrors = Object.fromEntries(channels.map((channel) => [
            channel,
            average(samples.map((sample) => {
                const mean = average(channels.map((candidate) => sample[candidate]))
                return mean > 0 ? (mean - sample[channel]) / mean : 0
            })),
        ])) as RGB
        const signedSteps = Object.fromEntries(channels.map((channel) => [
            channel,
            Math.sign(relativeErrors[channel]) * stepSize(Math.abs(relativeErrors[channel]), group),
        ])) as RGB
        const upwardShift = Math.min(...channels.map((channel) => signedSteps[channel]))

        channels.forEach((channel) => {
            const delta = Math.max(0, Math.round(signedSteps[channel] - upwardShift))
            if (delta === 0 || settings[group][channel] >= 100) return

            settings[group][channel] = clamp(settings[group][channel] + delta)
            issues.push(formatTranslation(engine.weakChannel, {
                channel: channel.toUpperCase(),
                label,
                group: text[group],
                delta,
            }))
        })
    }

    balanceNeutralPatches(['mid-gray'], 'brightness', engine.balanceLabel.midGray)
    balanceNeutralPatches(['light-gray', 'white'], 'contrast', engine.balanceLabel.highlights)

    const white = compensatedMeasurements.white
    const nearWhite = compensatedMeasurements['near-white']
    const averageContrast = average(channels.map((channel) => current.contrast[channel]))
    if (white && nearWhite && averageContrast > 25) {
        const whiteLuma = luma(white)
        const separation = whiteLuma > 0 ? 1 - luma(nearWhite) / whiteLuma : 1
        if (separation < 0.015) {
            clipping = true
            issues.push(engine.highlightClipping)
            channels.forEach((channel) => {
                settings.contrast[channel] = clamp(settings.contrast[channel] - 2)
            })
        }
    }

    const primaryChannels: Record<string, Channel> = { red: 'r', green: 'g', blue: 'b' }
    const bleedEvents: Array<{ patchId: string; dominant: Channel; ratio: number; lift: number; trim: number }> = []
    Object.entries(primaryChannels).forEach(([patchId, activeChannel]) => {
        const sample = compensatedMeasurements[patchId]
        if (!sample) return

        const activeLevel = sample[activeChannel]
        if (activeLevel <= 0) return

        channels.forEach((channel) => {
            if (channel === activeChannel) return
            const bleedRatio = sample[channel] / activeLevel
            if (bleedRatio <= 0.15) return

            bleedEvents.push({
                patchId,
                dominant: channel,
                ratio: bleedRatio,
                lift: Math.min(14, 6 + Math.round(((Math.min(bleedRatio, 0.55) - 0.15) / 0.4) * 8)),
                trim: Math.min(5, 2 + Math.round((Math.min(bleedRatio, 0.55) - 0.15) * 10)),
            })
        })
    })

    channels.forEach((channel) => {
        const lift = Math.max(0, ...bleedEvents.filter((event) => event.dominant !== channel).map((event) => event.lift))
        const dominantTrim = Math.max(0, ...bleedEvents.filter((event) => event.dominant === channel).map((event) => event.trim))
        if (lift > 0) {
            settings.brightness[channel] = clamp(settings.brightness[channel] + lift)
            issues.push(formatTranslation(engine.bleedLift, { channel: channel.toUpperCase(), lift }))
        }

        if (dominantTrim > 0) {
            if (settings.contrast[channel] > 4) {
                settings.contrast[channel] = clamp(settings.contrast[channel] - dominantTrim)
                issues.push(formatTranslation(engine.bleedTrim, { channel: channel.toUpperCase(), trim: dominantTrim }))
            } else {
                const drop = Math.min(6, 3 + Math.round(dominantTrim / 2))
                settings.brightness[channel] = clamp(settings.brightness[channel] - drop)
                issues.push(formatTranslation(engine.bleedFallback, { channel: channel.toUpperCase(), drop }))
            }
        }
    })
    bleedEvents.forEach((event) => {
        issues.push(formatTranslation(engine.bleedDetected, {
            dominant: event.dominant.toUpperCase(),
            patch: getPatchName(event.patchId, lang),
            ratio: Math.round(event.ratio * 100),
        }))
    })

    if (brightnessBoost) {
        const brightnessStep = clipping ? 4 : 8
        const contrastStep = clipping ? 0 : 3
        channels.forEach((channel) => {
            settings.brightness[channel] = clamp(settings.brightness[channel] + brightnessStep)
            settings.contrast[channel] = clamp(settings.contrast[channel] + contrastStep)
        })
        issues.push(clipping ? engine.boostClipping : engine.boostNormal)
    }

    const changed: string[] = []
        ; (['brightness', 'contrast'] as SliderGroup[]).forEach((group) => {
            channels.forEach((channel) => {
                if (settings[group][channel] !== current[group][channel]) changed.push(`${group}-${channel}`)
            })
        })

    if (!issues.length && !changed.length) {
        issues.push(engine.noCorrection)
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
    const requiredIds = ['white', 'near-white', 'light-gray', 'mid-gray']
    const required = requiredIds.flatMap((id) => {
        const patch = patches.find((candidate) => candidate.id === id)
        return patch ? [patch] : []
    })
    const scored = patches
        .map((patch, index) => ({ patch, index, deviation: measurements[patch.id] ? patchRatioDeviation(patch.target, measurements[patch.id]) : 0 }))
        .filter(({ patch, deviation }) => (patch.category === 'primary' || patch.category === 'secondary') && deviation > 0.04)
        .sort((a, b) => b.deviation - a.deviation || a.index - b.index)
        .slice(0, 3)
        .map(({ patch }) => patch)

    return [...required, ...scored]
}

export function neutralDeviation(measured: RGB) {
    const mean = average(channels.map((channel) => measured[channel]))
    return mean === 0 ? 0 : Math.max(...channels.map((channel) => Math.abs(measured[channel] - mean) / mean))
}
