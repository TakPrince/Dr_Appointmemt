import express from "express";
import {
  bookAppointment,
  cancelAppointment,
  getProfile,
  listAppointment,
  sendUserOtp,
  updateProfile,
  verifyUserOtp,
} from "../controllers/userController.js";
import authUser from "../middlewares/authUser.js";
import upload from "../middlewares/multer.js";
import { createPayment, verifyPayment } from "../controllers/paymentController.js";

const userRouter = express.Router();

userRouter.post("/send-otp", sendUserOtp);
userRouter.post("/verify-otp", verifyUserOtp);

userRouter.get("/get-profile", authUser, getProfile);
userRouter.post(
  "/update-profile",
  upload.single("image"),
  authUser,
  updateProfile
);

userRouter.post("/book-appointment", authUser, bookAppointment);
userRouter.post("/create-payment", authUser, createPayment);
userRouter.post("/verify-payment", authUser, verifyPayment);
userRouter.get("/appointment", authUser, listAppointment);
userRouter.post("/cancel-appointment", authUser, cancelAppointment);

export default userRouter;
