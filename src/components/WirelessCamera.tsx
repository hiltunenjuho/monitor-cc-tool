import { useEffect, useRef, useState } from 'react'
import Peer, { type MediaConnection } from 'peerjs'
import { QRCodeSVG } from 'qrcode.react'
import { Camera, Check, Copy, Smartphone, Wifi, WifiOff } from 'lucide-react'
import type { RGB } from '../types/calibration'
import { detectInitialLanguage, translations, type Lang } from '../i18n/translations'

type HostStatus = 'Connecting...' | 'Waiting for phone...' | 'Phone Camera Connected' | 'Disconnected'
type MobileStatus = 'Connecting...' | 'Connected to PC — Point reticle at monitor center' | 'Disconnected'
type CameraCapabilities = MediaTrackCapabilities & {
    whiteBalanceMode?: string[]
    exposureMode?: string[]
    zoom?: { min: number; max: number; step: number }
}
type WakeLockNavigator = Navigator & {
    wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinel> }
}

export function createRoomId() {
    const bytes = crypto.getRandomValues(new Uint8Array(4))
    const token = Array.from(bytes, (value) => value.toString(36).padStart(2, '0')).join('').slice(0, 7)
    return `mcc-${token}`
}

export function useDesktopPhoneCamera(enabled: boolean, roomId: string) {
    const [status, setStatus] = useState<HostStatus>('Connecting...')
    const [stream, setStream] = useState<MediaStream | null>(null)
    const callRef = useRef<MediaConnection | null>(null)

    useEffect(() => {
        if (!enabled) {
            setStatus('Disconnected')
            setStream(null)
            return
        }

        setStatus('Connecting...')
        const peer = new Peer(roomId)
        const markDisconnected = () => {
            setStatus('Disconnected')
            setStream(null)
        }
        const markConnected = () => setStatus('Phone Camera Connected')

        peer.on('open', () => setStatus('Waiting for phone...'))
        peer.on('connection', (connection) => {
            connection.on('open', markConnected)
            connection.on('close', markDisconnected)
            connection.on('error', markDisconnected)
        })
        peer.on('call', (call) => {
            callRef.current?.close()
            callRef.current = call
            call.answer()
            call.on('stream', (incomingStream) => {
                setStream(incomingStream)
                markConnected()
            })
            call.on('close', markDisconnected)
            call.on('error', markDisconnected)
        })
        peer.on('disconnected', markDisconnected)
        peer.on('error', markDisconnected)

        return () => {
            callRef.current?.close()
            callRef.current = null
            peer.destroy()
        }
    }, [enabled, roomId])

    return { status, stream }
}

export function CameraPairingCard({ roomId, status, lang }: { roomId: string; status: HostStatus; lang: Lang }) {
    const [copied, setCopied] = useState(false)
    const text = translations[lang]
    const connectionUrl = `${window.location.origin}${import.meta.env.BASE_URL}?cam=${roomId}`
    const statusText = status === 'Connecting...' ? text.hostStatus.connecting : status === 'Waiting for phone...' ? text.hostStatus.waiting : status === 'Phone Camera Connected' ? text.hostStatus.connected : text.hostStatus.disconnected

    async function copyLink() {
        await navigator.clipboard.writeText(connectionUrl)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1600)
    }

    return (
        <section className="border border-white/10 bg-white/[0.03] p-3">
            <div className="flex items-center justify-between gap-2">
                <div>
                    <p className="eyebrow">{text.wirelessPairing}</p>
                    <h3 className="mt-1 text-sm font-semibold">{text.connectCamera}</h3>
                </div>
                <span className={`flex items-center gap-1.5 text-[10px] font-semibold ${status === 'Phone Camera Connected' ? 'text-lime-300' : 'text-zinc-100/50'}`}>
                    {status === 'Phone Camera Connected' ? <Wifi size={13} /> : <WifiOff size={13} />}{statusText}
                </span>
            </div>

            <div className="mt-4 flex items-center gap-3">
                <div className="shrink-0 bg-white p-2">
                    <QRCodeSVG value={connectionUrl} size={112} bgColor="#ffffff" fgColor="#111318" level="M" />
                </div>
                <div className="min-w-0 flex-1">
                    <p className="text-xs leading-relaxed text-zinc-100/55">{text.scanPhone}</p>
                    <button type="button" className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-lime-300" onClick={copyLink}>
                        {copied ? <Check size={13} /> : <Copy size={13} />}{copied ? text.linkCopied : text.copyLink}
                    </button>
                </div>
            </div>
            <input className="field mt-3 !py-2 font-mono text-[10px] text-zinc-100/50" readOnly value={connectionUrl} aria-label={text.cameraLinkLabel} onFocus={(event) => event.target.select()} />
            <CameraSetupDiagram lang={lang} />
        </section>
    )
}

function CameraSetupDiagram({ lang }: { lang: Lang }) {
    const text = translations[lang]
    return (
        <div className="mt-4 border-t border-white/10 pt-4">
            <p className="eyebrow mb-3">{text.diagramTitle}</p>
            <svg viewBox="0 0 680 290" className="h-auto w-full" role="img" aria-label={text.diagramAlt}>
                <g stroke="#858b93" strokeWidth="1" strokeDasharray="2 3" opacity="0.7">
                    <path d="M137.9 206V258" />
                    <path d="M509.4 117V258" />
                </g>

                <g transform="translate(10 0)" strokeLinejoin="round">
                    <path d="M134.1 179 170.1 179 111.9 208.1 75.9 208.1Z" fill="#2c313a" stroke="#737981" strokeWidth="1.5" />
                    <path d="M111.9 208.1 170.1 179 170.1 183 111.9 212.1Z" fill="#1b1e23" stroke="#737981" strokeWidth="1.5" />
                    <path d="M75.9 208.1 111.9 208.1 111.9 212.1 75.9 212.1Z" fill="#20242a" stroke="#737981" strokeWidth="1.5" />
                    <path d="M100.3 151 112.3 151 112.3 196.8 100.3 196.8Z" fill="#1b1e23" stroke="#737981" strokeWidth="1.5" />
                    <path d="M112.3 151 130.8 144.9 130.8 187.6 112.3 196.8Z" fill="#24282e" stroke="#737981" strokeWidth="1.5" />

                    <path d="M42 70 56 70 176 63.4 166.6 63.4Z" fill="#343a44" stroke="#737981" strokeWidth="1.5" />
                    <path d="M42 70 56 70 56 172 42 172Z" fill="#2c313a" stroke="#737981" strokeWidth="1.5" />
                    <path d="M56 70 176 63.4 176 131.8 56 172Z" fill="#181b20" stroke="#737981" strokeWidth="1.5" />
                    <path d="M64.7 76.5 171.9 68.5 171.9 128.3 64.7 162.1Z" fill="#b6ed5a" />

                    <path d="M120.5 99.1 134.9 96.8 134.9 114.5 120.5 117.8Z" fill="none" stroke="#111318" strokeWidth="1.6" />
                    <path d="M110.8 110.3 120.5 108.4M134.9 105.6 143.2 104M127.9 90.6V97.9M127.9 116.1V123.4" stroke="#111318" strokeWidth="1.2" fill="none" />
                </g>

                <g strokeLinejoin="round">
                    <path d="M533.2 222.3 557.2 222.3 542.3 199.9 518.3 199.9Z" fill="#2c313a" stroke="#747a82" strokeWidth="1.2" />
                    <path d="M557.2 222.3 542.3 199.9 542.3 203.9 557.2 226.3Z" fill="#1b1e23" stroke="#747a82" strokeWidth="1.2" />
                    <path d="M533.2 222.3 557.2 222.3 557.2 226.3 533.2 226.3Z" fill="#20242a" stroke="#747a82" strokeWidth="1.2" />
                    <rect x="530" y="186" width="6" height="26" fill="#2c313a" stroke="#747a82" strokeWidth="1.2" />
                </g>

                <g strokeLinejoin="round">
                    <polygon points="513.3,107 157.2,86.4 115.5,92 115.5,130.7" fill="#b6ed5a" fillOpacity="0.14" stroke="#b6ed5a" strokeWidth="1.2" />
                    <polygon points="115.5,92 157.2,86.4 157.2,120 115.5,130.7" fill="#b6ed5a" fillOpacity="0.14" stroke="#b6ed5a" strokeWidth="1.2" />
                    <path d="M513.3 107 115.5 92M513.3 107 157.2 120" fill="none" stroke="#b6ed5a" strokeWidth="1" strokeOpacity="0.55" strokeDasharray="4 3" />
                </g>

                <g strokeLinejoin="round">
                    <path d="M541 102 549 102 526.2 92.8 519.6 92.8Z" fill="#3a414c" stroke="#9aa0a8" strokeWidth="1.2" />
                    <path d="M541 102 549 102 549 198 541 198Z" fill="#2c313a" stroke="#9aa0a8" strokeWidth="1.2" />
                    <path d="M546.5 103 549 103 549 197 546.5 197Z" fill="#aab3bd" opacity="0.85" />
                    <path d="M541 102 519.6 92.8 519.6 171.8 541 198Z" fill="#1f2329" stroke="#9aa0a8" strokeWidth="1.2" />
                    <path d="M529.25 102.16 521.37 98.39 509.37 98.39 517.25 102.16Z" fill="#2b3038" stroke="#6b727b" strokeWidth="1" />
                    <path d="M517.25 102.16 529.25 102.16 529.25 116.03 517.25 116.03Z" fill="#14171b" stroke="#6b727b" strokeWidth="1" />
                    <path d="M517.25 102.16 509.37 98.39 509.37 111.26 517.25 116.03Z" fill="#0a0b0d" stroke="#6b727b" strokeWidth="1" />
                    <circle r="1" transform="matrix(-2.84 -1.36 0 5.36 513.3 107)" fill="#0a0b0d" stroke="#b6ed5a" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
                    <circle r="0.5" transform="matrix(-2.84 -1.36 0 5.36 513.3 107)" fill="#b6ed5a" fillOpacity="0.3" />
                </g>

                <path d="M513.3 107H137.9" stroke="#e4e4e7" strokeWidth="1.4" strokeDasharray="6 4" fill="none" />
                <circle cx="513.3" cy="107" r="1.8" fill="#e4e4e7" />
                <circle cx="137.9" cy="107" r="2.4" fill="#e4e4e7" stroke="#111318" strokeWidth="1" />
                <path d="M151.9 107V93H137.9" fill="none" stroke="#0a0b0d" strokeWidth="3.6" strokeLinejoin="miter" />
                <path d="M151.9 107V93H137.9" fill="none" stroke="#e4e4e7" strokeWidth="1.6" strokeLinejoin="miter" />

                <g fontFamily="sans-serif" fontSize="11.5" fill="#e4e4e7">
                    <path d="M151.9 93 201 60" stroke="#858b93" strokeWidth="0.8" />
                    <circle cx="151.9" cy="93" r="2" />
                    <text x="206" y="63">{text.perpendicular}</text>

                    <path d="M372 68V98.8" stroke="#858b93" strokeWidth="0.8" />
                    <circle cx="372" cy="98.8" r="2" />
                    <text x="340" y="63">{text.zoomRange}</text>

                    <path d="M62 230 100 210.1" stroke="#858b93" strokeWidth="0.8" />
                    <circle cx="100" cy="210.1" r="2" />
                    <text x="40" y="241">{text.darkRoom}</text>
                </g>

                <g stroke="#b6ed5a" strokeWidth="1.3" fill="none">
                    <path d="M137.9 252H284M363 252H509.4" />
                    <path d="M137.9 246V258M509.4 246V258" />
                    <path d="M133.9 256 141.9 248M505.4 256 513.4 248" />
                </g>
                <text x="323.5" y="256.3" textAnchor="middle" fill="#b6ed5a" fontSize="12.5" fontWeight="700" fontFamily="sans-serif">{text.setupDistance}</text>
            </svg>
            <p className="mt-2 text-[11px] leading-relaxed text-zinc-400">{text.setupDiagramHint}</p>
        </div>
    )
}

export function LiveCameraPreview({ stream, onSample, lang }: { stream: MediaStream | null; onSample: (rgb: RGB) => void; lang: Lang }) {
    const videoRef = useRef<HTMLVideoElement>(null)
    const text = translations[lang]

    useEffect(() => {
        if (!videoRef.current) return
        videoRef.current.srcObject = stream
        if (stream) void videoRef.current.play()
    }, [stream])

    useEffect(() => {
        if (!stream) return
        const canvas = document.createElement('canvas')
        const context = canvas.getContext('2d', { willReadFrequently: true })
        if (!context) return

        const interval = window.setInterval(() => {
            const video = videoRef.current
            if (!video || video.videoWidth === 0 || video.videoHeight === 0) return
            canvas.width = video.videoWidth
            canvas.height = video.videoHeight
            context.drawImage(video, 0, 0, canvas.width, canvas.height)
            const side = Math.max(1, Math.round(Math.min(canvas.width, canvas.height) * 0.2))
            const x = Math.round((canvas.width - side) / 2)
            const y = Math.round((canvas.height - side) / 2)
            const pixels = context.getImageData(x, y, side, side).data
            const totals = [0, 0, 0]
            const pixelCount = pixels.length / 4
            for (let index = 0; index < pixels.length; index += 4) {
                totals[0] += pixels[index]
                totals[1] += pixels[index + 1]
                totals[2] += pixels[index + 2]
            }
            onSample({
                r: Math.round(totals[0] / pixelCount),
                g: Math.round(totals[1] / pixelCount),
                b: Math.round(totals[2] / pixelCount),
            })
        }, 1000 / 15)

        return () => window.clearInterval(interval)
    }, [stream, onSample])

    return (
        <div className="relative aspect-video overflow-hidden border border-white/10 bg-black">
            <video ref={videoRef} className="h-full w-full object-cover" muted playsInline autoPlay />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="relative aspect-square h-[20%] border-2 border-lime-300 shadow-[0_0_0_999px_rgba(0,0,0,0.12)]">
                    <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 border border-black bg-lime-300" />
                </div>
            </div>
            {!stream && <div className="absolute inset-0 flex items-center justify-center text-xs text-zinc-100/45">{text.waitingStream}</div>}
        </div>
    )
}

export function MobileCameraSensor({ roomId }: { roomId: string }) {
    const [lang] = useState<Lang>(detectInitialLanguage)
    const text = translations[lang]
    const [status, setStatus] = useState<MobileStatus>('Connecting...')
    const [zoom, setZoom] = useState(1)
    const [nativeZoom, setNativeZoom] = useState(false)
    const [error, setError] = useState('')
    const videoRef = useRef<HTMLVideoElement>(null)
    const streamRef = useRef<MediaStream | null>(null)
    const wakeLockRef = useRef<WakeLockSentinel | null>(null)

    useEffect(() => {
        let cancelled = false
        let peer: Peer | null = null
        let call: MediaConnection | null = null

        async function start() {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    audio: false,
                    video: {
                        facingMode: { ideal: 'environment' },
                        width: { ideal: 1280 },
                        height: { ideal: 720 },
                    },
                })
                if (cancelled) {
                    stream.getTracks().forEach((track) => track.stop())
                    return
                }
                streamRef.current = stream
                if (videoRef.current) {
                    videoRef.current.srcObject = stream
                    void videoRef.current.play()
                }

                const track = stream.getVideoTracks()[0]
                const capabilities = track.getCapabilities() as CameraCapabilities
                const lockConstraints: Record<string, string> = {}
                if (capabilities.whiteBalanceMode?.includes('manual')) lockConstraints.whiteBalanceMode = 'manual'
                if (capabilities.exposureMode?.includes('manual')) lockConstraints.exposureMode = 'manual'
                if (Object.keys(lockConstraints).length > 0) {
                    try {
                        await track.applyConstraints({ advanced: [lockConstraints] } as MediaTrackConstraints)
                    } catch {
                        // Unsupported advanced constraints fall back to the camera defaults.
                    }
                }
                if (capabilities.zoom && (capabilities.zoom.max ?? 0) >= 1) setNativeZoom(true)

                peer = new Peer()
                peer.on('open', () => {
                    const connection = peer?.connect(roomId)
                    connection?.on('open', () => setStatus('Connected to PC — Point reticle at monitor center'))
                    connection?.on('close', () => setStatus('Disconnected'))
                    connection?.on('error', () => setStatus('Disconnected'))
                    call = peer?.call(roomId, stream) ?? null
                    call?.on('close', () => setStatus('Disconnected'))
                    call?.on('error', () => setStatus('Disconnected'))
                    connection?.on('open', () => connection.send({ type: 'camera-ready' }))
                })
                peer.on('error', () => {
                    setStatus('Disconnected')
                    setError(text.connectionFailed)
                })

                try {
                    wakeLockRef.current = await (navigator as WakeLockNavigator).wakeLock?.request('screen') ?? null
                } catch {
                    // The app remains usable when screen wake lock is unavailable or denied.
                }
            } catch {
                setStatus('Disconnected')
                setError(text.cameraUnavailable)
            }
        }

        void start()
        return () => {
            cancelled = true
            call?.close()
            peer?.destroy()
            streamRef.current?.getTracks().forEach((track) => track.stop())
            void wakeLockRef.current?.release()
        }
    }, [roomId, text.cameraUnavailable, text.connectionFailed])

    async function updateZoom(nextZoom: number) {
        setZoom(nextZoom)
        const track = streamRef.current?.getVideoTracks()[0]
        if (!track || !nativeZoom) return
        try {
            const zoomConstraint = { advanced: [{ zoom: nextZoom }] } as unknown as MediaTrackConstraints
            await track.applyConstraints(zoomConstraint)
        } catch {
            setNativeZoom(false)
        }
    }

    const connected = status.startsWith('Connected')
    return (
        <main className="relative h-[100dvh] w-screen overflow-hidden bg-black text-zinc-100">
            <video ref={videoRef} className="h-full w-full object-cover" style={{ transform: nativeZoom ? undefined : `scale(${zoom})` }} muted playsInline autoPlay />
            <div className="pointer-events-none absolute inset-0 bg-black/10" />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="relative aspect-square w-[20vmin] min-w-16 border-2 border-lime-300 shadow-[0_0_0_9999px_rgba(0,0,0,0.10)]">
                    <span className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 border border-black bg-lime-300" />
                </div>
            </div>

            <header className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/80 to-transparent p-4 pb-12">
                <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2 text-sm font-semibold"><Camera size={18} className="text-lime-300" />{text.phoneSensor}</div>
                    <Smartphone size={18} className="text-zinc-100/60" />
                </div>
                <div className={`mt-2 flex items-center gap-2 text-xs font-semibold ${connected ? 'text-lime-300' : 'text-zinc-100/65'}`}>
                    <span className={`h-2 w-2 rounded-full ${connected ? 'bg-lime-300' : 'bg-amber-300'}`} />{status === 'Connecting...' ? text.mobileStatus.connecting : connected ? text.mobileStatus.connected : text.mobileStatus.disconnected}
                </div>
                {error && <p className="mt-2 text-xs leading-relaxed text-red-300">{error}</p>}
            </header>

            <section className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-5 pb-6 pt-16">
                <div className="mx-auto max-w-md">
                    <div className="mb-2 flex items-center justify-between text-xs font-semibold"><span>{text.zoom}</span><span className="font-mono text-lime-300">{zoom.toFixed(1)}x</span></div>
                    <input className="w-full accent-lime-300" type="range" min="1" max="3" step="0.1" value={zoom} onChange={(event) => void updateZoom(Number(event.target.value))} aria-label={text.zoomLabel} />
                    <p className="mt-2 text-center text-[11px] text-zinc-100/55">{text.mobileHint}</p>
                </div>
            </section>
        </main>
    )
}

