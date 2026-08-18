/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#0D1B2A',
          900: '#13263A',
          800: '#1B3350',
          700: '#244264',
        },
        teal: {
          DEFAULT: '#28B5C8',
          400: '#3FC9DA',
          600: '#1E97A8',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
