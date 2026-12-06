const escapeHtml = function (value) {
  return String(value ?? "").replace(/[&<>"']/g, function (character) {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
};

const renderEmail = function ({ title, name, paragraphs }) {
  const safeTitle = escapeHtml(title);
  const safeName = escapeHtml(name || "there");
  const content = paragraphs
    .map(function (paragraph) {
      return `<p style="color:#53665f;font-size:15px;line-height:1.7;margin:0 0 14px">${escapeHtml(paragraph)}</p>`;
    })
    .join("");

  return `
    <div style="background:#f4f6f1;padding:32px 16px;font-family:Arial,sans-serif">
      <div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e0e7e1;border-radius:16px;overflow:hidden">
        <div style="background:#12483b;padding:22px 28px;color:#fff;font-size:18px;font-weight:700;letter-spacing:2px">SAHULAT</div>
        <div style="padding:30px 28px">
          <h1 style="color:#17322d;font-size:24px;margin:0 0 18px">${safeTitle}</h1>
          <p style="color:#17322d;font-size:16px;margin:0 0 14px">Hi ${safeName},</p>
          ${content}
        </div>
        <div style="border-top:1px solid #e0e7e1;padding:16px 28px;color:#718079;font-size:12px">Reliable help, closer to home.</div>
      </div>
    </div>
  `;
};

export const welcomeEmail = function (name, role) {
  const roleLabel = role === "provider" ? "provider" : "customer";

  return renderEmail({
    title: "Welcome to Sahulat",
    name,
    paragraphs: [
      `Your ${roleLabel} account is ready. We're glad you're here.`,
      "Sign in any time to manage your account and stay up to date.",
    ],
  });
};

export const providerApplicationSubmittedEmail = function (name) {
  return renderEmail({
    title: "Application received",
    name,
    paragraphs: [
      "Your provider application has been received and is pending review.",
      "We'll email you when a decision has been made.",
    ],
  });
};

export const providerApplicationDecisionEmail = function (
  name,
  decision,
  rejectionReason
) {
  const approved = decision === "approved";

  return renderEmail({
    title: approved ? "You're approved" : "Application update",
    name,
    paragraphs: approved
      ? ["Your provider application has been approved. You can now continue setting up your services."]
      : [
          "Your provider application was not approved.",
          `Reason: ${rejectionReason || "Please contact Sahulat support for details."}`,
        ],
  });
};

export const bookingCreatedEmail = function ({
  name,
  serviceName,
  trackingNumber,
  recipientRole,
}) {
  return renderEmail({
    title: "Booking request received",
    name,
    paragraphs: [
      recipientRole === "provider"
        ? `A customer requested ${serviceName}.`
        : `Your request for ${serviceName} has been submitted.`,
      `Booking reference: ${trackingNumber}.`,
    ],
  });
};

export const bookingStatusEmail = function ({
  name,
  serviceName,
  trackingNumber,
  status,
}) {
  return renderEmail({
    title: "Booking update",
    name,
    paragraphs: [
      `Your ${serviceName} booking is now ${status}.`,
      `Booking reference: ${trackingNumber}.`,
    ],
  });
};
