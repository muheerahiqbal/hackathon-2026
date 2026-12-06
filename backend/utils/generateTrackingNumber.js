
import Counter from "../models/Counter.js";

export async function generateTrackingNumber() {
  const year = new Date().getFullYear();
  const counterId = `booking-${year}`;

  const counter = await Counter.findByIdAndUpdate(
    counterId,
    { $inc: { sequence: 1 } },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
    }
  );

  return `SH-${year}-${String(counter.sequence).padStart(4, "0")}`;
}
