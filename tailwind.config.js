/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#f2f8fd',
          100: '#e3f0fa',
          200: '#c3ddf3',
          300: '#96c2e6',
          400: '#62a1d5',
          500: '#3a82c1',
          600: '#2866a5',
          700: '#1e5183',
          800: '#16416d',
          900: '#042b5f',
          950: '#021b3f',
        },
        brand: {
          50: '#effbfe',
          100: '#d8f5fc',
          200: '#b6ebf9',
          300: '#7fdcf2',
          400: '#3ac5e6',
          500: '#0ca1db',
          600: '#0783bd',
          700: '#076a9b',
          800: '#0b577d',
          900: '#0e4968',
          light: '#7fe5f4',
          DEFAULT: '#0ca1db', // Cian del océano
          dark: '#0879b8',
        },
        accent: {
          50: '#fff7ed',
          100: '#ffedd5',
          200: '#fed7aa',
          300: '#fdba74',
          400: '#fb923c',
          500: '#f5820b',
          600: '#d95f05',
          700: '#b45309',
          800: '#92400e',
          900: '#78350f',
          DEFAULT: '#f5820b', // Naranja del sol y del 593
          dark: '#d95f05',
        },
        success: {
          50: '#f4fbe9',
          100: '#e6f6cf',
          200: '#cceca1',
          300: '#aade68',
          400: '#86c93a',
          500: '#58a00c', // Verde de la palmera
          600: '#47830b',
          700: '#38670c',
          800: '#2e520f',
          900: '#264510',
          DEFAULT: '#58a00c',
          dark: '#47830b',
        },
        sun: {
          100: '#fff6d6',
          200: '#ffe89a',
          300: '#f9cd14', // Amarillo del sol
          400: '#f7b500',
          500: '#f79e0a',
          DEFAULT: '#f9cd14',
        },
        warning: '#f79e0a',
        danger: '#ef4444',
      },
      boxShadow: {
        'soft': '0 10px 15px -3px rgba(4, 43, 95, 0.07)',
        'glass': '0 8px 32px rgba(4, 43, 95, 0.10)',
        'brand': '0 10px 15px -3px rgba(12, 161, 219, 0.30)',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        display: ['Outfit', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
