/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        player: {
          frame: "#0e0e12",
          bg: "#131317",
          surface: "#1b1b20",
          surfaceHi: "#22222a",
          border: "#2a2a33",
          accent: "#facc15",
          accentHover: "#fde047",
          blue: "#38bdf8",
          blueHover: "#7dd3fc",
        },
      },
    },
  },
  plugins: [],
};
