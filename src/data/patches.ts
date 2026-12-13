import type { Patch } from '../types/calibration'

export const patches: Patch[] = [
    { id: 'white', name: 'Pure White', target: { r: 255, g: 255, b: 255 }, category: 'neutral' },
    { id: 'light-gray', name: 'Light Gray', target: { r: 200, g: 200, b: 200 }, category: 'neutral' },
    { id: 'mid-gray', name: '50% Gray', target: { r: 128, g: 128, b: 128 }, category: 'neutral' },
    { id: 'dark-gray', name: 'Dark Gray', target: { r: 64, g: 64, b: 64 }, category: 'neutral' },
    { id: 'near-black', name: 'Near-Black', target: { r: 16, g: 16, b: 16 }, category: 'neutral' },
    { id: 'black', name: 'Pure Black', target: { r: 0, g: 0, b: 0 }, category: 'neutral' },
    { id: 'near-white', name: 'Near-White', target: { r: 242, g: 242, b: 242 }, category: 'neutral' },
    { id: 'red', name: 'Pure Red', target: { r: 255, g: 0, b: 0 }, category: 'primary' },
    { id: 'green', name: 'Pure Green', target: { r: 0, g: 255, b: 0 }, category: 'primary' },
    { id: 'blue', name: 'Pure Blue', target: { r: 0, g: 0, b: 255 }, category: 'primary' },
    { id: 'cyan', name: 'Cyan', target: { r: 0, g: 255, b: 255 }, category: 'secondary' },
    { id: 'magenta', name: 'Magenta', target: { r: 255, g: 0, b: 255 }, category: 'secondary' },
    { id: 'yellow', name: 'Yellow', target: { r: 255, g: 255, b: 0 }, category: 'secondary' },
]

export const refinementPatchIds = [
    'white',
    'mid-gray',
    'dark-gray',
    'near-black',
    'near-white',
    'red',
    'green',
    'blue',
]

export const refinementPatches = patches.filter((patch) => refinementPatchIds.includes(patch.id))
