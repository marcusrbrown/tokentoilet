import type {StorybookConfig} from '@storybook/nextjs-vite'
import * as path from 'node:path'
import {mergeConfig} from 'vite'

const modulePath = path.dirname(new URL(import.meta.url).pathname)

// Every Storybook build and dev server gets these instead of real values. `env.ts` validates them.
const placeholderEnv = {
  NEXT_PUBLIC_APP_URL: 'http://localhost:6006',
  NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID: '00000000000000000000000000000000',
}

// Stories must not reach the network: the browser itself refuses anything but Storybook's own origin.
const contentSecurityPolicy = [
  "default-src 'self' data: blob:",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:",
  "style-src 'self' 'unsafe-inline'",
].join('; ')

const config: StorybookConfig = {
  stories: [
    '../components/**/*.stories.@(js|jsx|mjs|ts|tsx)',
    '../app/**/*.stories.@(js|jsx|mjs|ts|tsx)',
    '../lib/**/*.stories.@(js|jsx|mjs|ts|tsx)',
  ],
  addons: ['@storybook/addon-docs', '@storybook/addon-links', '@storybook/addon-themes'],
  framework: {
    name: '@storybook/nextjs-vite',
    options: {
      nextConfigPath: path.resolve(process.cwd(), 'next.config.ts'),
    },
  },
  typescript: {
    check: false,
    reactDocgen: 'react-docgen-typescript',
    reactDocgenTypescriptOptions: {
      shouldExtractLiteralValuesFromEnum: true,
      // Enhanced prop filtering for design system components
      propFilter: prop => {
        if (!prop.parent) return true
        // Include design token and utility types
        if (prop.parent.fileName.includes('lib/design-tokens')) return true
        if (prop.parent.fileName.includes('lib/utils')) return true
        // Exclude node_modules except for specific design system packages
        return !prop.parent.fileName.includes('node_modules')
      },
      // Improve TypeScript compilation performance
      compilerOptions: {
        allowSyntheticDefaultImports: false,
        esModuleInterop: false,
      },
      // Better handling of variant types from cva
      shouldRemoveUndefinedFromOptional: true,
    },
  },
  staticDirs: ['../public'],
  previewHead: head => `<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy}">${head ?? ''}`,
  // Enable Next.js features
  features: {
    experimentalRSC: true,
  },
  docs: {
    defaultName: 'Documentation',
  },
  core: {
    disableTelemetry: true,
  },
  // Path aliases for design tokens and utilities, and stubs for Node-only transports.
  // Vite reads postcss.config.mjs itself, which is what runs TailwindCSS v4.
  viteFinal: async config =>
    mergeConfig(config, {
      plugins: [
        {
          // The Next.js plugin compiles NEXT_PUBLIC_* from .env files and the shell into the bundle.
          // Running after it, drop every one of those and define the placeholders.
          name: 'storybook-placeholder-env',
          enforce: 'post',
          config(viteConfig: {define?: Record<string, unknown>}) {
            const define = (viteConfig.define ??= {})
            for (const key of Object.keys(define)) {
              if (key.startsWith('process.env.NEXT_PUBLIC_')) delete define[key]
            }
            for (const [name, value] of Object.entries(placeholderEnv)) {
              define[`process.env.${name}`] = JSON.stringify(value)
            }
          },
        },
      ],
      resolve: {
        alias: {
          '@': path.resolve(modulePath, '../'),
          '@/components': path.resolve(modulePath, '../components'),
          '@/lib': path.resolve(modulePath, '../lib'),
          '@/hooks': path.resolve(modulePath, '../hooks'),
          '@/app': path.resolve(modulePath, '../app'),
          'thread-stream': path.resolve(modulePath, '../config/stubs/empty-module.ts'),
          'sonic-boom': path.resolve(modulePath, '../config/stubs/empty-module.ts'),
          accounts: path.resolve(modulePath, '../config/stubs/empty-module.ts'),
        },
      },
    }),
}

export default config
