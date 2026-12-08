
import mongoose from "mongoose";
import ProviderProfile from "../models/ProviderProfile.js";
import Service from "../models/Service.js";
import User from "../models/User.js";
import cloudinary, { assertCloudinaryConfigured } from "../config/cloudinary.js";
import { getCustomerVisibleServiceFilter } from "../utils/serviceFilters.js";
import { createNotification, notifyAdmins } from "../utils/createNotification.js";
import { sendEmail } from "../utils/sendEmail.js";
import {
    providerApplicationDecisionEmail,
    providerApplicationSubmittedEmail,
} from "../utils/emailTemplates.js";
import {
    providerOffersService,
    providerSupportsArea,
    providerServesAddress,
} from "../utils/providerEligibility.js";

export const getAvailableProvidersForService = async function (req, res) {
    try {
        const { serviceId, serviceAddress, serviceArea } = req.query;
        const requestedArea =
            typeof serviceArea === "string" ? serviceArea.trim() : "";
        const requestedAddress =
            typeof serviceAddress === "string" ? serviceAddress.trim() : "";

        if (!mongoose.Types.ObjectId.isValid(serviceId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid service ID",
            });
        }

        const service = await Service.findOne({
            _id: serviceId,
            ...getCustomerVisibleServiceFilter(),
        }).select("category name");

        if (!service) {
            return res.status(404).json({
                success: false,
                message: "Service not found or unavailable",
            });
        }

        const profiles = await ProviderProfile.find({
            verificationStatus: "approved",
            isAvailable: true,
        }).populate({
            path: "user",
            match: { role: "provider", isActive: true },
            select: "name",
        });

        const providers = profiles
            .filter(function (profile) {
                return (
                    profile.user &&
                    providerOffersService(profile.categories, service) &&
                    ((!requestedArea && !requestedAddress) ||
                        (requestedArea
                            ? providerSupportsArea(
                                profile.serviceAreas,
                                requestedArea
                            )
                            : providerServesAddress(
                                profile.serviceAreas,
                                requestedAddress
                            )))
                );
            })
            .map(function (profile) {
                return {
                    _id: profile.user._id,
                    name: profile.user.name,
                    serviceAreas: Array.isArray(profile.serviceAreas)
                        ? profile.serviceAreas
                            .filter(
                                (area) =>
                                    typeof area === "string" && area.trim()
                            )
                            .map((area) => area.trim())
                        : [],
                };
            });

        return res.status(200).json({
            success: true,
            count: providers.length,
            providers,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// Upload documents to Cloudinary
const uploadDocument = function (file) {
    assertCloudinaryConfigured();

    return new Promise(function (resolve, reject) {
        const stream = cloudinary.uploader.upload_stream(
            {
                folder: "sahulat/provider-documents",
                resource_type: "auto",
                type: "authenticated",
            },
            function (error, result) {
                if (error) return reject(error);

                resolve({
                    url: result.secure_url,
                    publicId: result.public_id,
                    documentType: file.mimetype,
                });
            }
        );

        stream.end(file.buffer);
    });
};

// Provider submits application
export const applyAsProvider = async function (req, res) {
    try {
        const { phone, bio } = req.body;

        let { categories, serviceAreas } = req.body;

        if (!phone || !categories || !serviceAreas) {
            return res.status(400).json({
                success: false,
                message: "Phone, categories and service areas are required",
            });
        }

        if (!req.files || req.files.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Please upload at least one verification document",
            });
        }

        if (typeof categories === "string") {
            categories = JSON.parse(categories);
        }

        if (typeof serviceAreas === "string") {
            serviceAreas = JSON.parse(serviceAreas);
        }

        if (!Array.isArray(categories) || !categories.length ||
            !Array.isArray(serviceAreas) || !serviceAreas.length) {
            return res.status(400).json({
                success: false,
                message: "Categories and service areas must be non-empty arrays",
            });
        }

        const existing = await ProviderProfile.findOne({
            user: req.user._id,
        });

        if (existing && existing.verificationStatus !== "rejected") {
            return res.status(400).json({
                success: false,
                message: "You already have an application",
            });
        }

        const documents = await Promise.all(
            req.files.map(uploadDocument)
        );

        const profileData = {
            user: req.user._id,
            phone,
            bio: bio || "",
            categories,
            serviceAreas,
            documents,
            verificationStatus: "pending",
            rejectionReason: "",
        };

        let profile;

        if (existing) {
            Object.assign(existing, profileData);
            profile = await existing.save();
        } else {
            profile = await ProviderProfile.create(profileData);
        }

        try {
            await notifyAdmins({
                title: "New provider application",
                message: `${req.user.name} submitted a provider application`,
                type: "verification",
            });
        } catch (notificationError) {
            console.error(
                "Provider application notification failed:",
                notificationError.message
            );
        }

        void sendEmail({
            to: req.user.email,
            subject: "Provider application received",
            html: providerApplicationSubmittedEmail(req.user.name),
        });

        return res.status(201).json({
            success: true,
            message: "Provider application submitted",
            profile,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// Provider views own application
export const getMyProviderProfile = async function (req, res) {
    try {
        const profile = await ProviderProfile.findOne({
            user: req.user._id,
        });

        if (!profile) {
            return res.status(404).json({
                success: false,
                message: "Provider application not found",
            });
        }

        return res.status(200).json({
            success: true,
            profile,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// Admin views all provider applications
export const getProviderApplications = async function (req, res) {
    try {
        const profiles = await ProviderProfile.find()
            .populate("user", "name email isActive")
            .populate("reviewHistory.reviewedBy", "name")
            .sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            count: profiles.length,
            profiles,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

// Admin approves or rejects an application
export const reviewProviderApplication = async function (req, res) {
    try {
        const { decision, rejectionReason } = req.body;
        const normalizedReason =
            typeof rejectionReason === "string" ? rejectionReason.trim() : "";

        if (!["approved", "rejected"].includes(decision)) {
            return res.status(400).json({
                success: false,
                message: "Decision must be approved or rejected",
            });
        }

        if (decision === "rejected" && !normalizedReason) {
            return res.status(400).json({
                success: false,
                message: "Please provide a rejection reason",
            });
        }

        const profile = await ProviderProfile.findById(req.params.id);

        if (!profile) {
            return res.status(404).json({
                success: false,
                message: "Provider application not found",
            });
        }

        const previousStatus = profile.verificationStatus;
        profile.reviewHistory = profile.reviewHistory || [];
        if (previousStatus === "rejected" && decision === "approved") {
            const previousReason =
                typeof profile.rejectionReason === "string"
                    ? profile.rejectionReason.trim()
                    : "";
            const latestReview = profile.reviewHistory[profile.reviewHistory.length - 1];
            if (
                latestReview?.decision !== "rejected" ||
                latestReview.rejectionReason !== previousReason
            ) {
                profile.reviewHistory.push({
                    decision: "rejected",
                    rejectionReason: previousReason,
                    reviewedBy: null,
                    reviewedAt: null,
                });
            }
        }

        profile.verificationStatus = decision;
        if (decision === "rejected") {
            profile.rejectionReason = normalizedReason;
        } else if (previousStatus === "rejected") {
            profile.rejectionReason = "";
        }

        if (previousStatus !== decision) {
            profile.reviewHistory.push({
                decision,
                rejectionReason: decision === "rejected" ? normalizedReason : "",
                reviewedBy: req.user._id,
                reviewedAt: new Date(),
            });
        }

        await profile.save();

        const updatedProfile = await ProviderProfile.findById(profile._id)
            .populate("user", "name email")
            .populate("reviewHistory.reviewedBy", "name");

        if (previousStatus !== decision) {
            try {
                await createNotification({
                    recipient: profile.user,
                    title:
                        decision === "approved"
                            ? "Provider application approved"
                            : "Provider application update",
                    message:
                        decision === "approved"
                            ? "Your provider application has been approved"
                            : `Your provider application was not approved: ${normalizedReason}`,
                    type: "verification",
                });
            } catch (notificationError) {
                console.error(
                    "Provider review notification failed:",
                    notificationError.message
                );
            }

            void sendEmail({
                to: updatedProfile.user.email,
                subject:
                    decision === "approved"
                        ? "Your provider application is approved"
                        : "Update on your provider application",
                html: providerApplicationDecisionEmail(
                    updatedProfile.user.name,
                    decision,
                    normalizedReason
                ),
            });
        }

        return res.status(200).json({
            success: true,
            message: `Provider application ${decision}`,
            profile: updatedProfile,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};
