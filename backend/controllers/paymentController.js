import mongoose from "mongoose";
import userModel from "../models/userModel.js";
import appointementModel from "../models/appointementModel.js";
import { cashfreeMode, cashfreeRequest } from "../config/cashfree.js";
import {
  isValidPaymentRequest,
  orderMatchesAppointment,
} from "../utils/payment.js";

const getOrder = (orderId) => cashfreeRequest(`/orders/${orderId}`);

const markPaid = async (appointment) => {
  // `payement` is the stored field, `payment` is what the dashboards read.
  appointment.payement = true;
  appointment.payment = true;
  await appointment.save();
};

const paymentUnavailable = (res) =>
  res.status(500).json({
    success: false,
    message: "Payment service is not configured",
  });

const startOrder = async (appointment, orderId) => {
  const user = await userModel
    .findById(appointment.userId)
    .select("name phone email");
  const customer_details = {
    customer_id: String(appointment.userId),
    customer_name: (user?.name || "Patient").slice(0, 100),
    customer_phone: /^\d{10}$/.test(user?.phone || "")
      ? user.phone
      : "9999999999",
  };
  if (user?.email) customer_details.customer_email = user.email;

  return cashfreeRequest("/orders", {
    method: "POST",
    idempotencyKey: orderId,
    body: {
      order_id: orderId,
      order_amount: appointment.amount,
      order_currency: "INR",
      customer_details,
      order_meta: { payment_methods: "upi" },
    },
  });
};

// Create or reuse a Cashfree order for an unpaid appointment.
const createPayment = async (req, res) => {
  try {
    if (!process.env.CASHFREE_APP_ID || !process.env.CASHFREE_SECRET_KEY) {
      return paymentUnavailable(res);
    }

    const { appointmentId } = req.body;
    const appointment = await appointementModel.findOne({
      _id: appointmentId,
      userId: req.user.id,
    });
    if (!appointment) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }
    if (!isValidPaymentRequest(appointmentId, appointment.amount)) {
      return res.status(400).json({ success: false, message: "Invalid payment request" });
    }
    if (appointment.cancelled || appointment.isCompleted || appointment.payement) {
      return res.status(400).json({
        success: false,
        message: "This appointment can no longer be paid",
      });
    }

    let orderId = appointment.paymentOrderId;
    let order;
    if (orderId) {
      // Never overwrite an order the user may already have paid.
      order = await getOrder(orderId);
      if (orderMatchesAppointment(order, appointment.amount)) {
        await markPaid(appointment);
        return res.json({ success: true, alreadyPaid: true, message: "Payment already received" });
      }
      if (order.order_status !== "ACTIVE") orderId = null;
    }
    if (!orderId) {
      orderId = `order_${appointment._id}_${Date.now()}`;
      order = await startOrder(appointment, orderId);
      appointment.paymentOrderId = order.order_id;
      await appointment.save();
    }

    res.json({
      success: true,
      orderId: order.order_id,
      paymentSessionId: order.payment_session_id,
      mode: cashfreeMode,
      amount: appointment.amount,
    });
  } catch (error) {
    console.error("Create payment error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to start payment, please try again",
    });
  }
};

// Verify with Cashfree server-to-server; mark paid only for a matching PAID order.
const verifyPayment = async (req, res) => {
  try {
    if (!process.env.CASHFREE_APP_ID || !process.env.CASHFREE_SECRET_KEY) {
      return paymentUnavailable(res);
    }

    const { appointmentId } = req.body;
    if (!mongoose.isValidObjectId(appointmentId)) {
      return res.status(400).json({ success: false, message: "Invalid appointment" });
    }
    const appointment = await appointementModel.findOne({
      _id: appointmentId,
      userId: req.user.id,
    });
    if (!appointment) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }
    if (appointment.payement) {
      return res.json({ success: true, message: "Payment already verified" });
    }
    if (appointment.cancelled || appointment.isCompleted) {
      return res.status(400).json({
        success: false,
        message: "This appointment can no longer be paid",
      });
    }
    if (!appointment.paymentOrderId || !isValidPaymentRequest(appointmentId, appointment.amount)) {
      return res.status(400).json({
        success: false,
        message: "No valid payment started for this appointment",
      });
    }

    // UPI status can lag briefly; retry a couple of times before giving up.
    let order;
    for (let attempt = 0; attempt < 3; attempt++) {
      order = await getOrder(appointment.paymentOrderId);
      if (orderMatchesAppointment(order, appointment.amount)) break;
      if (order.order_status !== "ACTIVE") break;
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    if (!orderMatchesAppointment(order, appointment.amount)) {
      return res.status(400).json({ success: false, message: "Payment is not complete yet" });
    }

    await markPaid(appointment);
    res.json({ success: true, message: "Payment verified" });
  } catch (error) {
    console.error("Verify payment error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to verify payment, please try again",
    });
  }
};

export { createPayment, verifyPayment };
