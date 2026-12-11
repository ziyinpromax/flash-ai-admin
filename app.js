// Flâsh Ai Admin Panel — Burmese static site + Worker API.
// No passwords or OTP codes are ever displayed. The admin token lives
// only in this browser's sessionStorage (cleared when the tab closes).
(function () {
  const WORKER_URL = (window.FLASH_AI_ADMIN && window.FLASH_AI_ADMIN.WORKER_URL || "")
    .replace(/\/$/, "");
  const $ = (id) => document.getElementById(id);
  let token = sessionStorage.getItem("flashAiAdminToken") || "";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }
  async function api(path, form, isGet) {
    const url = WORKER_URL + path;
    let res;
    if (isGet) {
      res = await fetch(url + (form ? "?" + new URLSearchParams(form) : ""), { method: "GET" });
    } else {
      res = await fetch(url, {
        method: "POST",
        body: new URLSearchParams(form || {}),
      });
    }
    return res.json();
  }
  function showPanel(show) {
    $("panel").hidden = !show;
    $("loginCard").hidden = show;
  }
  async function loadStats() {
    const r = await api("/api/admin/stats", { token }, true);
    if (r.ok) {
      $("stTotal").textContent = r.total;
      $("stToday").textContent = r.new_today;
      $("stBlocked").textContent = r.blocked;
    }
  }
  async function loadUsers(q) {
    const r = await api("/api/admin/users", { token, q: q || "" }, true);
    if (!r.ok) { $("msg").textContent = r.message || "ဖွင့်မရပါ။"; return; }
    const body = $("usersBody");
    if (!r.users.length) {
      body.innerHTML = '<tr><td colspan="6" class="muted">အသုံးပြုသူ မရှိသေးပါ။</td></tr>';
      return;
    }
    body.innerHTML = r.users.map((u) => {
      const blocked = u.status === "blocked";
      return "<tr><td>" + esc(u.phone) + "<br><span class='muted small'>" + esc(u.gmail) + "</span></td>"
        + "<td>" + esc(u.name) + "<br><span class='muted small'>@" + esc(u.username) + "</span></td>"
        + "<td>" + esc(u.country || "—") + "</td>"
        + "<td class='small'>" + esc((u.created_at || "").slice(0, 10)) + "<br>"
        + "<span class='muted'>" + esc((u.last_active || "").slice(0, 10) || "—") + "</span></td>"
        + "<td><span class='badge " + (blocked ? "blocked" : "active") + "'>"
        + (blocked ? "ပိတ်ထားသည်" : "ဖွင့်ထားသည်") + "</span></td>"
        + "<td><button class='ghost' data-act='toggle' data-phone='" + esc(u.phone) + "'>"
        + (blocked ? "ဖွင့်မည်" : "ပိတ်မည်") + "</button> "
        + "<button class='danger' data-act='del' data-phone='" + esc(u.phone) + "'>ဖျက်မည်</button></td></tr>";
    }).join("");
  }
  async function loadActivity() {
    const r = await api("/api/admin/activity", { token }, true);
    if (!r.ok) { $("activity").textContent = "—"; return; }
    $("activity").innerHTML = r.activity.slice(0, 20).map((a) =>
      esc(a.at || "") + " — " + esc(a.phone) + " — " + esc(a.action)
    ).join("<br>") || "—";
  }
  async function refresh() {
    await loadStats();
    await loadUsers($("search").value.trim());
    await loadActivity();
  }

  $("loginBtn").addEventListener("click", async () => {
    const pw = $("adminPw").value;
    if (!pw) { $("loginMsg").textContent = "password ရိုက်ပါ။"; return; }
    $("loginMsg").textContent = "ဝင်နေသည်…";
    try {
      const r = await api("/api/admin/login", { password: pw });
      if (!r.ok) { $("loginMsg").textContent = r.message || "password မှားနေပါတယ်။"; return; }
      token = r.token;
      sessionStorage.setItem("flashAiAdminToken", token);
      $("adminPw").value = "";
      $("loginMsg").textContent = "";
      showPanel(true);
      await refresh();
    } catch (e) {
      $("loginMsg").textContent = "Worker နဲ့ ချိတ်မရပါ — WORKER_URL စစ်ပါ။";
    }
  });
  $("adminPw").addEventListener("keydown", (e) => {
    if (e.key === "Enter") $("loginBtn").click();
  });
  $("searchBtn").addEventListener("click", () => loadUsers($("search").value.trim()));
  $("search").addEventListener("keydown", (e) => {
    if (e.key === "Enter") loadUsers($("search").value.trim());
  });
  $("logoutBtn").addEventListener("click", () => {
    token = "";
    sessionStorage.removeItem("flashAiAdminToken");
    showPanel(false);
  });
  $("usersBody").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const phone = btn.getAttribute("data-phone");
    const act = btn.getAttribute("data-act");
    if (act === "del" && !confirm("အကောင့် " + phone + " ကို အပြီးဖျက်မှာလား?")) return;
    const path = act === "del" ? "/api/admin/delete" : "/api/admin/block";
    const form = { token, phone };
    if (act === "toggle") {
      const nowBlocked = btn.textContent.includes("ဖွင့်မည်");
      form.blocked = nowBlocked ? "0" : "1";
    }
    const r = await api(path, form);
    if (!r.ok) { $("msg").textContent = r.message || "မရပါ။"; return; }
    $("msg").textContent = "";
    await refresh();
  });

  // v1.0.4 — backend not configured: the Worker URL is still the
  // placeholder (the auth backend is not deployed yet — it needs
  // the D1-capable Cloudflare token). Say so plainly and disable
  // login instead of failing against a fake URL or showing fake data.
  const backendConfigured = WORKER_URL
      && WORKER_URL.indexOf("REPLACE") < 0
      && WORKER_URL.indexOf("workers.dev") > 0;
  if (!backendConfigured) {
    $("loginMsg").textContent = "Backend မချိတ်ရသေးပါ — auth backend deploy မလုပ်ရသေးလို့ "
        + "ဒီ panel ကို သုံးမရသေးပါ။";
    $("loginBtn").disabled = true;
    $("adminPw").disabled = true;
  }

  // v1.0.4 — backend is live, but OTP email (SendGrid) is not set on
  // the Worker yet, so registration / OTP login cannot work until it
  // lands. Say so plainly (config.js EMAIL_CONFIGURED flips to true
  // when SendGrid is set). Admin login itself is password-based and
  // still works — this note is only about OTP email.
  const emailConfigured = window.FLASH_AI_ADMIN
      && window.FLASH_AI_ADMIN.EMAIL_CONFIGURED === true;
  if (backendConfigured && !emailConfigured) {
    $("emailNote").textContent = "Email (OTP) မချိတ်ရသေးပါ — SendGrid မထည့်ရသေးလို့ "
        + "အကောင့်အသစ် register / OTP login မရသေးပါ။ Admin login ကတော့ ရပါတယ်။";
    $("emailNoteCard").hidden = false;
  }

  if (token) { showPanel(true); refresh(); }
})();
