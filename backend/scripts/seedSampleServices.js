import "dotenv/config";
import mongoose from "mongoose";
import User from "../models/User.js";
import Service from "../models/Service.js";

const sampleServices = [
  {
    name: "Home Deep Cleaning",
    description: "A thorough top-to-bottom cleaning for kitchens, bathrooms, and living spaces.",
    category: "Cleaning",
    price: 2500,
    priceType: "fixed",
  },
  {
    name: "Plumbing Repair",
    description: "Diagnosis and repair for common household leaks, taps, and blocked drains.",
    category: "Plumbing",
    price: 1500,
    priceType: "fixed",
  },
];

try {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required");
  await mongoose.connect(process.env.MONGODB_URI);
  const admin = await User.findOne({ role: "admin" }).select("_id");
  if (!admin) throw new Error("Create an admin account before seeding sample services");

  for (const sample of sampleServices) {
    const existing = await Service.findOne({ name: sample.name, category: sample.category });
    if (existing) {
      console.log(`Skipped existing sample service: ${sample.name}`);
      continue;
    }

    await Service.create({
      ...sample,
      createdBy: admin._id,
      isActive: true,
      isApproved: false,
    });
    console.log(`Added pending sample service: ${sample.name}`);
  }
} catch (error) {
  console.error("Could not seed sample services:", error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
