/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eefcf6',
          100: '#d6f7e8',
          200: '#adecd2',
          300: '#7adfb9',
          400: '#41c99b',
          500: '#1eae82',
          600: '#128c69',
          700: '#116f57',
          800: '#125948',
          900: '#11493c',
        },
      },
    },
  },
  plugins: [],
};
