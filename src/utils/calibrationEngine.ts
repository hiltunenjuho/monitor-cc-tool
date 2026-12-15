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

const zeroSumSteps = (values: RGB): RGB => {
    const rounded = Object.fromEntries(channels.map((channel) => [channel, Math.round(values[channel])])) as RGB
    let remainder = -channels.reduce((sum, channel) => sum + rounded[channel], 0)

    while (remainder !== 0) {
        const direction = Math.sign(remainder)
        const candidates = channels.filter((channel) => direction > 0
            ? values[channel] > 0 || Math.abs(values[channel]) < 0.000001
            : values[channel] < 0 || Math.abs(values[channel]) < 0.000001)
        const ordered = (candidates.length ? candidates : channels).slice().sort((a, b) => {
            const adjustmentNeedA = direction * (values[a] - rounded[a])
            const adjustmentNeedB = direction * (values[b] - rounded[b])
            return adjustmentNeedB - adjustmentNeedA
        })
        rounded[ordered[0]] += direction
        remainder -= direction
    }

    return rounded
}

const correctionMagnitude = (error: number, minimum: number, maximum: number, deadzone: number, fullScale: number) => {
    if (error <= deadzone) return 0
    return Math.min(maximum, minimum + Math.round(((error - deadzone) / (fullScale - deadzone)) * (maximum - minimum)))
}

const relativeChannelErrors = (samples: RGB[]): RGB => {
    if (!samples.length) return { r: 0, g: 0, b: 0 }
    return Object.fromEntries(channels.map((channel) => [
        channel,
        average(samples.map((sample) => {
            const mean = average(channels.map((candidate) => sample[candidate]))
            return mean > 0 ? (mean - sample[channel]) / mean : 0
        })),
    ])) as RGB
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
    const currentBrightnessAvg = average(channels.map((channel) => current.brightness[channel]))
    const currentContrastAvg = average(channels.map((channel) => current.contrast[channel]))
    const brightnessOffsets: RGB = { r: 0, g: 0, b: 0 }
    const contrastOffsets: RGB = { r: 0, g: 0, b: 0 }
    const issues: string[] = []
    const text = translations[lang]
    const engine = text.engine
    let clipping = false
    const crushing = false

    const applyOffsets = (group: SliderGroup, offsets: RGB) => {
        channels.forEach((channel) => {
            if (group === 'brightness') {
                brightnessOffsets[channel] += offsets[channel]
            } else {
                contrastOffsets[channel] += offsets[channel]
            }
        })
    }

    const neutralOffsets = (ids: string[], minimum: number, maximum: number, label: string, group: SliderGroup) => {
        const samples = ids.flatMap((id) => (compensatedMeasurements[id] ? [compensatedMeasurements[id]] : []))
        const errors = relativeChannelErrors(samples)
        const raw = Object.fromEntries(channels.map((channel) => {
            const error = errors[channel]
            const magnitude = correctionMagnitude(Math.abs(error), minimum, maximum, 0.02, 0.24)
            return [channel, Math.sign(error) * magnitude]
        })) as RGB
        const offsets = zeroSumSteps(raw)

        applyOffsets(group, offsets)
        channels.forEach((channel) => {
            const delta = offsets[channel]
            if (delta <= 0) return
            issues.push(formatTranslation(engine.weakChannel, {
                channel: channel.toUpperCase(),
                label,
                group: text[group],
                delta,
            }))
        })
    }

    neutralOffsets(['mid-gray'], 1, 6, engine.balanceLabel.midGray, 'brightness')
    neutralOffsets(['white', 'near-white', 'light-gray'], 1, 4, engine.balanceLabel.highlights, 'contrast')

    const primaryPeaks = [
        { channel: 'r' as const, sample: compensatedMeasurements.red },
        { channel: 'g' as const, sample: compensatedMeasurements.green },
        { channel: 'b' as const, sample: compensatedMeasurements.blue },
    ]
    if (primaryPeaks.every(({ sample }) => sample)) {
        const peaks = primaryPeaks.map(({ sample, channel }) => sample![channel])
        const meanPeak = average(peaks)
        const peakSpread = meanPeak > 0 ? (Math.max(...peaks) - Math.min(...peaks)) / meanPeak : 0
        if (peakSpread > 0.06) {
            const peakErrors = Object.fromEntries(primaryPeaks.map(({ channel }, index) => [
                channel,
                meanPeak > 0 ? (meanPeak - peaks[index]) / meanPeak : 0,
            ])) as RGB
            const maximumError = Math.max(...channels.map((channel) => Math.abs(peakErrors[channel])))
            const normalizedOffsets = Object.fromEntries(channels.map((channel) => [
                channel,
                maximumError > 0 ? (peakErrors[channel] / maximumError) * 2 : 0,
            ])) as RGB
            applyOffsets('contrast', zeroSumSteps(normalizedOffsets))
        }
    }

    channels.forEach((channel) => {
        settings.brightness[channel] = clamp(current.brightness[channel] + brightnessOffsets[channel])
        settings.contrast[channel] = clamp(current.contrast[channel] + contrastOffsets[channel])
    })

    const recenterGroup = (group: SliderGroup, targetAverage: number) => {
        const currentAverage = average(channels.map((channel) => settings[group][channel]))
        const correction = targetAverage - currentAverage
        const centered = zeroSumSteps({ r: correction, g: 0, b: -correction })
        channels.forEach((channel) => {
            settings[group][channel] = clamp(settings[group][channel] + centered[channel])
        })
    }

    recenterGroup('brightness', currentBrightnessAvg)
    recenterGroup('contrast', currentContrastAvg)

    const white = compensatedMeasurements.white
    const nearWhite = compensatedMeasurements['near-white']
    if (white && nearWhite) {
        const whiteLuma = luma(white)
        const separation = whiteLuma > 0 ? 1 - luma(nearWhite) / whiteLuma : 1
        clipping = separation < 0.015
    }

    if (brightnessBoost) {
        if (clipping) {
            issues.push(engine.highlightClipping)
            issues.push(engine.boostClipping)
        } else {
            channels.forEach((channel) => {
                settings.brightness[channel] = Math.min(72, settings.brightness[channel] + 5)
                settings.contrast[channel] = Math.min(35, settings.contrast[channel] + 2)
            })
        }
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

export function buildDynamicPatchQueue(_measurements: Measurements): Patch[] {
    const coreIds = ['white', 'near-white', 'light-gray', 'mid-gray', 'red', 'green', 'blue']
    return coreIds.flatMap((id) => {
        const patch = patches.find((candidate) => candidate.id === id)
        return patch ? [patch] : []
    })
}

export function neutralDeviation(measured: RGB) {
    const mean = average(channels.map((channel) => measured[channel]))
    return mean === 0 ? 0 : Math.max(...channels.map((channel) => Math.abs(measured[channel] - mean) / mean))
}
