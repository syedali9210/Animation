import type { NextConfig } from "next";

/** The Mac app ships the site inside itself, so it needs plain files and no server. */
const forMac: NextConfig = process.env.FEEL_MAC
  ? {
      output: "export",
      distDir: "mac/Web",
      // Routes that need a server are .ts files. Pages, and routes that are only data, are .tsx.
      pageExtensions: ["tsx"],
      // The app answers the assistant itself, so it always has one.
      env: { NEXT_PUBLIC_FEEL_AI: "on", NEXT_PUBLIC_FEEL_MAC: "on" },
    }
  : {};

/** Keyframes used to be called the manifesto. Old links still land. Plain files can't redirect, so the Mac app goes without. */
const moved: NextConfig = process.env.FEEL_MAC
  ? {}
  : {
      redirects: async () => [
        { source: "/manifesto", destination: "/keyframes", permanent: true },
        { source: "/manifesto/:id", destination: "/keyframes/:id", permanent: true },
      ],
    };

const config: NextConfig = {
  // The badge sits on top of the timeline's play button.
  devIndicators: false,
  // The app lives in a folder with a space in its name; pin the root so Next never guesses.
  turbopack: { root: __dirname },
  ...moved,
  ...forMac,
};

export default config;
