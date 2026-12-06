
import mongoose from "mongoose";
import Service from "../models/Service.js";
import cloudinary, { assertCloudinaryConfigured } from "../config/cloudinary.js";
import { getCustomerVisibleServiceFilter } from "../utils/serviceFilters.js";

const uploadServiceImage = function (file) {
  assertCloudinaryConfigured();

  return new Promise(function (resolve, reject) {
    const stream = cloudinary.uploader.upload_stream(
      { folder: "sahulat/service-images", resource_type: "image" },
      function (error, result) {
        if (error) return reject(error);
        if (!result?.secure_url) return reject(new Error("Cloudinary did not return an image URL"));
        resolve(result.secure_url);
      }
    );

    stream.end(file.buffer);
  });
};

// Get all approved, active services
export const getServices = async function (req, res) {
  try {
    const { category, search } = req.query;

    const query = getCustomerVisibleServiceFilter();

    if (category) {
      query.category = category;
    }

    if (search) {
      query.name = { $regex: search, $options: "i" };
    }

    const services = await Service.find(query)
      .populate("createdBy", "name")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: services.length,
      services,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Get one service
export const getServiceById = async function (req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid service ID",
      });
    }

    const service = await Service.findOne({
      _id: req.params.id,
      ...getCustomerVisibleServiceFilter(),
    });

    if (!service) {
      return res.status(404).json({
        success: false,
        message: "Service not found",
      });
    }

    return res.status(200).json({
      success: true,
      service,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export const getAllServices = async function (req, res) {
  try {
    const services = await Service.find()
      .populate("createdBy", "name")
      .sort({ createdAt: -1 });

    return res.status(200).json({ success: true, count: services.length, services });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Admin creates service
export const createService = async function (req, res) {
  try {
    const {
      name,
      description,
      category,
      price,
      priceType,
    } = req.body;

    if (!name || !description || !category || price === undefined) {
      return res.status(400).json({
        success: false,
        message: "Name, description, category and price are required",
      });
    }

    if (!Number.isFinite(Number(price)) || Number(price) < 0) {
      return res.status(400).json({
        success: false,
        message: "Price must be a valid non-negative number",
      });
    }

    if (priceType && !["fixed", "hourly"].includes(priceType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid price type",
      });
    }

    if (req.file && !["image/jpeg", "image/png", "image/webp"].includes(req.file.mimetype)) {
      return res.status(400).json({
        success: false,
        message: "Service image must be JPG, PNG or WEBP",
      });
    }

    const imageUrl = req.file ? await uploadServiceImage(req.file) : "";

    const service = await Service.create({
      name,
      description,
      category,
      price: Number(price),
      priceType: priceType || "fixed",
      imageUrl,
      isActive: true,
      isApproved: false,
      approvalStatus: "pending",
      createdBy: req.user._id,
    });

    return res.status(201).json({
      success: true,
      message: "Service created successfully",
      service,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Admin updates service
export const updateService = async function (req, res) {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid service ID",
      });
    }

    const allowedFields = [
      "name",
      "description",
      "category",
      "price",
      "priceType",
      "imageUrl",
      "isActive",
      "isApproved",
      "approvalStatus",
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (
      updates.approvalStatus !== undefined &&
      !["pending", "approved", "rejected"].includes(updates.approvalStatus)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid service approval status",
      });
    }

    if (updates.approvalStatus !== undefined) {
      updates.isApproved = updates.approvalStatus === "approved";
      if (updates.approvalStatus === "approved") updates.isActive = true;
    } else if (updates.isApproved !== undefined) {
      updates.approvalStatus = updates.isApproved ? "approved" : "pending";
      if (updates.isApproved) updates.isActive = true;
    }

    if (updates.price !== undefined) {
      if (!Number.isFinite(Number(updates.price)) || Number(updates.price) < 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid price",
        });
      }

      updates.price = Number(updates.price);
    }

    if (
      updates.priceType !== undefined &&
      !["fixed", "hourly"].includes(updates.priceType)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid price type",
      });
    }

    const service = await Service.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!service) {
      return res.status(404).json({
        success: false,
        message: "Service not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Service updated successfully",
      service,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// Admin deactivates service
export const deactivateService = async function (req, res) {
  try {
    const service = await Service.findByIdAndUpdate(
      req.params.id,
      { $set: { isActive: false } },
      { new: true }
    );

    if (!service) {
      return res.status(404).json({
        success: false,
        message: "Service not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Service deactivated successfully",
      service,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
