/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        night: '#151330', // page background: campus quad after dark
        dusk: '#1E1B42', // raised surfaces
        deep: '#100E26', // inset surfaces (video well)
        line: '#34306A', // borders
        chalk: '#EFEBFF', // primary text
        mute: '#A29DD0', // secondary text
        lamp: '#FFB84D', // the one accent: a street lamp
        ember: '#FF6B6B', // destructive
        ok: '#5FD6A1', // success
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        body: ['"Instrument Sans"', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        ring: {
          '0%': { transform: 'scale(0.6)', opacity: '0.8' },
          '100%': { transform: 'scale(1.6)', opacity: '0' },
        },
      },
      animation: { ring: 'ring 2.2s ease-out infinite' },
    },
  },
  plugins: [],
};
