
import bcrypt from "bcryptjs";
import User from "../models/User.js";

export const bootstrapAdmin = async function () {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    console.log("Admin bootstrap skipped: credentials not configured");
    return;
  }

  const existingAdmin = await User.findOne({ email });

  if (existingAdmin) {
    if (existingAdmin.role !== "admin") {
      throw new Error(
        "ADMIN_EMAIL already belongs to a non-admin account"
      );
    }

    console.log("Initial admin already exists");
    return;
  }

  const adminCount = await User.countDocuments({ role: "admin" });

  if (adminCount > 0) {
    console.log("An admin already exists. Bootstrap skipped.");
    return;
  }

  const hashedPassword = await bcrypt.hash(password, 12);

  await User.create({
    name: "Sahulat Admin",
    email,
    password: hashedPassword,
    role: "admin",
  });

  console.log("Initial admin account created successfully");
};
