/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './home/index.html',
    './work/index.html',
    './gardenleave/index.html',
    './gardenleave/tierlist/index.html',
    './tiers/index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        slate: {
          950: '#060913',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
