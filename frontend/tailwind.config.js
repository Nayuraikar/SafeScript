/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
      colors: {
        sand: '#E7DCCF',
        tan: '#CBB6A2',
        coastal: '#C9DCE6',
        navy: '#1F2A36',
        blush: '#D7B7C2',
      }
    },
  },
  plugins: [],
}