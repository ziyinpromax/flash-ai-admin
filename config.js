// Flâsh Ai Admin — the auth backend is LIVE at this Worker URL
// (deployed 2026-12-11 on the Zilin22290 Cloudflare account, D1
// flash-ai-auth). The admin password is never stored here — it lives
// only as the ADMIN_PASSWORD_HASH secret on the Worker.
//
// EMAIL_CONFIGURED: false until the SendGrid secrets
// (SENDGRID_API_KEY + SENDGRID_FROM) land on the Worker — OTP email
// does not send until then, so registration / OTP login cannot work
// yet. Flip to true when SendGrid is set; no code change needed.
// The site shows a plain "email not configured" note while false.
window.FLASH_AI_ADMIN = {
  WORKER_URL: "https://flash-ai-auth.zilin22290.workers.dev",
  EMAIL_CONFIGURED: false,
};
