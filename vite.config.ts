import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
    base: '/monitor-cc-tool/',
    server: { host: true },
    plugins: [react()],
    test: {
        environment: 'jsdom',
    },
})
