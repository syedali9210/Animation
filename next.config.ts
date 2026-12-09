import type { NextConfig } from "next";

/** The Mac app ships the site inside itself, so it needs plain files and no server. */
const forMac: NextConfig = process.env.FEEL_MAC
  ? {
      output: "export",
      distDir: "mac/Web",
      // Routes that need a server are .ts files. Pages, and routes that are only data, are .tsx.
      pageExtensions: ["tsx"],
      // The app answers the assistant itself, so it always has one.
      env: { NEXT_PUBLIC_FEEL_AI: "on" },
    }
  : {};

const config: NextConfig = {
  // The badge sits on top of the timeline's play button.
  devIndicators: false,
  // The app lives in a folder with a space in its name; pin the root so Next never guesses.
  turbopack: { root: __dirname },
  ...forMac,
};

export default config;
