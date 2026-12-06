import "dotenv/config";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { Strategy as JwtStrategy, ExtractJwt } from "passport-jwt";
import User from "../models/User.js";

export const googleOAuthConfigured = [
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_CALLBACK_URL,
].every(function (value) {
  return typeof value === "string" && value.trim();
});

const cookieOrHeaderExtractor = function (req) {
  if (req && req.cookies && req.cookies.token) {
    return req.cookies.token;
  }

  return ExtractJwt.fromAuthHeaderAsBearerToken()(req);
};

const options = {
  jwtFromRequest: cookieOrHeaderExtractor,
  secretOrKey: process.env.JWT_SECRET,
};

passport.use(
  new JwtStrategy(options, async function (payload, done) {
    try {
      if (!payload.id) {
        return done(null, false);
      }

      const user = await User.findById(payload.id).select("-password");

      if (!user || user.isActive === false) {
        return done(null, false);
      }

      return done(null, user);
    } catch (error) {
      return done(error, false);
    }
  })
);

if (googleOAuthConfigured) {
  passport.use(
    "google",
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: process.env.GOOGLE_CALLBACK_URL,
        passReqToCallback: true,
      },
      async function (req, accessToken, refreshToken, profile, done) {
        const email = profile.emails?.[0]?.value?.trim().toLowerCase();

        if (!email || profile._json?.email_verified !== true) {
          return done(null, false, { code: "google_email_unverified" });
        }

        try {
          let user = await User.findOne({ email });

          if (user) {
            if (!user.isActive) {
              return done(null, false, { code: "account_inactive" });
            }

            if (user.role === "admin") {
              return done(null, false, { code: "google_admin_not_allowed" });
            }

            return done(null, user);
          }

          const password = await bcrypt.hash(
            randomBytes(32).toString("hex"),
            12
          );
          user = await User.create({
            name: profile.displayName?.trim() || email.split("@")[0],
            email,
            password,
            role: req.googleOAuthContext?.role || "customer",
          });

          return done(null, user);
        } catch (error) {
          if (error.code !== 11000) {
            return done(error);
          }

          try {
            const existingUser = await User.findOne({ email });
            if (
              existingUser &&
              existingUser.isActive &&
              existingUser.role !== "admin"
            ) {
              return done(null, existingUser);
            }
            return done(null, false, {
              code: existingUser?.role === "admin"
                ? "google_admin_not_allowed"
                : "account_inactive",
            });
          } catch (lookupError) {
            return done(lookupError);
          }
        }
      }
    )
  );
}

export default passport;
