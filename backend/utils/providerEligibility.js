import ProviderProfile from "../models/ProviderProfile.js";

export const getEligibleProvidersForCategory = async function (category) {
    const profiles = await ProviderProfile.find({
        verificationStatus: "approved",
        isAvailable: true,
    }).populate({
        path: "user",
        match: { role: "provider", isActive: true },
        select: "name",
    });

    const normalizedCategory = category.toLowerCase();

    return profiles.filter(function (profile) {
        return profile.user && profile.categories.some(function (providerCategory) {
            return providerCategory.toLowerCase() === normalizedCategory;
        });
    });
};
