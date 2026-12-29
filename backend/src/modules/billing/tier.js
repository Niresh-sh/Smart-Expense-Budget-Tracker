// Pro only counts while proUntil is in the future
export function effectiveTier(plan, now = new Date()) {
  return plan?.tier === "pro" && plan.proUntil && plan.proUntil > now ? "pro" : "free";
}