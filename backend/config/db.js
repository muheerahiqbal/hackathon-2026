
import mongoose from "mongoose";

const connectDB = async function () {
  const conn = await mongoose.connect(process.env.MONGODB_URI);
  console.log(`MongoDB Connected: ${conn.connection.host}`);
};

export default connectDB;
