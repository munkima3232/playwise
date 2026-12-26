/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        player: {
          bg: "#141416",
          surface: "#1c1c1f",
          border: "#2a2a2f",
          accent: "#facc15",      // GrabWise gold/yellow
          accentHover: "#fde047",
          blue: "#38bdf8",        // GrabWise sky blue
          blueHover: "#7dd3fc",
        },
      },
    },
  },
  plugins: [],
};
