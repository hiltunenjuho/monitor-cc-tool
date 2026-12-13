import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { MobileCameraSensor } from './components/WirelessCamera'
import './index.css'

const cameraRoomId = new URLSearchParams(window.location.search).get('cam')

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        {cameraRoomId ? <MobileCameraSensor roomId={cameraRoomId} /> : <App />}
    </StrictMode>,
)
