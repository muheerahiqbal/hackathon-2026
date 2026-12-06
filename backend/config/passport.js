import "dotenv/config";
import passport from "passport";
import { Strategy as JwtStrategy, ExtractJwt } from "passport-jwt";
import User from "../models/User.js";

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

export default passport;
