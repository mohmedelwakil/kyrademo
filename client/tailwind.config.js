/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      // One motion language for every Tailwind transition: the shared ease-out, and
      // "transition-all" limited to cheap properties (never backdrop-filter or border widths).
      transitionProperty: {
        all: 'color, background-color, border-color, text-decoration-color, fill, stroke, opacity, box-shadow, transform, width, height',
      },
      transitionTimingFunction: { DEFAULT: 'cubic-bezier(0.23, 1, 0.32, 1)' },
      transitionDuration: { DEFAULT: '200ms' },

      // ── kyraAI 3-Theme Glassmorphism Design System ──────────────────────
      fontFamily: {
        display: ['Syne', 'system-ui', 'sans-serif'],
        sans:    ['Inter', 'system-ui', 'sans-serif'],
        mono:    ['JetBrains Mono', 'monospace'],
      },

      colors: {
        // Cool Icy Cobalt / Steel Blue palette
        kyra: {
          50:  '#f0f7ff',
          100: '#e0effe',
          200: '#bad9fa',
          300: '#84bbf6',
          400: '#4e9af0',
          500: '#2e78d2',
          600: '#215fb1',
          700: '#1c4c8e',
          800: '#1b3f73',
          900: '#1b355e',
          950: '#11223e',
        },

        brand: {
          50:  '#f0f7ff',
          100: '#e0effe',
          200: '#bad9fa',
          300: '#84bbf6',
          400: '#4e9af0',
          500: '#2e78d2',
          600: '#215fb1',
          700: '#1c4c8e',
          800: '#1b3f73',
          900: '#1b355e',
          950: '#11223e',
        },

        ice: {
          canvas:  '#d6e3f0',
          mist:    '#c3d7eb',
          frost:   '#edf4fc',
          glaze:   '#f5f9fe',
          navy:    '#25364d',
          ink:     '#0f172a',
        },

        obsidian: {
          950: '#0a0a0a',
          900: '#121214',
          850: '#17171a',
          800: '#1f1f24',
        },
      },

      boxShadow: {
        'kyra':       '0 0 0 2px rgba(46,120,210,0.32)',
        'glass':      '0 8px 32px rgba(23,52,92,0.06), inset 0 1px 0 rgba(255,255,255,0.85)',
        'glass-sm':   '0 4px 16px rgba(23,52,92,0.05), inset 0 1px 0 rgba(255,255,255,0.85)',
        'glass-hover':'0 12px 28px rgba(23,52,92,0.10), inset 0 1px 0 rgba(255,255,255,0.95)',
        'glass-dark': '0 12px 36px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,255,255,0.06)',
        'float-3d':   '0 22px 46px -8px rgba(15,35,66,0.22), 0 0 28px rgba(46,120,210,0.22)',
        '3d':         '0 20px 42px -12px rgba(15,35,66,0.16), 0 0 0 1px rgba(255,255,255,0.7)',
      },

      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px) rotate(0deg)' },
          '33%':      { transform: 'translateY(-8px) rotate(0.5deg)' },
          '66%':      { transform: 'translateY(-4px) rotate(-0.5deg)' },
        },
        spin3d: {
          '0%':   { transform: 'rotateY(0deg) rotateX(5deg)' },
          '100%': { transform: 'rotateY(360deg) rotateX(5deg)' },
        },
        fadeUp: {
          from: { opacity: '0', transform: 'translateY(10px)' },
          to:   { opacity: '1', transform: 'translateY(0)' },
        },
        fadeIn: {
          from: { opacity: '0' },
          to:   { opacity: '1' },
        },
        // Entrances settle without overshoot: a short move and fade on the shared ease-out.
        springPop: {
          from: { opacity: '0', transform: 'scale(0.97) translateY(-4px)' },
          to:   { opacity: '1', transform: 'none' },
        },
        springModal: {
          from: { opacity: '0', transform: 'scale(0.97) translateY(8px)' },
          to:   { opacity: '1', transform: 'none' },
        },
        shimmer: {
          '0%':   { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        slideInRight: {
          from: { transform: 'translateX(100%)', opacity: '0' },
          to:   { transform: 'translateX(0)',    opacity: '1' },
        },
      },

      animation: {
        float:         'float 6s ease-in-out infinite',
        'float-slow':  'float 9s ease-in-out infinite',
        'spin-3d':     'spin3d 20s linear infinite',
        // Keep in step with --ease-out / --dur-* in index.css and src/lib/motion.js.
        'fade-up':     'fadeUp 260ms cubic-bezier(0.23,1,0.32,1) both',
        'fade-in':     'fadeIn 200ms cubic-bezier(0.23,1,0.32,1) both',
        'spring-pop':  'springPop 180ms cubic-bezier(0.23,1,0.32,1) both',
        'spring-modal':'springModal 260ms cubic-bezier(0.23,1,0.32,1) both',
        shimmer:       'shimmer 2s linear infinite',
        'slide-right': 'slideInRight 320ms cubic-bezier(0.32,0.72,0,1) both',
      },
    },
  },
  plugins: [],
}
