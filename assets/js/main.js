/* ============================================================
   食研所 FoodLab — 首页交互
   全部本地逻辑，无后端、无第三方库
   ============================================================ */
(function () {
  "use strict";

  const $  = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ==========================================================
     1. 导航
     ========================================================== */
  const nav = $("#nav");
  const burger = $("#burger");
  const navLinks = $("#navLinks");

  const onScroll = () => nav.classList.toggle("is-stuck", window.scrollY > 12);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  burger.addEventListener("click", () => {
    const open = navLinks.classList.toggle("is-open");
    burger.setAttribute("aria-expanded", String(open));
  });

  navLinks.addEventListener("click", (e) => {
    if (e.target.tagName === "A") {
      navLinks.classList.remove("is-open");
      burger.setAttribute("aria-expanded", "false");
    }
  });

  document.addEventListener("click", (e) => {
    if (!nav.contains(e.target)) {
      navLinks.classList.remove("is-open");
      burger.setAttribute("aria-expanded", "false");
    }
  });

  /* ==========================================================
     2. 餐盘环形图
     ========================================================== */
  const R = 104;
  const C = 2 * Math.PI * R;
  const arcLayer = $("#plateArcs");
  const legendEl = $("#plateLegend");
  const dotsEl = $("#plateDots");
  const pctEl = $("#platePct");
  const labelEl = $("#plateLabel");
  let activeSeg = 0;

  function polar(r, deg) {
    const rad = (deg * Math.PI) / 180;
    return { x: 130 + r * Math.cos(rad), y: 130 + r * Math.sin(rad) };
  }

  function buildPlate() {
    let acc = 0;
    // 弧段
    PLATE_DATA.forEach((seg, i) => {
      const len = (seg.pct / 100) * C - 3; // 留出细缝
      const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      circle.setAttribute("cx", "130");
      circle.setAttribute("cy", "130");
      circle.setAttribute("r", String(R));
      circle.setAttribute("class", "plate__arc");
      circle.setAttribute("stroke", seg.color);
      circle.style.strokeDasharray = `0 ${C}`;
      circle.setAttribute("stroke-dashoffset", String(-(acc / 100) * C));
      circle.dataset.index = String(i);
      circle.style.transition = "stroke-dasharray 1.1s cubic-bezier(.22,.61,.36,1), stroke-width .3s cubic-bezier(.22,.61,.36,1), opacity .3s";
      arcLayer.appendChild(circle);

      // 延迟绘制
      const target = `${len} ${C - len}`;
      setTimeout(() => { circle.style.strokeDasharray = target; }, 260 + i * 150);

      // 图例
      const li = document.createElement("li");
      li.dataset.index = String(i);
      li.innerHTML = `<i style="background:${seg.color}"></i>${seg.name}<span>${seg.pct}%</span>`;
      legendEl.appendChild(li);

      // 内圈装饰点
      const mid = polar(56, acc * 3.6 + seg.pct * 1.8);
      const dot = document.createElement("li");
      dot.style.left = (mid.x / 260) * 100 + "%";
      dot.style.top = (mid.y / 260) * 100 + "%";
      dot.style.transform = "translate(-50%,-50%)";
      dot.dataset.index = String(i);
      dotsEl.appendChild(dot);

      acc += seg.pct;
    });

    const hoverIn = (i) => setActive(Number(i));
    $$(".plate__arc", arcLayer).forEach((el) =>
      el.addEventListener("mouseenter", () => hoverIn(el.dataset.index))
    );
    $$("li", legendEl).forEach((el) =>
      el.addEventListener("mouseenter", () => hoverIn(el.dataset.index))
    );
  }

  function setActive(i) {
    if (Number.isNaN(i)) return;
    activeSeg = i;
    const seg = PLATE_DATA[i];

    pctEl.style.opacity = "0";
    setTimeout(() => {
      pctEl.innerHTML = `${seg.pct}<small>%</small>`;
      labelEl.textContent = seg.name;
      pctEl.style.opacity = "1";
    }, reduceMotion ? 0 : 110);

    $$(".plate__arc", arcLayer).forEach((el) =>
      el.classList.toggle("is-on", Number(el.dataset.index) === i)
    );
    $$("li", legendEl).forEach((el) =>
      el.classList.toggle("is-on", Number(el.dataset.index) === i)
    );
    $$("li", dotsEl).forEach((el) =>
      el.classList.toggle("is-on", Number(el.dataset.index) === i)
    );
  }

  buildPlate();
  setActive(0);
  pctEl.style.transition = "opacity .18s ease";

  /* ==========================================================
     3. 数字滚动
     ========================================================== */
  function countUp(el) {
    const target = Number(el.dataset.count);
    const unit = el.dataset.unit || "";
    if (reduceMotion) { el.textContent = target + unit; return; }

    const dur = 1400;
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min((now - t0) / dur, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased) + (p === 1 ? unit : "");
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* ==========================================================
     4. 滚动进场
     ========================================================== */
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        el.classList.add("in");

        if (el.matches(".strip__item b")) countUp(el);

        if (el.id === "bars") {
          $$(".bar-row", el).forEach((row, i) => {
            setTimeout(() => {
              $("i", row).style.width = row.dataset.pct + "%";
            }, i * 120);
          });
        }
        io.unobserve(el);
      });
    },
    { threshold: 0.18, rootMargin: "0px 0px -40px 0px" }
  );

  function watch(el) { if (el) io.observe(el); }

  $$(".section__head, .data__copy, .footer__inner").forEach((el) => {
    el.classList.add("reveal");
    watch(el);
  });
  $$(".strip__item b").forEach(watch);
  watch($("#bars"));
  watch($(".chat"));

  /* ==========================================================
     5. 食物图鉴
     ========================================================== */
  const ACCENT = {
    grain: "#d9a441",
    veg: "#2f7a58",
    protein: "#b9641f",
    dairy: "#6b8fa3",
    fat: "#8a7a3f",
    process: "#9b6b6b"
  };

  const cardsEl = $("#cards");
  const emptyEl = $("#emptyState");
  const countEl = $("#filterCount");
  let currentCat = "all";
  let currentQuery = "";

  const CAT_ORDER = { grain: 1, veg: 2, protein: 3, dairy: 4, fat: 5, process: 6 };

  function renderCards() {
    const q = currentQuery.trim().toLowerCase();
    const list = FOODS
      .filter((f) => {
        const okCat = currentCat === "all" || f.cat === currentCat;
        const okQ =
          !q ||
          (f.title + f.summary + f.catName + f.body).toLowerCase().includes(q);
        return okCat && okQ;
      })
      .sort((a, b) => (CAT_ORDER[a.cat] || 9) - (CAT_ORDER[b.cat] || 9));

    cardsEl.innerHTML = "";
    emptyEl.hidden = list.length > 0;
    if (countEl) countEl.textContent = `共 ${list.length} 条`;

    list.forEach((f, i) => {
      const card = document.createElement("article");
      card.className = "card";
      card.style.setProperty("--accent", ACCENT[f.cat] || "#2f7a58");
      card.style.animationDelay = reduceMotion ? "0ms" : Math.min(i * 32, 420) + "ms";
      card.dataset.id = f.id;
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.setAttribute("aria-label", `查看 ${f.title} 详情`);
      const stats = (f.stats || []).slice(0, 2);
      card.innerHTML = `
        <div class="card__top">
          <div class="card__icon">${f.icon}</div>
          <span class="card__cat">${f.catName}</span>
        </div>
        <h3>${f.title}</h3>
        <p>${f.summary}</p>
        ${stats.length ? `<div class="card__stats">${stats.map(([k, v]) => `<span>${k}<b>${v}</b></span>`).join("")}</div>` : ""}
        <div class="card__foot">
          <span class="num">${String(i + 1).padStart(2, "0")} / 图鉴</span>
          <span class="card__arrow">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M13 6l6 6-6 6"/></svg>
          </span>
        </div>`;
      card.addEventListener("click", () => openModal(f));
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openModal(f); }
      });
      cardsEl.appendChild(card);
    });
  }

  /* --- 分类筛选 --- */
  $("#filters").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    $$(".chip", $("#filters")).forEach((c) => c.classList.remove("is-active"));
    btn.classList.add("is-active");
    currentCat = btn.dataset.cat;
    renderCards();
  });

  /* --- 顶部搜索 --- */
  const navSearch = $("#navSearch");
  let searchTimer;

  navSearch.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      currentQuery = navSearch.value;
      if (currentQuery.trim()) {
        currentCat = "all";
        $$(".chip", $("#filters")).forEach((c) =>
          c.classList.toggle("is-active", c.dataset.cat === "all")
        );
        renderCards();
        const atlas = $("#atlas");
        const top = atlas.getBoundingClientRect().top + window.scrollY - 90;
        if (Math.abs(window.scrollY - top) > 200) window.scrollTo({ top, behavior: "smooth" });
      } else {
        renderCards();
      }
    }, 220);
  });

  navSearch.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { navSearch.value = ""; currentQuery = ""; renderCards(); navSearch.blur(); }
  });

  renderCards();

  const atlasCountEl = $("#atlasCount");
  if (atlasCountEl) atlasCountEl.textContent = FOODS.length;

  /* ==========================================================
     6. 详情弹窗
     ========================================================== */
  const modal = $("#modal");
  const modalBody = $("#modalBody");
  let lastFocus = null;

  function openModal(f) {
    lastFocus = document.activeElement;
    $(".modal__panel").classList.remove("is-wide");
    modalBody.innerHTML = `
      <div class="modal__icon">${f.icon}</div>
      <span class="modal__cat">${f.catName} · FOOD ATLAS</span>
      <h3 id="modalTitle">${f.title}</h3>
      <p>${f.body}</p>
      ${(f.stats || []).length
        ? `<span class="modal__kicker">关键营养 · 每 100 g 可食部</span>
           <div class="modal__nutri">
             ${f.stats.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join("")}
           </div>`
        : ""}
      <span class="modal__kicker">记住这三点</span>
      <ul class="modal__points">
        ${f.points.map((p) => `<li>${p}</li>`).join("")}
      </ul>
      <div class="modal__src"><strong>来源：</strong>${f.source}</div>`;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    setTimeout(() => $(".modal__close").focus(), 40);
  }

  function closeModal() {
    modal.hidden = true;
    document.body.style.overflow = "";
    $(".modal__panel").classList.remove("is-wide");
    if (lastFocus) lastFocus.focus();
  }

  modal.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]")) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.hidden) closeModal();
    if (e.key === "Escape" && navLinks.classList.contains("is-open")) {
      navLinks.classList.remove("is-open");
      burger.setAttribute("aria-expanded", "false");
    }
  });

  /* ==========================================================
     7. 谣言粉碎机
     ========================================================== */
  const mythsEl = $("#myths");
  const MYTH_SHOW = 6;

  /* Fisher–Yates：每次进入页面重新洗牌，看到的内容都不同 */
  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  function mythCard(m) {
    return `<div class="myth" tabindex="0" role="button" aria-label="核查：${m.quote}">
      <div class="myth__inner">
        <div class="myth__face myth__face--front">
          <span class="myth__label">流传说法</span>
          <p class="myth__quote">${m.quote}</p>
          <span class="myth__hint">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M4 9a8 8 0 0114-3M20 15a8 8 0 01-14 3"/><path d="M18 3v3.5h-3.5M6 21v-3.5h3.5"/></svg>
            点击翻面看核查结论
          </span>
        </div>
        <div class="myth__face myth__face--back">
          <span class="myth__verdict ${m.ok ? "myth__verdict--ok" : ""}">${m.verdict}</span>
          <div class="myth__back-title">${m.title}</div>
          <p class="myth__back-text">${m.text}</p>
          <div class="myth__back-src">依据：${m.src}</div>
        </div>
      </div>
    </div>`;
  }

  function renderMyths() {
    mythsEl.innerHTML = shuffle(MYTHS).slice(0, MYTH_SHOW).map(mythCard).join("");
  }

  mythsEl.addEventListener("click", (e) => {
    const el = e.target.closest(".myth");
    if (el) el.classList.toggle("is-flipped");
  });

  mythsEl.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const el = e.target.closest(".myth");
    if (!el) return;
    e.preventDefault();
    el.classList.toggle("is-flipped");
  });

  renderMyths();
  if ($("#mythTotal")) $("#mythTotal").textContent = MYTHS.length;

  /* ==========================================================
     7.5 深度阅读
     ========================================================== */
  const topicsEl = $("#topicsList");

  function topicRow(t) {
    return `<article class="topic-row" data-topic="${t.id}" tabindex="0" role="button" aria-label="深度阅读：${t.title}">
      <span class="topic-row__no">${t.no}</span>
      <div class="topic-row__body">
        <h4>${t.title}</h4>
        <p>${t.lead}</p>
      </div>
      <span class="topic-row__meta">${t.mins} 分钟<i class="topic-row__arrow"></i></span>
    </article>`;
  }

  function renderTopics() {
    const pool = shuffle(TOPICS);
    const lead = pool[0];
    const rest = pool.slice(1, 5);

    topicsEl.innerHTML = `
      <article class="topic-lead" data-topic="${lead.id}" tabindex="0" role="button" aria-label="深度阅读：${lead.title}">
        <span class="topic-lead__no" aria-hidden="true">${lead.no}</span>
        <span class="topic-lead__kicker">本期深读 · ${lead.tag}</span>
        <h3>${lead.title}</h3>
        <p class="topic-lead__lead">${lead.lead}</p>
        <ul class="topic-lead__nums">
          ${lead.nums.map((n) => `<li><b>${n.v}</b><span>${n.k}</span></li>`).join("")}
        </ul>
        <div class="topic-lead__foot">
          <span>${lead.mins} 分钟读完</span>
          <span class="topic-lead__cta">读全文
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M13 6l6 6-6 6"/></svg>
          </span>
        </div>
      </article>

      <div class="topic-list">
        <div class="topic-list__head">其余 ${rest.length} 篇 · 全部 ${TOPICS.length} 篇</div>
        ${rest.map(topicRow).join("")}
      </div>`;
  }

  function openTopic(t) {
    lastFocus = document.activeElement;
    $(".modal__panel").classList.add("is-wide");

    modalBody.innerHTML = `
      <div class="reader">
        <div class="reader__head">
          <span class="reader__no">深度阅读 ${t.no}</span>
          <span class="reader__tag">${t.tag}</span>
          <span class="reader__mins">${t.mins} 分钟</span>
        </div>
        <h3 id="modalTitle">${t.title}</h3>
        <p class="reader__lead">${t.lead}</p>

        <div class="reader__nums">
          ${t.nums.map((n) => `<div><b>${n.v}</b><span>${n.k}</span>${n.note ? `<small>${n.note}</small>` : ""}</div>`).join("")}
        </div>

        ${t.sections.map((s) => `
          <section class="reader__sec">
            <h4>${s.h}</h4>
            ${s.p.map((p) => `<p>${p}</p>`).join("")}
          </section>`).join("")}

        <div class="reader__take">
          <span>一句话带走</span>
          <p>${t.take}</p>
        </div>

        <p class="reader__src">参考：${t.sources.join("；")}</p>
      </div>`;

    modal.hidden = false;
    document.body.style.overflow = "hidden";
    setTimeout(() => $(".modal__close").focus(), 40);
  }

  renderTopics();
  if ($("#topicTotal")) $("#topicTotal").textContent = TOPICS.length;

  const topicsWrap = $(".topics");
  if (topicsWrap) {
    topicsWrap.classList.add("reveal");
    watch(topicsWrap);
  }

  topicsEl.addEventListener("click", (e) => {
    const card = e.target.closest("[data-topic]");
    if (!card) return;
    const t = TOPICS.filter((x) => x.id === card.dataset.topic)[0];
    if (t) openTopic(t);
  });

  topicsEl.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const card = e.target.closest("[data-topic]");
    if (!card) return;
    e.preventDefault();
    const t = TOPICS.filter((x) => x.id === card.dataset.topic)[0];
    if (t) openTopic(t);
  });

  /* 手动「换一批」：不刷新页面也能换一组 */
  $$("[data-reshuffle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.reshuffle === "myth") renderMyths();
      else if (btn.dataset.reshuffle === "topics") renderTopics();
    });
  });

  /* ==========================================================
     7.6 食品新闻
     ========================================================== */
  const newsList = $("#newsList");

  function renderNews() {
    newsList.innerHTML = NEWS.map((n) => `
      <a class="news-item" href="${n.url}" target="_blank" rel="noopener noreferrer">
        <div class="news-item__meta">
          <time datetime="${n.date}">${n.date.replace(/-/g, ".")}</time>
          <span>${n.source}</span>
        </div>
        <h3>${n.title}</h3>
        <p>${n.summary}</p>
        <span class="news-item__go" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M9 7h8v8"/></svg>
        </span>
      </a>`).join("");

    const updated = $("#newsUpdated");
    if (updated && NEWS.length) updated.textContent = NEWS[0].date;
  }

  renderNews();

  /* ==========================================================
     8. AI 食研助手
     ========================================================== */
  const log = $("#chatLog");
  const form = $("#chatForm");
  const input = $("#chatInput");
  let busy = false;

  const EV_CLASS = { 强: "", 中: "ev--mid", 弱: "ev--mid" };

  function addMsg(role, html) {
    const wrap = document.createElement("div");
    wrap.className = `msg msg--${role}`;
    if (role === "bot") {
      wrap.innerHTML = `<div class="msg__ava">研</div><div class="msg__bubble">${html}</div>`;
    } else {
      wrap.innerHTML = `<div class="msg__bubble">${html}</div>`;
    }
    log.appendChild(wrap);
    log.scrollTop = log.scrollHeight;
    return wrap;
  }

  function addTyping() {
    const el = document.createElement("div");
    el.className = "msg msg--bot";
    el.dataset.typing = "1";
    el.innerHTML = `<div class="msg__ava">研</div><div class="msg__bubble"><span class="typing"><i></i><i></i><i></i></span></div>`;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }

  function greet() {
    addMsg(
      "bot",
      `<p>我是食研助手。关于吃的疑问，可以直接问我——</p>
       <p>比如<strong>「隔夜菜还能吃吗」</strong>、<strong>「味精安全吗」</strong>、<strong>「每天吃几个鸡蛋」</strong>。</p>
       <p>我会给出结论、理由和证据强度。查不到就直说查不到。</p>`
    );
  }

  function match(text) {
    const t = text.toLowerCase().replace(/\s/g, "");
    let best = null;
    let bestScore = 0;
    AI_KB.forEach((item) => {
      let score = 0;
      item.keys.forEach((k) => {
        if (t.includes(k.toLowerCase())) score += k.length >= 3 ? 2 : 1;
      });
      if (score > bestScore) { bestScore = score; best = item; }
    });
    return bestScore > 0 ? best : null;
  }

  function respond(text) {
    const hit = match(text);
    if (!hit) {
      return `<p>${AI_FALLBACK.a}</p>
        <div class="msg__meta"><span class="ev ev--mid">未匹配到依据</span><span>建议换个关键词</span></div>`;
    }
    return `${hit.a}
      <div class="msg__meta">
        <span class="ev ${EV_CLASS[hit.ev] || ""}">证据强度 · ${hit.ev}</span>
        <span>${hit.src}</span>
      </div>`;
  }

  function esc(s) {
    return String(s).replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
  }

  function ask(text) {
    if (!text || busy) return;
    busy = true;
    addMsg("user", esc(text));
    input.value = "";

    if (typeof LLM !== "undefined" && LLM.ready()) {
      askAI(text);
    } else {
      localReply(text);
    }
  }

  /* --- 未配置密钥时的本地回答 --- */
  let hinted = false;

  function localReply(text) {
    const typing = addTyping();
    const delay = reduceMotion ? 120 : 480 + Math.random() * 360;

    setTimeout(() => {
      typing.remove();
      const hint = hinted ? "" : `
        <div class="msg__meta">
          <span class="ev ev--mid">本地知识库</span>
          <span>想回答更开放的问题？点右上角齿轮接入大模型</span>
        </div>`;
      hinted = true;
      addMsg("bot", respond(text) + hint);
      busy = false;
    }, delay);
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    ask(input.value.trim().slice(0, 120));
  });

  $("#chatChips").addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (btn) ask(btn.dataset.q);
  });

  greet();

  /* ==========================================================
     8.5 大模型接入
     ========================================================== */
  const history = []; // 多轮上下文

  function stripHtml(html) {
    const d = document.createElement("div");
    d.innerHTML = html;
    return (d.textContent || "").replace(/\s+/g, " ").trim();
  }

  /* 把站内资料当作检索上下文一起发给模型 */
  function buildMessages(q) {
    const kb = match(q);
    const foods = FOODS.filter((f) => q.indexOf(f.title) > -1).slice(0, 2);

    let ctx = "";
    if (kb) ctx += `【已核查结论】${stripHtml(kb.a)}\n【依据】${kb.src || "—"}\n`;
    foods.forEach((f) => {
      ctx += `【图鉴·${f.title}】${f.summary} ${
        (f.stats || []).map((s) => s[0] + " " + s[1]).join("；")
      }\n`;
    });

    const system = `你是「食研所 FoodLab」的食品科普助手，面向中文读者。
回答要求：
1. 先用一句话给出结论，再给 2–3 条理由或具体做法，总长控制在 220 字以内；要点用「·」开头。
2. 依据营养学共识与《中国居民膳食指南（2022）》等公开资料，不编造数据、文献或剂量。
3. 不做疾病诊断、不开处方；涉及治疗一律建议就医或咨询注册营养师。
4. 语气克制，不用「震惊」「必须」「一定要」这类营销词；不确定时直接说明。
${ctx ? "\n以下为站内已核查资料，请优先据此回答，冲突时以资料为准：\n" + ctx : ""}`;

    const msgs = [{ role: "system", content: system }];
    history.slice(-6).forEach((m) => msgs.push(m));
    msgs.push({ role: "user", content: q });
    return msgs;
  }

  /* 轻量 Markdown → HTML（先转义，避免模型输出注入） */
  function mdToHtml(text) {
    const inline = (s) =>
      s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
       .replace(/`([^`]+)`/g, "<code>$1</code>");

    const lines = esc(text).split(/\r?\n/);
    let out = "";
    let list = null;

    lines.forEach((raw) => {
      const line = raw.trim();
      if (!line) {
        if (list) { out += list + "</ul>"; list = null; }
        return;
      }
      if (/^[-*·•]\s+/.test(line)) {
        if (!list) list = "<ul>";
        list += "<li>" + inline(line.replace(/^[-*·•]\s+/, "")) + "</li>";
        return;
      }
      if (list) { out += list + "</ul>"; list = null; }
      const clean = line.replace(/^#{1,4}\s*/, "");
      out += "<p>" + inline(clean) + "</p>";
    });
    if (list) out += "</ul>";
    return out || "<p>（没有返回内容）</p>";
  }

  async function askAI(q) {
    const wrap = document.createElement("div");
    wrap.className = "msg msg--bot";
    wrap.innerHTML = `<div class="msg__ava">研</div><div class="msg__bubble is-streaming"></div>`;
    log.appendChild(wrap);

    const bubble = wrap.querySelector(".msg__bubble");
    bubble.textContent = "正在思考";
    log.scrollTop = log.scrollHeight;

    const t0 = performance.now();
    let started = false;

    try {
      const res = await LLM.stream({
        messages: buildMessages(q),
        onDelta: (delta) => {
          if (!started) { started = true; bubble.textContent = ""; }
          bubble.textContent += delta;
          log.scrollTop = log.scrollHeight;
        }
      });

      bubble.classList.remove("is-streaming");
      const secs = ((performance.now() - t0) / 1000).toFixed(1);
      const tokens = res.usage ? ` · ${res.usage} tokens` : "";

      bubble.innerHTML = mdToHtml(res.text) + `
        <div class="msg__meta">
          <span class="ev">${esc(res.provider)} · ${esc(res.model)}${res.viaProxy ? " · 本地代理" : ""}</span>
          <span>${secs}s${tokens}</span>
        </div>`;

      history.push({ role: "user", content: q }, { role: "assistant", content: res.text });
      if (history.length > 12) history.splice(0, history.length - 12);
    } catch (err) {
      bubble.classList.remove("is-streaming");
      const isNet = err instanceof TypeError ||
        /Failed to fetch|NetworkError|load failed|network/i.test(err.message || "");

      bubble.innerHTML = `
        <p><strong>没能拿到回答。</strong>${esc(err.message || "未知错误")}</p>
        <div class="msg__meta">
          <span class="ev ev--mid">连接失败</span>
          <span>${isNet ? "直连被浏览器拦截，且本地代理没连上——先运行 node serve.js 再刷新" : "检查密钥、余额与模型名"}</span>
        </div>`;
    } finally {
      busy = false;
      log.scrollTop = log.scrollHeight;
    }
  }

  /* ---- 设置面板 ---- */
  const aiPanel = $("#aiPanel");
  const aiGear = $("#aiSettingsBtn");
  const aiProviderEl = $("#aiProvider");
  const aiKeyEl = $("#aiKey");
  const aiModelEl = $("#aiModel");
  const aiBaseEl = $("#aiBase");
  const aiStatusEl = $("#aiStatus");
  const aiCorsHint = $("#aiCorsHint");
  const aiKeyLink = $("#aiKeyLink");
  const aiThinkRow = $("#aiThinkRow");
  const aiProxyRow = $("#aiProxyRow");
  let proxyOk = false;

  function setStatus(msg, isErr) {
    aiStatusEl.textContent = msg;
    aiStatusEl.classList.toggle("is-err", Boolean(isErr));
    aiStatusEl.classList.toggle("is-on", !isErr);
  }

  function fillProviders() {
    const groups = {};
    LLM.PROVIDERS.forEach((p) => {
      (groups[p.region] = groups[p.region] || []).push(p);
    });
    aiProviderEl.innerHTML = Object.keys(groups)
      .map(
        (region) =>
          `<optgroup label="${region}">` +
          groups[region].map((p) => `<option value="${p.id}">${p.name}</option>`).join("") +
          `</optgroup>`
      )
      .join("");
  }

  /* 把当前服务商已保存的值铺到表单上 */
  function renderPanelValues() {
    const cfg = LLM.get();
    const p = cfg.provider;

    aiProviderEl.value = p.id;
    aiModelEl.value = cfg.model;
    aiBaseEl.value = cfg.base;
    aiKeyEl.value = cfg.apiKey;
    aiKeyEl.placeholder = p.noKey ? "本地模型无需密钥" : "sk-...";
    aiThinkRow.hidden = !p.thinking;
    $("#aiThink").checked = cfg.thinking;
    $("#aiProxy").checked = cfg.useProxy;
    aiKeyLink.href = p.keyUrl;
    aiKeyLink.textContent = `获取 ${p.name} 的 API Key →`;

    $("#aiModelList").innerHTML = p.models
      .map((m) => `<option value="${m}"></option>`)
      .join("");

    const hint = {
      ok: "该服务商支持浏览器直连。",
      proxy: "该服务商通常不开放浏览器跨域，建议开启「本地代理」。",
      unknown: "能否直连因环境而异，失败时开启「本地代理」再试。"
    }[p.cors];
    aiCorsHint.textContent = hint;
    aiCorsHint.classList.toggle("is-warn", p.cors !== "ok");
  }

  function syncAIState() {
    const cfg = LLM.get();
    const on = LLM.ready();

    $("#chatBadgeText").textContent = on ? cfg.provider.name : "本地模式";
    $("#chatSub").textContent = on
      ? `${cfg.model} · 非医疗建议`
      : "本地知识库 · 非医疗建议";
    $("#aiStateText").textContent = on ? `${cfg.provider.name} 已连接` : "AI 已就绪";
    $("#aiStateSub").textContent = on ? cfg.model : "回答附带证据等级";
  }

  function togglePanel(open) {
    aiPanel.hidden = !open;
    aiGear.setAttribute("aria-expanded", String(open));
    if (open) setTimeout(() => aiKeyEl.focus(), 60);
  }

  aiGear.addEventListener("click", () => togglePanel(aiPanel.hidden));
  aiPanel.addEventListener("click", (e) => {
    if (e.target.closest("[data-panel-close]")) togglePanel(false);
  });
  document.addEventListener("click", (e) => {
    if (aiPanel.hidden) return;
    if (!aiPanel.contains(e.target) && !aiGear.contains(e.target)) togglePanel(false);
  });

  /* 切换服务商：带出该家上次保存的密钥与模型 */
  aiProviderEl.addEventListener("change", () => {
    LLM.setProvider(aiProviderEl.value);
    renderPanelValues();
    setStatus("已切换服务商，确认密钥后点「保存并测试」。", false);
  });

  aiModelEl.addEventListener("change", () => {
    const v = aiModelEl.value.trim();
    if (v) LLM.setModel(v);
  });

  aiBaseEl.addEventListener("change", () => {
    const v = aiBaseEl.value.trim();
    if (v) LLM.setBase(v);
  });

  $("#aiEye").addEventListener("click", () => {
    aiKeyEl.type = aiKeyEl.type === "password" ? "text" : "password";
  });

  $("#aiSave").addEventListener("click", async () => {
    const p = LLM.provider(aiProviderEl.value);
    const key = aiKeyEl.value.trim();
    const model = aiModelEl.value.trim() || p.models[0];
    const base = aiBaseEl.value.trim() || p.base;

    if (!p.noKey && !key) { setStatus("请先填入 API Key。", true); aiKeyEl.focus(); return; }
    if ($("#aiProxy").checked && !proxyOk) {
      setStatus("本地代理不可用：请先运行 node serve.js，并用 http://127.0.0.1:5173 打开本站。", true);
      return;
    }

    LLM.setProvider(p.id);
    LLM.setKey(key);
    LLM.setModel(model);
    LLM.setBase(base);
    LLM.setThinking($("#aiThink").checked);
    LLM.setProxy($("#aiProxy").checked);

    setStatus("正在测试连接…");
    const btn = $("#aiSave");
    btn.disabled = true;
    try {
      const t = await LLM.test();
      renderPanelValues();
      syncAIState();
      setStatus(`连接成功：${p.name} · ${model}${t.viaProxy ? "（经本地代理）" : "（浏览器直连）"}`, false);
    } catch (err) {
      const isNet = err instanceof TypeError;
      let msg;
      if (isNet) {
        msg = "直连和本地代理都没成功：请确认已运行 node serve.js，并用 http://127.0.0.1:5173 打开本站";
      } else {
        msg = "连接失败：" + (err.message || "未知错误");
      }
      setStatus(msg, true);
    } finally {
      btn.disabled = false;
    }
  });

  $("#aiRemove").addEventListener("click", () => {
    LLM.clear();
    renderPanelValues();
    syncAIState();
    setStatus("已清除全部密钥，回到本地知识库模式。", false);
  });

  aiKeyEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); $("#aiSave").click(); }
  });

  fillProviders();
  renderPanelValues();
  syncAIState();

  /* 检测是否由 serve.js 提供，决定代理开关是否可用 */
  LLM.proxyAvailable().then((ok) => {
    proxyOk = ok;
    if (ok) {
      $("#aiProxyHint").textContent = "已检测到本地代理，跨域受限时开启";
    } else {
      $("#aiProxy").checked = false;
      $("#aiProxy").disabled = true;
      aiProxyRow.classList.add("is-disabled");
      $("#aiProxyHint").textContent = "当前不可用：需运行 node serve.js 打开本站";
    }
  });

  /* 沙箱/隐私模式下 localStorage 可能被禁用，此时配置只活在本次会话 */
  if (!LLM.storageAvailable()) {
    setStatus("当前环境禁用了本地存储：配置只在本次会话有效，刷新需重填。用浏览器打开 http://127.0.0.1:5173 可长期保存。", true);
  }

  /* ==========================================================
     10. 细节：卡片入场错峰 / 年份
     ========================================================== */
  const y = new Date().getFullYear();
  const copy = $(".footer__bottom span");
  if (copy) copy.textContent = `© ${y} 食研所 FoodLab · 科普内容不构成医疗建议`;
})();
