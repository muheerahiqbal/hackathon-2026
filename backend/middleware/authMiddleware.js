
import passport from "../config/passport.js";

// Verify JWT and authenticate user
export const protect = function (req, res, next) {
  passport.authenticate("jwt", { session: false }, function (error, user) {
    if (error) {
      return next(error);
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Not authorized. Please login first.",
      });
    }

    req.user = user;
    next();
  })(req, res, next);
};

// Check user role
export const authorizeRole = function (...roles) {
  return function (req, res, next) {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access this resource",
      });
    }

    next();
  };
};

// Role-specific middleware
export const adminOnly = authorizeRole("admin");
export const providerOnly = authorizeRole("provider");
export const customerOnly = authorizeRole("customer");
