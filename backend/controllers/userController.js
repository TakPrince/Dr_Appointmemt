import userModel from "../models/userModel.js";
import otpModel from "../models/otpModel.js";
import jwt from "jsonwebtoken";
import { v2 as cloudinary } from "cloudinary";
import doctorModel from "../models/doctorModel.js";
import appointementModel from "../models/appointementModel.js";
import {
  normalizePhone,
  isValidPhone,
  generateOtp,
  hashOtp,
} from "../utils/otp.js";

// Returns why an OTP flow is not allowed for this purpose/account pair.
const purposeError = (purpose, userExists) => {
  if (purpose !== "login" && purpose !== "signup") return "Invalid request";
  if (purpose === "login" && !userExists)
    return "No account found. Please create an account first.";
  if (purpose === "signup" && userExists)
    return "Account already exists. Please log in.";
  return null;
};

// Send OTP to a phone number
const sendUserOtp = async (req, res) => {
  try {
    const phone = normalizePhone(req.body.phone);

    if (!isValidPhone(phone)) {
      return res.status(400).json({
        success: false,
        message: "Invalid phone number",
      });
    }

    const accountError = purposeError(
      req.body.purpose,
      Boolean(await userModel.findOne({ phone }))
    );
    if (accountError) {
      return res.status(400).json({ success: false, message: accountError });
    }

    const otp = generateOtp();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await otpModel.findOneAndUpdate(
      { phone },
      { phone, codeHash: hashOtp(phone, otp), attempts: 0, expiresAt },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    // shortcut: no SMS provider is configured; OTP is logged to the server console in dev only.
    // Wire an SMS provider here before running in production.
    if (process.env.NODE_ENV !== "production") {
      console.log(`[OTP] ${phone}: ${otp}`);
    }

    res.json({ success: true, message: "OTP sent successfully" });
  } catch (error) {
    console.error("Send OTP error:", error);
    res.status(500).json({
      success: false,
      message: "Server error sending OTP",
    });
  }
};

// Verify OTP: creates an account on signup, logs in on login
const verifyUserOtp = async (req, res) => {
  try {
    const phone = normalizePhone(req.body.phone);
    const { otp, name, purpose } = req.body;

    if (!isValidPhone(phone) || !otp) {
      return res.status(400).json({
        success: false,
        message: "Phone number and OTP are required",
      });
    }

    const record = await otpModel.findOne({ phone });
    if (!record || record.expiresAt < new Date() || record.attempts >= 5) {
      return res.status(400).json({
        success: false,
        message: "OTP expired or too many attempts, please request a new one",
      });
    }

    if (record.codeHash !== hashOtp(phone, String(otp))) {
      record.attempts += 1;
      await record.save();
      return res.status(400).json({ success: false, message: "Invalid OTP" });
    }

    const existingUser = await userModel.findOne({ phone });
    const accountError = purposeError(purpose, Boolean(existingUser));
    if (accountError) {
      return res.status(400).json({ success: false, message: accountError });
    }

    if (purpose === "signup" && (!name || !String(name).trim())) {
      return res.status(400).json({
        success: false,
        message: "Name is required to create an account",
      });
    }

    await otpModel.deleteOne({ _id: record._id });

    // Upsert makes concurrent first-time verifies land on a single account.
    // Synthetic email avoids a unique-null collision on the existing email index.
    const user =
      purpose === "signup"
        ? await userModel.findOneAndUpdate(
            { phone },
            {
              $setOnInsert: {
                name: String(name).trim(),
                email: `${phone}@otp.local`,
                phone,
              },
            },
            { new: true, upsert: true }
          )
        : existingUser;

    const token = jwt.sign({ id: user._id }, process.env.JWT_Secret, {
      expiresIn: "30d",
    });

    res.json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        phone: user.phone,
        email: user.email,
      },
    });
  } catch (error) {
    console.error("Verify OTP error:", error);
    res.status(500).json({
      success: false,
      message: "Server error verifying OTP",
    });
  }
};


// Get User Profile
const getProfile = async (req, res) => {
  try {
    const user = await userModel.findById(req.user.id).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    res.json({
      success: true,
      userData: user,
    });
  } catch (error) {
    console.error("Profile fetch error:", error);
    res.status(500).json({
      success: false,
      message: "Server error fetching profile",
    });
  }
};

// Update User Profile
const updateProfile = async (req, res) => {
  try {
    const { name, phone, address, dob, gender } = req.body;
    const updates = { name, phone, dob, gender };

    // Handle address if provided
    if (address) {
      try {
        updates.address = JSON.parse(address);
      } catch (e) {
        return res.status(400).json({
          success: false,
          message: "Invalid address format",
        });
      }
    }

    // Handle image upload if provided
    if (req.file) {
      try {
        const result = await cloudinary.uploader.upload(req.file.path, {
          folder: "user-profiles",
          resource_type: "image",
        });
        updates.image = result.secure_url;
      } catch (uploadError) {
        console.error("Image upload error:", uploadError);
        return res.status(500).json({
          success: false,
          message: "Error uploading image",
        });
      }
    }

    // Update user
    const updatedUser = await userModel
      .findByIdAndUpdate(req.user.id, updates, {
        new: true,
        runValidators: true,
      })
      .select("-password");

    res.json({
      success: true,
      message: "Profile updated successfully",
      userData: updatedUser,
    });
  } catch (error) {
    console.error("Profile update error:", error);
    res.status(500).json({
      success: false,
      message: "Server error updating profile",
    });
  }
};

// api to book appointment

const bookAppointment = async (req, res) => {
  try {
    const { docId, slotDate, slotTime } = req.body;
    const userId = req.user.id; // Get userId from authenticated user

    const docData = await doctorModel.findById(docId).select("-password");

    if (!docData || !docData.available) {
      return res.status(404).json({
        success: false,
        message: "Doctor not available",
      });
    }

    let slot_booked = docData.slots_booked;

    // Check for slot availability
    if (slot_booked[slotDate] && slot_booked[slotDate].includes(slotTime)) {
      return res.status(400).json({
        success: false,
        message: "Slot not available",
      });
    }

    const userData = await userModel.findById(userId).select("-password");

    const appointmentData = {
      userId,
      doctorId: docId,
      slotDate,
      slotTime,
      userData,
      docData: {
        _id: docData._id,
        name: docData.name,
        speciality: docData.speciality,
        image: docData.image,
        fee: docData.fee,
        address: {
          line1: docData.address.line1 || "",
          line2: docData.address.line2 || "",
        },
      },
      amount: docData.fee,
      date: Date.now(),
    };

    // Create appointment
    const newAppointment = new appointementModel(appointmentData);
    await newAppointment.save();

    // Update doctor's booked slots
    if (!slot_booked[slotDate]) {
      slot_booked[slotDate] = [];
    }
    slot_booked[slotDate].push(slotTime);

    await doctorModel.findByIdAndUpdate(docId, {
      slots_booked: slot_booked,
    });

    res.json({
      success: true,
      message: "Appointment booked successfully",
    });
  } catch (error) {
    console.error("Booking error:", error);
    res.json({
      success: false,
      message: error.message,
    });
  }
};

//api to get user appointement

const listAppointment = async (req, res) => {
  try {
    const userId = req.user.id; // Changed from req.body to use the authenticated user
    const appointments = await appointementModel.find({ userId });

    res.json({
      success: true,
      appointments,
    });
  } catch (error) {
    console.error("Error fetching appointments:", error);
    res.json({
      success: false,
      message: error.message,
    });
  }
};

// api to cencel appointment
const cancelAppointment = async (req, res) => {
  try {
    const { appointmentId } = req.body;
    const userId = req.user.id;

    // 1. Find the appointment and verify ownership
    const appointment = await appointementModel.findOneAndUpdate(
      {
        _id: appointmentId,
        userId,
        cancelled: false, // Only uncancelled appointments
        payement: false, // Paid appointments need a refund, not a cancellation
      },
      { cancelled: true },
      { new: true }
    );

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found or already cancelled",
      });
    }

    // 2. Free up the doctor's slot
    await doctorModel.findByIdAndUpdate(appointment.doctorId, {
      $pull: {
        [`slots_booked.${appointment.slotDate}`]: appointment.slotTime,
      },
    });

    res.json({
      success: true,
      message: "Appointment cancelled successfully",
    });
  } catch (error) {
    console.error("Cancellation error:", error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

export {
  purposeError,
  sendUserOtp,
  verifyUserOtp,
  getProfile,
  updateProfile,
  bookAppointment,
  listAppointment,
  cancelAppointment,
};
