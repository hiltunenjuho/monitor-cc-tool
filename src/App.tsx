import { useEffect, useMemo, useState } from 'react'
import {
    ArrowLeft,
    Check,
    CheckCircle2,
    Clipboard,
    Copy,
    Expand,
    RotateCcw,
    SlidersHorizontal,
} from 'lucide-react'
import { patches } from './data/patches'
import type { CalibrationResult, Channel, Measurements, RGB, SavedProfile, SliderSettings } from './types/calibration'
import { buildDynamicPatchQueue, calibrate, DEFAULT_SETTINGS, neutralDeviation, patchRatioDeviation } from './utils/calibrationEngine'

type Phase = 'setup' | 'measurement' | 'settings' | 'satisfaction' | 'final'
type PassMode = 'full' | 'dynamic'

const channels: Channel[] = ['r', 'g', 'b']
const channelNames: Record<Channel, string> = { r: 'Red', g: 'Green', b: 'Blue' }
const channelClass: Record<Channel, string> = { r: 'bg-red-500', g: 'bg-emerald-500', b: 'bg-blue-500' }
const storageKey = 'display-color-calibration-profiles'
const emptyInput = { r: '', g: '', b: '' }
const checklistItems = [
    'Make the room dark by turning off all nearby lights.',
    'Disable Windows Night Light and other display effects.',
    'Set physical monitor brightness to 100% and use Standard or sRGB mode.',
    'Verify Windows Color Management uses the default sRGB IEC61966-2.1 profile.',
    'Reset IGCC to Brightness 38/38/38 and Contrast 17/17/17.',
    'Hold the phone about 50 cm away, perpendicular to the screen, with no white-reference lock.',
]

function loadProfiles(): SavedProfile[] {
    try {
        return JSON.parse(localStorage.getItem(storageKey) ?? '[]') as SavedProfile[]
    } catch {
        return []
    }
}

function cloneSettings(settings: SliderSettings): SliderSettings {
    return { brightness: { ...settings.brightness }, contrast: { ...settings.contrast } }
}

function FullscreenButton() {
    const [active, setActive] = useState(Boolean(document.fullscreenElement))

    useEffect(() => {
        const update = () => setActive(Boolean(document.fullscreenElement))
        document.addEventListener('fullscreenchange', update)
        return () => document.removeEventListener('fullscreenchange', update)
    }, [])

    async function toggle() {
        if (document.fullscreenElement) await document.exitFullscreen()
        else await document.documentElement.requestFullscreen()
    }

    return (
        <button className="icon-button" onClick={toggle} title={active ? 'Exit fullscreen (F11)' : 'Enter fullscreen (F11)'} aria-label={active ? 'Exit fullscreen' : 'Enter fullscreen'}>
            <Expand size={17} />
        </button>
    )
}

function TargetChannels({ target }: { target: RGB }) {
    return (
        <div className="space-y-2.5" aria-label="Target RGB values">
            {channels.map((channel) => (
                <div key={channel} className="grid grid-cols-[44px_1fr_30px] items-center gap-2 text-[11px]">
                    <span className="font-semibold text-white/70">{channelNames[channel]}</span>
                    <div className="h-1.5 overflow-hidden bg-white/10">
                        <div className={`h-full ${channelClass[channel]}`} style={{ width: `${(target[channel] / 255) * 100}%` }} />
                    </div>
                    <span className="text-right font-mono text-white">{target[channel]}</span>
                </div>
            ))}
        </div>
    )
}

function SettingsTable({ result, previous }: { result: CalibrationResult; previous: SliderSettings }) {
    return (
        <div className="border border-white/10 bg-black/20">
            <div className="grid grid-cols-[100px_repeat(3,1fr)] border-b border-white/10 px-3 py-2 text-[10px] font-semibold uppercase text-white/45">
                <span>IGCC Slider</span><span>Red</span><span>Green</span><span>Blue</span>
            </div>
            {(['brightness', 'contrast'] as const).map((group) => (
                <div key={group} className="grid grid-cols-[100px_repeat(3,1fr)] items-center px-3 py-3 text-sm even:bg-white/[0.03]">
                    <span className="font-medium capitalize text-white/75">{group}</span>
                    {channels.map((channel) => {
                        const key = `${group}-${channel}`
                        const changed = result.changed.includes(key)
                        return (
                            <span key={channel} className={changed ? 'rounded-sm border border-lime-300/30 bg-lime-300/10 px-2 py-1 font-mono font-bold text-lime-300' : 'font-mono text-white'}>
                                {changed ? `${previous[group][channel]} → ${result.settings[group][channel]}` : result.settings[group][channel]}
                            </span>
                        )
                    })}
                </div>
            ))}
        </div>
    )
}

export default function App() {
    const [phase, setPhase] = useState<Phase>('setup')
    const [monitorName, setMonitorName] = useState('')
    const [boost, setBoost] = useState(false)
    const [checked, setChecked] = useState<boolean[]>(checklistItems.map(() => false))
    const [loadedProfileName, setLoadedProfileName] = useState<string | null>(null)
    const [profiles, setProfiles] = useState<SavedProfile[]>(loadProfiles)
    const [mode, setMode] = useState<PassMode>('full')
    const [passCount, setPassCount] = useState(1)
    const [activePatches, setActivePatches] = useState(patches)
    const [repeatCurrentPatch, setRepeatCurrentPatch] = useState(false)
    const [patchIndex, setPatchIndex] = useState(0)
    const [input, setInput] = useState(emptyInput)
    const [measurements, setMeasurements] = useState<Measurements>({})
    const [settings, setSettings] = useState<SliderSettings>(cloneSettings(DEFAULT_SETTINGS))
    const [previousSettings, setPreviousSettings] = useState<SliderSettings>(cloneSettings(DEFAULT_SETTINGS))
    const [result, setResult] = useState<CalibrationResult | null>(null)
    const [copied, setCopied] = useState(false)

    const patch = activePatches[patchIndex] ?? patches[0]
    const dynamicChecklistItems = useMemo(() => {
        if (!loadedProfileName) return checklistItems
        const next = [...checklistItems]
        next[4] = `Verify IGCC matches saved "${loadedProfileName}" values: Brightness (${settings.brightness.r}/${settings.brightness.g}/${settings.brightness.b}), Contrast (${settings.contrast.r}/${settings.contrast.g}/${settings.contrast.b}) (do NOT reset to defaults).`
        return next
    }, [loadedProfileName, settings])
    const isComplete = checked.every(Boolean)
    const measuredRgb: RGB = {
        r: Math.max(0, Math.min(255, Number(input.r) || 0)),
        g: Math.max(0, Math.min(255, Number(input.g) || 0)),
        b: Math.max(0, Math.min(255, Number(input.b) || 0)),
    }
    const ratioScore = useMemo(() => {
        const target = patch.target
        const targetMean = (target.r + target.g + target.b) / 3 || 1
        const measuredMean = (measuredRgb.r + measuredRgb.g + measuredRgb.b) / 3 || 1
        return Math.max(...channels.map((channel) => {
            const targetRatio = target[channel] / targetMean
            const measuredRatio = measuredRgb[channel] / measuredMean
            return Math.abs(measuredRatio - targetRatio) * 100
        }))
    }, [input, patch])

    const canvasColor = phase === 'measurement'
        ? `rgb(${patch.target.r}, ${patch.target.g}, ${patch.target.b})`
        : 'rgb(14, 15, 17)'

    function beginPass(nextMode: PassMode) {
        setMode(nextMode)
        setPatchIndex(0)
        setInput(emptyInput)
        setRepeatCurrentPatch(false)
        if (nextMode === 'full') {
            setPassCount(1)
            setActivePatches(patches)
        }
        setPhase('measurement')
    }

    function submitMeasurement() {
        if (channels.some((channel) => input[channel] === '')) return
        const updated = { ...measurements, [patch.id]: measuredRgb }
        setMeasurements(updated)

        if (mode === 'dynamic') {
            if (patchRatioDeviation(patch.target, measuredRgb) > 0.045) {
                const oldSettings = cloneSettings(settings)
                const immediate = calibrate(updated, settings, false)
                if (immediate.changed.length > 0) {
                    setPreviousSettings(oldSettings)
                    setResult(immediate)
                    setSettings(immediate.settings)
                    setRepeatCurrentPatch(true)
                    setPhase('settings')
                    return
                }
            }

            if (patchIndex < activePatches.length - 1) {
                setPatchIndex((index) => index + 1)
                setInput(emptyInput)
                return
            }

            const oldSettings = cloneSettings(settings)
            const next = calibrate(updated, settings, false)
            setPreviousSettings(oldSettings)
            setResult(next)
            setSettings(next.settings)
            setPhase(next.changed.length > 0 ? 'settings' : 'satisfaction')
            return
        }

        if (patchIndex < activePatches.length - 1) {
            setPatchIndex((index) => index + 1)
            setInput(emptyInput)
            return
        }

        const oldSettings = cloneSettings(settings)
        const next = calibrate(updated, settings, boost)
        setPreviousSettings(oldSettings)
        setResult(next)
        setSettings(next.settings)
        setPhase('settings')
    }

    function backMeasurement() {
        if (patchIndex === 0) return
        const previousPatch = activePatches[patchIndex - 1]
        const existing = measurements[previousPatch.id]
        setPatchIndex((index) => index - 1)
        setInput(existing ? { r: String(existing.r), g: String(existing.g), b: String(existing.b) } : emptyInput)
    }

    function loadProfile(profile: SavedProfile) {
        setMonitorName(profile.name)
        setLoadedProfileName(profile.name)
        setChecked(checklistItems.map(() => false))
        setSettings(cloneSettings(profile.settings))
        setPreviousSettings(cloneSettings(profile.settings))
    }

    function continueAfterSettings() {
        if (repeatCurrentPatch) {
            setRepeatCurrentPatch(false)
            setMode('dynamic')
            setInput(emptyInput)
            setPhase('measurement')
            return
        }

        setPassCount((count) => count + 1)
        const nextPatches = buildDynamicPatchQueue(measurements)
        setActivePatches(nextPatches)
        setPatchIndex(0)
        setInput(emptyInput)
        setRepeatCurrentPatch(false)
        setMode('dynamic')
        setPhase('measurement')
    }

    function increaseBrightness() {
        const oldSettings = cloneSettings(settings)
        const next = calibrate(measurements, settings, true)
        setPreviousSettings(oldSettings)
        setSettings(next.settings)
        setResult(next)
        setPhase('settings')
    }

    function saveProfile() {
        const profile: SavedProfile = {
            name: monitorName.trim() || `Monitor ${profiles.length + 1}`,
            savedAt: new Date().toISOString(),
            settings,
        }
        const nextProfiles = [...profiles.filter((item) => item.name !== profile.name), profile]
        localStorage.setItem(storageKey, JSON.stringify(nextProfiles))
        setProfiles(nextProfiles)
        setMonitorName(profile.name)
        setPhase('final')
    }

    async function copySettings() {
        const text = [
            `Display Color Calibration - ${monitorName || 'Monitor'}`,
            `Brightness: R ${settings.brightness.r}, G ${settings.brightness.g}, B ${settings.brightness.b}`,
            `Contrast: R ${settings.contrast.r}, G ${settings.contrast.g}, B ${settings.contrast.b}`,
        ].join('\n')
        await navigator.clipboard.writeText(text)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1800)
    }

    function reset() {
        setPhase('setup')
        setMonitorName('')
        setBoost(false)
        setChecked(checklistItems.map(() => false))
        setLoadedProfileName(null)
        setMode('full')
        setPassCount(1)
        setActivePatches(patches)
        setRepeatCurrentPatch(false)
        setPatchIndex(0)
        setInput(emptyInput)
        setMeasurements({})
        setSettings(cloneSettings(DEFAULT_SETTINGS))
        setPreviousSettings(cloneSettings(DEFAULT_SETTINGS))
        setResult(null)
    }

    return (
        <main className="relative h-screen w-screen overflow-hidden text-white" style={{ backgroundColor: canvasColor }}>
            <div className="absolute left-0 top-0 z-20 h-full w-full max-w-[360px] overflow-y-auto border-r border-white/10 bg-[rgba(10,11,13,0.94)] shadow-2xl backdrop-blur-xl">
                <header className="sticky top-0 z-30 flex items-start justify-between border-b border-white/10 bg-[rgba(10,11,13,0.94)] px-5 py-4 backdrop-blur-xl">
                    <div>
                        <h1 className="mt-0.5 text-base font-semibold">Monitor Color Calibration Tool</h1>
                        <p className="text-[10px] font-semibold text-lime-300">© 2026 | JUHO HILTUNEN</p>
                    </div>
                    <FullscreenButton />
                </header>

                {phase === 'setup' && (
                    <div className="space-y-6 p-5">
                        <section>
                            <label className="field-label" htmlFor="monitor-name">Monitor name <span className="text-white/30">Optional</span></label>
                            <input id="monitor-name" className="field" value={monitorName} onChange={(event) => setMonitorName(event.target.value)} placeholder="e.g. Studio display" />
                            {profiles.length > 0 && (
                                <select className="field mt-2" value="" onChange={(event) => {
                                    const profile = profiles.find((item) => item.name === event.target.value)
                                    if (profile) loadProfile(profile)
                                }} aria-label="Load saved profile">
                                    <option value="">Load saved profile</option>
                                    {profiles.map((profile) => <option key={profile.name} value={profile.name}>{profile.name}</option>)}
                                </select>
                            )}
                        </section>

                        <section>
                            <div className="mb-3 flex items-end justify-between">
                                <div>
                                    <p className="eyebrow">Before measuring</p>
                                    <h2 className="text-sm font-semibold">Setup checklist</h2>
                                </div>
                                <div className="flex items-center gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setChecked(dynamicChecklistItems.map(() => true))}
                                        className="text-[11px] font-semibold underline underline-offset-2 text-lime-300/80 transition hover:text-lime-300"
                                    >
                                        Check all
                                    </button>
                                    <span className="font-mono text-[11px] text-white/40">{checked.filter(Boolean).length}/{checked.length}</span>
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                {dynamicChecklistItems.map((item, index) => (
                                    <label key={item} className={`check-row ${checked[index] ? 'border-lime-300/30 bg-lime-300/[0.06]' : ''}`}>
                                        <input className="sr-only" type="checkbox" checked={checked[index]} onChange={() => setChecked((items) => items.map((item, itemIndex) => itemIndex === index ? !item : item))} />
                                        <span className={`check-box ${checked[index] ? 'border-lime-300 bg-lime-300 text-black' : ''}`}>{checked[index] && <Check size={12} strokeWidth={3} />}</span>
                                        <span className="text-xs leading-relaxed text-white/70">{item}</span>
                                    </label>
                                ))}
                            </div>
                        </section>

                        <section>
                            <p className="field-label">Boost overall screen brightness? <span className="block normal-case text-white/35">Useful for dim laptop displays.</span></p>
                            <div className="grid grid-cols-2 bg-white/[0.05] p-1 my-1">
                                {[false, true].map((value) => (
                                    <button key={String(value)} className={`segment ${boost === value ? 'bg-white text-black' : 'text-white/50'}`} onClick={() => setBoost(value)}>{value ? 'Yes' : 'No'}</button>
                                ))}
                            </div>
                            <p className="field-label"><span className="block normal-case text-white/35">If your display is already bright enough, select "No" for best contrast and color accuracy.</span></p>
                        </section>

                        <button className="primary-button w-full" disabled={!isComplete} onClick={() => beginPass('full')}>
                            {isComplete ? 'Begin measurement' : 'Complete checklist to continue'}
                        </button>
                    </div>
                )}

                {phase === 'measurement' && (
                    <div className="space-y-5 p-5">
                        <div className="flex items-center justify-between">
                            <p className="eyebrow">{mode === 'full' ? 'Measurement pass' : `Dynamic pass ${passCount}`}</p>
                            <span className="font-mono text-xs text-white/45">{patchIndex + 1} / {activePatches.length}</span>
                        </div>
                        <div className="h-1 bg-white/10"><div className="h-full bg-lime-300" style={{ width: `${((patchIndex + 1) / activePatches.length) * 100}%` }} /></div>
                        <section>
                            <p className="text-[10px] uppercase text-white/40">Target patch</p>
                            <h2 className="mt-1 text-xl font-semibold">{patch.name}</h2>
                            <p className="mt-1 text-xs leading-relaxed text-white/45">Point the phone meter at the clear center/right area, then enter its three readings.</p>
                        </section>
                        <TargetChannels target={patch.target} />

                        <section className="border-y border-white/10 py-4">
                            <div className="mb-2 flex justify-between text-[10px] uppercase text-white/40">
                                <span>Live ratio comparison</span>
                                <span className="font-mono">{ratioScore.toFixed(1)}% deviation</span>
                            </div>
                            <div className="h-2 overflow-hidden bg-white/10">
                                <div className={`h-full ${ratioScore < 3 ? 'bg-lime-300' : ratioScore < 8 ? 'bg-amber-400' : 'bg-red-400'}`} style={{ width: `${Math.max(2, 100 - Math.min(100, ratioScore * 4))}%` }} />
                            </div>
                        </section>

                        <form key={`${patch.id}-${passCount}-${patchIndex}`} onSubmit={(event) => { event.preventDefault(); submitMeasurement() }} className="space-y-4">
                            <div className="grid grid-cols-3 gap-2">
                                {channels.map((channel) => (
                                    <label key={channel}>
                                        <span className="mb-1 block text-[10px] font-semibold uppercase text-white/45">{channelNames[channel]}</span>
                                        <input
                                            autoFocus={channel === 'r'}
                                            onFocus={(event) => event.target.select()}
                                            className="measurement-field"
                                            type="number"
                                            inputMode="numeric"
                                            min="0"
                                            max="255"
                                            value={input[channel]}
                                            onChange={(event) => setInput((values) => ({ ...values, [channel]: event.target.value }))}
                                            aria-label={`${channelNames[channel]} measurement`}
                                        />
                                    </label>
                                ))}
                            </div>
                            <p className="text-[10px] text-white/30">Enter 0-255. Press Enter to submit and advance.</p>
                            <div className="flex gap-2">
                                <button type="button" className="secondary-button px-3" onClick={backMeasurement} disabled={patchIndex === 0}><ArrowLeft size={16} /> Back</button>
                                <button type="submit" className="primary-button flex-1" disabled={channels.some((channel) => input[channel] === '')}>Submit reading</button>
                            </div>
                        </form>
                    </div>
                )}

                {phase === 'settings' && result && (
                    <div className="space-y-5 p-5">
                        <div className="border border-lime-300/40 bg-lime-300/10 p-3"><div className="flex items-center gap-2 text-lime-300"><SlidersHorizontal size={18} /><span className="text-sm font-bold uppercase">Action Required: Update IGCC</span></div></div>
                        <div>
                            <h2 className="text-xl font-semibold">Calibrated six-slider values</h2>
                            <p className="mt-2 text-xs leading-relaxed text-white/60">Change the highlighted IGCC sliders from their previous values to the new values below.</p>
                            <p className="mt-2 text-xs font-semibold text-lime-300">{repeatCurrentPatch ? `Then re-measure the current ${patch.name} patch before continuing.` : 'Then continue to the next dynamic pass.'}</p>
                        </div>
                        <SettingsTable result={result} previous={previousSettings} />
                        <div className="space-y-2">
                            <p className="eyebrow">Detected conditions</p>
                            {result.issues.map((issue) => (
                                <div key={issue} className="flex gap-2 border-l border-white/15 pl-3 text-xs leading-relaxed text-white/55">
                                    <span className="pt-0.5 text-lime-300">•</span><span>{issue}</span>
                                </div>
                            ))}
                        </div>
                        <button className="primary-button w-full" onClick={continueAfterSettings}>{repeatCurrentPatch ? `Settings applied - re-measure ${patch.name}` : 'Settings applied - continue dynamic pass'}</button>
                    </div>
                )}

                {phase === 'satisfaction' && result && (
                    <div className="space-y-5 p-5">
                        <CheckCircle2 className="text-lime-300" size={30} />
                        <div>
                            <p className="eyebrow">Verification complete</p>
                            <h2 className="mt-1 text-xl font-semibold">Brightness satisfaction</h2>
                            <p className="mt-2 text-xs leading-relaxed text-white/50">The dynamic pass has checked tonal separation, channel balance, and clipping protection.</p>
                        </div>
                        <div className="border border-white/10 bg-white/[0.03] p-3">
                            <div className="flex items-center justify-between text-xs"><span className="text-white/45">Current balance deviation</span><span className="font-mono text-lime-300">{neutralDeviation(measurements['mid-gray'] ?? { r: 0, g: 0, b: 0 }) * 100 < 3 ? '< 3%' : `${(neutralDeviation(measurements['mid-gray'] ?? { r: 0, g: 0, b: 0 }) * 100).toFixed(1)}%`}</span></div>
                        </div>
                        <p className="text-sm font-medium">Are you satisfied with the overall screen brightness?</p>
                        <div className="grid grid-cols-2 gap-2">
                            <button className="secondary-button justify-center" onClick={increaseBrightness}>No, boost it</button>
                            <button className="primary-button" onClick={saveProfile}>Yes, save profile</button>
                        </div>
                    </div>
                )}

                {phase === 'final' && result && (
                    <div className="space-y-6 p-5">
                        <div className="flex h-10 w-10 items-center justify-center bg-lime-300 text-black"><Check size={22} strokeWidth={3} /></div>
                        <div>
                            <p className="eyebrow">Calibration saved</p>
                            <h2 className="mt-1 text-2xl font-semibold">{monitorName}</h2>
                            <p className="mt-2 text-xs text-white/45">Your final profile is stored in this browser.</p>
                        </div>
                        <SettingsTable result={{ ...result, settings, changed: [] }} previous={settings} />
                        <div className="space-y-2">
                            <button className="primary-button w-full" onClick={copySettings}>{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? 'Copied to clipboard' : 'Copy Settings to Clipboard'}</button>
                            <button className="secondary-button w-full justify-center" onClick={reset}><RotateCcw size={15} />Start New Calibration</button>
                        </div>
                    </div>
                )}

                <footer className="flex items-center gap-2 border-t border-white/10 px-5 py-3 text-[10px] text-white/25">
                    <Clipboard size={11} /> Measurements and profiles stay in this browser.
                </footer>
            </div>
        </main>
    )
}
