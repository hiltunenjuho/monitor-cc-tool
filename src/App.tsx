import { useEffect, useMemo, useRef, useState } from 'react'
import {
    ArrowLeft,
    Check,
    CheckCircle2,
    ChevronDown,
    Clipboard,
    Copy,
    Globe,
    Maximize2,
    Minimize2,
    RotateCcw,
    SlidersHorizontal,
    Trash2,
    X,
} from 'lucide-react'
import { patches } from './data/patches'
import type { CalibrationResult, Channel, Measurements, PhoneSelection, RGB, SavedProfile, SliderSettings } from './types/calibration'
import { buildDynamicPatchQueue, calibrate, DEFAULT_SETTINGS, neutralDeviation, patchRatioDeviation } from './utils/calibrationEngine'
import { PHONE_BRANDS } from './utils/phoneProfiles'
import { CameraPairingCard, createRoomId, LiveCameraPreview, useDesktopPhoneCamera } from './components/WirelessCamera'

type Phase = 'setup' | 'measurement' | 'settings' | 'satisfaction' | 'final'
type PassMode = 'full' | 'dynamic'
type InputMode = 'wireless' | 'manual'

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
    'Hold the phone 50-70 cm away, perpendicular to the screen, framing only the center patch.',
]
const setupGuides = [
    {
        title: 'Create a dark measurement room',
        steps: ['Turn off overhead lights, desk lamps, smart lighting, and decorative light strips.', 'Close blinds or curtains and cover nearby reflective objects.', 'Position the monitor so there is no window, lamp, or person reflected in the test patch.', 'Let the display warm up for at least 15 minutes before measuring.'],
    },
    {
        title: 'Disable Windows 10/11 Night Light and effects',
        steps: ['Open Windows Settings and select System, then Display.', 'Open Night light and switch it off.', 'Turn off adaptive brightness, contrast enhancement, HDR effects, and any vendor display enhancement used by your system.', 'Restart the browser if the display color changes after disabling an effect.'],
        link: 'https://microsoft.com',
        linkLabel: 'Microsoft Support',
    },
    {
        title: 'Set the monitor OSD baseline',
        steps: ['Use the physical buttons or joystick on the monitor to open its OSD.', 'Select the Standard, Custom, or sRGB picture mode.', 'Disable dynamic contrast, eco mode, black boost, blue light, and vivid color features.', 'Set monitor OSD brightness to 100% for a consistent physical baseline.'],
    },
    {
        title: 'Configure Windows Color Management',
        steps: ['Press Win+R, type colorcpl.exe, and press Enter.', 'Select the monitor used for this calibration on the Devices tab.', 'Enable Use my settings for this device.', 'Choose sRGB IEC61966-2.1 as the default profile, or add it and set it as default.'],
        link: 'https://microsoft.com',
        linkLabel: 'Microsoft Color Management documentation',
    },
    {
        title: 'Set Intel Graphics Command Center sliders',
        steps: ['Open Intel Graphics Command Center and choose Display, then Color.', 'Enable the standard color controls if your display or graphics driver provides them.', 'Set Brightness R/G/B to 38 / 38 / 38.', 'Set Contrast R/G/B to 17 / 17 / 17, unless a saved profile is loaded.'],
        link: 'https://intel.com',
        linkLabel: 'Intel Graphics Command Center support',
    },
    {
        title: 'Frame the phone camera correctly',
        steps: ['Place the phone directly in front of the monitor center at a 90-degree angle.', 'Keep the camera 50-70 cm from the screen and avoid shadows from your body.', 'Set the camera to 1.5x-2.0x zoom.', 'Aim the center reticle at the solid patch so only patch color fills the sampling area, not bezels or room surroundings.'],
    },
]

type DropdownOption = { value: string; label: string; danger?: boolean }

function DarkDropdown({ value, placeholder, options, onChange, disabled = false, ariaLabel }: {
    value: string
    placeholder: string
    options: DropdownOption[]
    onChange: (value: string) => void
    disabled?: boolean
    ariaLabel: string
}) {
    const [open, setOpen] = useState(false)
    const rootRef = useRef<HTMLDivElement>(null)
    const selected = options.find((option) => option.value === value)

    useEffect(() => {
        if (!open) return
        const closeOnOutside = (event: MouseEvent) => {
            if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
        }
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpen(false)
        }
        document.addEventListener('mousedown', closeOnOutside)
        document.addEventListener('keydown', closeOnEscape)
        return () => {
            document.removeEventListener('mousedown', closeOnOutside)
            document.removeEventListener('keydown', closeOnEscape)
        }
    }, [open])

    return (
        <div ref={rootRef} className="relative min-w-0">
            <button type="button" className="flex min-h-11 w-full items-center justify-between gap-3 border border-white/15 bg-[#121418] px-3 py-2.5 text-left text-sm text-zinc-100 outline-none transition hover:border-white/25 focus:border-lime-300/60" onClick={() => setOpen((current) => !current)} aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} disabled={disabled}>
                <span className={`min-w-0 truncate ${selected ? 'text-zinc-100' : 'text-zinc-500'}`}>{selected?.label ?? placeholder}</span>
                <ChevronDown size={15} className={`shrink-0 transition ${open ? 'rotate-180 text-lime-300' : 'text-zinc-500'}`} />
            </button>
            {open && (
                <div role="listbox" className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto border border-white/15 bg-[#121418] p-1 shadow-2xl">
                    {options.map((option) => (
                        <button key={option.value} type="button" role="option" aria-selected={value === option.value} className={`block w-full px-3 py-2 text-left text-xs leading-relaxed transition hover:bg-white/10 ${option.danger ? 'text-red-300' : value === option.value ? 'bg-lime-300/10 text-lime-300' : 'text-zinc-200'}`} onClick={() => { onChange(option.value); setOpen(false) }}>
                            {option.label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}

function GitHubIcon() {
    return <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-current"><path d="M12 .7A11.5 11.5 0 0 0 8.36 23c.58.1.79-.25.79-.55v-2.23c-3.22.7-3.9-1.37-3.9-1.37-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.7.08-.7 1.17.08 1.78 1.2 1.78 1.2 1.04 1.77 2.72 1.26 3.38.96.1-.75.4-1.26.74-1.55-2.57-.29-5.27-1.28-5.27-5.69 0-1.26.45-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.04 0 0 .97-.31 3.16 1.18A11 11 0 0 1 12 6.04c.98 0 1.95.13 2.87.39 2.2-1.49 3.16-1.18 3.16-1.18.63 1.58.23 2.75.11 3.04.74.8 1.19 1.82 1.19 3.08 0 4.42-2.71 5.39-5.29 5.68.42.36.79 1.06.79 2.14v3.26c0 .31.21.66.8.55A11.5 11.5 0 0 0 12 .7Z" /></svg>
}

function LinkedInIcon() {
    return <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-current"><path d="M5.37 7.98H1.45V22h3.92V7.98ZM3.4 2A2.4 2.4 0 1 0 3.43 6.8 2.4 2.4 0 0 0 3.4 2Zm18.6 12.02C22 9.2 17.8 7.65 14.3 10.56V7.98h-3.92V22h3.92v-6.96c0-1.84.35-3.62 2.63-3.62 2.25 0 2.28 2.11 2.28 3.74V22H22v-7.98Z" /></svg>
}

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
            {active ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
        </button>
    )
}

function TargetChannels({ target }: { target: RGB }) {
    return (
        <div className="space-y-2.5" aria-label="Target RGB values">
            {channels.map((channel) => (
                <div key={channel} className="grid grid-cols-[44px_1fr_30px] items-center gap-2 text-[11px]">
                    <span className="font-semibold text-zinc-100/70">{channelNames[channel]}</span>
                    <div className="h-1.5 overflow-hidden bg-white/10">
                        <div className={`h-full ${channelClass[channel]}`} style={{ width: `${(target[channel] / 255) * 100}%` }} />
                    </div>
                    <span className="text-right font-mono text-zinc-100">{target[channel]}</span>
                </div>
            ))}
        </div>
    )
}

function SettingsTable({ result, previous }: { result: CalibrationResult; previous: SliderSettings }) {
    return (
        <div className="border border-white/10 bg-black/20">
            <div className="grid grid-cols-[100px_repeat(3,1fr)] border-b border-white/10 px-3 py-2 text-[10px] font-semibold uppercase text-zinc-100/45">
                <span>IGCC Slider</span><span>Red</span><span>Green</span><span>Blue</span>
            </div>
            {(['brightness', 'contrast'] as const).map((group) => (
                <div key={group} className="grid grid-cols-[100px_repeat(3,1fr)] items-center px-3 py-3 text-sm even:bg-white/[0.03]">
                    <span className="font-medium capitalize text-zinc-100/75">{group}</span>
                    {channels.map((channel) => {
                        const key = `${group}-${channel}`
                        const changed = result.changed.includes(key)
                        return (
                            <span key={channel} className={changed ? 'rounded-sm border border-lime-300/30 bg-lime-300/10 px-2 py-1 font-mono font-bold text-lime-300' : 'font-mono text-zinc-100'}>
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
    const [inputMode, setInputMode] = useState<InputMode>('wireless')
    const [phoneModel, setPhoneModel] = useState('')
    const [phoneSelection, setPhoneSelection] = useState<PhoneSelection>({ brandId: '', seriesId: '', modelId: '' })
    const [guideIndex, setGuideIndex] = useState<number | null>(null)
    const [roomId] = useState(createRoomId)
    const [liveRgb, setLiveRgb] = useState<RGB>({ r: 0, g: 0, b: 0 })
    const captureActionRef = useRef<() => void>(() => undefined)
    const camera = useDesktopPhoneCamera(inputMode === 'wireless', roomId)

    const patch = activePatches[patchIndex] ?? patches[0]
    const dynamicChecklistItems = useMemo(() => {
        if (!loadedProfileName) return checklistItems
        const next = [...checklistItems]
        next[4] = `Verify IGCC matches saved "${loadedProfileName}" values: Brightness (${settings.brightness.r}/${settings.brightness.g}/${settings.brightness.b}), Contrast (${settings.contrast.r}/${settings.contrast.g}/${settings.contrast.b}) (do NOT reset to defaults).`
        return next
    }, [loadedProfileName, settings])
    const isComplete = checked.every(Boolean)
    const selectedPhoneBrand = PHONE_BRANDS.find((brand) => brand.id === phoneSelection.brandId)
    const selectedPhoneSeries = selectedPhoneBrand?.series.find((series) => series.id === phoneSelection.seriesId)
    const measuredRgb: RGB = {
        r: Math.max(0, Math.min(255, Number(input.r) || 0)),
        g: Math.max(0, Math.min(255, Number(input.g) || 0)),
        b: Math.max(0, Math.min(255, Number(input.b) || 0)),
    }
    const comparisonRgb = inputMode === 'wireless' ? liveRgb : measuredRgb
    const hasComparisonReading = inputMode === 'wireless'
        ? Boolean(camera.stream)
        : channels.every((channel) => input[channel] !== '')
    const ratioScore = useMemo(() => {
        const target = patch.target
        const targetMean = (target.r + target.g + target.b) / 3 || 1
        const measuredMean = (comparisonRgb.r + comparisonRgb.g + comparisonRgb.b) / 3 || 1
        return Math.max(...channels.map((channel) => {
            const targetRatio = target[channel] / targetMean
            const measuredRatio = comparisonRgb[channel] / measuredMean
            return Math.abs(measuredRatio - targetRatio) * 100
        }))
    }, [comparisonRgb, patch])
    const grayError = Math.max(...['white', 'light-gray', 'mid-gray'].map((id) =>
        neutralDeviation(measurements[id] ?? { r: 0, g: 0, b: 0 }),
    ))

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

    function submitMeasurement(captured?: RGB) {
        if (!captured && channels.some((channel) => input[channel] === '')) return
        const reading = captured ?? measuredRgb
        const updated = { ...measurements, [patch.id]: reading }
        setMeasurements(updated)

        if (mode === 'dynamic') {
            if (patchRatioDeviation(patch.target, reading) > 0.045) {
                const oldSettings = cloneSettings(settings)
                const immediate = calibrate(updated, settings, false, phoneModel)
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
            const next = calibrate(updated, settings, false, phoneModel)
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
        const next = calibrate(updated, settings, boost, phoneModel)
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

    function selectPhoneModel(value: string) {
        setPhoneModel(value)
        for (const brand of PHONE_BRANDS) {
            for (const series of brand.series) {
                const model = series.models.find((item) => item.label === value || item.aliases.includes(value))
                if (model) {
                    setPhoneSelection({ brandId: brand.id, seriesId: series.id, modelId: model.id })
                    return
                }
            }
        }
        setPhoneSelection({ brandId: '', seriesId: '', modelId: '' })
    }

    function loadProfile(profile: SavedProfile) {
        setMonitorName(profile.name)
        selectPhoneModel(profile.phoneModel ?? '')
        setLoadedProfileName(profile.name)
        setChecked(checklistItems.map(() => false))
        setSettings(cloneSettings(profile.settings))
        setPreviousSettings(cloneSettings(profile.settings))
    }

    function deleteLoadedProfile() {
        if (!loadedProfileName) return
        const nextProfiles = profiles.filter((profile) => profile.name !== loadedProfileName)
        localStorage.setItem(storageKey, JSON.stringify(nextProfiles))
        setProfiles(nextProfiles)
        setLoadedProfileName(null)
    }

    function clearProfiles() {
        localStorage.removeItem(storageKey)
        setProfiles([])
        setLoadedProfileName(null)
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
        const next = calibrate(measurements, settings, true, phoneModel)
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
            phoneModel: phoneModel.trim() || undefined,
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
        setPhoneModel('')
        setPhoneSelection({ brandId: '', seriesId: '', modelId: '' })
        setGuideIndex(null)
        setInputMode('wireless')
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

    function captureWirelessReading() {
        if (!camera.stream || camera.status !== 'Phone Camera Connected') return
        const reading = { ...liveRgb }
        setInput({ r: String(reading.r), g: String(reading.g), b: String(reading.b) })
        submitMeasurement(reading)
    }

    captureActionRef.current = captureWirelessReading

    useEffect(() => {
        if (phase !== 'measurement' || inputMode !== 'wireless') return
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.code !== 'Space' || event.repeat) return
            const target = event.target as HTMLElement | null
            if (target?.matches('input, textarea, select, button, a, [role="button"]') || target?.isContentEditable) return
            event.preventDefault()
            captureActionRef.current()
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [phase, inputMode])

    useEffect(() => {
        if (guideIndex === null) return
        const closeGuide = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setGuideIndex(null)
        }
        window.addEventListener('keydown', closeGuide)
        return () => window.removeEventListener('keydown', closeGuide)
    }, [guideIndex])

    return (
        <main className={`relative w-screen text-zinc-100 ${phase === 'setup' ? 'min-h-screen overflow-y-auto bg-[#0a0b0d]' : 'h-screen overflow-hidden'}`} style={{ backgroundColor: canvasColor }}>
            {phase === 'setup' && (
                <>
                    <div className="min-h-screen overflow-y-auto bg-[#0a0b0d] lg:hidden">
                        <header className="sticky top-0 z-30 flex items-start justify-between border-b border-white/10 bg-[#0a0b0d]/95 px-5 py-4 backdrop-blur-xl">
                            <div>
                                <h1 className="text-base font-semibold">Monitor Color Calibration Tool</h1>
                                <p className="text-[10px] font-semibold text-lime-300">© 2026 | JUHO HILTUNEN</p>
                            </div>
                        </header>
                        <div className="mx-auto max-w-lg space-y-4 p-5">
                            <section className="border border-lime-300/30 bg-lime-300/[0.06] p-5">
                                <p className="eyebrow text-lime-300">Mobile devices not supported</p>
                                <h2 className="mt-2 text-xl font-semibold">This tool needs a Windows PC monitor</h2>
                                <p className="mt-3 text-sm leading-relaxed text-zinc-100/65">
                                    This calibration assistant is designed for Windows PC monitors using Intel Graphics Command Center (IGCC). Open it on a desktop or laptop computer to prepare and run a calibration.
                                </p>
                            </section>

                            <section className="border border-white/10 bg-white/[0.02] p-5">
                                <p className="eyebrow">Reference</p>
                                <h2 className="mt-1 text-lg font-semibold">About &amp; User Guide</h2>
                                <div className="mt-4 space-y-5 text-sm leading-relaxed text-zinc-100/60">
                                    <div><h3 className="mb-1 font-semibold text-zinc-100">What &amp; Why</h3><p>This browser-based assistant tunes the six channel-specific Brightness and Contrast sliders in Intel Graphics Command Center without expensive hardware colorimeters.</p></div>
                                    <div><h3 className="mb-1 font-semibold text-zinc-100">How It Works</h3><p>Prepare a dark room and set an sRGB baseline, pair a phone by QR or enter RGB manually, frame the patches from 50-70 cm at 1.5x-2.0x zoom, capture with Spacebar, and apply iterative IGCC adjustments.</p></div>
                                    <div><h3 className="mb-1 font-semibold text-zinc-100">Calibration Logic</h3><p>The bright-first, midtone-to-highlight solver detects dominant-channel bleed, balances grayscale, protects highlight clipping, and optionally boosts overall brightness.</p></div>
                                    <div><h3 className="mb-1 font-semibold text-zinc-100">Technical Stack &amp; Privacy</h3><p>Built with React 19, TypeScript, Vite, Tailwind CSS, PeerJS WebRTC, and HTML5 Canvas RGB sampling. It runs client-side with zero backend servers; profiles stay in localStorage.</p></div>
                                    <div><h3 className="mb-1 font-semibold text-zinc-100">License</h3><p>Open-source under the MIT License.</p></div>
                                </div>
                            </section>

                            <section className="border border-white/10 bg-white/[0.02] p-5">
                                <p className="eyebrow mb-4">Contact Me</p>
                                <div className="flex items-center gap-4">
                                    <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center border border-dashed border-white/20 bg-white/[0.02] text-[10px] text-zinc-400"><SlidersHorizontal size={18} /><span className="mt-1">profilephoto</span></div>
                                    <div><p className="text-lg font-semibold text-zinc-100">Juho Hiltunen</p><p className="text-xs text-zinc-400">AI-native Full-Stack Engineer</p></div>
                                </div>
                                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                                    <a className="flex min-h-11 items-center justify-center gap-2 border border-[#FFD700]/60 bg-[#FFD700]/15 px-3 text-xs font-semibold text-[#FFD700] transition hover:bg-[#FFD700] hover:text-black" href="https://github.io" target="_blank" rel="noreferrer"><span className="flex h-5 w-7 items-center justify-center border border-dashed border-current text-[7px]">LOGO</span><Globe size={15} />Portfolio</a>
                                    <a className="flex min-h-11 items-center justify-center gap-2 border border-[#30363d] bg-[#21262d] px-3 text-xs font-semibold text-zinc-100 transition hover:bg-[#30363d]" href="https://github.com" target="_blank" rel="noreferrer"><GitHubIcon />GitHub</a>
                                    <a className="flex min-h-11 items-center justify-center gap-2 border border-[#0A66C2]/70 bg-[#0A66C2]/20 px-3 text-xs font-semibold text-zinc-100 transition hover:bg-[#0A66C2] hover:text-zinc-100" href="https://linkedin.com" target="_blank" rel="noreferrer"><LinkedInIcon />LinkedIn</a>
                                </div>
                            </section>
                        </div>
                    </div>

                    <div className="hidden min-h-screen bg-[#0a0b0d] lg:block">
                        <div className="min-h-screen px-6 py-6 lg:pl-[342px] lg:pr-[310px]">
                            <header className="mx-auto mb-6 flex w-full max-w-[580px] items-start justify-between border-b border-white/10 pb-4">
                                <div className="flex items-center gap-3">
                                    <div className="flex h-11 w-11 shrink-0 items-center justify-center border border-dashed border-white/25 bg-white/[0.02] text-[9px] font-semibold text-zinc-400">LOGO</div>
                                    <div>
                                        <h1 className="text-lg font-semibold text-zinc-100">Monitor Color Calibration Tool</h1>
                                        <p className="mt-1 text-[10px] font-semibold text-lime-300">© 2026 | JUHO HILTUNEN</p>
                                    </div>
                                </div>
                                <FullscreenButton />
                            </header>
                            <div className="mx-auto w-full max-w-[580px]">
                                <aside className="lg:fixed lg:left-6 lg:top-24 z-10 lg:max-h-[calc(100vh-120px)] lg:w-[300px] lg:overflow-y-auto border border-white/10 bg-[#0d0f12]/95 p-5 shadow-xl backdrop-blur-xl">
                                    <p className="eyebrow">Reference</p>
                                    <h2 className="mt-1 text-lg font-semibold">About &amp; User Guide</h2>
                                    <div className="mt-5 space-y-5 text-xs leading-relaxed text-zinc-100/60">
                                        <section><h3 className="mb-1.5 text-sm font-semibold text-zinc-100">What &amp; Why</h3><p>This browser-based display calibration assistant is built specifically to tune the 6 channel-specific Brightness and Contrast sliders in Intel Graphics Command Center (IGCC) without requiring expensive hardware colorimeters.</p></section>
                                        <section><h3 className="mb-1.5 text-sm font-semibold text-zinc-100">Step-by-Step Usage Guide</h3><ol className="space-y-2"><li><span className="mr-1 text-lime-300">1.</span>Prepare a dark room and set Windows/IGCC to an sRGB baseline.</li><li><span className="mr-1 text-lime-300">2.</span>Pair a phone by QR code, or choose manual RGB entry.</li><li><span className="mr-1 text-lime-300">3.</span>Frame the patches with 1.5x-2.0x zoom at 50-70 cm.</li><li><span className="mr-1 text-lime-300">4.</span>Capture every reading with the Spacebar or capture button.</li><li><span className="mr-1 text-lime-300">5.</span>Apply each IGCC adjustment, then complete iterative passes.</li></ol></section>
                                        <section><h3 className="mb-1.5 text-sm font-semibold text-zinc-100">Calibration Logic Overview</h3><p>The bright-first, midtone-to-highlight solver handles dominant-channel bleed, grayscale balance, highlight clipping protection, and optional overall brightness boost.</p></section>
                                        <section><h3 className="mb-1.5 text-sm font-semibold text-zinc-100">Technical Stack &amp; Privacy</h3><p>Runs 100% client-side with React 19, TypeScript, Vite, Tailwind CSS, PeerJS (WebRTC P2P), and HTML5 Canvas RGB sampling. Zero backend servers; all profiles are stored locally in localStorage.</p></section>
                                        <section><h3 className="mb-1.5 text-sm font-semibold text-zinc-100">License</h3><p>This project is open-source under the MIT License.</p></section>
                                    </div>
                                </aside>

                                <section className="w-full border border-white/10 bg-white/[0.02] p-5">
                                    <section>
                                        <label className="field-label" htmlFor="monitor-name">Monitor name <span className="text-zinc-500">Optional</span></label>
                                        <input id="monitor-name" className="field" value={monitorName} onChange={(event) => setMonitorName(event.target.value)} placeholder="e.g. Studio display" />
                                        {profiles.length > 0 && (
                                            <div className="mt-2">
                                                <p className="field-label">Saved profiles</p>
                                                <div className="flex items-start gap-2">
                                                    <div className="min-w-0 flex-1">
                                                        <DarkDropdown
                                                            value={loadedProfileName ?? ''}
                                                            placeholder="Load saved profile"
                                                            options={[
                                                                ...profiles.map((profile) => ({ value: profile.name, label: profile.name })),
                                                                ...(profiles.length > 1 ? [{ value: '__clear_all__', label: 'Clear all saved profiles', danger: true }] : []),
                                                            ]}
                                                            onChange={(value) => {
                                                                if (value === '__clear_all__') clearProfiles()
                                                                else {
                                                                    const profile = profiles.find((item) => item.name === value)
                                                                    if (profile) loadProfile(profile)
                                                                }
                                                            }}
                                                            ariaLabel="Load saved profile"
                                                        />
                                                    </div>
                                                    <button type="button" className="icon-button h-11 w-11 text-red-300 hover:border-red-300/30 hover:bg-red-300/10 hover:text-red-200" onClick={deleteLoadedProfile} disabled={!loadedProfileName} aria-label="Delete loaded profile" title="Delete loaded profile"><Trash2 size={16} /></button>
                                                </div>
                                                {loadedProfileName && <p className="mt-2 text-[10px] font-medium text-lime-300">Loaded: {loadedProfileName}</p>}
                                            </div>
                                        )}
                                    </section>

                                    <section className="mt-5">
                                        <p className="field-label">Measurement input mode</p>
                                        <div className="grid grid-cols-2 bg-white/[0.05] p-1">
                                            <button type="button" className={`segment px-2 ${inputMode === 'wireless' ? 'bg-zinc-100 text-black' : 'text-zinc-400'}`} onClick={() => setInputMode('wireless')}>Wireless Phone Camera (QR)</button>
                                            <button type="button" className={`segment px-2 ${inputMode === 'manual' ? 'bg-zinc-100 text-black' : 'text-zinc-400'}`} onClick={() => setInputMode('manual')}>Manual RGB Entry</button>
                                        </div>
                                    </section>

                                    <section className="mt-5">
                                        <p className="field-label">Phone sensor profile <span className="text-zinc-500">Optional compensation</span></p>
                                        <div className="grid grid-cols-1 gap-2">
                                            <div>
                                                <p className="mb-1 text-[10px] font-semibold text-zinc-500">1. Brand</p>
                                                <DarkDropdown value={phoneSelection.brandId} placeholder="Select brand" options={PHONE_BRANDS.map((brand) => ({ value: brand.id, label: brand.label }))} onChange={(value) => {
                                                    setPhoneSelection({ brandId: value, seriesId: '', modelId: '' })
                                                    setPhoneModel('')
                                                }} ariaLabel="Phone brand" />
                                            </div>
                                            <div>
                                                <p className="mb-1 text-[10px] font-semibold text-zinc-500">2. Series</p>
                                                <DarkDropdown value={phoneSelection.seriesId} placeholder="Select series" options={selectedPhoneBrand?.series.map((series) => ({ value: series.id, label: series.label })) ?? []} onChange={(value) => {
                                                    setPhoneSelection((selection) => ({ ...selection, seriesId: value, modelId: '' }))
                                                    setPhoneModel('')
                                                }} disabled={!selectedPhoneBrand} ariaLabel="Phone series" />
                                            </div>
                                            <div>
                                                <p className="mb-1 text-[10px] font-semibold text-zinc-500">3. Model</p>
                                                <DarkDropdown value={phoneSelection.modelId} placeholder="Select exact model group" options={selectedPhoneSeries?.models.map((model) => ({ value: model.id, label: model.label })) ?? []} onChange={(value) => {
                                                    const selectedModel = selectedPhoneSeries?.models.find((model) => model.id === value)
                                                    if (!selectedModel) return
                                                    setPhoneSelection((selection) => ({ ...selection, modelId: value }))
                                                    setPhoneModel(selectedModel.label)
                                                }} disabled={!selectedPhoneSeries} ariaLabel="Phone model" />
                                            </div>
                                        </div>
                                        <label className="field-label mt-3" htmlFor="phone-model">Override / display label <span className="text-zinc-500">Optional</span></label>
                                        <input id="phone-model" className="field" value={phoneModel} onChange={(event) => {
                                            setPhoneModel(event.target.value)
                                            setPhoneSelection({ brandId: '', seriesId: '', modelId: '' })
                                        }} placeholder="e.g. regional phone variant" />
                                    </section>

                                    {inputMode === 'wireless' && (
                                        <div className="mt-5 space-y-3">
                                            <CameraPairingCard roomId={roomId} status={camera.status} />
                                            {window.location.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(window.location.hostname) && (
                                                <p className="border border-amber-300/25 bg-amber-300/[0.07] px-3 py-2 text-[11px] leading-relaxed text-amber-100/80">Mobile browsers need HTTPS to open the rear camera. Use the live GitHub Pages URL when pairing over your local network.</p>
                                            )}
                                        </div>
                                    )}

                                    <section className="mt-5">
                                        <div className="mb-3 flex items-end justify-between">
                                            <div><p className="eyebrow">Before measuring</p><h2 className="text-sm font-semibold text-zinc-100">Setup checklist</h2></div>
                                            <div className="flex items-center gap-3"><button type="button" onClick={() => setChecked(dynamicChecklistItems.map(() => true))} className="text-[11px] font-semibold underline underline-offset-2 text-lime-300/80">Check all</button><span className="font-mono text-[11px] text-zinc-500">{checked.filter(Boolean).length}/{checked.length}</span></div>
                                        </div>
                                        <div className="space-y-1.5">
                                            {dynamicChecklistItems.map((item, index) => (
                                                <div key={item} className={`check-row ${checked[index] ? 'border-lime-300/30 bg-lime-300/[0.06]' : ''}`}>
                                                    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                                                        <input className="sr-only" type="checkbox" checked={checked[index]} onChange={() => setChecked((items) => items.map((value, itemIndex) => itemIndex === index ? !value : value))} />
                                                        <span className={`check-box ${checked[index] ? 'border-lime-300 bg-lime-300 text-black' : ''}`}>{checked[index] && <Check size={12} strokeWidth={3} />}</span>
                                                        <span className="text-xs leading-relaxed text-zinc-300">{item}</span>
                                                    </label>
                                                    <button type="button" onClick={() => setGuideIndex(index)} className="shrink-0 text-[10px] font-semibold text-lime-300/70 transition hover:text-lime-200">How?</button>
                                                </div>
                                            ))}
                                        </div>
                                    </section>

                                    <section className="mt-5">
                                        <p className="field-label">Boost overall screen brightness? <span className="block normal-case text-zinc-500">Useful for dim laptop displays.</span></p>
                                        <div className="my-1 grid grid-cols-2 bg-white/[0.05] p-1">{[false, true].map((value) => (<button key={String(value)} className={`segment ${boost === value ? 'bg-zinc-100 text-black' : 'text-zinc-400'}`} onClick={() => setBoost(value)}>{value ? 'Yes' : 'No'}</button>))}</div>
                                        <p className="field-label"><span className="block normal-case text-zinc-500">If your display is already bright enough, select "No" for best contrast and color accuracy.</span></p>
                                    </section>
                                    <button className="primary-button w-full" disabled={!isComplete} onClick={() => beginPass('full')}>{isComplete ? 'Begin measurement' : 'Complete checklist to continue'}</button>
                                </section>

                                <aside className="lg:fixed lg:right-6 lg:top-24 z-10 lg:w-[280px] border border-white/10 bg-[#0d0f12]/95 p-5 shadow-xl backdrop-blur-xl">
                                    <p className="eyebrow mb-4">Contact Me</p>
                                    <div className="flex h-20 w-20 flex-col items-center justify-center border border-dashed border-white/20 bg-white/[0.02] text-[9px] text-zinc-400"><SlidersHorizontal size={20} /><span className="mt-1">profilephoto</span></div>
                                    <div className="mt-4"><p className="text-lg font-semibold text-zinc-100">Juho Hiltunen</p><p className="mt-1 text-xs text-zinc-400">AI-native Full-Stack Engineer</p></div>
                                    <div className="mt-5 space-y-2">
                                        <a className="flex min-h-11 w-full items-center justify-center gap-2 border border-[#FFD700]/60 bg-[#FFD700]/15 px-3 text-xs font-semibold text-[#FFD700] transition hover:bg-[#FFD700] hover:text-black" href="https://github.io" target="_blank" rel="noreferrer"><span className="flex h-5 w-7 items-center justify-center border border-dashed border-current text-[7px]">LOGO</span><Globe size={15} />Portfolio</a>
                                        <a className="flex min-h-11 w-full items-center justify-center gap-2 border border-[#30363d] bg-[#21262d] px-3 text-xs font-semibold text-zinc-100 transition hover:bg-[#30363d]" href="https://github.com" target="_blank" rel="noreferrer"><GitHubIcon />GitHub</a>
                                        <a className="flex min-h-11 w-full items-center justify-center gap-2 border border-[#0A66C2]/70 bg-[#0A66C2]/20 px-3 text-xs font-semibold text-zinc-100 transition hover:bg-[#0A66C2] hover:text-zinc-100" href="https://linkedin.com" target="_blank" rel="noreferrer"><LinkedInIcon />LinkedIn</a>
                                    </div>
                                </aside>
                            </div>
                        </div>
                    </div>
                    {guideIndex !== null && (
                        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-5 backdrop-blur-sm" onMouseDown={(event) => {
                            if (event.target === event.currentTarget) setGuideIndex(null)
                        }}>
                            <section role="dialog" aria-modal="true" aria-labelledby="guide-title" className="w-full max-w-lg border border-white/15 bg-[#121418] p-5 shadow-2xl">
                                <div className="flex items-start justify-between gap-4">
                                    <div><p className="eyebrow text-lime-300">Setup guide</p><h2 id="guide-title" className="mt-1 text-lg font-semibold text-zinc-100">{setupGuides[guideIndex].title}</h2></div>
                                    <button type="button" className="icon-button" onClick={() => setGuideIndex(null)} aria-label="Close guide"><X size={16} /></button>
                                </div>
                                <ol className="mt-5 space-y-3">
                                    {setupGuides[guideIndex].steps.map((step, index) => (
                                        <li key={step} className="flex gap-3 text-sm leading-relaxed text-zinc-300"><span className="flex h-6 w-6 shrink-0 items-center justify-center bg-lime-300/10 font-mono text-xs font-bold text-lime-300">{index + 1}</span><span>{step}</span></li>
                                    ))}
                                </ol>
                                {setupGuides[guideIndex].link && (
                                    <a className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-lime-300 hover:text-lime-200" href={setupGuides[guideIndex].link} target="_blank" rel="noreferrer">{setupGuides[guideIndex].linkLabel}<Globe size={14} /></a>
                                )}
                            </section>
                        </div>
                    )}
                </>
            )}

            {phase !== 'setup' && (
                <div className="hidden lg:block absolute left-0 top-0 z-20 h-full w-[360px] overflow-y-auto border-r border-white/10 bg-[rgba(10,11,13,0.94)] shadow-2xl backdrop-blur-xl">
                    <header className="sticky top-0 z-30 flex items-start justify-between border-b border-white/10 bg-[rgba(10,11,13,0.94)] px-5 py-4 backdrop-blur-xl">
                        <div>
                            <h1 className="mt-0.5 text-base font-semibold">Monitor Color Calibration Tool</h1>
                            <p className="text-[10px] font-semibold text-lime-300">© 2026 | JUHO HILTUNEN</p>
                        </div>
                        <FullscreenButton />
                    </header>

                    {phase === 'measurement' && (
                        <div className="space-y-5 p-5">
                            <div className="flex items-center justify-between">
                                <p className="eyebrow">{mode === 'full' ? 'Measurement pass' : `Dynamic pass ${passCount}`}</p>
                                <span className="font-mono text-xs text-zinc-100/45">{patchIndex + 1} / {activePatches.length}</span>
                            </div>
                            <div className="h-1 bg-white/10"><div className="h-full bg-lime-300" style={{ width: `${((patchIndex + 1) / activePatches.length) * 100}%` }} /></div>
                            <section>
                                <p className="text-[10px] uppercase text-zinc-100/40">Target patch</p>
                                <h2 className="mt-1 text-xl font-semibold">{patch.name}</h2>
                                <p className="mt-1 text-xs leading-relaxed text-zinc-100/45">{inputMode === 'wireless' ? 'Center the phone reticle on the solid patch, then capture the live average when ready.' : 'Point the phone meter at the clear center area, then enter its three readings.'}</p>
                            </section>
                            <TargetChannels target={patch.target} />

                            {inputMode === 'wireless' && (
                                <section className="space-y-3 border-y border-white/10 py-4">
                                    <div className="flex items-center justify-between">
                                        <p className="eyebrow">Phone camera feed</p>
                                        <span className={`font-mono text-[10px] ${camera.status === 'Phone Camera Connected' ? 'text-lime-300' : 'text-zinc-100/40'}`}>{camera.status}</span>
                                    </div>
                                    <LiveCameraPreview stream={camera.stream} onSample={setLiveRgb} />
                                    <div className="grid grid-cols-3 gap-2">
                                        {channels.map((channel) => (
                                            <div key={channel} className="border border-white/10 bg-white/[0.03] px-2 py-2 text-center">
                                                <span className="block text-[9px] font-semibold uppercase text-zinc-100/35">{channelNames[channel]}</span>
                                                <span className="mt-1 block font-mono text-base font-semibold text-zinc-100">{camera.stream ? liveRgb[channel] : '--'}</span>
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            )}

                            <section className="border-y border-white/10 py-4">
                                <div className="mb-2 flex justify-between text-[10px] uppercase text-zinc-100/40">
                                    <span>Live ratio comparison</span>
                                    <span className="font-mono">{hasComparisonReading ? `${ratioScore.toFixed(1)}% deviation` : 'Waiting for reading'}</span>
                                </div>
                                <div className="h-2 overflow-hidden bg-white/10">
                                    <div className={`h-full ${ratioScore < 3 ? 'bg-lime-300' : ratioScore < 8 ? 'bg-amber-400' : 'bg-red-400'}`} style={{ width: hasComparisonReading ? `${Math.max(2, 100 - Math.min(100, ratioScore * 4))}%` : '0%' }} />
                                </div>
                            </section>

                            <form key={`${patch.id}-${passCount}-${patchIndex}`} onSubmit={(event) => { event.preventDefault(); submitMeasurement() }} className="space-y-4">
                                <div className="grid grid-cols-3 gap-2">
                                    {channels.map((channel) => (
                                        <label key={channel}>
                                            <span className="mb-1 block text-[10px] font-semibold uppercase text-zinc-100/45">{channelNames[channel]}</span>
                                            <input
                                                autoFocus={inputMode === 'manual' && channel === 'r'}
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
                                <p className="text-[10px] text-zinc-100/30">Enter 0-255 manually, inspect a captured value, or press Enter to submit an edited reading.</p>
                                {inputMode === 'wireless' && (
                                    <button type="button" className="primary-button w-full" onClick={captureWirelessReading} disabled={!camera.stream || camera.status !== 'Phone Camera Connected'}>Capture Reading (Space)</button>
                                )}
                                <div className="flex gap-2">
                                    <button type="button" className="secondary-button px-3" onClick={backMeasurement} disabled={patchIndex === 0}><ArrowLeft size={16} /> Back</button>
                                    <button type="submit" className={inputMode === 'wireless' ? 'secondary-button flex-1 justify-center' : 'primary-button flex-1'} disabled={channels.some((channel) => input[channel] === '')}>{inputMode === 'wireless' ? 'Submit edited reading' : 'Submit reading'}</button>
                                </div>
                            </form>
                        </div>
                    )}

                    {phase === 'settings' && result && (
                        <div className="space-y-5 p-5">
                            <div className="border border-lime-300/40 bg-lime-300/10 p-3"><div className="flex items-center gap-2 text-lime-300"><SlidersHorizontal size={18} /><span className="text-sm font-bold uppercase">Action Required: Update IGCC</span></div></div>
                            <div>
                                <h2 className="text-xl font-semibold">Calibrated six-slider values</h2>
                                <p className="mt-2 text-xs leading-relaxed text-zinc-100/60">Change the highlighted IGCC sliders from their previous values to the new values below.</p>
                                <p className="mt-2 text-xs font-semibold text-lime-300">{repeatCurrentPatch ? `Then re-measure the current ${patch.name} patch before continuing.` : 'Then continue to the next dynamic pass.'}</p>
                            </div>
                            <SettingsTable result={result} previous={previousSettings} />
                            <div className="space-y-2">
                                <p className="eyebrow">Detected conditions</p>
                                {result.issues.map((issue) => (
                                    <div key={issue} className="flex gap-2 border-l border-white/15 pl-3 text-xs leading-relaxed text-zinc-100/55">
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
                                <p className="mt-2 text-xs leading-relaxed text-zinc-100/50">The dynamic pass has checked tonal separation, channel balance, and clipping protection.</p>
                            </div>
                            <div className="border border-white/10 bg-white/[0.03] p-3">
                                <div className="flex items-center justify-between text-xs"><span className="text-zinc-100/45">Current balance deviation</span><span className="font-mono text-lime-300">{grayError * 100 < 3 ? '< 3%' : `${(grayError * 100).toFixed(1)}%`}</span></div>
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
                                <p className="mt-2 text-xs text-zinc-100/45">Your final profile is stored in this browser.</p>
                            </div>
                            <SettingsTable result={{ ...result, settings, changed: [] }} previous={settings} />
                            <div className="space-y-2">
                                <button className="primary-button w-full" onClick={copySettings}>{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? 'Copied to clipboard' : 'Copy Settings to Clipboard'}</button>
                                <button className="secondary-button w-full justify-center" onClick={reset}><RotateCcw size={15} />Start New Calibration</button>
                            </div>
                        </div>
                    )}

                    <footer className="flex items-center gap-2 border-t border-white/10 px-5 py-3 text-[10px] text-zinc-100/25">
                        <Clipboard size={11} /> Measurements and profiles stay in this browser.
                    </footer>
                </div>
            )}
        </main>
    )
}


