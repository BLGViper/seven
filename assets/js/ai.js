/* ============================================================
   多模型客户端
   ------------------------------------------------------------
   · 支持 15 家服务商，三种协议：OpenAI 兼容 / Anthropic / Gemini
   · 密钥只存本机 localStorage
   · 可选本地代理（serve.js），用于浏览器跨域受限的服务商
   ============================================================ */
const LLM = (function () {
  "use strict";

  const STORE_KEY = "foodlab.llm.v1";

  /* ---------- 存储：localStorage 不可用时退回内存 ---------- */
  const memoryStore = {};

  const storageOk = (function () {
    try {
      const probe = "__foodlab_probe__";
      localStorage.setItem(probe, "1");
      const ok = localStorage.getItem(probe) === "1";
      localStorage.removeItem(probe);
      return ok;
    } catch (e) {
      return false;
    }
  })();

  function readStore() {
    if (memoryStore[STORE_KEY] !== undefined) return memoryStore[STORE_KEY];
    try { return localStorage.getItem(STORE_KEY); } catch (e) { return null; }
  }

  function writeStore(value) {
    // 内存副本始终写，确保即使存储被禁用，本次会话也能正常用
    memoryStore[STORE_KEY] = value;
    try { localStorage.setItem(STORE_KEY, value); } catch (e) { /* 被沙箱或隐私模式拦截 */ }
  }

  function dropStore() {
    delete memoryStore[STORE_KEY];
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
  }

  /* 本地代理地址：只在本地打开时指向 5173；线上静态托管保持同源（无代理） */
  const PROXY_PORT = 5173;
  const PROXY_BASE = (function () {
    if (typeof location === "undefined") return "http://127.0.0.1:" + PROXY_PORT;
    const host = location.hostname;
    const isLocal = host === "127.0.0.1" || host === "localhost" || location.protocol === "file:";
    if (!isLocal) return ""; // github.io 等线上环境：同源，没有本地代理
    return location.port === String(PROXY_PORT) ? "" : "http://127.0.0.1:" + PROXY_PORT;
  })();

  /* cors: ok=浏览器可直连 / proxy=通常需要代理 / unknown=视环境而定 */
  const PROVIDERS = [
    {
      id: "deepseek", name: "DeepSeek", region: "国内", protocol: "openai",
      base: "https://api.deepseek.com",
      models: ["deepseek-flash", "deepseek-v4-pro"],
      keyUrl: "https://platform.deepseek.com/api_keys",
      cors: "ok", thinking: true
    },
    {
      id: "qwen", name: "通义千问", region: "国内", protocol: "openai",
      base: "https://dashscope.aliyuncs.com/compatible-mode/v1",
      models: ["qwen-max", "qwen-plus", "qwen-turbo", "qwen-long"],
      keyUrl: "https://bailian.console.aliyun.com/", cors: "ok"
    },
    {
      id: "kimi", name: "Kimi", region: "国内", protocol: "openai",
      base: "https://api.moonshot.cn/v1",
      models: ["kimi-k2-turbo-preview", "kimi-latest", "moonshot-v1-32k"],
      keyUrl: "https://platform.moonshot.cn/console/api-keys", cors: "ok"
    },
    {
      id: "glm", name: "智谱 GLM", region: "国内", protocol: "openai",
      base: "https://open.bigmodel.cn/api/paas/v4",
      models: ["glm-4.6", "glm-4.5", "glm-4-flash"],
      keyUrl: "https://open.bigmodel.cn/usercenter/apikeys", cors: "ok"
    },
    {
      id: "doubao", name: "豆包 · 火山方舟", region: "国内", protocol: "openai",
      base: "https://ark.cn-beijing.volces.com/api/v3",
      models: ["doubao-seed-1-6-250615", "doubao-1-5-pro-32k-250115"],
      keyUrl: "https://console.volcengine.com/ark", cors: "unknown"
    },
    {
      id: "ernie", name: "文心一言", region: "国内", protocol: "openai",
      base: "https://qianfan.baidubce.com/v2",
      models: ["ernie-4.5-turbo-128k", "ernie-4.5-8k-preview"],
      keyUrl: "https://console.bce.baidu.com/qianfan/", cors: "unknown"
    },
    {
      id: "hunyuan", name: "腾讯混元", region: "国内", protocol: "openai",
      base: "https://api.hunyuan.cloud.tencent.com/v1",
      models: ["hunyuan-turbos-latest", "hunyuan-pro"],
      keyUrl: "https://console.cloud.tencent.com/hunyuan", cors: "unknown"
    },
    {
      id: "siliconflow", name: "硅基流动", region: "聚合", protocol: "openai",
      base: "https://api.siliconflow.cn/v1",
      models: ["deepseek-ai/DeepSeek-V3", "Qwen/Qwen2.5-72B-Instruct"],
      keyUrl: "https://cloud.siliconflow.cn/account/ak", cors: "ok"
    },
    {
      id: "openrouter", name: "OpenRouter", region: "聚合", protocol: "openai",
      base: "https://openrouter.ai/api/v1",
      models: ["openai/gpt-4o-mini", "anthropic/claude-sonnet-4", "google/gemini-2.5-pro"],
      keyUrl: "https://openrouter.ai/keys", cors: "ok"
    },
    {
      id: "openai", name: "OpenAI", region: "海外", protocol: "openai",
      base: "https://api.openai.com/v1",
      models: ["gpt-4.1", "gpt-4o-mini", "o4-mini"],
      keyUrl: "https://platform.openai.com/api-keys", cors: "proxy"
    },
    {
      id: "claude", name: "Claude", region: "海外", protocol: "anthropic",
      base: "https://api.anthropic.com/v1",
      models: ["claude-sonnet-4-5", "claude-opus-4-1", "claude-haiku-4-5"],
      keyUrl: "https://console.anthropic.com/settings/keys", cors: "ok"
    },
    {
      id: "gemini", name: "Gemini", region: "海外", protocol: "gemini",
      base: "https://generativelanguage.googleapis.com/v1beta",
      models: ["gemini-2.5-pro", "gemini-2.5-flash"],
      keyUrl: "https://aistudio.google.com/app/apikey", cors: "ok"
    },
    {
      id: "grok", name: "Grok", region: "海外", protocol: "openai",
      base: "https://api.x.ai/v1",
      models: ["grok-4", "grok-3-mini"],
      keyUrl: "https://console.x.ai/", cors: "unknown"
    },
    {
      id: "mistral", name: "Mistral", region: "海外", protocol: "openai",
      base: "https://api.mistral.ai/v1",
      models: ["mistral-large-latest", "mistral-small-latest"],
      keyUrl: "https://console.mistral.ai/api-keys", cors: "unknown"
    },
    {
      id: "ollama", name: "Ollama（本地）", region: "本地", protocol: "openai",
      base: "http://localhost:11434/v1",
      models: ["qwen3", "llama3.2", "deepseek-r1"],
      keyUrl: "https://ollama.com/download", cors: "ok", noKey: true
    }
  ];

  const DEFAULTS = { provider: "deepseek", keys: {}, models: {}, bases: {}, thinking: false, useProxy: false };

  /* 兼容旧版（只支持 DeepSeek 时）保存的密钥 */
  (function migrate() {
    try {
      if (readStore()) return;
      let legacy = null;
      try { legacy = localStorage.getItem("foodlab.deepseek.v1"); } catch (e) { return; }
      const old = JSON.parse(legacy || "null");
      if (old && old.apiKey) {
        writeStore(JSON.stringify({
          provider: "deepseek",
          keys: { deepseek: old.apiKey },
          models: { deepseek: old.model || "deepseek-flash" },
          bases: {},
          thinking: Boolean(old.thinking),
          useProxy: false
        }));
      }
    } catch (e) { /* ignore */ }
  })();

  /* ---------- 配置读写 ---------- */
  function raw() {
    try {
      const saved = JSON.parse(readStore() || "{}");
      return Object.assign({}, DEFAULTS, saved, {
        keys: Object.assign({}, saved.keys),
        models: Object.assign({}, saved.models),
        bases: Object.assign({}, saved.bases)
      });
    } catch (e) {
      return JSON.parse(JSON.stringify(DEFAULTS));
    }
  }

  function patch(delta) {
    const next = Object.assign(raw(), delta);
    writeStore(JSON.stringify(next));
    return next;
  }

  function provider(id) {
    return PROVIDERS.filter((p) => p.id === id)[0] || PROVIDERS[0];
  }

  /* 解析成「当前生效」的配置 */
  function get() {
    const r = raw();
    const p = provider(r.provider);
    return {
      provider: p,
      providerId: p.id,
      apiKey: (r.keys[p.id] || "").trim(),
      model: r.models[p.id] || p.models[0],
      base: (r.bases[p.id] || p.base).replace(/\/+$/, ""),
      thinking: p.thinking ? Boolean(r.thinking) : false,
      useProxy: Boolean(r.useProxy)
    };
  }

  function ready() {
    const c = get();
    return c.provider.noKey ? true : Boolean(c.apiKey);
  }

  function setProvider(id) { patch({ provider: provider(id).id }); }
  function setKey(v) { const r = raw(); r.keys[r.provider] = v; patch({ keys: r.keys }); }
  function setModel(v) { const r = raw(); r.models[r.provider] = v; patch({ models: r.models }); }
  function setBase(v) { const r = raw(); r.bases[r.provider] = v; patch({ bases: r.bases }); }
  function setThinking(v) { patch({ thinking: Boolean(v) }); }
  function setProxy(v) { patch({ useProxy: Boolean(v) }); }

  function clear() {
    dropStore();
  }

  /* 是否由 serve.js 提供（才具备 /api/proxy） */
  async function proxyAvailable() {
    try {
      const res = await fetch(PROXY_BASE + "/api/health", { cache: "no-store" });
      if (!res.ok) return false;
      const json = await res.json();
      return Boolean(json && json.proxy);
    } catch (e) {
      return false;
    }
  }

  /* ---------- 请求构造（三种协议） ---------- */
  function buildRequest(cfg, messages, stream) {
    const p = cfg.provider;
    const maxOut = stream ? (cfg.thinking ? 2400 : 1200) : 8;

    if (p.protocol === "anthropic") {
      const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
      const dialog = messages.filter((m) => m.role !== "system");
      return {
        url: cfg.base + "/messages",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": cfg.apiKey,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true"
        },
        body: {
          model: cfg.model,
          max_tokens: maxOut,
          stream: stream,
          messages: dialog,
          system: system || undefined
        }
      };
    }

    if (p.protocol === "gemini") {
      const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
      const contents = messages
        .filter((m) => m.role !== "system")
        .map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));

      const method = stream ? "streamGenerateContent" : "generateContent";
      const query = stream ? "?alt=sse&key=" : "?key=";
      return {
        url: cfg.base + "/models/" + encodeURIComponent(cfg.model) + ":" + method + query + encodeURIComponent(cfg.apiKey),
        headers: { "Content-Type": "application/json" },
        body: Object.assign(
          { contents: contents },
          system ? { systemInstruction: { parts: [{ text: system }] } } : {},
          { generationConfig: { maxOutputTokens: stream ? 2400 : 8 } }
        )
      };
    }

    // OpenAI 兼容
    const body = {
      model: cfg.model,
      messages: messages,
      stream: Boolean(stream),
      max_tokens: maxOut
    };
    if (p.id === "deepseek") {
      body.thinking = { type: cfg.thinking ? "enabled" : "disabled" };
    }
    return {
      url: cfg.base + "/chat/completions",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + cfg.apiKey
      },
      body: body
    };
  }

  /* ---------- 发请求（可走本地代理） ---------- */
  function send(req, signal, viaProxy) {
    if (viaProxy) {
      return fetch(PROXY_BASE + "/api/proxy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: req.url, headers: req.headers, body: req.body }),
        signal: signal
      });
    }
    return fetch(req.url, {
      method: "POST",
      headers: req.headers,
      body: JSON.stringify(req.body),
      signal: signal
    });
  }

  /**
   * 直连被 CORS / CSP 拦截时，自动改走本地代理重试一次。
   * 预览面板有 connect-src 限制，这条路能让它在面板里也能用。
   * 一旦回退成功，本次会话后续请求直接走代理，不再重复试探。
   */
  let autoProxy = false;

  async function request(cfg, req, signal) {
    if (cfg.useProxy || autoProxy) {
      return { res: await send(req, signal, true), viaProxy: true };
    }
    try {
      return { res: await send(req, signal, false), viaProxy: false };
    } catch (err) {
      if (err && err.name === "AbortError") throw err;
      if (await proxyAvailable()) {
        try {
          const res = await send(req, signal, true);
          autoProxy = true;
          return { res: res, viaProxy: true };
        } catch (e2) {
          autoProxy = false;
          throw e2;
        }
      }
      throw err;
    }
  }

  /* ---------- 错误翻译 ---------- */
  async function toError(res) {
    let detail = "";
    try {
      const data = await res.json();
      detail = (data && data.error && (data.error.message || data.error.type)) || (data && data.message) || "";
    } catch (e) {
      try { detail = await res.text(); } catch (e2) { detail = ""; }
    }
    if (typeof detail === "object") detail = JSON.stringify(detail);
    detail = String(detail || "").slice(0, 180);

    const map = {
      400: "请求参数有误",
      401: "密钥无效或已失效",
      402: "账户余额不足",
      403: "该密钥没有访问权限",
      404: "接口地址或模型名不存在",
      413: "请求内容过长",
      429: "请求太频繁或额度已用尽",
      500: "服务端异常",
      502: "网关错误",
      503: "服务繁忙"
    };
    const head = map[res.status] || ("请求失败（HTTP " + res.status + "）");
    if (res.status === 400 && /model/i.test(detail)) return new Error("模型名不可用：" + detail);
    if (res.status === 404 && /model/i.test(detail)) return new Error("模型不存在：" + detail);
    return new Error(detail ? head + "：" + detail : head);
  }

  /* ---------- 从不同协议里取增量 ---------- */
  function pickDelta(json) {
    if (json.choices && json.choices[0] && json.choices[0].delta) {
      return json.choices[0].delta.content || "";
    }
    if (json.type === "content_block_delta" && json.delta) {
      return json.delta.text || "";
    }
    if (json.candidates && json.candidates[0] && json.candidates[0].content) {
      return (json.candidates[0].content.parts || []).map((p) => p.text || "").join("");
    }
    return "";
  }

  function pickUsage(json, acc) {
    if (json.usage && json.usage.total_tokens) return json.usage.total_tokens;
    if (json.type === "message_start" && json.message && json.message.usage) {
      return (json.message.usage.input_tokens || 0) + (acc || 0);
    }
    if (json.type === "message_delta" && json.usage) {
      return (acc || 0) + (json.usage.output_tokens || 0);
    }
    if (json.usageMetadata && json.usageMetadata.totalTokenCount) {
      return json.usageMetadata.totalTokenCount;
    }
    return acc;
  }

  /**
   * 流式对话
   * @param {{messages:Array, signal?:AbortSignal, onDelta?:Function}} opt
   * @returns {Promise<{text:string, usage:number|null, provider:string, model:string}>}
   */
  async function stream(opt) {
    const cfg = get();
    if (!cfg.provider.noKey && !cfg.apiKey) throw new Error("尚未配置 API Key");

    const req = buildRequest(cfg, opt.messages, true);
    const { res, viaProxy } = await request(cfg, req, opt.signal);

    if (!res.ok) throw await toError(res);
    if (!res.body) throw new Error("当前浏览器不支持流式读取，请换用较新的 Chrome / Edge");

    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    let full = "";
    let usage = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop();

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith(":") || line.startsWith("event:")) continue;
        if (!line.startsWith("data:")) continue;

        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") continue;

        let json;
        try { json = JSON.parse(data); } catch (e) { continue; }

        usage = pickUsage(json, usage);
        const delta = pickDelta(json);
        if (delta) {
          full += delta;
          if (opt.onDelta) opt.onDelta(delta, full);
        }
      }
    }

    return { text: full, usage: usage, provider: cfg.provider.name, model: cfg.model, viaProxy: viaProxy };
  }

  /* 连通性测试：发一个最小请求 */
  async function test() {
    const cfg = get();
    if (!cfg.provider.noKey && !cfg.apiKey) throw new Error("请先填入 API Key");

    const req = buildRequest(cfg, [{ role: "user", content: "hi" }], false);
    const { res, viaProxy } = await request(cfg, req);
    if (!res.ok) throw await toError(res);
    return { viaProxy: viaProxy };
  }

  return {
    PROVIDERS, provider, get, ready, test, stream,
    setProvider, setKey, setModel, setBase, setThinking, setProxy,
    clear, proxyAvailable, raw,
    apiBase: function () { return PROXY_BASE; },
    storageAvailable: function () { return storageOk; }
  };
})();
