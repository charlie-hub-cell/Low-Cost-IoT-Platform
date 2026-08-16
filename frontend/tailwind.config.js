/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eefbf6',
          100: '#d3f5e7',
          400: '#2fc48f',
          500: '#17a074',
          600: '#0f7f5c',
          700: '#0a6448',
        },
      },
    },
  },
  plugins: [],
};
