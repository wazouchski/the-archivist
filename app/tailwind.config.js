/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        parchment: {
          50: '#fdf8f0',
          100: '#f4e4c1',
          200: '#e8d5a3',
          300: '#d4b978',
          400: '#c9a959',
          500: '#b8943d',
          600: '#8b6914',
          700: '#5c4a1a',
          800: '#3d2b1f',
          900: '#2d1b0e',
          950: '#1a0f06',
        },
        gold: {
          DEFAULT: '#c9a959',
          light: '#e0c878',
          dark: '#8b6914',
        }
      },
      fontFamily: {
        medieval: ['MedievalSharp', 'cursive'],
        gothic: ['UnifrakturMaguntia', 'cursive'],
        serif: ['Georgia', 'Cambria', 'Times New Roman', 'serif'],
      },
      backgroundImage: {
        'parchment-texture': "linear-gradient(135deg, #3d2b1f 0%, #2d1b0e 50%, #3d2b1f 100%)",
      }
    },
  },
  plugins: [],
}
