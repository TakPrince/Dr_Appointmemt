import crypto from "crypto";

export const normalizePhone = (phone) => {
  let digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  return digits;
};

export const isValidPhone = (phone) => /^\d{10}$/.test(phone);

export const generateOtp = () =>
  String(crypto.randomInt(0, 1000000)).padStart(6, "0");

export const hashOtp = (phone, otp) =>
  crypto
    .createHash("sha256")
    .update(`${otp}:${phone}:${process.env.JWT_Secret}`)
    .digest("hex");
