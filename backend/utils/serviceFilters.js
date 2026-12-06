export const getCustomerVisibleServiceFilter = function () {
  return {
    isActive: true,
    $or: [
      { approvalStatus: "approved" },
      {
        approvalStatus: { $in: [null] },
        isApproved: true,
      },
      {
        approvalStatus: { $exists: false },
        isApproved: { $exists: false },
      },
    ],
  };
};
