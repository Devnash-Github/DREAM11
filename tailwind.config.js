/** @type {import('tailwindcss').Config} */
// DREAM11 prototype design tokens. Every component uses these names; change a value here to retheme.
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          bg: '#080808',       // main background
          bg2: '#101010',      // secondary background (sidebar, header, footer)
          surface: '#171717',  // raised surfaces, inputs
          card: '#1D1D1D',     // cards
          line: '#292929',     // borders
          red: '#E50914',      // primary action / active state
          red2: '#C40018',     // secondary red, pressed states
          crimson: '#850000',  // promotional surfaces
          blood: '#450000',    // darkest red, gradient ends
          on: '#FFFFFF',       // text on red
          text: '#FFFFFF',
          muted: '#B8B8B8',    // secondary text
          dim: '#777777',      // muted text
          gold: '#F5C542',     // special tournament accents
          live: '#FF3030',     // live indicator
        },
      },
      backgroundImage: {
        'brand-accent': 'linear-gradient(135deg, #E50914 0%, #C40018 100%)',
        'brand-promo': 'linear-gradient(135deg, #850000 0%, #450000 60%, #1a0000 100%)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Barlow Condensed"', 'Oswald', 'Impact', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'red-glow': '0 10px 40px -12px rgba(229, 9, 20, 0.55)',
      },
      screens: {
        xs: '475px',
      },
      animation: {
        'fade-in': 'fadeIn 0.35s ease-out',
        'slide-up': 'slideUp 0.4s ease-out',
        'shimmer': 'shimmer 1.5s infinite',
      },
      keyframes: {
        fadeIn: { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        slideUp: { '0%': { opacity: '0', transform: 'translateY(12px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        shimmer: { '0%': { backgroundPosition: '-200% 0' }, '100%': { backgroundPosition: '200% 0' } },
      },
    },
  },
  plugins: [],
}
