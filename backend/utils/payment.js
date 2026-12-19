import mongoose from "mongoose";

export const isValidPaymentRequest = (appointmentId, amount) =>
  mongoose.isValidObjectId(appointmentId) && Number(amount) > 0;

export const orderMatchesAppointment = (order, amount) =>
  order?.order_status === "PAID" && Number(order.order_amount) === Number(amount);
