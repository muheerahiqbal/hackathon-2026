export const getDemoAccess = function (_req, res) {
  res.set("Cache-Control", "no-store, no-cache, private, max-age=0");
  res.set("Pragma", "no-cache");
  res.set("Expires", "0");

  const expiresAt = Date.parse(process.env.DEMO_ACCESS_EXPIRES_AT || "");
  const now = Date.now();
  if (!Number.isFinite(expiresAt) || expiresAt <= now) {
    return res.status(200).json({ status: "expired" });
  }

  const email = process.env.DEMO_ADMIN_EMAIL;
  const password = process.env.DEMO_ADMIN_PASSWORD;
  if (!email || !password) {
    return res.status(503).json({
      status: "unavailable",
      message: "Demo Access is not configured",
    });
  }

  return res.status(200).json({
    status: "active",
    email,
    password,
    expiresAt: new Date(expiresAt).toISOString(),
    remainingMs: expiresAt - now,
  });
};
