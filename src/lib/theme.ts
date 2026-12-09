/**
 * Light and dark. Plain data, so the server-drawn layout and the client can both read it.
 *
 * Until someone picks, the page follows the system, and keeps following it if the system changes.
 * Once they pick, that choice is kept and the system is ignored.
 */

export type Theme = "light" | "dark";

/** The page color in each, for the browser's own edges. The same as --color-bg in globals.css. */
export const PAPER = "#f6f5f2";
export const NIGHT = "#0b0a09";

export const SYSTEM_LIGHT = "(prefers-color-scheme: light)";

/** Runs in the head, before anything is drawn, so neither one flashes before the other. */
export const THEME_SCRIPT = `try{var t=JSON.parse(localStorage.getItem("feel.theme"))}catch(e){}if(t!=="light"&&t!=="dark")t=matchMedia("${SYSTEM_LIGHT}").matches?"light":"dark";document.documentElement.dataset.theme=t`;
