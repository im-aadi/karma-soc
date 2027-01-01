import tailwind from "@tailwindcss/vite";
export default { plugins: [tailwind()], build: { assetsInlineLimit: 150000 } };
