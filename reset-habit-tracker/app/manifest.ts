import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "RESET – Personal Growth System", short_name: "RESET", start_url: "/", display: "standalone",
    background_color: "#0e1b1f", theme_color: "#0e1b1f", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }] };
}
