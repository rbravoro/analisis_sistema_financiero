import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-inter)', 'Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      colors: {
        cla: {
          navy: '#003462',
          'navy-dark': '#00274D',
          'navy-btn': '#003B73',
          'navy-hover': '#0B5ED7',
          'navy-surface': '#1E3A5F',
          cyan: '#00C8FF',
          'cyan-bar': '#00CBFF',
          'cyan-logo': '#3ABFF0',
          magenta: '#FA1C71',
          blue: '#3498DB',
          green: '#0E9F6E',
          'green-dark': '#0B7D55',
          amber: '#D97706',
          'amber-dark': '#B45309',
          canvas: '#F5F8FE',
          'canvas-alt': '#F8F9FA',
          border: '#DFE7EF',
        },
      },
      backgroundImage: {
        'cla-header': 'linear-gradient(135deg, #003462 0%, #003B73 55%, #00C8FF 100%)',
        'cla-vertical': 'linear-gradient(180deg, #003462 0%, #00C8FF 100%)',
      },
      boxShadow: {
        'cla-card': '0 4px 16px -2px rgba(0, 52, 98, 0.08), 0 2px 6px -2px rgba(0, 52, 98, 0.04)',
      },
    },
  },
  plugins: [],
};

export default config;
