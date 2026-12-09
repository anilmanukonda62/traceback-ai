import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#070A11',
        surface: {
          DEFAULT: '#0E1420',
          elevated: '#141D2E',
          border: '#1E293B'
        },
        accent: {
          cyan: '#22D3EE',
          indigo: '#818CF8',
          violet: '#A78BFA'
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace']
      }
    }
  },
  plugins: []
};

export default config;
