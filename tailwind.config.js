/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        player: {
          bg: "#0b0b0f",
          surface: "#15151c",
          accent: "#6c5ce7",
          accentHover: "#8174f0",
        },
      },
    },
  },
  plugins: [],
};
