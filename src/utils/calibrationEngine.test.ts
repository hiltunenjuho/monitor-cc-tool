import { describe, expect, it } from 'vitest'
import { patches } from '../data/patches'
import { buildDynamicPatchQueue, calibrate, DEFAULT_SETTINGS } from './calibrationEngine'
import { compensatePhoneMeasurement } from './phoneProfiles'

describe('patch set', () => {
    it('uses only the focused 9-patch bright and midtone sequence', () => {
        expect(patches.map((patch) => patch.id)).toEqual([
            'white',
            'near-white',
            'light-gray',
            'mid-gray',
            'red',
            'green',
            'blue',
            'cyan',
            'magenta',
        ])
    })

    it('always keeps the four neutral verification patches and at most three ranked color patches', () => {
        const queue = buildDynamicPatchQueue({
            red: { r: 255, g: 40, b: 40 },
            green: { r: 80, g: 255, b: 10 },
            blue: { r: 10, g: 80, b: 255 },
            cyan: { r: 80, g: 255, b: 255 },
            magenta: { r: 255, g: 80, b: 255 },
        })
        expect(queue.slice(0, 4).map((patch) => patch.id)).toEqual(['white', 'near-white', 'light-gray', 'mid-gray'])
        expect(queue.length).toBeLessThanOrEqual(7)
    })
})

describe('calibrate', () => {
    it('always clamps all slider values to the 0-100 range', () => {
        const result = calibrate(
            { 'mid-gray': { r: 255, g: 0, b: 0 }, white: { r: 255, g: 0, b: 0 } },
            { brightness: { r: 100, g: 0, b: 0 }, contrast: { r: 100, g: 0, b: 0 } },
        )
        Object.values(result.settings).forEach((group) => {
            Object.values(group).forEach((value) => expect(value).toBeGreaterThanOrEqual(0))
            Object.values(group).forEach((value) => expect(value).toBeLessThanOrEqual(100))
        })
    })

    it('splits dominant green bleed into a zero-sum channel correction', () => {
        const result = calibrate({
            red: { r: 255, g: 85, b: 2 },
            blue: { r: 2, g: 85, b: 255 },
        })
        const brightnessMean = Object.values(result.settings.brightness).reduce((sum, value) => sum + value, 0) / 3
        const contrastMean = Object.values(result.settings.contrast).reduce((sum, value) => sum + value, 0) / 3

        expect(result.settings.brightness.g).toBeLessThan(38)
        expect(result.settings.brightness.r).toBeGreaterThan(38)
        expect(result.settings.brightness.b).toBeGreaterThan(38)
        expect(result.settings.contrast.g).toBeLessThan(17)
        expect(brightnessMean).toBe(38)
        expect(contrastMean).toBe(17)
    })

    it('balances neutral gray symmetrically around the brightness baseline', () => {
        const result = calibrate({ 'mid-gray': { r: 120, g: 105, b: 90 } })
        const brightnessMean = Object.values(result.settings.brightness).reduce((sum, value) => sum + value, 0) / 3

        expect(result.settings.brightness.r).toBeLessThan(38)
        expect(result.settings.brightness.g).toBe(38)
        expect(result.settings.brightness.b).toBeGreaterThan(38)
        expect(brightnessMean).toBe(38)
    })

    it('does not apply a final luminance boost when highlights are clipped', () => {
        const measurements = { white: { r: 210, g: 210, b: 210 }, 'near-white': { r: 209, g: 209, b: 209 } }
        const result = calibrate(measurements, DEFAULT_SETTINGS, true)

        expect(result.clipping).toBe(true)
        expect(result.settings.brightness).toEqual(DEFAULT_SETTINGS.brightness)
        expect(result.settings.contrast).toEqual(DEFAULT_SETTINGS.contrast)
    })

    it('boosts every slider equally by a controlled final luminance step', () => {
        const result = calibrate({}, DEFAULT_SETTINGS, true)
        expect(result.settings.brightness).toEqual({ r: 43, g: 43, b: 43 })
        expect(result.settings.contrast).toEqual({ r: 19, g: 19, b: 19 })
    })

    it('applies phone sensor compensation near the bleed threshold', () => {
        const measurements = { red: { r: 255, g: 50.8, b: 0 } }
        const uncompensated = calibrate(measurements)
        const compensated = calibrate(measurements, DEFAULT_SETTINGS, false, 'Apple iPhone 15 Pro')

        expect(compensated.settings.brightness).not.toEqual(uncompensated.settings.brightness)
    })

    it('uses the documented Samsung green-bias multiplier', () => {
        expect(compensatePhoneMeasurement({ r: 200, g: 200, b: 200 }, 'Samsung Galaxy S24')).toEqual({
            r: 202,
            g: 195,
            b: 201,
        })
    })
})
