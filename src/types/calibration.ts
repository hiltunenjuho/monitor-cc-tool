export type RGB = { r: number; g: number; b: number }
export type Channel = keyof RGB
export type SliderGroup = 'brightness' | 'contrast'
export type SliderSettings = Record<SliderGroup, RGB>
export type Measurements = Record<string, RGB>

export type Patch = {
    id: string
    name: string
    target: RGB
    category: 'neutral' | 'primary' | 'secondary'
}

export type CalibrationResult = {
    settings: SliderSettings
    issues: string[]
    changed: string[]
    clipping: boolean
    crushing: boolean
}

export type PhoneSelection = {
    brandId: string
    seriesId: string
    modelId: string
}

export type SavedProfile = {
    name: string
    savedAt: string
    settings: SliderSettings
    phoneModel?: string
}
