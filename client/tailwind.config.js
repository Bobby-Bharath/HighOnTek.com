/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        canvas: '#FAFAFA',
        surface: '#FFFFFF',
        subtle: '#F3F4F6',
        hairline: '#E5E7EB',
        'border-strong': '#D1D5DB',
        ink: '#111827',
        secondary: '#4B5563',
        muted: '#6B7280',
        'red-primary': '#DC2626',
        'red-hover': '#B91C1C',
        'red-light': '#FEF2F2',
        'red-border': '#FECACA',
        emerald: {
          bg: '#ECFDF5',
          text: '#047857',
          border: '#A7F3D0',
        },
        amber: {
          bg: '#FFFBEB',
          text: '#B45309',
          border: '#FDE68A',
        },
        obsidian: {
          DEFAULT: '#09090B',
          deep: '#050507',
          surface: '#121215',
        },
        charcoal: {
          DEFAULT: '#18181B',
          elevated: '#202026',
          card: '#161619',
          border: '#27272A',
          subtle: '#2E2E35',
        },
        cyber: {
          red: '#EF4444',
          crimson: '#DC2626',
          neon: '#FF2E4D',
          darkred: '#7F1D1D',
          cyan: '#06B6D4',
          emerald: '#10B981',
          amber: '#F59E0B',
        }
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', '"Inter"', 'sans-serif'],
        sans: ['"Inter"', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
        space: ['"Plus Jakarta Sans"', '"Inter"', 'sans-serif'],
        inter: ['"Inter"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      zIndex: {
        60: '60',
        70: '70',
      },
      boxShadow: {
        'clean-sm': '0 1px 2px rgba(17, 24, 39, 0.04)',
        'clean-md': '0 6px 18px rgba(17, 24, 39, 0.06)',
        'clean-xl': '0 20px 45px rgba(17, 24, 39, 0.16)',
        'glow-red': '0 0 20px -3px rgba(220, 38, 38, 0.35)',
        'glow-red-lg': '0 0 30px -4px rgba(220, 38, 38, 0.45)',
        'inner-card': 'inset 0 1px 0 0 rgba(255, 255, 255, 0.05)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'glow': 'glow 2s ease-in-out infinite alternate',
      },
      keyframes: {
        glow: {
          '0%': { boxShadow: '0 0 15px rgba(220, 38, 38, 0.2)' },
          '100%': { boxShadow: '0 0 25px rgba(220, 38, 38, 0.5)' },
        }
      }
    },
  },
  plugins: [],
}
