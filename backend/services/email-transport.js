const nodemailer = require("nodemailer");
const { createHash } = require("node:crypto");
function emailTransport() {
  return process.env.EMAIL_TRANSPORT || (process.env.SMTP_HOST ? "smtp" : "resend");
}
const emailFrom = () => process.env.FROM_EMAIL || process.env.DIGEST_EMAIL_FROM;
function emailReady() {
  if (!emailFrom()) return false;
  return emailTransport() === "smtp"
    ? !!(process.env.SMTP_HOST && process.env.SMTP_PORT && process.env.SMTP_USER && process.env.SMTP_PASS)
    : emailTransport() === "resend" && !!process.env.RESEND_API_KEY;
}
async function sendSmtp({ recipient, subject, text, html, batchId }, createTransport = nodemailer.createTransport) {
  const port = Number(process.env.SMTP_PORT);
  if (!emailReady() || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Email delivery is not configured on the server.");
  const transport = createTransport({
    host: process.env.SMTP_HOST, port,
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === "true" : port === 465,
    requireTLS: port !== 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
    disableFileAccess: true, disableUrlAccess: true,
  });
  try {
    const result = await transport.sendMail({ from: emailFrom(), to: recipient, subject, text, html, messageId: `<${createHash("sha256").update(batchId).digest("hex")}@unified.digest>` });
    if (!result.accepted?.length || result.rejected?.length) throw new Error("SMTP recipient rejected");
  } catch { throw new Error("Email delivery failed. Check the SMTP connection and try again."); }
  finally { transport.close(); }
}
async function sendEmail({ recipient, subject, text, batchId }, request = fetch) {
  if (!emailReady()) throw Object.assign(new Error("Email delivery is not configured."), { deliveryRejected: true });
  if (emailTransport() === "smtp") return sendSmtp({ recipient, subject, text, batchId });
  const response = await request("https://api.resend.com/emails", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Idempotency-Key": createHash("sha256").update(batchId).digest("hex") }, body: JSON.stringify({ from: emailFrom(), to: [recipient], subject, text }), signal: AbortSignal.timeout(20000), redirect: "error" });
  if (!response.ok) throw Object.assign(new Error("Email delivery failed."), { deliveryRejected: response.status < 500 });
}
module.exports = { sendEmail, emailFrom, emailTransport, emailReady, sendSmtp };
