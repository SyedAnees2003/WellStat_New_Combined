/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#0D1B2A',
          50: '#E8EDF1',
          100: '#C7D2DC',
          200: '#9FB2C2',
          300: '#6E8499',
          400: '#475B72',
          500: '#2C4055',
          600: '#1B2E42',
          700: '#13283C',
          800: '#0F2233',
          900: '#0D1B2A',
        },
        teal: {
          DEFAULT: '#28B5C8',
          light: '#4FC9D9',
          dark: '#1F95A6',
        },
        healthy: '#1D9E75',
        warning: '#EF9F27',
        fault: '#E24B4A',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
      },
    },
  },
  plugins: [],
};
