import { useEffect, useRef, useState } from 'react'
import Peer, { type MediaConnection } from 'peerjs'
import { QRCodeSVG } from 'qrcode.react'
import { Camera, Check, Copy, Smartphone, Wifi, WifiOff } from 'lucide-react'
import type { RGB } from '../types/calibration'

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

export function CameraPairingCard({ roomId, status }: { roomId: string; status: HostStatus }) {
    const [copied, setCopied] = useState(false)
    const connectionUrl = `${window.location.origin}${import.meta.env.BASE_URL}?cam=${roomId}`

    async function copyLink() {
        await navigator.clipboard.writeText(connectionUrl)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1600)
    }

    return (
        <section className="border border-white/10 bg-white/[0.03] p-3">
            <div className="flex items-center justify-between gap-2">
                <div>
                    <p className="eyebrow">Wireless pairing</p>
                    <h3 className="mt-1 text-sm font-semibold">Connect the phone camera</h3>
                </div>
                <span className={`flex items-center gap-1.5 text-[10px] font-semibold ${status === 'Phone Camera Connected' ? 'text-lime-300' : 'text-white/50'}`}>
                    {status === 'Phone Camera Connected' ? <Wifi size={13} /> : <WifiOff size={13} />}{status}
                </span>
            </div>

            <div className="mt-4 flex items-center gap-3">
                <div className="shrink-0 bg-white p-2">
                    <QRCodeSVG value={connectionUrl} size={112} bgColor="#ffffff" fgColor="#111318" level="M" />
                </div>
                <div className="min-w-0 flex-1">
                    <p className="text-xs leading-relaxed text-white/55">Scan with the phone on the same Wi-Fi network.</p>
                    <button type="button" className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-lime-300" onClick={copyLink}>
                        {copied ? <Check size={13} /> : <Copy size={13} />}{copied ? 'Link copied' : 'Copy camera link'}
                    </button>
                </div>
            </div>
            <input className="field mt-3 !py-2 font-mono text-[10px] text-white/50" readOnly value={connectionUrl} aria-label="Phone camera connection link" onFocus={(event) => event.target.select()} />
            <CameraSetupDiagram />
        </section>
    )
}

function CameraSetupDiagram() {
    return (
        <div className="mt-4 border-t border-white/10 pt-4">
            <p className="eyebrow mb-3">Camera setup & framing</p>
            <svg viewBox="0 0 310 150" className="h-auto w-full" role="img" aria-label="Phone positioned 50 to 70 centimeters from the center of a monitor at 90 degrees">
                <rect x="20" y="15" width="190" height="108" rx="3" fill="#1b1e22" stroke="#71757d" strokeWidth="2" />
                <rect x="30" y="25" width="170" height="88" fill="#b6ed5a" />
                <rect x="103" y="57" width="24" height="24" fill="none" stroke="#111318" strokeWidth="2" />
                <path d="M115 122h78M115 120v4M193 120v4" stroke="#b6ed5a" strokeWidth="2" />
                <text x="154" y="140" textAnchor="middle" fill="#b6ed5a" fontSize="10" fontFamily="sans-serif">50-70 cm</text>
                <g transform="translate(254 52) rotate(90)">
                    <rect x="-22" y="-11" width="44" height="22" rx="5" fill="#20242a" stroke="#d9dde2" strokeWidth="2" />
                    <circle cx="-13" cy="0" r="4" fill="#b6ed5a" />
                </g>
                <path d="M234 68h-20M214 68l7-6M214 68l7 6" stroke="#d9dde2" strokeWidth="2" />
                <path d="M235 45v46" stroke="#d9dde2" strokeWidth="1" strokeDasharray="4 3" />
                <text x="246" y="117" fill="#d9dde2" fontSize="10" textAnchor="middle" fontFamily="sans-serif">90°</text>
            </svg>
            <p className="mt-2 text-[11px] leading-relaxed text-white/55">Place the phone 50-70 cm away, perpendicular to screen center. Use 1.5x-2.0x zoom so the reticle sees only the solid patch, not bezels or room light. Keep room lights off.</p>
        </div>
    )
}

export function LiveCameraPreview({ stream, onSample }: { stream: MediaStream | null; onSample: (rgb: RGB) => void }) {
    const videoRef = useRef<HTMLVideoElement>(null)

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
            {!stream && <div className="absolute inset-0 flex items-center justify-center text-xs text-white/45">Waiting for phone stream...</div>}
        </div>
    )
}

export function MobileCameraSensor({ roomId }: { roomId: string }) {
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
                peer.on('error', (peerError) => {
                    setStatus('Disconnected')
                    setError(peerError.message)
                })

                try {
                    wakeLockRef.current = await (navigator as WakeLockNavigator).wakeLock?.request('screen') ?? null
                } catch {
                    // The app remains usable when screen wake lock is unavailable or denied.
                }
            } catch (cameraError) {
                setStatus('Disconnected')
                setError(cameraError instanceof Error ? cameraError.message : 'Unable to access the rear camera.')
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
    }, [roomId])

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
        <main className="relative h-[100dvh] w-screen overflow-hidden bg-black text-white">
            <video ref={videoRef} className="h-full w-full object-cover" style={{ transform: nativeZoom ? undefined : `scale(${zoom})` }} muted playsInline autoPlay />
            <div className="pointer-events-none absolute inset-0 bg-black/10" />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="relative aspect-square w-[20vmin] min-w-16 border-2 border-lime-300 shadow-[0_0_0_9999px_rgba(0,0,0,0.10)]">
                    <span className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 border border-black bg-lime-300" />
                </div>
            </div>

            <header className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/80 to-transparent p-4 pb-12">
                <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2 text-sm font-semibold"><Camera size={18} className="text-lime-300" />Phone Camera Sensor</div>
                    <Smartphone size={18} className="text-white/60" />
                </div>
                <div className={`mt-2 flex items-center gap-2 text-xs font-semibold ${connected ? 'text-lime-300' : 'text-white/65'}`}>
                    <span className={`h-2 w-2 rounded-full ${connected ? 'bg-lime-300' : 'bg-amber-300'}`} />{status}
                </div>
                {error && <p className="mt-2 text-xs leading-relaxed text-red-300">{error}</p>}
            </header>

            <section className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-5 pb-6 pt-16">
                <div className="mx-auto max-w-md">
                    <div className="mb-2 flex items-center justify-between text-xs font-semibold"><span>Zoom</span><span className="font-mono text-lime-300">{zoom.toFixed(1)}x</span></div>
                    <input className="w-full accent-lime-300" type="range" min="1" max="3" step="0.1" value={zoom} onChange={(event) => void updateZoom(Number(event.target.value))} aria-label="Camera zoom" />
                    <p className="mt-2 text-center text-[11px] text-white/55">Aim the center reticle at the solid color patch. Use 1.5x-2.0x and keep room lights off.</p>
                </div>
            </section>
        </main>
    )
}
