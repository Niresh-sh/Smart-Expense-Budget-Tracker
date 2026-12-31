import { sendEmail } from "../providers/email/index.js";

const to = process.argv[2];
if (!to) {
  console.log("Usage: npm run email:check -- someone@example.com");
  process.exit(1);
}
try {
  await sendEmail({
    to,
    subject: "Smart Tracker test email",
    text: "If you can read this, email sending works.",
    html: "<p>If you can read this, email sending works.</p>",
  });
  console.log("The provider accepted the message. Check the inbox AND the spam folder.");
} catch (err) {
  console.log("FAILED:", err.message);
  process.exit(1);
}