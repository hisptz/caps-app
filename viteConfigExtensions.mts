import path from 'path'
import { defineConfig, ConfigEnv } from 'vite'

const viteConfig = defineConfig(async (configEnv: ConfigEnv) => {
    const { mode } = configEnv
    return {
        // In dev environments, don't clear the terminal after files update
        clearScreen: mode !== 'development',
        // Use an import alias: import from '@/' anywhere instead of 'src/'
        resolve: {
            alias: { '@': path.resolve(__dirname, 'src') },
            // chap-blocks packages (vendor/chap-blocks) must share the app's copies
            dedupe: [
                'react',
                'react-dom',
                '@tanstack/react-query',
                'highcharts',
            ],
        },
        // ...other config options here
    }
})

export default viteConfig
