/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
        mono: [
          '"JetBrains Mono"',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
      colors: {
        indigo: {
          50: 'rgb(var(--dn-accent-50) / <alpha-value>)',
          100: 'rgb(var(--dn-accent-100) / <alpha-value>)',
          200: 'rgb(var(--dn-accent-200) / <alpha-value>)',
          300: 'rgb(var(--dn-accent-300) / <alpha-value>)',
          400: 'rgb(var(--dn-accent-400) / <alpha-value>)',
          500: 'rgb(var(--dn-accent-500) / <alpha-value>)',
          600: 'rgb(var(--dn-accent-600) / <alpha-value>)',
          700: 'rgb(var(--dn-accent-700) / <alpha-value>)',
          800: 'rgb(var(--dn-accent-800) / <alpha-value>)',
          900: 'rgb(var(--dn-accent-900) / <alpha-value>)',
          950: 'rgb(var(--dn-accent-950) / <alpha-value>)',
        },
        surface: {
          light: '#ffffff',
          subtle: '#f7f8fa',
          dark: '#0f1117',
          darkSubtle: '#161922',
          darkElevated: '#1d212d',
        },
      },
    },
  },
  plugins: [],
};
