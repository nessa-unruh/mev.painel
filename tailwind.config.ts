import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#455B54',
        secondary: '#5E6D66',
        accent: '#C0BDB1',
        background: '#FAF9F7',
        surface: '#FFFFFF',
        border: '#EAE6DF',
        'text-primary': '#2F3532',
        'text-secondary': '#6B6F6B',
      },
      fontFamily: {
        display: ['"Josefin Sans"', 'sans-serif'],
        body: ['Inter', 'sans-serif'],
      },
      fontSize: {
        h1: ['40px', { lineHeight: '1.2' }],
        h2: ['32px', { lineHeight: '1.3' }],
        h3: ['24px', { lineHeight: '1.4' }],
        h4: ['20px', { lineHeight: '1.5' }],
        'body-lg': ['16px', { lineHeight: '1.5' }],
        body: ['14px', { lineHeight: '1.5' }],
        small: ['12px', { lineHeight: '1.4' }],
        caption: ['11px', { lineHeight: '1.4' }],
      },
      spacing: {
        '1': '8px',
        '2': '16px',
        '3': '24px',
        '4': '32px',
        '5': '40px',
        '6': '48px',
        '8': '64px',
      },
      borderRadius: {
        sm: '8px',
        md: '12px',
        lg: '16px',
        xl: '24px',
        '2xl': '32px',
        pill: '99px',
      },
      boxShadow: {
        xs: '0 2px 4px rgba(0,0,0,0.08)',
        sm: '0 4px 12px rgba(0,0,0,0.08)',
        md: '0 12px 24px rgba(0,0,0,0.08)',
      },
      maxWidth: {
        container: '1440px',
      },
    },
  },
  plugins: [],
} satisfies Config
