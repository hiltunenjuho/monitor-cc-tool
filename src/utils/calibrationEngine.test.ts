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

    it('lifts red and blue brightness boldly to recover from dominant green bleed', () => {
        const result = calibrate({
            red: { r: 255, g: 85, b: 2 },
            blue: { r: 2, g: 85, b: 255 },
        })
        expect(result.settings.brightness.r).toBeGreaterThanOrEqual(44)
        expect(result.settings.brightness.b).toBeGreaterThanOrEqual(44)
        expect(result.settings.brightness.g).toBe(DEFAULT_SETTINGS.brightness.g)
        expect(result.settings.contrast.g).toBeLessThan(DEFAULT_SETTINGS.contrast.g)
    })

    it('shifts weak gray channels upward instead of lowering the highest channel', () => {
        const result = calibrate({ 'mid-gray': { r: 120, g: 105, b: 90 } })
        expect(result.settings.brightness.r).toBe(DEFAULT_SETTINGS.brightness.r)
        expect(result.settings.brightness.g).toBeGreaterThan(DEFAULT_SETTINGS.brightness.g)
        expect(result.settings.brightness.b).toBeGreaterThan(result.settings.brightness.g)
        expect(Object.values(result.settings.brightness).every((value) => value >= 38)).toBe(true)
    })

    it('only protects highlight detail when contrast is above the clipping threshold', () => {
        const measurements = { white: { r: 210, g: 210, b: 210 }, 'near-white': { r: 209, g: 209, b: 209 } }
        const defaultContrast = calibrate(measurements, DEFAULT_SETTINGS)
        const highContrast = calibrate(measurements, {
            brightness: { ...DEFAULT_SETTINGS.brightness },
            contrast: { r: 30, g: 30, b: 30 },
        })

        expect(defaultContrast.clipping).toBe(false)
        expect(highContrast.clipping).toBe(true)
        expect(highContrast.settings.contrast).toEqual({ r: 28, g: 28, b: 28 })
    })

    it('boosts every brightness slider by 8 when highlights are not clipping', () => {
        const result = calibrate({}, DEFAULT_SETTINGS, true)
        expect(result.settings.brightness).toEqual({ r: 46, g: 46, b: 46 })
        expect(result.settings.contrast).toEqual({ r: 20, g: 20, b: 20 })
    })

    it('applies phone sensor compensation when a phone profile is provided', () => {
        const measurements = { 'mid-gray': { r: 130, g: 110, b: 90 } }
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
