
import User from "../models/User.js";
import Booking from "../models/Booking.js";
import Service from "../models/Service.js";
import ProviderProfile from "../models/ProviderProfile.js";
import Transaction from "../models/Transaction.js";

// Dashboard statistics
export const getDashboardStats = async function (req, res) {
  try {
    const [
      totalUsers,
      totalCustomers,
      totalProviders,
      verifiedProviders,
      pendingApplications,
      totalServices,
      totalBookings,
      pendingBookings,
      completedBookings,
      cancelledBookings,
      revenueResult,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: "customer" }),
      User.countDocuments({ role: "provider" }),
      ProviderProfile.countDocuments({ verificationStatus: "approved" }),
      ProviderProfile.countDocuments({ verificationStatus: "pending" }),
      Service.countDocuments({ isActive: true }),
      Booking.countDocuments(),
      Booking.countDocuments({ status: "Requested" }),
      Booking.countDocuments({ status: "Completed" }),
      Booking.countDocuments({ status: "Cancelled" }),
      Transaction.aggregate([
        {
          $match: {
            type: "payment",
            status: "success",
          },
        },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: "$amount" },
          },
        },
      ]),
    ]);

    return res.status(200).json({
      success: true,
      stats: {
        totalUsers,
        totalCustomers,
        totalProviders,
        verifiedProviders,
        pendingApplications,
        totalServices,
        totalBookings,
        pendingBookings,
        completedBookings,
        cancelledBookings,
        totalRevenue: revenueResult[0]?.totalRevenue || 0,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Admin views all bookings with filters
export const getAllBookings = async function (req, res) {
  try {
    const { status, search } = req.query;

    const query = {};

    if (status) query.status = status;

    if (search) {
      query.trackingNumber = {
        $regex: search,
        $options: "i",
      };
    }

    const bookings = await Booking.find(query)
      .populate("customer", "name email")
      .populate("provider", "name email")
      .populate("service", "name category price")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: bookings.length,
      bookings,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Admin views all users
export const getAllUsers = async function (req, res) {
  try {
    const { role, search } = req.query;

    const query = {};

    if (role) query.role = role;

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
      ];
    }

    const users = await User.find(query)
      .select("-password")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: users.length,
      users,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
