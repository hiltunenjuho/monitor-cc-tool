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

    it('returns the full neutral and primary verification pass regardless of prior measurements', () => {
        const queue = buildDynamicPatchQueue({
            red: { r: 255, g: 40, b: 40 },
            green: { r: 80, g: 255, b: 10 },
            blue: { r: 10, g: 80, b: 255 },
        })

        expect(queue.map((patch) => patch.id)).toEqual([
            'white',
            'near-white',
            'light-gray',
            'mid-gray',
            'red',
            'green',
            'blue',
        ])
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

    it('ignores primary patches and relies only on neutral patches', () => {
        const result = calibrate({
            red: { r: 255, g: 40, b: 40 },
            green: { r: 150, g: 255, b: 20 },
            blue: { r: 15, g: 65, b: 255 },
        })

        expect(result.settings.brightness).toEqual(DEFAULT_SETTINGS.brightness)
        expect(result.settings.contrast).toEqual(DEFAULT_SETTINGS.contrast)
    })

    it('balances high green neutral samples around the brightness and contrast baselines', () => {
        const result = calibrate({
            'mid-gray': { r: 90, g: 150, b: 90 },
            'light-gray': { r: 170, g: 230, b: 170 },
            'near-white': { r: 190, g: 250, b: 190 },
            white: { r: 200, g: 255, b: 200 },
        })
        const brightnessMean = Object.values(result.settings.brightness).reduce((sum, value) => sum + value, 0) / 3
        const contrastMean = Object.values(result.settings.contrast).reduce((sum, value) => sum + value, 0) / 3

        expect(result.settings.brightness.g).toBeLessThan(38)
        expect(result.settings.brightness.r).toBeGreaterThan(38)
        expect(result.settings.brightness.b).toBeGreaterThan(38)
        expect(result.settings.contrast.g).toBeLessThan(17)
        expect(result.settings.contrast.r).toBeGreaterThan(17)
        expect(result.settings.contrast.b).toBeGreaterThan(17)
        expect(brightnessMean).toBe(38)
        expect(contrastMean).toBe(17)
    })

    it('keeps unequal primary peaks from changing neutral slider settings', () => {
        const result = calibrate({
            red: { r: 180, g: 80, b: 10 },
            green: { r: 150, g: 255, b: 20 },
            blue: { r: 15, g: 65, b: 255 },
        })

        expect(result.settings.brightness).toEqual(DEFAULT_SETTINGS.brightness)
        expect(result.settings.contrast).toEqual(DEFAULT_SETTINGS.contrast)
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

    it('applies phone sensor compensation to strong neutral balance samples', () => {
        const measurements = { 'mid-gray': { r: 100, g: 150, b: 100 } }
        const uncompensated = calibrate(measurements)
        const compensated = calibrate(measurements, DEFAULT_SETTINGS, false, 'Samsung Galaxy S24')

        expect(compensated.settings.brightness).not.toEqual(uncompensated.settings.brightness)
    })

    it('ignores neutral noise below the 0.025 threshold', () => {
        const result = calibrate({ 'mid-gray': { r: 100, g: 102, b: 100 } })

        expect(result.settings.brightness).toEqual(DEFAULT_SETTINGS.brightness)
        expect(result.settings.contrast).toEqual(DEFAULT_SETTINGS.contrast)
    })

    it('enforces strict IGCC slider bounds on repeated extreme corrections', () => {
        const result = calibrate({
            'mid-gray': { r: 255, g: 0, b: 0 },
            white: { r: 255, g: 0, b: 0 },
        }, { brightness: { r: 46, g: 30, b: 30 }, contrast: { r: 25, g: 10, b: 10 } })

        Object.values(result.settings.brightness).forEach((value) => {
            expect(value).toBeGreaterThanOrEqual(30)
            expect(value).toBeLessThanOrEqual(46)
        })
        Object.values(result.settings.contrast).forEach((value) => {
            expect(value).toBeGreaterThanOrEqual(10)
            expect(value).toBeLessThanOrEqual(25)
        })
    })

    it('uses the documented Samsung green-bias multiplier', () => {
        expect(compensatePhoneMeasurement({ r: 200, g: 200, b: 200 }, 'Samsung Galaxy S24')).toEqual({
            r: 202,
            g: 195,
            b: 201,
        })
    })
})
