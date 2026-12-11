// Flâsh Ai Admin — the auth backend is LIVE at this Worker URL
// (deployed 2026-12-11 on the Zilin22290 Cloudflare account, D1
// flash-ai-auth). The admin password is never stored here — it lives
// only as the ADMIN_PASSWORD_HASH secret on the Worker.
//
// EMAIL_CONFIGURED: true since 2026-12-11 15:04 — SendGrid secrets
// (SENDGRID_API_KEY + SENDGRID_FROM) are set on the Worker and a live
// send-otp test returned ok:true / sent:true. Registration / OTP login
// work now. The site hides the "email not configured" note while true.
window.FLASH_AI_ADMIN = {
  WORKER_URL: "https://flash-ai-auth.zilin22290.workers.dev",
  EMAIL_CONFIGURED: true,
};
