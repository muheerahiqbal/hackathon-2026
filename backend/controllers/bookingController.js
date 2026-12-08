
import mongoose from "mongoose";
import Booking from "../models/Booking.js";
import Service from "../models/Service.js";
import { getCustomerVisibleServiceFilter } from "../utils/serviceFilters.js";
import ProviderProfile from "../models/ProviderProfile.js";
import User from "../models/User.js";
import { generateTrackingNumber } from "../utils/generateTrackingNumber.js";
import {
  createNotification,
  notifyAdmins,
} from "../utils/createNotification.js";
import {
  providerOffersService,
  providerSupportsArea,
  providerServesAddress,
} from "../utils/providerEligibility.js";
import { sendEmail } from "../utils/sendEmail.js";
import {
  bookingCreatedEmail,
  bookingStatusEmail,
} from "../utils/emailTemplates.js";

// Create a booking
export const createBooking = async function (req, res) {
  try {
    const {
      serviceId,
      providerId,
      serviceAddress,
      serviceArea,
      scheduledAt,
      description,
    } = req.body;

    if (!serviceId || !providerId || !serviceAddress || !scheduledAt) {
      return res.status(400).json({
        success: false,
        message: "Service, provider, address and schedule are required",
      });
    }

    if (
      !mongoose.Types.ObjectId.isValid(serviceId) ||
      !mongoose.Types.ObjectId.isValid(providerId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid service or provider ID",
      });
    }

    const date = new Date(scheduledAt);

    if (Number.isNaN(date.getTime()) || date <= new Date()) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid future date and time",
      });
    }

    const service = await Service.findOne({
      _id: serviceId,
      ...getCustomerVisibleServiceFilter(),
    });

    if (!service) {
      return res.status(404).json({
        success: false,
        message: "Service not found or unavailable",
      });
    }

    const providerProfile = await ProviderProfile.findOne({
      user: providerId,
      verificationStatus: "approved",
      isAvailable: true,
    });

    if (!providerProfile) {
      return res.status(400).json({
        success: false,
        message: "Provider is not verified or available",
      });
    }

    const provider = await User.findOne({
      _id: providerId,
      role: "provider",
      isActive: true,
    });

    if (!provider) {
      return res.status(400).json({
        success: false,
        message: "Invalid or inactive provider",
      });
    }

    if (!providerOffersService(providerProfile.categories, service)) {
      return res.status(400).json({
        success: false,
        message: "This provider does not offer this service category",
      });
    }

    const hasSelectedArea =
      typeof serviceArea === "string" && serviceArea.trim();
    const servesRequestedArea = hasSelectedArea
      ? providerSupportsArea(providerProfile.serviceAreas, serviceArea.trim())
      : providerServesAddress(providerProfile.serviceAreas, serviceAddress);

    if (!servesRequestedArea) {
      return res.status(400).json({
        success: false,
        message: "This provider does not serve the requested service area",
      });
    }

    const trackingNumber = await generateTrackingNumber();

    const booking = await Booking.create({
      trackingNumber,
      customer: req.user._id,
      provider: providerId,
      service: service._id,
      description: description || "",
      serviceAddress,
      scheduledAt: date,
      amount: service.price,
      status: "Requested",
      statusHistory: [
        {
          status: "Requested",
          changedBy: req.user._id,
          note: "Booking created",
        },
      ],
    });

    const notifications = [
      createNotification({
        recipient: providerId,
        title: "New booking request",
        message: `You have received a new booking request: ${trackingNumber}`,
        type: "booking",
        booking: booking._id,
      }),
      createNotification({
        recipient: req.user._id,
        title: "Booking request submitted",
        message: `Your booking request ${trackingNumber} was submitted`,
        type: "booking",
        booking: booking._id,
      }),
      notifyAdmins({
        title: "New booking request",
        message: `A customer submitted booking ${trackingNumber}`,
        type: "booking",
        booking: booking._id,
      }),
    ];

    await Promise.all(
      notifications.map(async function (notification) {
        try {
          await notification;
        } catch (notificationError) {
          console.error(
            "Booking notification failed:",
            notificationError.message
          );
        }
      })
    );

    const populatedBooking = await Booking.findById(booking._id)
      .populate("customer", "name email")
      .populate("provider", "name email")
      .populate("service", "name category price");

    void sendEmail({
      to: populatedBooking.customer.email,
      subject: "Your booking request is in",
      html: bookingCreatedEmail({
        name: populatedBooking.customer.name,
        serviceName: populatedBooking.service.name,
        trackingNumber,
        recipientRole: "customer",
      }),
    });
    void sendEmail({
      to: populatedBooking.provider.email,
      subject: "New booking request",
      html: bookingCreatedEmail({
        name: populatedBooking.provider.name,
        serviceName: populatedBooking.service.name,
        trackingNumber,
        recipientRole: "provider",
      }),
    });

    return res.status(201).json({
      success: true,
      message: "Booking created successfully",
      booking: populatedBooking,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get bookings visible to the logged-in user
export const getMyBookings = async function (req, res) {
  try {
    let query = {};

    if (req.user.role === "customer") {
      query.customer = req.user._id;
    } else if (req.user.role === "provider") {
      query.provider = req.user._id;
    } else if (req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to view bookings",
      });
    }

    if (req.query.status) {
      query.status = req.query.status;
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

// Get one booking with ownership protection
export const getBookingById = async function (req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking ID",
      });
    }

    const booking = await Booking.findById(req.params.id)
      .populate("customer", "name email")
      .populate("provider", "name email")
      .populate("service", "name category price")
      .populate("statusHistory.changedBy", "name role");

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found",
      });
    }

    const customerId = booking.customer._id.toString();
    const providerId = booking.provider._id.toString();
    const currentUserId = req.user._id.toString();

    const isOwner =
      customerId === currentUserId ||
      providerId === currentUserId;

    if (!isOwner && req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "You cannot access this booking",
      });
    }

    return res.status(200).json({
      success: true,
      booking,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Update booking status
export const updateBookingStatus = async function (req, res) {
  try {
    const { status, note } = req.body;

    const allowedStatuses = [
      "Requested",
      "Accepted",
      "On the way",
      "In Progress",
      "Completed",
      "Cancelled",
    ];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking status",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking ID",
      });
    }

    const booking = await Booking.findById(req.params.id);

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Booking not found",
      });
    }

    const userId = req.user._id.toString();
    const isCustomer = booking.customer.toString() === userId;
    const isProvider = booking.provider.toString() === userId;
    const isAdmin = req.user.role === "admin";

    if (!isCustomer && !isProvider && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: "You cannot update this booking",
      });
    }

    if (isCustomer && status !== "Cancelled") {
      return res.status(403).json({
        success: false,
        message: "Customers can only cancel their own bookings",
      });
    }

    if (isCustomer && booking.status !== "Requested") {
      return res.status(400).json({
        success: false,
        message: "This booking can no longer be cancelled by the customer",
      });
    }

    const transitions = {
      Requested: ["Accepted", "Cancelled"],
      Accepted: ["On the way", "Cancelled"],
      "On the way": ["In Progress"],
      "In Progress": ["Completed"],
      Completed: [],
      Cancelled: [],
    };

    if (!transitions[booking.status].includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot change status from ${booking.status} to ${status}`,
      });
    }

    if (
      isProvider &&
      !["Accepted", "On the way", "In Progress", "Completed"].includes(status)
    ) {
      return res.status(403).json({
        success: false,
        message: "Providers cannot perform this status change",
      });
    }

    booking.status = status;

    booking.statusHistory.push({
      status,
      changedBy: req.user._id,
      note: note || "",
    });

    await booking.save();

    // Notify the other party about the status update
    const recipients = isAdmin
      ? [booking.customer, booking.provider]
      : [isProvider ? booking.customer : booking.provider];

    for (const recipient of recipients) {
      try {
        await createNotification({
          recipient,
          title: "Booking status updated",
          message: `Booking ${booking.trackingNumber} is now ${status}`,
          type: "booking",
          booking: booking._id,
        });
      } catch (notificationError) {
        console.error("Status notification failed:", notificationError.message);
      }
    }

    const updatedBooking = await Booking.findById(booking._id)
      .populate("customer", "name email")
      .populate("provider", "name email")
      .populate("service", "name category price")
      .populate("statusHistory.changedBy", "name role");

    const emailRecipients = isAdmin
      ? [updatedBooking.customer, updatedBooking.provider]
      : [isProvider ? updatedBooking.customer : updatedBooking.provider];

    for (const recipient of emailRecipients) {
      void sendEmail({
        to: recipient.email,
        subject: `Booking update: ${status}`,
        html: bookingStatusEmail({
          name: recipient.name,
          serviceName: updatedBooking.service.name,
          trackingNumber: updatedBooking.trackingNumber,
          status,
        }),
      });
    }

    return res.status(200).json({
      success: true,
      message: "Booking status updated successfully",
      booking: updatedBooking,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
