/** Writes the clay shaders out for SwiftUI, and compiles them if this Mac has Apple's Metal compiler. */
import { execFileSync } from "node:child_process";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { metal } from "../src/clay/index.ts";

const path = (p: string) => fileURLToPath(new URL(`../mac/${p}`, import.meta.url));
const source = path("Clay.metal"), air = path("Clay.air"), library = path("Feel/Clay/Clay.metallib");
writeFileSync(source, metal());

// The beta of Xcode comes without the compiler, and the one in Applications may have it.
const tried = [process.env.DEVELOPER_DIR, "/Applications/Xcode.app/Contents/Developer"].filter((d) => d && existsSync(d));
const run = (dir: string, ...args: string[]) =>
  execFileSync("xcrun", ["-sdk", "macosx", ...args], { env: { ...process.env, DEVELOPER_DIR: dir }, stdio: ["ignore", "inherit", "pipe"], encoding: "utf8" });

let trouble = "";
const done = tried.some((dir) => {
  try {
    run(dir!, "metal", "-O2", "-mmacosx-version-min=27.0", "-c", source, "-o", air);
    run(dir!, "metallib", air, "-o", library);
    return true;
  } catch (e) {
    trouble += (e as { stderr?: string }).stderr ?? String(e);
    return false;
  } finally {
    rmSync(air, { force: true });
  }
});
if (!done) {
  console.error(trouble);
  if (!existsSync(library)) process.exit(1);
  console.error("Kept the clay shaders from last time.");
}
