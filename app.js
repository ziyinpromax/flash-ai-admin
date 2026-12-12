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
      return "<tr><td>" + esc(u.gmail) + "</td>"
        + "<td>" + esc(u.name) + "<br><span class='muted small'>@" + esc(u.username) + "</span></td>"
        + "<td>" + esc(u.country || "—") + "</td>"
        + "<td class='small'>" + esc((u.created_at || "").slice(0, 10)) + "<br>"
        + "<span class='muted'>" + esc((u.last_active || "").slice(0, 10) || "—") + "</span></td>"
        + "<td><span class='badge " + (blocked ? "blocked" : "active") + "'>"
        + (blocked ? "ပိတ်ထားသည်" : "ဖွင့်ထားသည်") + "</span></td>"
        + "<td><button class='ghost' data-act='toggle' data-gmail='" + esc(u.gmail) + "'>"
        + (blocked ? "ဖွင့်မည်" : "ပိတ်မည်") + "</button> "
        + "<button class='danger' data-act='del' data-gmail='" + esc(u.gmail) + "'>ဖျက်မည်</button></td></tr>";
    }).join("");
  }
  async function loadActivity() {
    const r = await api("/api/admin/activity", { token }, true);
    if (!r.ok) { $("activity").textContent = "—"; return; }
    $("activity").innerHTML = r.activity.slice(0, 20).map((a) =>
      esc(a.at || "") + " — " + esc(a.gmail) + " — " + esc(a.action)
    ).join("<br>") || "—";
  }
  // ---- AI usage stats (v1.0.11 item 7, aggregate only) ----
  // Per-model call counts + success/fail + recent failures.
  // NO message content anywhere: the Worker stores only counts,
  // the account, the model name, the task, the error kind and
  // latency — so this UI can never show a prompt or a reply.
  async function loadUsage() {
    const r = await api("/api/admin/usage", { token }, true);
    const el = $("usage");
    if (!r.ok) { el.textContent = "—"; return; }
    let html = "";
    const rows = r.usage || [];
    if (!rows.length) {
      html = "<p class='muted small'>AI ခေါ်ထားတာ မရှိသေးပါ — Model သုံးပြီးရင် ဒီမှာ ပေါ်လာမယ်။</p>";
    } else {
      html = "<div class='tableWrap'><table><thead><tr><th>Model</th><th>အမျိုးအစား</th>"
        + "<th>စုစုပေါင်း</th><th>အောင်မြင်</th><th>မအောင်မြင်</th></tr></thead><tbody>"
        + rows.map((u) => "<tr><td>" + esc(u.model) + "</td>"
          + "<td>" + esc(u.endpoint === "image" ? "ပုံထုတ်" : "စာဖြေ") + "</td>"
          + "<td>" + (u.total || 0) + "</td>"
          + "<td>" + (u.ok || 0) + "</td>"
          + "<td>" + (u.fail || 0) + "</td></tr>").join("")
        + "</tbody></table></div>";
    }
    const fails = r.failures || [];
    html += "<h4 style='margin:14px 0 6px'>နောက်ဆုံး မအောင်မြင်တာများ</h4>";
    html += fails.length
      ? fails.map((f) => esc((f.at || "").slice(0, 19).replace("T", " "))
          + " — " + esc(f.model) + " — " + esc(f.error_kind || "—")
          + (f.task ? " (" + esc(f.task) + ")" : "")).join("<br>")
      : "<p class='muted small'>မအောင်မြင်တာ မရှိပါ။</p>";
    html += "<p class='muted small'>စာသား အကြောင်းအရာ ဘယ်တော့မှ မှတ်မထားပါ — "
      + "အရေအတွက် + အမှားအမျိုးအစားသာ။</p>";
    el.innerHTML = html;
  }
  // ---- AI Models (v1.0.8 Phase A) ----
  // Keys are never shown in full — the API returns only the masked
  // form (first 4 + last 4). The key field is cleared after saving.
  //
  // Model picker: the admin NEVER types a Model ID. Each provider
  // shows the models the backend already works with (Worker
  // providerChatUrl + the provider's own live /v1/models or docs).
  // Only "Other" keeps a free-text Model ID + Endpoint URL.
  //
  // FREE-API MODEL LISTS — snapshot 2026-12-11, verified live that
  // day (each provider's own /v1/models endpoint or docs; anything
  // that 404'd or moved to Enterprise/paid was dropped):
  // - Groq (free, no card): docs console.groq.com/docs/models.
  //   llama-3.3-70b-versatile + llama-3.1-8b-instant are
  //   ENTERPRISE-only on Groq now — NOT in this list. If a model
  //   the admin added earlier was one of those, its calls will
  //   fail with the provider's error until he replaces it.
  // - Gemini (Google AI Studio, free, no card): gemini-2.5-flash
  //   and gemini-2.0-flash were DEPRECATED 2026-12-01 — removed.
  // - OpenRouter :free: LIVE snapshot from
  //   https://openrouter.ai/api/v1/models (pricing.prompt == "0"
  //   and pricing.completion == "0", chat models only; Lyria
  //   audio models and the openrouter/free router alias excluded).
  //   The free list changes weekly — refresh with:
  //     curl -s https://openrouter.ai/api/v1/models | python3 -c \
  //       "import json,sys; d=json.load(sys.stdin); print([m['id'] for m in d['data'] if (m.get('pricing') or {}).get('prompt') in ('0',0) and (m.get('pricing') or {}).get('completion') in ('0',0)])"
  // - Cerebras: NOTE — "free" is a one-time $5 trial credit that
  //   needs a verified payment method and expires in 30 days
  //   (docs Dec 2026). No permanent free tier, no card-free key.
  // - SambaNova (free, no card): live /v1/models 2026-12-11 lists
  //   only these 4 — Meta-Llama-3.3-70B-Instruct is gone.
  // - NVIDIA NIM (free): live /v1/models 2026-12-11.
  // - Mistral: NOT listed — its free API tier ended Nov 2026;
  //   API keys now need billing activation (docs 2026-11-18).
  //   Use "Other" with endpoint
  //   https://api.mistral.ai/v1/chat/completions if he ever has
  //   a paid key.
  // - Cloudflare Workers AI (2026-12-12, verified live that day
  //   against the Workers AI pricing page
  //   developers.cloudflare.com/workers-ai/platform/pricing/):
  //   chat models ONLY, all usable on the Workers Free plan inside
  //   the shared 10,000 neurons/day free pool (no card; over the
  //   pool the call fails, it never auto-charges). NOT
  //   OpenAI-compatible — the worker has its own /ai/run/ branch
  //   and the account is fixed by a worker secret, so there is NO
  //   Account ID field here. The key is OPTIONAL for this provider:
  //   blank = use the stored key; a key entered here is used for
  //   that model only. EXCLUDED on purpose — the 8 paid-only
  //   models (Kimi K2.6 / K2.7-code, GLM 5.2 / 5.3 / 5.3-flash,
  //   DeepSeek V4-flash / V4.1-flash / V4-pro): they 403 on Free.
  //   CORRECTED 2026-12-12 (user's dashboard screenshot):
  //   Muse Ember 1.1 IS $0.00 on Cloudflare right now — free until
  //   2026-12-15 11:59pm PT, then $0.07/$0.35 per 1M tokens. The
  //   earlier removal was still right about the ID: the correct ID
  //   is "meta/muse-ember-1.1" (NO @cf/ prefix) — the old
  //   "@cf/meta/muse-ember-1.1" entry was wrong and would never
  //   call. It is back in the list below with the correct ID.
  //   UNVERIFIED: its reply shape over the worker's REST path —
  //   the worker sends {input:[...]} (workersAiUsesInputBody) and
  //   expects result.response; the admin must test one chat after
  //   adding it. After Dec 15 it needs paid billing; this account
  //   has no card, so it will fail — never auto-charge.
  //   FIXED the same day: llama-3.1-8b "fp8" (planned deprecation
  //   2026-11-20) -> "fp8-fast".
  //   REMOVED 2026-12-12: 6 more IDs Cloudflare RETIRED on
  //   2026-11-20 (changelog 2026-11-05; calls now fail HTTP 410 /
  //   error 5028) — llama-3.2-1b, llama-3.2-3b, qwen3-30b-a3b-fp8,
  //   qwq-32b, deepseek-r1-distill-qwen-32b, nemotron-3-120b-a12b
  //   (the old Tests 8, 15, 17, 18, 20, 21). They were still in
  //   this picker, so the admin could add a dead model. If one
  //   was added earlier, its calls fail until he deletes it here.
  //   Image/audio models (FLUX, Whisper, MeloTTS) are free too
  //   but NOT in this chat picker — they return image/audio, not
  //   a text reply, so the chat call cannot use them. No model is
  //   ever auto-entered — this list only fills the picker; a CF
  //   model becomes usable only when the admin adds it here.
  const PROVIDER_MODELS = {
    chatgpt: ["gpt-4o-mini", "gpt-4o"],
    gemini: ["gemini-3.8-flash", "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite", "gemini-flash-latest",
      "gemma-4-31b-it", "gemma-4-26b-a4b-it",
      "gemini-2.5-flash-image"],
    groq: ["openai/gpt-oss-120b", "openai/gpt-oss-20b",
      "qwen/qwen3.8-27b"],
    openrouter: ["meta/muse-ember-1.1:free",
      "~recursive/flint-latest:free", "recursive/flint-v1.1:free",
      "scaledown/toolcall:free", "liquid/lfm-3-1.7b:free",
      "nvidia/nemotron-3.5-super-vl:free",
      "nvidia/nemotron-3.5-lightning:free",
      "nvidia/nemotron-3-ultra-550b-a55b:free",
      "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
      "google/gemma-4-26b-a4b-it:free",
      "google/gemma-4-31b-it:free"],
    cerebras: ["gpt-oss-120b", "qwen-3.8-27b"],
    sambanova: ["GLM-5.3", "MiniMax-M3.1-Flash",
      "gemma-4-31B-it", "gpt-oss-120b"],
    nvidia: ["nvidia/nemotron-3.5-lightning-30b-a3b",
      "nvidia/nemotron-3.5-super-vl-120b-a12b",
      "z-ai/glm-5.3-flash", "google/gemma-3-12b-it"],
    cloudflare: [
      "meta/muse-ember-1.1", // Free until 2026-12-15 only — then $0.07/$0.35 per 1M
      "@cf/openai/gpt-oss-120b",
      "@cf/openai/gpt-oss-20b",
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      "@cf/meta/llama-3.1-70b-instruct-fp8-fast",
      "@cf/meta/llama-3.1-8b-instruct-fp8-fast",
      "@cf/meta/llama-3.2-11b-vision-instruct",
      "@cf/meta/llama-4-scout-17b-16e-instruct",
      "@cf/google/gemma-4-26b-a4b-it",
      "@cf/google/gemma-3-12b-it",
      "@cf/qwen/qwen3.8-27b",
      "@cf/qwen/qwen2.5-coder-32b-instruct",
      "@cf/zai-org/glm-4.7-flash",
      "@cf/moonshotai/kimi-k2.5",
      "@cf/aisingapore/gemma-sea-lion-v4-27b-it",
      "@cf/ibm-granite/granite-4.0-h-micro",
      "@cf/mistralai/mistral-small-3.1-24b-instruct",
      "@cf/black-forest-labs/flux-1-schnell",
      "@cf/black-forest-labs/flux-2-klein-4b",
    ],
    other: [],
  };
  // What each provider can do — shown under the Provider picker
  // (2026-12-12, admin asked for it). One short Burmese line each:
  // free / paid, what it can do (chat / vision / image), key needed.
  const PROVIDER_INFO = {
    chatgpt: "ပိုက်ဆံပေးရတယ် — စာဖြေ + ပုံကြည့်နိုင်တယ် (gpt-4o-mini / gpt-4o)။ Key လိုတယ်။",
    gemini: "အလကား (Google AI Studio, ကတ်မလို) — စာဖြေ + ပုံကြည့်နိုင်တယ် + ပုံထုတ်နိုင်တယ်။ Key လိုတယ်။",
    groq: "အလကား (ကတ်မလို) — အမြန်ဆုံး။ စာဖြေ + Code။ Key လိုတယ်။",
    openrouter: "အလကား :free model တွေ — key တစ်ခုတည်းနဲ့ model အများ သုံးလို့ရတယ်။ Key လိုတယ်။",
    cerebras: "အလကား မဟုတ်ဘူး — တစ်ခါသုံး $5 trial credit, ကတ်လိုတယ်, ၃၀ ရက်။ Key လိုတယ်။",
    sambanova: "အလကား (ကတ်မလို) — စာဖြေ။ Key လိုတယ်။",
    nvidia: "အလကား — စာဖြေ + ပုံကြည့်နိုင်တဲ့ model တွေ။ Key လိုတယ်။",
    cloudflare: "အလကား — တစ်ရက် 10,000 Neurons။ စာဖြေ (Chat model ၁၇ ခု, Muse Ember 1.1 အပါအဝင် — Dec 15 ထိပဲ Free)။ Key မထည့်လဲ ရတယ် — ထည့်ပြီးသား key သုံးမယ်။",
    other: "ကိုယ်ပိုင် endpoint — Model ID + Endpoint URL ကိုယ်တိုင် ရိုက်ရတယ်။ Key လိုတယ်။",
  };
  // What EACH model can do — shown in the picker itself (the ID
  // plus a short Burmese line) and again under the picker for the
  // selected model (2026-12-12, admin asked: picking a model showed
  // only its raw ID, never what it can do). One line per model ID
  // in PROVIDER_MODELS; "vision" is claimed only where the worker
  // actually uses it (modelSupportsVision) — e.g. CF Gemma 4 is a
  // multimodal model, but the worker treats it as text-only, so its
  // line says text only. Unsure models get a plain "စာဖြေ" line
  // rather than an invented capability.
  const MODEL_INFO = {
    "gpt-4o-mini": "စာဖြေ + ပုံကြည့်နိုင်တယ် — ဈေးအသက်သာဆုံး (ပိုက်ဆံပေးရတယ်)",
    "gpt-4o": "စာဖြေ + ပုံကြည့်နိုင်တယ် — အကောင်းဆုံး (ပိုက်ဆံပေးရတယ်)",
    "gemini-3.8-flash": "စာဖြေ + ပုံကြည့်နိုင်တယ် — မြန်တယ်",
    "gemini-3.5-flash-lite": "စာဖြေ — ပေါ့ပါး + မြန်တယ်",
    "gemini-3.1-flash-lite": "စာဖြေ — ပေါ့ပါး + မြန်တယ်",
    "gemini-flash-latest": "စာဖြေ + ပုံကြည့်နိုင်တယ် — နောက်ဆုံး Flash",
    "gemma-4-31b-it": "စာဖြေ + ပုံကြည့်နိုင်တယ် — မြန်မာစာ ကောင်း",
    "gemma-4-26b-a4b-it": "စာဖြေ + ပုံကြည့်နိုင်တယ် — မြန်မာစာ ကောင်း",
    "openai/gpt-oss-120b": "စာဖြေ + Code — အကြီးဆုံး, အကောင်းဆုံး",
    "openai/gpt-oss-20b": "စာဖြေ + Code — သေး + မြန်တယ်",
    "qwen/qwen3.8-27b": "စာဖြေ + ပုံကြည့်နိုင်တယ် + Code",
    "meta/muse-ember-1.1:free": "စာဖြေ + ကျိုးကြောင်းဆင်ခြင်နိုင်တယ် — အလကား",
    "~recursive/flint-latest:free": "စာဖြေ — အလကား",
    "recursive/flint-v1.1:free": "စာဖြေ — အလကား",
    "scaledown/toolcall:free": "စာဖြေ + Tool သုံးနိုင်တယ် — အလကား",
    "liquid/lfm-3-1.7b:free": "စာဖြေ — အသေးဆုံး + မြန်ဆုံး, အလကား",
    "nvidia/nemotron-3.5-super-vl:free": "စာဖြေ + ပုံကြည့်နိုင်တယ် — အလကား",
    "nvidia/nemotron-3.5-lightning:free": "စာဖြေ — မြန်တယ်, အလကား",
    "nvidia/nemotron-3-ultra-550b-a55b:free": "စာဖြေ — အကြီးဆုံး, အလကား",
    "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free": "စာဖြေ + ကျိုးကြောင်းဆင်ခြင်နိုင်တယ် — အလကား",
    "google/gemma-4-26b-a4b-it:free": "စာဖြေ + ပုံကြည့်နိုင်တယ် — မြန်မာစာ ကောင်း, အလကား",
    "google/gemma-4-31b-it:free": "စာဖြေ + ပုံကြည့်နိုင်တယ် — မြန်မာစာ ကောင်း, အလကား",
    "gpt-oss-120b": "စာဖြေ + Code — အကြီးဆုံး",
    "qwen-3.8-27b": "စာဖြေ + ပုံကြည့်နိုင်တယ် + Code",
    "GLM-5.3": "စာဖြေ + Code — အကောင်းဆုံး",
    "MiniMax-M3.1-Flash": "စာဖြေ — မြန်တယ်",
    "gemma-4-31B-it": "စာဖြေ + ပုံကြည့်နိုင်တယ် — မြန်မာစာ ကောင်း",
    "nvidia/nemotron-3.5-lightning-30b-a3b": "စာဖြေ — မြန်တယ်",
    "nvidia/nemotron-3.5-super-vl-120b-a12b": "စာဖြေ + ပုံကြည့်နိုင်တယ်",
    "z-ai/glm-5.3-flash": "စာဖြေ + Code — မြန်တယ်",
    "google/gemma-3-12b-it": "စာဖြေ + ပုံကြည့်နိုင်တယ် — မြန်မာစာ ကောင်း",
    "meta/muse-ember-1.1": "စာဖြေ + ကျိုးကြောင်းဆင်ခြင်နိုင်တယ် — Dec 15 ထိပဲ Free",
    "@cf/openai/gpt-oss-120b": "စာဖြေ + Code — အကြီးဆုံး",
    "@cf/openai/gpt-oss-20b": "စာဖြေ + Code — သေး + မြန်တယ်",
    "@cf/meta/llama-3.3-70b-instruct-fp8-fast": "စာဖြေ — အကောင်းဆုံး, မြန်တယ်",
    "@cf/meta/llama-3.1-70b-instruct-fp8-fast": "စာဖြေ — ကောင်း, မြန်တယ်",
    "@cf/meta/llama-3.1-8b-instruct-fp8-fast": "စာဖြေ — မြန်ဆုံး, ပေါ့ပါးတယ်",
    "@cf/meta/llama-3.2-11b-vision-instruct": "စာဖြေ + ပုံကြည့်နိုင်တယ်",
    "@cf/meta/llama-4-scout-17b-16e-instruct": "စာဖြေ + ပုံကြည့်နိုင်တယ် — စာရှည်ကြီး ဖတ်နိုင်တယ်",
    "@cf/google/gemma-4-26b-a4b-it": "စာဖြေ — မြန်မာစာ ကောင်း",
    "@cf/google/gemma-3-12b-it": "စာဖြေ — မြန်မာစာ ကောင်း, မြန်တယ်",
    "@cf/qwen/qwen3.8-27b": "စာဖြေ + ပုံကြည့်နိုင်တယ် + Code",
    "@cf/qwen/qwen2.5-coder-32b-instruct": "Code အကောင်းဆုံး",
    "@cf/zai-org/glm-4.7-flash": "စာဖြေ + Code — မြန်တယ်",
    "@cf/moonshotai/kimi-k2.5": "စာဖြေ + Code — စာရှည် ဖတ်နိုင်တယ်",
    "@cf/aisingapore/gemma-sea-lion-v4-27b-it": "စာဖြေ — မြန်မာ/အရှေ့တောင်အာရှ စာ ကောင်း",
    "@cf/ibm-granite/granite-4.0-h-micro": "စာဖြေ — သေး + မြန်တယ်",
    "@cf/mistralai/mistral-small-3.1-24b-instruct": "စာဖြေ + ပုံကြည့်နိုင်တယ်",
    "gemini-2.5-flash-image": "ပုံထုတ် + ပုံပြင် — စာဖြေ Model မဟုတ်ပါ",
    "@cf/black-forest-labs/flux-1-schnell": "ပုံထုတ် — စာဖြေ Model မဟုတ်ပါ",
    "@cf/black-forest-labs/flux-2-klein-4b": "ပုံထုတ် + ပုံပြင် — စာဖြေ Model မဟုတ်ပါ",
  };
  function updateModelInfo() {
    const sel = $("modelSelect");
    $("modelInfo").textContent = (sel && !sel.hidden)
      ? (MODEL_INFO[sel.value] || "") : "";
  }
  function refreshModelPicker() {
    const provider = $("modelProvider").value;
    const list = PROVIDER_MODELS[provider] || [];
    const isOther = provider === "other";
    $("modelSelect").hidden = isOther;
    $("modelId").hidden = !isOther;
    $("modelEndpointRow").hidden = !isOther;
    if (!isOther) {
      // Option text = ID + what it can do; value stays the raw ID.
      $("modelSelect").innerHTML = list.map((m) => {
        const info = MODEL_INFO[m];
        const label = info ? m + " — " + info : m;
        return "<option value='" + esc(m) + "'>" + esc(label) + "</option>";
      }).join("");
      updateModelInfo();
    } else {
      $("modelInfo").textContent = "";
    }
    $("modelKeyNote").hidden = provider !== "cloudflare";
    $("providerInfo").textContent = PROVIDER_INFO[provider] || "";
  }
  let cachedModels = [];
  async function loadModels() {
    const r = await api("/api/admin/models", { token }, true);
    if (!r.ok) { $("modelMsg").textContent = r.message || "Models ဖွင့်မရပါ။"; return; }
    cachedModels = r.models || [];
    const body = $("modelsBody");
    if (!r.models.length) {
      body.innerHTML = '<tr><td colspan="7" class="muted">Model မရှိသေးပါ — အထက်က form မှာ ထည့်ပါ။</td></tr>';
      return;
    }
    body.innerHTML = r.models.map((m) => {
      const expert = m.is_expert === 1;
      const on = m.enabled !== 0;
      return "<tr><td>" + esc(m.display_name) + "<br><span class='muted small'>" + esc(m.model_id || "") + "</span></td>"
        + "<td data-label='Provider'>" + esc(m.provider) + "</td>"
        + "<td>" + esc(m.version || "—") + "</td>"
        + "<td class='small' data-label='Key'>" + esc(m.key_masked || "") + "</td>"
        + "<td data-label='On/Off'><span class='badge " + (on ? "active" : "blocked") + "'>"
        + (on ? "On ✓" : "Off") + "</span></td>"
        + "<td data-label='Expert'><span class='badge " + (expert ? "active" : "blocked") + "'>"
        + (expert ? "Expert ✓" : "—") + "</span></td>"
        + "<td><button class='ghost' data-mact='toggle' data-id='" + m.id + "' data-enabled='" + (on ? "0" : "1") + "'>"
        + (on ? "ပိတ်မည်" : "ဖွင့်မည်") + "</button> "
        + "<button class='ghost' data-mact='expert' data-id='" + m.id + "' data-expert='" + (expert ? "0" : "1") + "'>"
        + (expert ? "Expert ဖြုတ်မည်" : "Expert လုပ်မည်") + "</button> "
        + "<button class='danger' data-mact='del' data-id='" + m.id + "' data-name='" + esc(m.display_name) + "'>ဖျက်မည်</button></td></tr>";
    }).join("");
  }
  // ---- Task Models (v1.0.8 Phase B) ----
  // One chat for all tasks; each task uses its assigned model.
  // Display names only, never keys or provider model ids.
  const TASKS = [
    ["code", "Code Writer"],
    ["qa", "Q&A အမေးအဖြေ"],
    ["website", "Website"],
    ["apk", "APK / Web App Builder"],
    ["workflow", "Workflow"],
    ["phone", "My Phone Control"],
  ];
  async function loadTaskModels() {
    const r = await api("/api/admin/task-assignments", { token }, true);
    if (!r.ok) { $("taskMsg").textContent = r.message || "Task Models ဖွင့်မရပါ။"; return; }
    const assignments = r.assignments || {};
    // Task dropdowns: enabled CHAT models only — an image model
    // assigned to a task can never answer it (v1.0.12 audit).
    const chatModels = cachedModels.filter((m) => m.enabled !== 0 && !m.is_image);
    const options = (selected) => "<option value=''>— none —</option>" + chatModels.map((m) =>
      "<option value='" + esc(m.display_name) + "'" + (m.display_name === selected ? " selected" : "") + ">"
      + esc(m.display_name) + "</option>").join("");
    $("taskModelsBody").innerHTML = TASKS.map(([id, label]) =>
      "<tr><td>" + esc(label) + "<br><span class='muted small'>" + esc(id) + "</span></td>"
      + "<td><select data-task='" + id + "' style='width:100%'>" + options(assignments[id] || "") + "</select></td>"
      + "<td><button class='ghost' data-tact='save' data-task='" + id + "'>သိမ်းမည်</button></td></tr>"
    ).join("");
  }
  // ---- Public files on R2 (v1.0.8 Phase C) ----
  // MediaFire-style: the app uploads a file, R2 serves the public
  // link, the QR encodes it. Deleting here frees the 10 GB.
  function formatBytes(n) {
    if (n == null || n < 0) return "—";
    if (n < 1024) return n + " B";
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
    if (n < 1024 * 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + " MB";
    return (n / (1024 * 1024 * 1024)).toFixed(1) + " GB";
  }
  async function loadFiles() {
    const r = await api("/api/admin/files", { token }, true);
    if (!r.ok) {
      $("filesMsg").textContent = r.message || "ဖိုင်များ ဖွင့်မရပါ။";
      $("filesBody").innerHTML = '<tr><td colspan="5" class="muted">—</td></tr>';
      $("filesUsage").textContent = "";
      return;
    }
    $("filesMsg").textContent = "";
    $("filesUsage").textContent = "သုံးထားသည်: " + formatBytes(r.used || 0)
      + " / " + formatBytes(r.limit || 0)
      + " (" + (r.count || 0) + " ဖိုင်)";
    const body = $("filesBody");
    if (!r.files.length) {
      body.innerHTML = '<tr><td colspan="5" class="muted">ဖိုင် မရှိသေးပါ — App ကနေ QR နဲ့ ဖိုင် Share လုပ်ရင် ဒီမှာ ပေါ်လာမယ်။</td></tr>';
      return;
    }
    body.innerHTML = r.files.map((f) =>
      "<tr><td>" + esc(f.name) + "<br><span class='muted small'>" + esc((f.created_at || "").slice(0, 10)) + "</span></td>"
      + "<td>" + esc(formatBytes(f.size)) + "</td>"
      + "<td class='small'>" + esc(f.gmail || "—") + "</td>"
      + "<td class='small'>" + (f.url ? "<a href='" + esc(f.url) + "' target='_blank' rel='noopener'>link</a>" : "—") + "</td>"
      + "<td><button class='danger' data-fact='del' data-key='" + esc(f.key) + "' data-name='" + esc(f.name) + "'>ဖျက်မည်</button></td></tr>"
    ).join("");
  }
  // ---- Pro (v1.0.13) ----
  // Admin sets the Pro prices + payment instructions shown in the
  // app, and approves/rejects Pro requests. Payment itself happens
  // outside the app (KBZPay/WavePay etc.) — approving here only
  // grants the entitlement on the server. All server/user text is
  // escaped before it touches innerHTML, same as everywhere else.
  function proPlanLabel(plan) {
    if (plan === "monthly") return "တစ်လစာ (Monthly)";
    if (plan === "lifetime") return "တစ်သက်စာ (Lifetime)";
    return String(plan == null ? "—" : plan);
  }
  function proStatusBadge(status) {
    if (status === "approved") return "<span class='badge active'>အတည်ပြုပြီး</span>";
    if (status === "rejected") return "<span class='badge blocked'>ငြင်းပယ်ပြီး</span>";
    if (status === "pending") return "<span class='badge pending'>စောင့်ဆိုင်းနေသည်</span>";
    return "<span class='badge pending'>" + esc(status || "—") + "</span>";
  }
  function setProConfig(config) {
    const c = config || {};
    $("proPriceMonthly").value = c.priceMonthly == null ? "" : String(c.priceMonthly);
    $("proPriceLifetime").value = c.priceLifetime == null ? "" : String(c.priceLifetime);
    $("proCurrency").value = c.currency == null ? "" : String(c.currency);
    $("proPaymentMethods").value = c.paymentMethods == null ? "" : String(c.paymentMethods);
  }
  function proConfigMsg(text, ok) {
    const el = $("proConfigMsg");
    el.textContent = text;
    el.classList.toggle("ok", !!ok);
  }
  function proMsg(text, ok) {
    const el = $("proMsg");
    el.textContent = text;
    el.classList.toggle("ok", !!ok);
  }
  async function loadProConfig() {
    proConfigMsg("ဖွင့်နေသည်…", false);
    try {
      const r = await api("/api/admin/pro/config", { token }, true);
      if (!r.ok) { proConfigMsg(r.message || "Pro စျေးနှုန်း ဖွင့်မရပါ။", false); return; }
      setProConfig(r.config);
      proConfigMsg("", false);
    } catch (e) {
      proConfigMsg("Worker နဲ့ ချိတ်မရပါ — WORKER_URL စစ်ပါ။", false);
    }
  }
  async function loadProRequests() {
    const status = $("proStatusFilter").value === "all" ? "all" : "pending";
    const body = $("proRequestsBody");
    body.innerHTML = '<tr><td colspan="5" class="muted">ဖွင့်နေသည်…</td></tr>';
    try {
      const r = await api("/api/admin/pro/requests", { token, status }, true);
      if (!r.ok) {
        proMsg(r.message || "Pro တောင်းဆိုမှုများ ဖွင့်မရပါ။", false);
        body.innerHTML = '<tr><td colspan="5" class="muted">—</td></tr>';
        return false;
      }
      proMsg("", false);
      const requests = r.requests || [];
      if (!requests.length) {
        body.innerHTML = '<tr><td colspan="5" class="muted">'
          + (status === "all"
            ? "Pro တောင်းဆိုမှု မရှိသေးပါ။"
            : "စောင့်ဆိုင်းနေတဲ့ Pro တောင်းဆိုမှု မရှိပါ။")
          + "</td></tr>";
        return true;
      }
      body.innerHTML = requests.map((q) => {
        const pending = q.status === "pending";
        return "<tr><td>" + esc(q.gmail) + "</td>"
          + "<td>" + esc(proPlanLabel(q.plan)) + "</td>"
          + "<td class='small'>" + esc((q.created_at || "").slice(0, 16).replace("T", " ") || "—")
          + (q.decided_at
            ? "<br><span class='muted'>ဆုံးဖြတ်: "
              + esc(String(q.decided_at).slice(0, 16).replace("T", " ")) + "</span>"
            : "")
          + "</td>"
          + "<td>" + proStatusBadge(q.status) + "</td>"
          + "<td>" + (pending
            ? "<button data-pact='approve' data-id='" + esc(q.id) + "' data-gmail='" + esc(q.gmail)
              + "' data-plan='" + esc(proPlanLabel(q.plan)) + "'>အတည်ပြုမည်</button> "
              + "<button class='danger' data-pact='reject' data-id='" + esc(q.id)
              + "' data-gmail='" + esc(q.gmail)
              + "' data-plan='" + esc(proPlanLabel(q.plan)) + "'>ငြင်းမည်</button>"
            : "")
          + "</td></tr>";
      }).join("");
      return true;
    } catch (e) {
      proMsg("Worker နဲ့ ချိတ်မရပါ — WORKER_URL စစ်ပါ။", false);
      body.innerHTML = '<tr><td colspan="5" class="muted">—</td></tr>';
      return false;
    }
  }
  async function loadPro() {
    await loadProConfig();
    await loadProRequests();
  }
  async function refresh() {
    await loadStats();
    await loadUsers($("search").value.trim());
    await loadModels();
    await loadTaskModels();
    await loadFiles();
    await loadPro();
    await loadUsage();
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
    const gmail = btn.getAttribute("data-gmail");
    const act = btn.getAttribute("data-act");
    if (act === "del" && !confirm("အကောင့် " + gmail + " ကို အပြီးဖျက်မှာလား?")) return;
    const path = act === "del" ? "/api/admin/delete" : "/api/admin/block";
    const form = { token, gmail };
    if (act === "toggle") {
      const nowBlocked = btn.textContent.includes("ဖွင့်မည်");
      form.blocked = nowBlocked ? "0" : "1";
    }
    const r = await api(path, form);
    if (!r.ok) { $("msg").textContent = r.message || "မရပါ။"; return; }
    $("msg").textContent = "";
    await refresh();
  });

  // ---- Models form + list (v1.0.8 Phase A) ----
  $("modelProvider").addEventListener("change", refreshModelPicker);
  $("modelSelect").addEventListener("change", updateModelInfo);
  $("modelSaveBtn").addEventListener("click", async () => {
    const provider = $("modelProvider").value;
    const model_id = provider === "other"
      ? $("modelId").value.trim()
      : $("modelSelect").value;
    const form = {
      token,
      display_name: $("modelName").value.trim(),
      api_key: $("modelKey").value.trim(),
      provider,
      model_id,
      version: $("modelVersion").value.trim() || "v1",
      endpoint_url: $("modelEndpoint").value.trim(),
      is_expert: $("modelExpert").checked ? "1" : "0",
    };
    // Cloudflare: the key is OPTIONAL — blank means "use the stored
    // key". Every other provider needs a key.
    if (!form.display_name || (!form.api_key && provider !== "cloudflare")) {
      $("modelMsg").textContent = provider === "cloudflare"
        ? "Model Name ပေးပါ။" : "Model Name + API Key ပေးပါ။";
      return;
    }
    if (provider === "other" && !form.model_id) {
      $("modelMsg").textContent = "Other provider အတွက် Model ID ပေးပါ။";
      return;
    }
    $("modelMsg").textContent = "ထည့်နေသည်…";
    try {
      const r = await api("/api/admin/models", form);
      if (!r.ok) { $("modelMsg").textContent = r.message || "မရပါ။"; return; }
      // Key is never shown again in full — clear the field at once.
      $("modelName").value = "";
      $("modelKey").value = "";
      $("modelId").value = "";
      $("modelVersion").value = "v1";
      $("modelEndpoint").value = "";
      $("modelExpert").checked = false;
      refreshModelPicker();
      $("modelMsg").textContent = "";
      await loadModels();
      await loadTaskModels();
    } catch (e) {
      $("modelMsg").textContent = "Worker နဲ့ ချိတ်မရပါ — WORKER_URL စစ်ပါ။";
    }
  });
  $("modelsBody").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-mact]");
    if (!btn) return;
    const id = btn.getAttribute("data-id");
    const act = btn.getAttribute("data-mact");
    if (act === "del" && !confirm("Model " + btn.getAttribute("data-name") + " ကို အပြီးဖျက်မှာလား?")) return;
    const path = act === "del" ? "/api/admin/models/delete"
      : act === "toggle" ? "/api/admin/models/enabled" : "/api/admin/models/expert";
    const form = { token, id };
    if (act === "expert") form.is_expert = btn.getAttribute("data-expert");
    if (act === "toggle") form.enabled = btn.getAttribute("data-enabled");
    const r = await api(path, form);
    if (!r.ok) { $("modelMsg").textContent = r.message || "မရပါ။"; return; }
    $("modelMsg").textContent = "";
    await loadModels();
    await loadTaskModels();
  });

  // ---- Files delete (frees the 10 GB) ----
  $("filesBody").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-fact]");
    if (!btn) return;
    if (!confirm("ဖိုင် " + btn.getAttribute("data-name") + " ကို အပြီးဖျက်မှာလား? Public link က သုံးမရတော့ပါ။")) return;
    const r = await api("/api/admin/files/delete", { token, key: btn.getAttribute("data-key") });
    if (!r.ok) { $("filesMsg").textContent = r.message || "မရပါ။"; return; }
    $("filesMsg").textContent = "";
    await loadFiles();
  });

  // ---- Task Models save (per task) ----
  $("taskModelsBody").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-tact]");
    if (!btn) return;
    const task = btn.getAttribute("data-task");
    const sel = document.querySelector("select[data-task='" + task + "']");
    const name = sel ? sel.value : "";
    $("taskMsg").textContent = "သိမ်းနေသည်…";
    try {
      const r = await api("/api/admin/task-assignments", { token, task, model_display_name: name });
      if (!r.ok) { $("taskMsg").textContent = r.message || "မရပါ။"; return; }
      $("taskMsg").textContent = "";
      await loadTaskModels();
    } catch (err) {
      $("taskMsg").textContent = "Worker နဲ့ ချိတ်မရပါ — WORKER_URL စစ်ပါ။";
    }
  });

  // ---- Pro config save + request approve/reject (v1.0.13) ----
  $("proConfigSaveBtn").addEventListener("click", async () => {
    const priceMonthly = $("proPriceMonthly").value.trim();
    const priceLifetime = $("proPriceLifetime").value.trim();
    const monthly = Number(priceMonthly);
    const lifetime = Number(priceLifetime);
    if (!priceMonthly || !priceLifetime
        || !Number.isFinite(monthly) || !Number.isFinite(lifetime)
        || monthly < 0 || lifetime < 0) {
      proConfigMsg("စျေးနှုန်းနှစ်ခုလုံး 0 သို့မဟုတ် 0 ထက် ကြီးတဲ့ ကိန်းဂဏန်း ထည့်ပါ။", false);
      return;
    }
    const btn = $("proConfigSaveBtn");
    btn.disabled = true;
    proConfigMsg("သိမ်းနေသည်…", false);
    try {
      const r = await api("/api/admin/pro/config", {
        token,
        priceMonthly,
        priceLifetime,
        currency: $("proCurrency").value.trim(),
        paymentMethods: $("proPaymentMethods").value.trim(),
      });
      if (!r.ok) { proConfigMsg(r.message || "မရပါ။", false); return; }
      if (r.config) setProConfig(r.config);
      proConfigMsg("သိမ်းပြီးပါပြီ ✓", true);
    } catch (e) {
      proConfigMsg("Worker နဲ့ ချိတ်မရပါ — WORKER_URL စစ်ပါ။", false);
    } finally {
      btn.disabled = false;
    }
  });
  $("proStatusFilter").addEventListener("change", () => loadProRequests());
  $("proRefreshBtn").addEventListener("click", () => loadProRequests());
  $("proRequestsBody").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-pact]");
    if (!btn || btn.disabled) return;
    const act = btn.getAttribute("data-pact");
    const gmail = btn.getAttribute("data-gmail");
    const plan = btn.getAttribute("data-plan");
    const question = act === "approve"
      ? gmail + " ကို Pro (" + plan + ") အတည်ပြုမှာလား?"
      : gmail + " ရဲ့ Pro (" + plan + ") တောင်းဆိုမှုကို ငြင်းပယ်မှာလား?";
    if (!confirm(question)) return;
    btn.disabled = true;
    proMsg(act === "approve" ? "အတည်ပြုနေသည်…" : "ငြင်းပယ်နေသည်…", false);
    try {
      const r = await api("/api/admin/pro/" + act, { token, id: btn.getAttribute("data-id") });
      if (!r.ok) {
        // Conflict (already decided elsewhere) or auth failure —
        // show the server's message and re-list so the row's real
        // state is what the admin sees.
        const message = r.message || "မရပါ။";
        await loadProRequests();
        proMsg(message, false);
        return;
      }
      const message = r.already
        ? "ဒီတောင်းဆိုမှုကို ဆုံးဖြတ်ပြီးသားပါ။"
        : act === "approve" ? "အတည်ပြုပြီးပါပြီ ✓" : "ငြင်းပယ်ပြီးပါပြီ။";
      if (await loadProRequests()) proMsg(message, true);
    } catch (err) {
      btn.disabled = false;
      proMsg("Worker နဲ့ ချိတ်မရပါ — WORKER_URL စစ်ပါ။", false);
    }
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

  // ---- Sidebar navigation: one section at a time ----
  // Each section has its own place; clicking a sidebar item shows
  // that section and hides the rest. On small screens the sidebar
  // slides in over the page (☰ Menu toggles it).
  function showSection(name) {
    document.querySelectorAll("section[data-section]").forEach((s) => {
      s.classList.toggle("active", s.getAttribute("data-section") === name);
    });
    document.querySelectorAll("#sidebar button[data-section]").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-section") === name);
    });
    $("sidebar").classList.remove("open");
    window.scrollTo(0, 0);
    // Pro requests are time-sensitive — re-list on entering the
    // section (config is left alone so unsaved edits survive).
    if (name === "pro" && token) loadProRequests();
  }
  document.querySelectorAll("#sidebar button[data-section]").forEach((b) => {
    b.addEventListener("click", () => showSection(b.getAttribute("data-section")));
  });
  $("menuBtn").addEventListener("click", () => $("sidebar").classList.toggle("open"));

  refreshModelPicker();
  if (token) { showPanel(true); refresh(); }
})();
