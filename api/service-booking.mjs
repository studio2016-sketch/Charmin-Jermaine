import { handleServiceBooking } from "../lib/service-booking-proxy.mjs";

export async function POST(request) {
  return handleServiceBooking(request);
}
