import { SignJWT } from "jose";

const secret = new TextEncoder().encode(process.env.SESSION_SECRET);
const token = await new SignJWT({ uid: process.env.UID, tv: Number(process.env.TV) })
  .setProtectedHeader({ alg: "HS256" })
  .setIssuedAt()
  .setExpirationTime("7d")
  .sign(secret);
process.stdout.write(token);