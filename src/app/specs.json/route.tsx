import { ALIASES, frameworksOf, SPECS } from "@/specs";
import { RULES } from "@/specs/rules";

export const dynamic = "force-static";

/** Every piece as data. The Mac app reads this to tell Siri and Spotlight what there is. */
export function GET() {
  return Response.json({
    version: 1,
    rules: RULES,
    pieces: SPECS.map(({ id, name, shelf, tagline, params, curve, rules, explainer, tryIt, ...s }) => ({
      id, name, aliases: ALIASES[id], shelf, tagline, params, curve: curve ?? null, rules, tryIt, explainer,
      frameworks: frameworksOf({ id, name, shelf, tagline, params, curve, rules, explainer, tryIt, ...s }),
    })),
  });
}
