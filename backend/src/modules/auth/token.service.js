import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { env } from "../../config/env.js";

const ISSUER = "smart-tracker";

export const signAccessToken = (user) =>
  jwt.sign({ role: user.role }, env.JWT_ACCESS_SECRET, {
    subject: user._id.toString(),
    expiresIn: env.JWT_ACCESS_EXPIRES,
    issuer: ISSUER,
    algorithm: "HS256",
  });

// Pinning the algorithm blocks "alg: none" and algorithm-confusion attacks
export const verifyAccessToken = (token) =>
  jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ["HS256"], issuer: ISSUER });

export const generateRefreshToken = () => crypto.randomBytes(48).toString("base64url");

// SHA-256 is fine here because the token is 384 bits of randomness
export const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

export const generateOpaqueToken = () => crypto.randomBytes(48).toString("base64url");