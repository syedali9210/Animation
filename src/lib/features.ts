/**
 * What this build has in it.
 *
 * The assistant needs a model and a key behind it, so the public web build leaves it out. Turn it on with
 * NEXT_PUBLIC_FEEL_AI=on in .env.local for your own copy. The Mac app always has it.
 */
export const AI = process.env.NEXT_PUBLIC_FEEL_AI === "on";

/** Built for the Mac app, which runs from plain files with no Vercel behind it. */
export const MAC = process.env.NEXT_PUBLIC_FEEL_MAC === "on";
