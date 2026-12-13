import type { Measurements, RGB } from '../types/calibration'

export type PhoneSensorProfile = {
    id: 'apple' | 'samsung' | 'pixel' | 'other' | 'generic'
    label: string
    multipliers: RGB
    shadowLift: number
}

// These small, transparent corrections normalize common processing biases.
// They are deliberately conservative because camera and firmware behavior varies by device.
export const PHONE_SENSOR_PROFILES: Record<PhoneSensorProfile['id'], PhoneSensorProfile> = {
    apple: {
        id: 'apple',
        label: 'Apple iPhone',
        multipliers: { r: 0.985, g: 1.0, b: 1.02 },
        shadowLift: 0,
    },
    samsung: {
        id: 'samsung',
        label: 'Samsung Galaxy / Android OLED',
        multipliers: { r: 1.01, g: 0.975, b: 1.005 },
        shadowLift: 0,
    },
    pixel: {
        id: 'pixel',
        label: 'Google Pixel',
        multipliers: { r: 1.0, g: 1.0, b: 1.0 },
        shadowLift: 0.025,
    },
    other: {
        id: 'other',
        label: 'Other Android phone',
        multipliers: { r: 1.0, g: 0.995, b: 1.0 },
        shadowLift: 0,
    },
    generic: {
        id: 'generic',
        label: 'Generic / Other',
        multipliers: { r: 1.0, g: 1.0, b: 1.0 },
        shadowLift: 0,
    },
}

export function resolvePhoneSensorProfile(phoneModel = ''): PhoneSensorProfile {
    const normalized = phoneModel.toLowerCase()
    if (normalized.includes('iphone') || normalized.includes('apple')) return PHONE_SENSOR_PROFILES.apple
    if (normalized.includes('samsung') || normalized.includes('galaxy')) return PHONE_SENSOR_PROFILES.samsung
    if (normalized.includes('pixel') || normalized.includes('google')) return PHONE_SENSOR_PROFILES.pixel
    if (/oneplus|xiaomi|motorola|android|redmi|nothing|honor|huawei/.test(normalized)) return PHONE_SENSOR_PROFILES.other
    return PHONE_SENSOR_PROFILES.generic
}

export function compensatePhoneMeasurement(rgb: RGB, phoneModel = ''): RGB {
    const profile = resolvePhoneSensorProfile(phoneModel)
    const compensate = (value: number) => {
        const shadowCorrection = value < 96 ? profile.shadowLift * (96 - value) : 0
        return Math.max(0, Math.min(255, Math.round((value - shadowCorrection) * 1)))
    }

    return {
        r: compensate(rgb.r * profile.multipliers.r),
        g: compensate(rgb.g * profile.multipliers.g),
        b: compensate(rgb.b * profile.multipliers.b),
    }
}

export function compensateMeasurements(measurements: Measurements, phoneModel = ''): Measurements {
    if (!phoneModel) return measurements
    return Object.fromEntries(
        Object.entries(measurements).map(([patchId, rgb]) => [patchId, compensatePhoneMeasurement(rgb, phoneModel)]),
    )
}
