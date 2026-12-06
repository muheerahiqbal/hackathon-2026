
import express from "express";
import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";

import {
  registerUser,
  loginUser,
  loginAdmin,
  registerAdmin,
  getMe,
  logoutUser,
  googleLoginSuccess,
} from "../controllers/authController.js";

import { protect } from "../middleware/authMiddleware.js";
import passport, { googleOAuthConfigured } from "../config/passport.js";

const router = express.Router();

const googleStateCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/api/auth/google",
  maxAge: 10 * 60 * 1000,
};

const clearGoogleStateCookie = function (res) {
  res.clearCookie("google_oauth_state", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/google",
  });
};

const redirectToAuthError = function (res, code) {
  const loginUrl = new URL(
    "/login",
    process.env.CLIENT_URL || "http://localhost:5173"
  );
  loginUrl.searchParams.set("oauthError", code);
  return res.redirect(loginUrl.toString());
};

const startGoogleOAuth = function (req, res, next) {
  if (!googleOAuthConfigured) {
    return redirectToAuthError(res, "google_not_configured");
  }

  const mode = req.query.mode || "login";
  const role = req.query.role || "customer";

  if (!["login", "register"].includes(mode) ||
      !["customer", "provider"].includes(role)) {
    return res.status(400).json({
      success: false,
      message: "Invalid Google sign-in options",
    });
  }

  const nonce = randomBytes(32).toString("hex");
  const state = jwt.sign(
    {
      purpose: "google_oauth",
      nonce,
      mode,
      role,
    },
    process.env.JWT_SECRET,
    { expiresIn: "10m" }
  );

  res.cookie("google_oauth_state", nonce, googleStateCookieOptions);

  return passport.authenticate("google", {
    scope: ["profile", "email"],
    state,
    session: false,
  })(req, res, next);
};

const verifyGoogleOAuthState = function (req, res, next) {
  if (req.query.error) {
    clearGoogleStateCookie(res);
    return redirectToAuthError(res, "google_cancelled");
  }

  try {
    const state = jwt.verify(req.query.state, process.env.JWT_SECRET);
    if (
      state.purpose !== "google_oauth" ||
      !req.cookies?.google_oauth_state ||
      state.nonce !== req.cookies.google_oauth_state ||
      !["login", "register"].includes(state.mode) ||
      !["customer", "provider"].includes(state.role)
    ) {
      throw new Error("Invalid Google OAuth state");
    }

    req.googleOAuthContext = {
      mode: state.mode,
      role: state.role,
    };
  } catch {
    clearGoogleStateCookie(res);
    return redirectToAuthError(res, "google_state_invalid");
  }

  clearGoogleStateCookie(res);
  return next();
};

const completeGoogleOAuth = function (req, res, next) {
  return passport.authenticate(
    "google",
    { session: false },
    function (error, user, info) {
      if (error) {
        console.error("Google OAuth failed:", error.message);
        return redirectToAuthError(res, "google_failed");
      }

      if (!user) {
        return redirectToAuthError(
          res,
          info?.code || "google_failed"
        );
      }

      req.user = user;
      return googleLoginSuccess(req, res);
    }
  )(req, res, next);
};

// Customer and provider
router.post("/register", registerUser);
router.post("/login", loginUser);
router.get("/google", startGoogleOAuth);
router.get("/google/callback", verifyGoogleOAuthState, completeGoogleOAuth);

// Admin
router.post("/admin/register", registerAdmin);
router.post("/admin/login", loginAdmin);

// Authenticated user
router.get("/me", protect, getMe);
router.post("/logout", protect, logoutUser);

export default router;
