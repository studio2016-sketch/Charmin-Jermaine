export function bookingOrigin() {
  if (process.env.VERCEL_ENV !== "preview") return "https://wgos.app";
  const origin = process.env.WGOS_SERVICE_BOOKING_API_ORIGIN || process.env.WGOS_BOOKING_ORIGIN || "";
  if (!/^https:\/\/wgos-integration-staging-[a-z0-9-]+\.vercel\.app$/.test(origin)) {
    throw new Error("The booking preview is awaiting its WGOS staging connection.");
  }
  return origin;
}
