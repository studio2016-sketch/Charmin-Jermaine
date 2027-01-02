export function bookingOrigin() {
  const preview = process.env.VERCEL_ENV === "preview";
  const configured = process.env.WGOS_BOOKING_ORIGIN;
  if (preview && !configured) throw new Error("Booking preview is awaiting WGOS configuration.");
  const url = new URL(configured || "https://wgos.app");
  if (url.protocol !== "https:" || url.href !== url.origin + "/" ||
      (preview && ["www.wgos.app", "wgos.app"].includes(url.hostname))) {
    throw new Error("Invalid WGOS booking origin.");
  }
  return url.origin;
}
