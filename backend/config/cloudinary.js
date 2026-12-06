import { v2 as cloudinary } from "cloudinary";
import dotenv from "dotenv";
dotenv.config();

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export const assertCloudinaryConfigured = function () {
  const config = cloudinary.config();
  const missing = [
    ["CLOUDINARY_CLOUD_NAME", config.cloud_name],
    ["CLOUDINARY_API_KEY", config.api_key],
    ["CLOUDINARY_API_SECRET", config.api_secret],
  ]
    .filter(function ([, value]) {
      return typeof value !== "string" || !value.trim();
    })
    .map(function ([name]) {
      return name;
    });

  if (missing.length) {
    throw new Error(`Missing Cloudinary configuration: ${missing.join(", ")}`);
  }
};

export default cloudinary;
