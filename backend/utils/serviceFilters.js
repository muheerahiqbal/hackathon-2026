export const getCustomerVisibleServiceFilter = function () {
  return {
    isActive: true,
    approvalStatus: { $ne: "rejected" },
    $or: [
      { isApproved: true },
      { approvalStatus: "approved" },
      {
        approvalStatus: { $exists: false },
        isApproved: { $exists: false },
      },
    ],
  };
};
