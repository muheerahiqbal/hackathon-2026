
import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 587,
  secure: Number(process.env.SMTP_PORT) === 465,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export const sendEmail = async function ({ to, subject, html }) {
  const missingSettings = [
    ["SMTP_HOST", process.env.SMTP_HOST],
    ["SMTP_USER", process.env.SMTP_USER],
    ["SMTP_PASS", process.env.SMTP_PASS],
    ["EMAIL_FROM", process.env.EMAIL_FROM],
  ]
    .filter(function ([, value]) {
      return !value;
    })
    .map(function ([name]) {
      return name;
    });

  if (!to || missingSettings.length) {
    console.error(
      !to
        ? "Email not sent: recipient is missing"
        : `Email not sent: missing configuration ${missingSettings.join(", ")}`
    );
    return false;
  }

  try {
    await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to,
      subject,
      html,
    });
    return true;
  } catch (error) {
    console.error("Email send failed:", error.message);
    return false;
  }
};
