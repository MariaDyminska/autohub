/** @type {import('tailwindcss').Config} */
import defaultColors from 'tailwindcss/colors';

// Кольори, що змінюються в темній темі, задаються CSS-змінними (client/src/theme.css):
// уся палітра перемикається класом .dark на <html> без змін у компонентах.
const v = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;
const themed = (name, shades, base) =>
  Object.fromEntries(Object.entries(base).map(([k, val]) => [k, shades.includes(k) ? v(`${name}-${k}`) : val]));
const TINTS = ['50', '100', '200', '700', '800'];

export default {
  darkMode: 'class',
  content: ['./client/index.html', './client/src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        slate: themed('slate', Object.keys(defaultColors.slate), defaultColors.slate),
        // основний колір — бордовий (вишневий): кнопки, посилання, ціни-акценти
        brand: themed('brand', TINTS, {
          50: '#fff1f3',
          100: '#ffe0e6',
          200: '#fec5d0',
          300: '#fb98ab',
          400: '#f05e7d',
          500: '#c81e4a',
          600: '#9f1239',
          700: '#881337',
          800: '#6f1230',
          900: '#4c0519',
        }),
        // графіт — шапка, банер пошуку
        graphite: { 700: '#2b3038', 800: '#1f2328', 900: '#15181c' },
        emerald: themed('emerald', TINTS, defaultColors.emerald),
        rose: themed('rose', TINTS, defaultColors.rose),
        amber: themed('amber', TINTS, defaultColors.amber),
        sky: themed('sky', TINTS, defaultColors.sky),
        violet: themed('violet', TINTS, defaultColors.violet),
        ink: v('ink'),
        page: v('page'),
        surface: v('surface'),
        // незмінні темні кольори (банер, панель порівняння) і насичені кнопки
        night: '#0f172a',
        brandDeep: '#881337',
        roseDeep: '#be123c',
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
