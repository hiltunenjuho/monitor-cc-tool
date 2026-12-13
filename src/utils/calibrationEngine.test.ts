import { describe, expect, it } from 'vitest'
import { calibrate, DEFAULT_SETTINGS } from './calibrationEngine'
import { compensatePhoneMeasurement } from './phoneProfiles'

describe('calibrate', () => {
    it('always clamps all slider values to the 0-100 range', () => {
        const result = calibrate(
            { 'dark-gray': { r: 255, g: 0, b: 0 }, 'mid-gray': { r: 255, g: 0, b: 0 } },
            { brightness: { r: 100, g: 0, b: 0 }, contrast: { r: 100, g: 0, b: 0 } },
        )
        Object.values(result.settings).forEach((group) => {
            Object.values(group).forEach((value) => expect(value).toBeGreaterThanOrEqual(0))
            Object.values(group).forEach((value) => expect(value).toBeLessThanOrEqual(100))
        })
    })

    it('corrects an unbalanced gray by damped channel adjustments', () => {
        const result = calibrate({ 'mid-gray': { r: 120, g: 105, b: 90 }, 'dark-gray': { r: 60, g: 52, b: 45 } })
        expect(result.settings.brightness).toEqual({ r: 34, g: 38, b: 42 })
    })

    it('protects highlight detail when near-white is clipped into white', () => {
        const result = calibrate(
            { white: { r: 210, g: 210, b: 210 }, 'near-white': { r: 209, g: 209, b: 209 } },
            DEFAULT_SETTINGS,
        )
        expect(result.clipping).toBe(true)
        expect(result.settings.contrast).toEqual({ r: 15, g: 15, b: 15 })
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
