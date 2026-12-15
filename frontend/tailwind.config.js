/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ivory: {
          50: '#F6F4EC',
          100: '#EFECE2',
          200: '#E4E0D3',
          300: '#D4CFC0',
        },
        forest: {
          50: '#EEF5F0',
          100: '#DCE7DF',
          200: '#BDD3C3',
          300: '#92B69C',
          500: '#316C4C',
          600: '#215338',
          700: '#17402A',
          800: '#0E2F1E',
          900: '#092215',
          950: '#05160D',
        },
        sage: {
          50: '#F2F6F3',
          100: '#DCE7DF',
          200: '#C4D6C9',
          300: '#9BB7A3',
          400: '#6D9278',
          600: '#3D6249',
        },
        charcoal: {
          900: '#1B1E1B',
          800: '#2E322E',
          700: '#454A44',
          600: '#5C615A',
          500: '#747971',
          400: '#969A91',
          300: '#BEBFA8',
        },
        terracotta: {
          50: '#FDF6F0',
          100: '#F9E8D9',
          200: '#F1CFB3',
          500: '#C47934',
          600: '#A85F22',
          700: '#894B1A',
        },
        brand: {
          50: '#EEF5F0',
          100: '#DCE7DF',
          200: '#BDD3C3',
          300: '#92B69C',
          400: '#568B6B',
          500: '#316C4C',
          600: '#215338',
          700: '#17402A',
          800: '#0E2F1E',
          900: '#092215',
          950: '#05160D',
        },
      },
      fontFamily: {
        serif: ['Newsreader', 'Georgia', 'Cambria', 'Times New Roman', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        'card': '0 1px 2px 0 rgba(27, 30, 27, 0.04)',
        'card-hover': '0 4px 12px -2px rgba(27, 30, 27, 0.07)',
      },
      keyframes: {
        editorialIn: {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'editorial-in': 'editorialIn 220ms cubic-bezier(0.22, 1, 0.36, 1) forwards',
      },
    },
  },
  plugins: [],
};
