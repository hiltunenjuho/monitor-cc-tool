import type { Measurements, RGB } from '../types/calibration'

export type PhoneSensorProfile = {
    id: string
    label: string
    multipliers: RGB
    shadowLift: number
}

export type PhoneModel = PhoneSensorProfile & {
    aliases: string[]
}

export type PhoneSeries = {
    id: string
    label: string
    models: PhoneModel[]
}

export type PhoneBrand = {
    id: string
    label: string
    series: PhoneSeries[]
}

const model = (id: string, label: string, r: number, g: number, b: number, shadowLift = 0, aliases: string[] = []): PhoneModel => ({
    id,
    label,
    multipliers: { r, g, b },
    shadowLift,
    aliases: [label, ...aliases],
})

export const PHONE_BRANDS: PhoneBrand[] = [
    {
        id: 'apple', label: 'Apple', series: [
            {
                id: 'apple-16-17', label: 'iPhone 16 / 17 Series', models: [
                    model('iphone-17-pro', 'iPhone 17 Pro / 17 Pro Max', 0.99, 1, 1.012),
                    model('iphone-17', 'iPhone 17 / 17 Plus', 0.99, 1, 1.01),
                    model('iphone-16-pro', 'iPhone 16 Pro / 16 Pro Max', 0.988, 1, 1.016),
                    model('iphone-16', 'iPhone 16 / 16 Plus / 16e', 0.987, 1, 1.018),
                ]
            },
            {
                id: 'apple-14-15', label: 'iPhone 14 / 15 Series', models: [
                    model('iphone-15-pro', 'iPhone 15 Pro / 15 Pro Max', 0.985, 1, 1.02),
                    model('iphone-15', 'iPhone 15 / 15 Plus', 0.986, 1, 1.018),
                    model('iphone-14-pro', 'iPhone 14 Pro / 14 Pro Max', 0.987, 0.998, 1.016),
                    model('iphone-14', 'iPhone 14 / 14 Plus', 0.988, 0.998, 1.015),
                ]
            },
            {
                id: 'apple-11-13-se', label: 'iPhone 11-13 & SE', models: [
                    model('iphone-13-pro', 'iPhone 13 Pro / 13 Pro Max', 0.982, 1, 1.022),
                    model('iphone-13', 'iPhone 13 / 13 mini', 0.985, 1, 1.02),
                    model('iphone-12', 'iPhone 12 / 12 Pro / 12 mini', 0.985, 1, 1.018),
                    model('iphone-11-se', 'iPhone 11 / SE (2nd & 3rd Gen)', 0.98, 1, 1.02),
                ]
            },
        ],
    },
    {
        id: 'samsung', label: 'Samsung', series: [
            {
                id: 'samsung-24-26', label: 'Galaxy S24 / S25 / S26 Flagships', models: [
                    model('galaxy-s25-ultra', 'Galaxy S25 Ultra / S26 Ultra', 1.008, 0.978, 1.006),
                    model('galaxy-s25', 'Galaxy S25 / S25+ / S26', 1.008, 0.978, 1.005),
                    model('galaxy-s24-ultra', 'Galaxy S24 Ultra', 1.01, 0.975, 1.005, 0, ['Samsung Galaxy S24']),
                    model('galaxy-s24', 'Galaxy S24 / S24+ / S24 FE', 1.01, 0.975, 1.005),
                ]
            },
            {
                id: 'samsung-s21-23', label: 'Galaxy S21-S23 Series', models: [
                    model('galaxy-s23-ultra', 'Galaxy S23 Ultra', 1.012, 0.974, 1.005),
                    model('galaxy-s23', 'Galaxy S23 / S23+ / S23 FE', 1.011, 0.975, 1.004),
                    model('galaxy-s22', 'Galaxy S22 / S22+ / S22 Ultra', 1.01, 0.974, 1.006),
                    model('galaxy-s21', 'Galaxy S21 / S21+ / S21 Ultra / S21 FE', 1.01, 0.975, 1.006),
                ]
            },
            {
                id: 'samsung-a5-a3', label: 'Galaxy A5x / A3x Midrange', models: [
                    model('galaxy-a55-a56', 'Galaxy A55 / A56', 1.008, 0.98, 1.004),
                    model('galaxy-a53-a54', 'Galaxy A53 / A54', 1.009, 0.98, 1.004),
                    model('galaxy-a35-a36', 'Galaxy A35 / A36', 1.008, 0.982, 1.003),
                    model('galaxy-a33-a34', 'Galaxy A33 / A34', 1.01, 0.98, 1.005),
                ]
            },
            {
                id: 'samsung-a-m', label: 'Galaxy A2x / A1x / M Series', models: [
                    model('galaxy-a25-a26', 'Galaxy A25 / A26', 1.005, 0.985, 1.002),
                    model('galaxy-a23-a24', 'Galaxy A23 / A24', 1.005, 0.985, 1.002),
                    model('galaxy-a14-a17', 'Galaxy A14 / A15 / A16 / A17', 1.004, 0.987, 1.001),
                    model('galaxy-m', 'Galaxy M34 / M35 / M54 / M55', 1.005, 0.984, 1.002),
                ]
            },
            {
                id: 'samsung-fold-flip', label: 'Galaxy Z Fold / Flip', models: [
                    model('galaxy-fold', 'Galaxy Z Fold5 / Fold6 / Fold7', 1.01, 0.977, 1.005),
                    model('galaxy-flip', 'Galaxy Z Flip5 / Flip6 / Flip7', 1.01, 0.978, 1.005),
                ]
            },
        ],
    },
    {
        id: 'google', label: 'Google', series: [
            {
                id: 'pixel-9-10', label: 'Pixel 9 / 10 Series', models: [
                    model('pixel-10', 'Pixel 10 / 10 Pro / 10 Pro XL', 1, 0.998, 1, 0.022),
                    model('pixel-9-pro', 'Pixel 9 Pro / 9 Pro XL / 9 Pro Fold', 1, 0.998, 1, 0.022),
                    model('pixel-9', 'Pixel 9 / 9a', 1, 0.999, 1, 0.024),
                ]
            },
            {
                id: 'pixel-8', label: 'Pixel 8 Series', models: [
                    model('pixel-8-pro', 'Pixel 8 Pro', 1, 1, 1, 0.025),
                    model('pixel-8', 'Pixel 8 / 8a', 1, 1, 1, 0.025),
                ]
            },
            {
                id: 'pixel-6-7', label: 'Pixel 6 / 7 Series', models: [
                    model('pixel-7', 'Pixel 7 Pro / 7 / 7a', 1, 1, 1, 0.025),
                    model('pixel-6', 'Pixel 6 Pro / 6 / 6a', 1, 0.998, 1, 0.028),
                ]
            },
        ],
    },
    {
        id: 'oneplus', label: 'OnePlus', series: [
            {
                id: 'oneplus-number', label: 'Flagship Number Series', models: [
                    model('oneplus-13', 'OnePlus 13 / 13R', 1.002, 0.994, 1.004, 0.01),
                    model('oneplus-12', 'OnePlus 12 / 12R', 1.003, 0.993, 1.004, 0.01),
                    model('oneplus-11', 'OnePlus 11 / 10 Pro', 1.004, 0.992, 1.004, 0.012),
                ]
            },
            {
                id: 'oneplus-nord', label: 'Nord Series', models: [
                    model('oneplus-nord-4', 'OnePlus Nord 4 / Nord 5', 1.002, 0.995, 1.003, 0.008),
                    model('oneplus-nord-3', 'OnePlus Nord 3 / Nord CE 4 / Nord CE 3', 1.003, 0.994, 1.003, 0.01),
                ]
            },
        ],
    },
    {
        id: 'xiaomi-redmi-poco', label: 'Xiaomi / Redmi / Poco', series: [
            {
                id: 'xiaomi-flagship', label: 'Xiaomi Flagships', models: [
                    model('xiaomi-15', 'Xiaomi 14 / 14 Ultra / 15 / 15 Pro', 1.002, 0.994, 1.006, 0.01),
                    model('xiaomi-13', 'Xiaomi 13 / 13 Pro / 13T / 14T', 1.003, 0.993, 1.006, 0.012),
                ]
            },
            {
                id: 'redmi-note', label: 'Redmi Note Series', models: [
                    model('redmi-note-13-14', 'Redmi Note 13 Pro / 14 Pro / 14 Pro+', 1.004, 0.992, 1.008, 0.012),
                    model('redmi-note-12-14', 'Redmi Note 12 / 13 / 14 (4G & 5G)', 1.005, 0.991, 1.007, 0.012),
                ]
            },
            {
                id: 'poco', label: 'Poco Series', models: [
                    model('poco-f', 'Poco F5 / F6 / F6 Pro / F7', 1.003, 0.993, 1.006, 0.01),
                    model('poco-x', 'Poco X5 Pro / X6 / X6 Pro / X7', 1.004, 0.992, 1.006, 0.012),
                ]
            },
        ],
    },
    {
        id: 'motorola', label: 'Motorola', series: [
            {
                id: 'motorola', label: 'Motorola', models: [
                    model('motorola-edge', 'Motorola Edge 40 / 50 / 60 Pro', 1.002, 0.996, 1.003, 0.006),
                    model('motorola-razr', 'Motorola Razr 40 / 50 / 60 Ultra', 1.001, 0.996, 1.003, 0.006),
                    model('moto-g', 'Moto G54 / G55 / G84 / G85', 1.002, 0.995, 1.003, 0.008),
                ]
            },
        ],
    },
    {
        id: 'nothing', label: 'Nothing / CMF', series: [
            {
                id: 'nothing-phone', label: 'Nothing Phone', models: [
                    model('nothing-phone-2-3', 'Nothing Phone (2) / Phone (3)', 0.998, 1, 1.004, 0.006),
                    model('nothing-phone-2a-cmf', 'Nothing Phone (2a) / Phone (2a) Plus / CMF Phone 1', 0.999, 1, 1.003, 0.008),
                ]
            },
        ],
    },
    {
        id: 'sony', label: 'Sony', series: [
            {
                id: 'sony-xperia', label: 'Sony Xperia', models: [
                    model('sony-xperia-1-5', 'Sony Xperia 1 V / 1 VI / 5 V', 1, 1, 1.002, 0.004),
                ]
            },
        ],
    },
    {
        id: 'honor', label: 'Honor', series: [
            {
                id: 'honor-magic', label: 'Honor Magic', models: [
                    model('honor-magic', 'Honor Magic5 / Magic6 / Magic7 Pro', 1.003, 0.994, 1.006, 0.01),
                ]
            },
            {
                id: 'honor-number', label: 'Honor Number Series', models: [
                    model('honor-90-200', 'Honor 90 / 200 / 200 Pro', 1.003, 0.995, 1.005, 0.008),
                ]
            },
        ],
    },
    {
        id: 'generic', label: 'Generic / Other', series: [
            {
                id: 'generic-standard', label: 'Standard Sensor', models: [
                    model('generic-standard', 'Generic Neutral Camera Sensor (Auto / Unlisted Phone)', 1, 1, 1),
                ]
            },
        ],
    },
]

const legacyProfiles = {
    apple: model('apple', 'Apple iPhone', 0.985, 1, 1.02),
    samsung: model('samsung', 'Samsung Galaxy / Android OLED', 1.01, 0.975, 1.005),
    pixel: model('pixel', 'Google Pixel', 1, 1, 1, 0.025),
    other: model('other', 'Other Android phone', 1, 0.995, 1),
    generic: model('generic', 'Generic / Other', 1, 1, 1),
} satisfies Record<string, PhoneSensorProfile>

export const PHONE_SENSOR_PROFILES = legacyProfiles

const allModels = PHONE_BRANDS.flatMap((brand) => brand.series.flatMap((series) => series.models))

export function resolvePhoneSensorProfile(phoneModel = ''): PhoneSensorProfile {
    const normalized = phoneModel.toLowerCase().trim()
    const exact = allModels.find((profile) => profile.aliases.some((alias) => alias.toLowerCase() === normalized))
    if (exact) return exact
    if (normalized.includes('iphone') || normalized.includes('apple')) return PHONE_SENSOR_PROFILES.apple
    if (normalized.includes('samsung') || normalized.includes('galaxy')) return PHONE_SENSOR_PROFILES.samsung
    if (normalized.includes('pixel') || normalized.includes('google')) return PHONE_SENSOR_PROFILES.pixel
    if (/oneplus|xiaomi|motorola|android|redmi|poco|nothing|honor|sony|huawei/.test(normalized)) return PHONE_SENSOR_PROFILES.other
    return PHONE_SENSOR_PROFILES.generic
}

export function compensatePhoneMeasurement(rgb: RGB, phoneModel = ''): RGB {
    const profile = resolvePhoneSensorProfile(phoneModel)
    const compensate = (value: number) => {
        const shadowCorrection = value < 96 ? profile.shadowLift * (96 - value) : 0
        return Math.max(0, Math.min(255, Math.round(value - shadowCorrection)))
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
