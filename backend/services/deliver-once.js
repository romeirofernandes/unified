const { createHash } = require("node:crypto");
const DigestDelivery = require("../models/DigestDelivery");
const uncertain = () => Object.assign(new Error("Delivery outcome is unknown. Automatic resend is paused to avoid duplicates. Check the destination before changing this schedule."), { deliveryUncertain: true });

const deliveryId = batchId => createHash("sha256").update(batchId).digest("hex");

async function hasDeliveryAttempt(batchIds) {
  return DigestDelivery.exists({ _id: { $in: batchIds.map(deliveryId) }, status: { $ne: "rejected" } });
}

async function deliverOnce(input, send, Delivery = DigestDelivery) {
  const _id = deliveryId(input.batchId);
  try { await Delivery.create({ _id, status: "sending" }); }
  catch (error) {
    if (error.code !== 11000) throw error;
    const saved = await Delivery.findById(_id);
    if (saved?.status === "sent") return;
    if (saved?.status !== "rejected" || !await Delivery.findOneAndUpdate({ _id, status: "rejected" }, { $set: { status: "sending" } })) throw uncertain();
  }
  try {
    await send(input);
  } catch (error) {
    if (error.deliveryRejected) {
      await Delivery.updateOne({ _id, status: "sending" }, { $set: { status: "rejected" } });
      throw error;
    }
    await Delivery.updateOne({ _id, status: "sending" }, { $set: { status: "unknown" } });
    throw uncertain();
  }
  // A failed commit leaves "sending", so a retry never blindly sends a second copy.
  await Delivery.updateOne({ _id, status: "sending" }, { $set: { status: "sent" } });
}
module.exports = { deliverOnce, hasDeliveryAttempt };
