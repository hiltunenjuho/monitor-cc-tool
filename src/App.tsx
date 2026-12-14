import { useEffect, useMemo, useRef, useState } from 'react'
import {
    ArrowLeft,
    Check,
    CheckCircle2,
    ChevronDown,
    Clipboard,
    Copy,
    Globe,
    Languages,
    Maximize2,
    Minimize2,
    RotateCcw,
    SlidersHorizontal,
    Trash2,
    X,
} from 'lucide-react'
import { getPatchName, patches } from './data/patches'
import type { CalibrationResult, Channel, Measurements, PhoneSelection, RGB, SavedProfile, SliderSettings } from './types/calibration'
import { detectInitialLanguage, formatTranslation, translations, type Lang } from './i18n/translations'
import { buildDynamicPatchQueue, calibrate, DEFAULT_SETTINGS, neutralDeviation, patchRatioDeviation } from './utils/calibrationEngine'
import { PHONE_BRANDS } from './utils/phoneProfiles'
import { CameraPairingCard, createRoomId, LiveCameraPreview, useDesktopPhoneCamera } from './components/WirelessCamera'

type Phase = 'setup' | 'measurement' | 'settings' | 'satisfaction' | 'final'
type PassMode = 'full' | 'dynamic'
type InputMode = 'wireless' | 'manual'

const channels: Channel[] = ['r', 'g', 'b']
const channelClass: Record<Channel, string> = { r: 'bg-red-500', g: 'bg-emerald-500', b: 'bg-blue-500' }
const storageKey = 'display-color-calibration-profiles'
const emptyInput = { r: '', g: '', b: '' }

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

function LanguageDropdown({ lang, onChange }: { lang: Lang; onChange: (lang: Lang) => void }) {
    const [open, setOpen] = useState(false)
    const rootRef = useRef<HTMLDivElement>(null)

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
        <div ref={rootRef} className="relative">
            <button type="button" className="icon-button min-w-[76px] gap-1.5 px-2" onClick={() => setOpen((current) => !current)} aria-label={translations[lang].language} aria-haspopup="listbox" aria-expanded={open}>
                <Languages size={16} />
                <span className="font-mono text-[11px] font-semibold">{lang.toUpperCase()}</span>
                <ChevronDown size={13} className={`transition ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
                <div role="listbox" className="absolute right-0 z-50 mt-1 w-36 border border-white/15 bg-[#121418] p-1 shadow-2xl">
                    {(['en', 'fi', 'ru'] as Lang[]).map((option) => (
                        <button key={option} type="button" role="option" aria-selected={lang === option} className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs transition hover:bg-white/10 ${lang === option ? 'bg-lime-300/10 text-lime-300' : 'text-zinc-200'}`} onClick={() => { onChange(option); setOpen(false) }}>
                            <span className="w-5 font-mono font-semibold">{option.toUpperCase()}</span>
                            <span>{translations[option].languageNames[option]}</span>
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
    return <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-current"><path d="M21,21H17V14.25C17,13.19 15.81,12.31 14.75,12.31C13.69,12.31 13,13.19 13,14.25V21H9V9H13V11C13.66,9.93 15.36,9.24 16.5,9.24C19,9.24 21,11.28 21,13.75V21M7,21H3V9H7V21M5,3A2,2 0 0,1 7,5A2,2 0 0,1 5,7A2,2 0 0,1 5,3Z" /></svg>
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

function FullscreenButton({ lang }: { lang: Lang }) {
    const [active, setActive] = useState(Boolean(document.fullscreenElement))
    const text = translations[lang]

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
        <button className="icon-button" onClick={toggle} title={active ? text.exitFullscreen : text.enterFullscreen} aria-label={active ? text.exitFullscreen : text.enterFullscreen}>
            {active ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
        </button>
    )
}

function TargetChannels({ target, lang }: { target: RGB; lang: Lang }) {
    const text = translations[lang]
    return (
        <div className="space-y-2.5" aria-label={text.targetRgb}>
            {channels.map((channel) => (
                <div key={channel} className="grid grid-cols-[44px_1fr_30px] items-center gap-2 text-[11px]">
                    <span className="font-semibold text-zinc-100/70">{text.channels[channel]}</span>
                    <div className="h-1.5 overflow-hidden bg-white/10">
                        <div className={`h-full ${channelClass[channel]}`} style={{ width: `${(target[channel] / 255) * 100}%` }} />
                    </div>
                    <span className="text-right font-mono text-zinc-100">{target[channel]}</span>
                </div>
            ))}
        </div>
    )
}

function SettingsTable({ result, previous, lang }: { result: CalibrationResult; previous: SliderSettings; lang: Lang }) {
    const text = translations[lang]
    return (
        <div className="border border-white/10 bg-black/20">
            <div className="grid grid-cols-[100px_repeat(3,1fr)] border-b border-white/10 px-3 py-2 text-[10px] font-semibold uppercase text-zinc-100/45">
                <span>{text.igccSlider}</span><span>{text.channels.r}</span><span>{text.channels.g}</span><span>{text.channels.b}</span>
            </div>
            {(['brightness', 'contrast'] as const).map((group) => (
                <div key={group} className="grid grid-cols-[100px_repeat(3,1fr)] items-center px-3 py-3 text-sm even:bg-white/[0.03]">
                    <span className="font-medium capitalize text-zinc-100/75">{text[group]}</span>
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
    const [lang, setLang] = useState<Lang>(detectInitialLanguage)
    const text = translations[lang]
    const [monitorName, setMonitorName] = useState('')
    const [boost, setBoost] = useState(false)
    const [checked, setChecked] = useState<boolean[]>(text.checklist.map(() => false))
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
    const [resultBoost, setResultBoost] = useState(false)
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
        if (!loadedProfileName) return [...text.checklist]
        const next: string[] = [...text.checklist]
        next[4] = formatTranslation(text.loadedChecklist, {
            name: loadedProfileName,
            brightness: `${settings.brightness.r}/${settings.brightness.g}/${settings.brightness.b}`,
            contrast: `${settings.contrast.r}/${settings.contrast.g}/${settings.contrast.b}`,
        })
        return next
    }, [loadedProfileName, settings, text])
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

    function changeLanguage(nextLang: Lang) {
        setLang(nextLang)
        localStorage.setItem('mcc-lang', nextLang)
        if (phase === 'settings' && result) {
            setResult(calibrate(measurements, previousSettings, resultBoost, phoneModel, nextLang))
        }
    }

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
                const immediate = calibrate(updated, settings, false, phoneModel, lang)
                if (immediate.changed.length > 0) {
                    setPreviousSettings(oldSettings)
                    setResultBoost(false)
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
            const next = calibrate(updated, settings, false, phoneModel, lang)
            setPreviousSettings(oldSettings)
            setResultBoost(false)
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
        const next = calibrate(updated, settings, false, phoneModel, lang)
        setPreviousSettings(oldSettings)
        setResultBoost(boost)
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
        setChecked(text.checklist.map(() => false))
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
        const next = calibrate(measurements, settings, true, phoneModel, lang)
        setPreviousSettings(oldSettings)
        setResultBoost(true)
        setSettings(next.settings)
        setResult(next)
        setPhase('settings')
    }

    function saveProfile() {
        const profile: SavedProfile = {
            name: monitorName.trim() || `${text.defaultMonitor} ${profiles.length + 1}`,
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
        const copyText = [
            `${text.appTitle} - ${monitorName || text.defaultMonitor}`,
            `${text.brightness}: R ${settings.brightness.r}, G ${settings.brightness.g}, B ${settings.brightness.b}`,
            `${text.contrast}: R ${settings.contrast.r}, G ${settings.contrast.g}, B ${settings.contrast.b}`,
        ].join('\n')
        await navigator.clipboard.writeText(copyText)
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
        setChecked(text.checklist.map(() => false))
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
        setResultBoost(false)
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
        <main className={`relative w-full text-zinc-100 ${phase === 'setup' ? 'min-h-screen overflow-y-auto bg-[#0a0b0d]' : 'h-screen overflow-hidden'}`} style={{ backgroundColor: canvasColor }}>
            {phase === 'setup' && (
                <>
                    <div className="min-h-screen overflow-y-auto bg-[#0a0b0d] lg:hidden">
                        <header className="sticky top-0 z-30 flex items-start justify-between border-b border-white/10 bg-[#0a0b0d]/95 px-5 py-4 backdrop-blur-xl">
                            <div>
                                <h1 className="text-base font-semibold">{text.appTitle}</h1>
                                <p className="text-[10px] font-semibold text-lime-300">{text.copyright}</p>
                            </div>
                            <div className="flex items-center gap-2">
                                <LanguageDropdown lang={lang} onChange={changeLanguage} />
                                <FullscreenButton lang={lang} />
                            </div>
                        </header>
                        <div className="mx-auto max-w-lg space-y-4 p-5">
                            <section className="border border-lime-300/30 bg-lime-300/[0.06] p-5">
                                <p className="eyebrow text-lime-300">{text.mobileNoticeEyebrow}</p>
                                <h2 className="mt-2 text-xl font-semibold">{text.mobileNoticeTitle}</h2>
                                <p className="mt-3 text-sm leading-relaxed text-zinc-100/65">{text.mobileNoticeBody}</p>
                            </section>

                            <section className="border border-white/10 bg-white/[0.02] p-5">
                                <p className="eyebrow">{text.reference}</p>
                                <h2 className="mt-1 text-lg font-semibold">{text.aboutTitle}</h2>
                                <div className="mt-4 space-y-5 text-sm leading-relaxed text-zinc-100/60">
                                    <div><h3 className="mb-1 font-semibold text-zinc-100">{text.whatWhyTitle}</h3><p>{text.whatWhyBody}</p></div>
                                    <div><h3 className="mb-1 font-semibold text-zinc-100">{text.usageTitle}</h3><ol className="list-decimal space-y-1 pl-4">{text.usageSteps.map((step) => <li key={step}>{step}</li>)}</ol></div>
                                    <div><h3 className="mb-1 font-semibold text-zinc-100">{text.logicTitle}</h3><p>{text.logicBody}</p></div>
                                    <div><h3 className="mb-1 font-semibold text-zinc-100">{text.stackTitle}</h3><p>{text.stackBody}</p></div>
                                    <div><h3 className="mb-1 font-semibold text-zinc-100">{text.licenseTitle}</h3><p>{text.licenseBody}</p></div>
                                </div>
                            </section>

                            <section className="border border-white/10 bg-white/[0.02] p-5">
                                <p className="eyebrow mb-4">{text.contact}</p>
                                <div className="flex items-center gap-4">
                                    <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center border border-dashed border-white/20 bg-white/[0.02] text-[10px] text-zinc-400"><SlidersHorizontal size={18} /><span className="mt-1">{text.profilePhoto}</span></div>
                                    <div><p className="text-lg font-semibold text-zinc-100">Juho Hiltunen</p><p className="text-xs text-zinc-400">{text.profession}</p></div>
                                </div>
                                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
                                    <a className="flex min-h-11 items-center justify-center gap-2 border border-[#FFD700]/60 bg-[#FFD700]/15 px-3 text-xs font-semibold text-[#FFD700] transition hover:bg-[#FFD700] hover:text-black" href="https://hiltunenjuho.github.io/" target="_blank" rel="noreferrer"><span className="flex h-5 w-7 items-center justify-center border border-dashed border-current text-[7px]">LOGO</span><Globe size={15} />{text.portfolio}</a>
                                    <a className="flex min-h-11 items-center justify-center gap-2 border border-[#30363d] bg-[#21262d] px-3 text-xs font-semibold text-zinc-100 transition hover:bg-[#30363d]" href="https://github.com/hiltunenjuho" target="_blank" rel="noreferrer"><GitHubIcon />{text.github}</a>
                                    <a className="flex min-h-11 items-center justify-center gap-2 border border-[#0A66C2]/70 bg-[#0A66C2]/20 px-3 text-xs font-semibold text-zinc-100 transition hover:bg-[#0A66C2] hover:text-zinc-100" href="https://www.linkedin.com/in/hiltunenjuho/" target="_blank" rel="noreferrer"><LinkedInIcon />{text.linkedin}</a>
                                </div>
                            </section>
                        </div>
                    </div>

                    <div className="hidden min-h-screen bg-[#0a0b0d] lg:block">
                        <div className="mx-auto w-full max-w-[1340px] px-6 pb-8">
                            <header className="sticky top-0 z-30 mb-5 flex w-full items-start justify-between border-b border-white/10 bg-[#0a0b0d]/95 py-4 backdrop-blur-xl">
                                <div className="flex items-center gap-3">
                                    <div className="flex h-11 w-11 shrink-0 items-center justify-center border border-dashed border-white/25 bg-white/[0.02] text-[9px] font-semibold text-zinc-400">LOGO</div>
                                    <div>
                                        <h1 className="text-lg font-semibold text-zinc-100">{text.appTitle}</h1>
                                        <p className="mt-1 text-[10px] font-semibold text-lime-300">{text.copyright}</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <LanguageDropdown lang={lang} onChange={changeLanguage} />
                                    <FullscreenButton lang={lang} />
                                </div>
                            </header>
                            <div className="grid grid-cols-[300px_minmax(660px,1fr)_260px] gap-4 items-start">
                                <aside className="sticky top-24 max-h-[calc(100vh-116px)] overflow-y-auto border border-white/10 bg-[#0d0f12]/95 p-5 shadow-xl backdrop-blur-xl">
                                    <p className="eyebrow">{text.reference}</p>
                                    <h2 className="mt-1 text-lg font-semibold">{text.aboutTitle}</h2>
                                    <div className="mt-5 space-y-5 text-xs leading-relaxed text-zinc-100/60">
                                        <section><h3 className="mb-1.5 text-sm font-semibold text-zinc-100">{text.whatWhyTitle}</h3><p>{text.whatWhyBody}</p></section>
                                        <section><h3 className="mb-1.5 text-sm font-semibold text-zinc-100">{text.usageTitle}</h3><ol className="space-y-2">{text.usageSteps.map((step, index) => <li key={step}><span className="mr-1 text-lime-300">{index + 1}.</span>{step}</li>)}</ol></section>
                                        <section><h3 className="mb-1.5 text-sm font-semibold text-zinc-100">{text.logicOverviewTitle}</h3><p>{text.logicBody}</p></section>
                                        <section><h3 className="mb-1.5 text-sm font-semibold text-zinc-100">{text.stackTitle}</h3><p>{text.stackBody}</p></section>
                                        <section><h3 className="mb-1.5 text-sm font-semibold text-zinc-100">{text.licenseTitle}</h3><p>{text.licenseBody}</p></section>
                                    </div>
                                </aside>

                                <section className="w-full border border-white/10 bg-white/[0.02] p-6">
                                    <section>
                                        <label className="field-label" htmlFor="monitor-name">{text.monitorName} <span className="text-zinc-500">{text.optional}</span></label>
                                        <input id="monitor-name" className="field" value={monitorName} onChange={(event) => setMonitorName(event.target.value)} placeholder={text.monitorPlaceholder} />
                                        {profiles.length > 0 && (
                                            <div className="mt-2">
                                                <p className="field-label">{text.savedProfiles}</p>
                                                <div className="flex items-start gap-2">
                                                    <div className="min-w-0 flex-1">
                                                        <DarkDropdown
                                                            value={loadedProfileName ?? ''}
                                                            placeholder={text.loadProfile}
                                                            options={[
                                                                ...profiles.map((profile) => ({ value: profile.name, label: profile.name })),
                                                                ...(profiles.length > 1 ? [{ value: '__clear_all__', label: text.clearProfiles, danger: true }] : []),
                                                            ]}
                                                            onChange={(value) => {
                                                                if (value === '__clear_all__') clearProfiles()
                                                                else {
                                                                    const profile = profiles.find((item) => item.name === value)
                                                                    if (profile) loadProfile(profile)
                                                                }
                                                            }}
                                                            ariaLabel={text.loadProfile}
                                                        />
                                                    </div>
                                                    <button type="button" className="icon-button h-11 w-11 text-red-300 hover:border-red-300/30 hover:bg-red-300/10 hover:text-red-200" onClick={deleteLoadedProfile} disabled={!loadedProfileName} aria-label={text.deleteProfile} title={text.deleteProfile}><Trash2 size={16} /></button>
                                                </div>
                                                {loadedProfileName && <p className="mt-2 text-[10px] font-medium text-lime-300">{text.loaded}: {loadedProfileName}</p>}
                                            </div>
                                        )}
                                    </section>

                                    <section className="mt-5">
                                        <p className="field-label">{text.inputMode}</p>
                                        <div className="grid grid-cols-2 bg-white/[0.05] p-1">
                                            <button type="button" className={`segment px-2 ${inputMode === 'wireless' ? 'bg-zinc-100 text-black' : 'text-zinc-400'}`} onClick={() => setInputMode('wireless')}>{text.wirelessMode}</button>
                                            <button type="button" className={`segment px-2 ${inputMode === 'manual' ? 'bg-zinc-100 text-black' : 'text-zinc-400'}`} onClick={() => setInputMode('manual')}>{text.manualMode}</button>
                                        </div>
                                    </section>

                                    <section className="mt-5">
                                        <p className="field-label">{text.phoneProfile} <span className="text-zinc-500">{text.compensation}</span></p>
                                        <div className="grid grid-cols-1 gap-2">
                                            <div>
                                                <p className="mb-1 text-[10px] font-semibold text-zinc-500">{text.brand}</p>
                                                <DarkDropdown value={phoneSelection.brandId} placeholder={text.selectBrand} options={PHONE_BRANDS.map((brand) => ({ value: brand.id, label: brand.label }))} onChange={(value) => {
                                                    setPhoneSelection({ brandId: value, seriesId: '', modelId: '' })
                                                    setPhoneModel('')
                                                }} ariaLabel={text.selectBrand} />
                                            </div>
                                            <div>
                                                <p className="mb-1 text-[10px] font-semibold text-zinc-500">{text.series}</p>
                                                <DarkDropdown value={phoneSelection.seriesId} placeholder={text.selectSeries} options={selectedPhoneBrand?.series.map((series) => ({ value: series.id, label: series.label })) ?? []} onChange={(value) => {
                                                    setPhoneSelection((selection) => ({ ...selection, seriesId: value, modelId: '' }))
                                                    setPhoneModel('')
                                                }} disabled={!selectedPhoneBrand} ariaLabel={text.selectSeries} />
                                            </div>
                                            <div>
                                                <p className="mb-1 text-[10px] font-semibold text-zinc-500">{text.model}</p>
                                                <DarkDropdown value={phoneSelection.modelId} placeholder={text.selectModel} options={selectedPhoneSeries?.models.map((model) => ({ value: model.id, label: model.label })) ?? []} onChange={(value) => {
                                                    const selectedModel = selectedPhoneSeries?.models.find((model) => model.id === value)
                                                    if (!selectedModel) return
                                                    setPhoneSelection((selection) => ({ ...selection, modelId: value }))
                                                    setPhoneModel(selectedModel.label)
                                                }} disabled={!selectedPhoneSeries} ariaLabel={text.selectModel} />
                                            </div>
                                        </div>
                                        <label className="field-label mt-3" htmlFor="phone-model">{text.overrideLabel} <span className="text-zinc-500">{text.optional}</span></label>
                                        <input id="phone-model" className="field" value={phoneModel} onChange={(event) => {
                                            setPhoneModel(event.target.value)
                                            setPhoneSelection({ brandId: '', seriesId: '', modelId: '' })
                                        }} placeholder={text.overridePlaceholder} />
                                    </section>

                                    {inputMode === 'wireless' && (
                                        <div className="mt-5 space-y-3">
                                            <CameraPairingCard roomId={roomId} status={camera.status} lang={lang} />
                                            {window.location.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(window.location.hostname) && (
                                                <p className="border border-amber-300/25 bg-amber-300/[0.07] px-3 py-2 text-[11px] leading-relaxed text-amber-100/80">{text.httpsWarning}</p>
                                            )}
                                        </div>
                                    )}

                                    <section className="mt-5">
                                        <div className="mb-3 flex items-end justify-between">
                                            <div><p className="eyebrow">{text.beforeMeasuring}</p><h2 className="text-sm font-semibold text-zinc-100">{text.setupChecklist}</h2></div>
                                            <div className="flex items-center gap-3"><button type="button" onClick={() => setChecked(dynamicChecklistItems.map(() => true))} className="text-[11px] font-semibold underline underline-offset-2 text-lime-300/80">{text.checkAll}</button><span className="font-mono text-[11px] text-zinc-500">{checked.filter(Boolean).length}/{checked.length}</span></div>
                                        </div>
                                        <div className="space-y-1.5">
                                            {dynamicChecklistItems.map((item, index) => (
                                                <div key={item} className={`check-row ${checked[index] ? 'border-lime-300/30 bg-lime-300/[0.06]' : ''}`}>
                                                    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                                                        <input className="sr-only" type="checkbox" checked={checked[index]} onChange={() => setChecked((items) => items.map((value, itemIndex) => itemIndex === index ? !value : value))} />
                                                        <span className={`check-box ${checked[index] ? 'border-lime-300 bg-lime-300 text-black' : ''}`}>{checked[index] && <Check size={12} strokeWidth={3} />}</span>
                                                        <span className="text-xs leading-relaxed text-zinc-300">{item}</span>
                                                    </label>
                                                    <button type="button" onClick={() => setGuideIndex(index)} className="shrink-0 text-[10px] font-semibold text-lime-300/70 transition hover:text-lime-200">{text.how}</button>
                                                </div>
                                            ))}
                                        </div>
                                    </section>

                                    <section className="mt-5">
                                        <p className="field-label">{text.boostQuestion} <span className="block normal-case text-zinc-500">{text.boostDim}</span></p>
                                        <div className="my-1 grid grid-cols-2 bg-white/[0.05] p-1">{[false, true].map((value) => (<button key={String(value)} className={`segment ${boost === value ? 'bg-zinc-100 text-black' : 'text-zinc-400'}`} onClick={() => setBoost(value)}>{value ? text.boostYes : text.boostNo}</button>))}</div>
                                        <p className="field-label"><span className="block normal-case text-zinc-500">{text.boostHint}</span></p>
                                    </section>
                                    <button className="primary-button w-full" disabled={!isComplete} onClick={() => beginPass('full')}>{isComplete ? text.beginMeasurement : text.checklistRequired}</button>
                                </section>

                                <aside className="sticky top-24 border border-white/10 bg-[#0d0f12]/95 p-5 shadow-xl backdrop-blur-xl">
                                    <p className="eyebrow mb-4">{text.contact}</p>
                                    <div className="flex h-20 w-20 flex-col items-center justify-center border border-dashed border-white/20 bg-white/[0.02] text-[9px] text-zinc-400"><SlidersHorizontal size={20} /><span className="mt-1">{text.profilePhoto}</span></div>
                                    <div className="mt-4"><p className="text-lg font-semibold text-zinc-100">Juho Hiltunen</p><p className="mt-1 text-xs text-zinc-400">{text.profession}</p></div>
                                    <div className="mt-5 space-y-2">
                                        <a className="flex min-h-11 w-full items-center justify-center gap-2 border border-[#FFD700]/60 bg-[#FFD700]/15 px-3 text-xs font-semibold text-[#FFD700] transition hover:bg-[#FFD700] hover:text-black" href="https://hiltunenjuho.github.io/" target="_blank" rel="noreferrer"><span className="flex h-5 w-7 items-center justify-center border border-dashed border-current text-[7px]">LOGO</span><Globe size={15} />{text.portfolio}</a>
                                        <a className="flex min-h-11 w-full items-center justify-center gap-2 border border-[#30363d] bg-[#21262d] px-3 text-xs font-semibold text-zinc-100 transition hover:bg-[#30363d]" href="https://github.com/hiltunenjuho" target="_blank" rel="noreferrer"><GitHubIcon />{text.github}</a>
                                        <a className="flex min-h-11 w-full items-center justify-center gap-2 border border-[#0A66C2]/70 bg-[#0A66C2]/20 px-3 text-xs font-semibold text-zinc-100 transition hover:bg-[#0A66C2] hover:text-zinc-100" href="https://www.linkedin.com/in/hiltunenjuho/" target="_blank" rel="noreferrer"><LinkedInIcon />{text.linkedin}</a>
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
                                    <div><p className="eyebrow text-lime-300">{text.setupGuide}</p><h2 id="guide-title" className="mt-1 text-lg font-semibold text-zinc-100">{text.guides[guideIndex].title}</h2></div>
                                    <button type="button" className="icon-button" onClick={() => setGuideIndex(null)} aria-label={text.closeGuide}><X size={16} /></button>
                                </div>
                                <ol className="mt-5 space-y-3">
                                    {text.guides[guideIndex].steps.map((step, index) => (
                                        <li key={step} className="flex gap-3 text-sm leading-relaxed text-zinc-300"><span className="flex h-6 w-6 shrink-0 items-center justify-center bg-lime-300/10 font-mono text-xs font-bold text-lime-300">{index + 1}</span><span>{step}</span></li>
                                    ))}
                                </ol>
                                {'link' in text.guides[guideIndex] && (
                                    <a className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-lime-300 hover:text-lime-200" href={text.guides[guideIndex].link} target="_blank" rel="noreferrer">{text.guides[guideIndex].linkLabel}<Globe size={14} /></a>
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
                            <h1 className="mt-0.5 text-base font-semibold">{text.appTitle}</h1>
                            <p className="text-[10px] font-semibold text-lime-300">{text.copyright}</p>
                        </div>
                        <div className="flex items-center gap-2">
                            <LanguageDropdown lang={lang} onChange={changeLanguage} />
                            <FullscreenButton lang={lang} />
                        </div>
                    </header>

                    {phase === 'measurement' && (
                        <div className="space-y-5 p-5">
                            <div className="flex items-center justify-between">
                                <p className="eyebrow">{mode === 'full' ? text.measurementPass : formatTranslation(text.dynamicPass, { count: passCount })}</p>
                                <span className="font-mono text-xs text-zinc-100/45">{patchIndex + 1} / {activePatches.length}</span>
                            </div>
                            <div className="h-1 bg-white/10"><div className="h-full bg-lime-300" style={{ width: `${((patchIndex + 1) / activePatches.length) * 100}%` }} /></div>
                            <section>
                                <p className="text-[10px] uppercase text-zinc-100/40">{text.targetPatch}</p>
                                <h2 className="mt-1 text-xl font-semibold">{getPatchName(patch.id, lang)}</h2>
                                <p className="mt-1 text-xs leading-relaxed text-zinc-100/45">{inputMode === 'wireless' ? text.wirelessTargetHint : text.manualTargetHint}</p>
                            </section>
                            <TargetChannels target={patch.target} lang={lang} />

                            {inputMode === 'wireless' && (
                                <section className="space-y-3 border-y border-white/10 py-4">
                                    <div className="flex items-center justify-between">
                                        <p className="eyebrow">{text.cameraFeed}</p>
                                        <span className={`font-mono text-[10px] ${camera.status === 'Phone Camera Connected' ? 'text-lime-300' : 'text-zinc-100/40'}`}>{camera.status === 'Connecting...' ? text.hostStatus.connecting : camera.status === 'Waiting for phone...' ? text.hostStatus.waiting : camera.status === 'Phone Camera Connected' ? text.hostStatus.connected : text.hostStatus.disconnected}</span>
                                    </div>
                                    <LiveCameraPreview stream={camera.stream} onSample={setLiveRgb} lang={lang} />
                                    <div className="grid grid-cols-3 gap-2">
                                        {channels.map((channel) => (
                                            <div key={channel} className="border border-white/10 bg-white/[0.03] px-2 py-2 text-center">
                                                <span className="block text-[9px] font-semibold uppercase text-zinc-100/35">{text.channels[channel]}</span>
                                                <span className="mt-1 block font-mono text-base font-semibold text-zinc-100">{camera.stream ? liveRgb[channel] : '--'}</span>
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            )}

                            <section className="border-y border-white/10 py-4">
                                <div className="mb-2 flex justify-between text-[10px] uppercase text-zinc-100/40">
                                    <span>{text.liveRatio}</span>
                                    <span className="font-mono">{hasComparisonReading ? formatTranslation(text.deviation, { value: ratioScore.toFixed(1) }) : text.waitingReading}</span>
                                </div>
                                <div className="h-2 overflow-hidden bg-white/10">
                                    <div className={`h-full ${ratioScore < 3 ? 'bg-lime-300' : ratioScore < 8 ? 'bg-amber-400' : 'bg-red-400'}`} style={{ width: hasComparisonReading ? `${Math.max(2, 100 - Math.min(100, ratioScore * 4))}%` : '0%' }} />
                                </div>
                            </section>

                            <form key={`${patch.id}-${passCount}-${patchIndex}`} onSubmit={(event) => { event.preventDefault(); submitMeasurement() }} className="space-y-4">
                                <div className="grid grid-cols-3 gap-2">
                                    {channels.map((channel) => (
                                        <label key={channel}>
                                            <span className="mb-1 block text-[10px] font-semibold uppercase text-zinc-100/45">{text.channels[channel]}</span>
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
                                                aria-label={formatTranslation(text.measurementLabel, { channel: text.channels[channel] })}
                                            />
                                        </label>
                                    ))}
                                </div>
                                <p className="text-[10px] text-zinc-100/30">{text.manualEntryHint}</p>
                                {inputMode === 'wireless' && (
                                    <button type="button" className="primary-button w-full" onClick={captureWirelessReading} disabled={!camera.stream || camera.status !== 'Phone Camera Connected'}>{text.captureReading}</button>
                                )}
                                <div className="flex gap-2">
                                    <button type="button" className="secondary-button px-3" onClick={backMeasurement} disabled={patchIndex === 0}><ArrowLeft size={16} /> {text.back}</button>
                                    <button type="submit" className={inputMode === 'wireless' ? 'secondary-button flex-1 justify-center' : 'primary-button flex-1'} disabled={channels.some((channel) => input[channel] === '')}>{inputMode === 'wireless' ? text.submitEdited : text.submitReading}</button>
                                </div>
                            </form>
                        </div>
                    )}

                    {phase === 'settings' && result && (
                        <div className="space-y-5 p-5">
                            <div className="border border-lime-300/40 bg-lime-300/10 p-3"><div className="flex items-center gap-2 text-lime-300"><SlidersHorizontal size={18} /><span className="text-sm font-bold uppercase">{text.actionRequired}</span></div></div>
                            <div>
                                <h2 className="text-xl font-semibold">{text.calibratedValues}</h2>
                                <p className="mt-2 text-xs leading-relaxed text-zinc-100/60">{text.settingsInstruction}</p>
                                <p className="mt-2 text-xs font-semibold text-lime-300">{repeatCurrentPatch ? formatTranslation(text.remeasureInstruction, { patch: getPatchName(patch.id, lang) }) : text.continueInstruction}</p>
                            </div>
                            <SettingsTable result={result} previous={previousSettings} lang={lang} />
                            <div className="space-y-2">
                                <p className="eyebrow">{text.detectedConditions}</p>
                                {result.issues.map((issue) => (
                                    <div key={issue} className="flex gap-2 border-l border-white/15 pl-3 text-xs leading-relaxed text-zinc-100/55">
                                        <span className="pt-0.5 text-lime-300">•</span><span>{issue}</span>
                                    </div>
                                ))}
                            </div>
                            <button className="primary-button w-full" onClick={continueAfterSettings}>{repeatCurrentPatch ? formatTranslation(text.applyRemeasure, { patch: getPatchName(patch.id, lang) }) : text.applyContinue}</button>
                        </div>
                    )}

                    {phase === 'satisfaction' && result && (
                        <div className="space-y-5 p-5">
                            <CheckCircle2 className="text-lime-300" size={30} />
                            <div>
                                <p className="eyebrow">{text.verificationComplete}</p>
                                <h2 className="mt-1 text-xl font-semibold">{text.brightnessSatisfaction}</h2>
                                <p className="mt-2 text-xs leading-relaxed text-zinc-100/50">{text.satisfactionBody}</p>
                            </div>
                            <div className="border border-white/10 bg-white/[0.03] p-3">
                                <div className="flex items-center justify-between text-xs"><span className="text-zinc-100/45">{text.balanceDeviation}</span><span className="font-mono text-lime-300">{grayError * 100 < 3 ? '< 3%' : `${(grayError * 100).toFixed(1)}%`}</span></div>
                            </div>
                            {boost && (
                                <div className="border border-lime-300/30 bg-lime-300/[0.08] px-3 py-2 text-[11px] font-semibold text-lime-300">
                                    {text.boostReady}
                                </div>
                            )}
                            <p className="text-sm font-medium">{text.satisfiedQuestion}</p>
                            <div className="grid grid-cols-2 gap-2">
                                <button className={boost ? 'secondary-button justify-center border-lime-300/50 bg-lime-300/10 text-lime-300' : 'secondary-button justify-center'} onClick={increaseBrightness}>{text.boostIt}</button>
                                <button className="primary-button" onClick={saveProfile}>{text.saveProfile}</button>
                            </div>
                        </div>
                    )}

                    {phase === 'final' && result && (
                        <div className="space-y-6 p-5">
                            <div className="flex h-10 w-10 items-center justify-center bg-lime-300 text-black"><Check size={22} strokeWidth={3} /></div>
                            <div>
                                <p className="eyebrow">{text.calibrationSaved}</p>
                                <h2 className="mt-1 text-2xl font-semibold">{monitorName}</h2>
                                <p className="mt-2 text-xs text-zinc-100/45">{text.profileStored}</p>
                            </div>
                            <SettingsTable result={{ ...result, settings, changed: [] }} previous={settings} lang={lang} />
                            <div className="space-y-2">
                                <button className="primary-button w-full" onClick={copySettings}>{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? text.copied : text.copySettings}</button>
                                <button className="secondary-button w-full justify-center" onClick={reset}><RotateCcw size={15} />{text.newCalibration}</button>
                            </div>
                        </div>
                    )}

                    <footer className="flex items-center gap-2 border-t border-white/10 px-5 py-3 text-[10px] text-zinc-100/25">
                        <Clipboard size={11} /> {text.privacyFooter}
                    </footer>
                </div>
            )}
        </main>
    )
}



