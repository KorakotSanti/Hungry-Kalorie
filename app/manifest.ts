import type { MetadataRoute } from "next";

// Lets you "Add to Home Screen" so it opens full-screen like a normal app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Hungry Kalorie",
    short_name: "Hungry Kalorie",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f4ef",
    theme_color: "#2f7d4f",
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
