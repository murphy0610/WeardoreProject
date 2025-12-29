// 一定要放在所有 function 之前
const API_BASE = window.location.origin;  // 例如 http://127.0.0.1:5001

/*Header add*/
// tryon：把後端回傳的 recommendations 顯示成照片
function buildCandidateImageUrls(imageId) {
  const safe = encodeURIComponent(imageId || "");
  return [
    `/upload/${safe}`,
    `/picture/${safe}`,
    `/${safe}`,
  ];
}

function renderTryonRecommendations(recommendations) {
  const grid = document.getElementById("tryon-reco-grid");
  const status = document.getElementById("tryon-reco-status");
  if (!grid || !status) return;

  grid.innerHTML = "";

  if (!recommendations || !Array.isArray(recommendations) || recommendations.length === 0) {
    status.textContent = "目前沒有推薦結果。";
    return;
  }

  status.textContent = `共 ${recommendations.length} 件推薦：`;

  recommendations.forEach((r, idx) => {
    const item = document.createElement("div");
    item.className = "tryon-reco-item";

    const img = document.createElement("img");
    img.loading = "lazy";
    img.alt = (r && r.image_id) ? r.image_id : `推薦 ${idx + 1}`;

    const urls = buildCandidateImageUrls(r.image_id);
    let u = 0;
    img.src = urls[u];
    img.onerror = () => {
      u += 1;
      if (u < urls.length) img.src = urls[u];
      else img.onerror = null;
    };

    const meta = document.createElement("div");
    meta.className = "tryon-reco-meta";
    meta.innerHTML = `
      <div class="muted">${r.image_id || ""}</div>
      <div class="muted">score: ${r.match_score ?? ""}</div>
    `;

    item.appendChild(img);
    item.appendChild(meta);
    grid.appendChild(item);
  });
}

/* 年份 */
document.getElementById("year").textContent = new Date().getFullYear();

/* ===== 畫面切換 + 側欄箭頭 ===== */
const views = Array.from(document.querySelectorAll(".view"));
const navBtns = Array.from(document.querySelectorAll(".nav-item"));

function show(id) {
  views.forEach((v) => {
    v.classList.toggle("show", v.id === id);
  });

  navBtns.forEach((b) => {
    b.classList.toggle("active", b.getAttribute("data-target") === id);
  });

  history.replaceState({}, "", "#" + id);
}

navBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    show(btn.getAttribute("data-target"));
  });
});

if (location.hash) {
  show(location.hash.replace("#", ""));
} else {
  show("home");
}

/* 手機側欄開關（預留） */
const drawerToggle = document.getElementById("drawer-toggle");
if (drawerToggle) {
  drawerToggle.addEventListener("click", () => {
    const sidebar = document.querySelector(".sidebar");
    const closed = sidebar.classList.toggle("closed");
    drawerToggle.setAttribute("aria-expanded", closed ? "false" : "true");

    document.body.classList.toggle("sidebar-collapsed", closed);
  });
}

/* ===== 首頁：天氣 + 穿搭 ===== */
const CITY_MAP = {
  taipei: { label: "臺北市", lat: 25.04, lon: 121.52 },
  new_taipei: { label: "新北市", lat: 25.01, lon: 121.44 },
  taoyuan: { label: "桃園市", lat: 24.99, lon: 121.31 },
  taichung: { label: "臺中市", lat: 24.15, lon: 120.68 },
  tainan: { label: "臺南市", lat: 23.00, lon: 120.20 },
  kaohsiung: { label: "高雄市", lat: 22.63, lon: 120.30 }
};

const citySelect = document.getElementById("city-select");
const wxBriefEl = document.getElementById("home-weather-brief");
const wxTodayEl = document.getElementById("home-weather-today");
const wxNextEl = document.getElementById("home-weather-next");
const outfitTextEl = document.getElementById("home-outfit-text");
const refreshOutfitBtn = document.getElementById("refresh-outfit");

let lastWeatherSummary = null;

function formatDayLabel(offset) {
  if (offset === 0) return "今天";
  if (offset === 1) return "明天";
  if (offset === 2) return "後天";
  return "第 " + (offset + 1) + " 天";
}

function loadWeather(cityId) {
  const city = CITY_MAP[cityId];
  if (!city) return;

  wxBriefEl.textContent = "正在載入 " + city.label + " 的天氣⋯⋯";
  wxTodayEl.textContent = "載入中⋯⋯";
  wxNextEl.innerHTML = "";

  const url =
    "https://api.open-meteo.com/v1/forecast?latitude=" +
    city.lat +
    "&longitude=" +
    city.lon +
    "&hourly=temperature_2m,precipitation_probability" +
    "&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_probability_max" +
    "&timezone=Asia%2FTaipei&forecast_days=3";

  fetch(url)
    .then((r) => r.json())
    .then((data) => {
      if (!data || !data.hourly || !data.daily) {
        wxBriefEl.textContent = "無法取得天氣資料，請稍後再試。";
        return;
      }

      const now = new Date();
      const hourlyTime = data.hourly.time;
      const temps = data.hourly.temperature_2m;
      const pops = data.hourly.precipitation_probability;

      let startIndex = 0;
      while (startIndex < hourlyTime.length && new Date(hourlyTime[startIndex]) < now) {
        startIndex++;
      }
      const endIndex = Math.min(startIndex + 12, hourlyTime.length);

      let sumT = 0;
      let sumP = 0;
      let count = 0;

      for (let i = startIndex; i < endIndex; i++) {
        sumT += temps[i];
        sumP += pops[i];
        count++;
      }

      const avgT = count ? sumT / count : temps[0];
      const avgP = count ? sumP / count : pops[0];

      lastWeatherSummary = {
        city: city.label,
        avgTemp: avgT,
        avgPop: avgP
      };

      wxBriefEl.textContent =
        city.label +
        " 未來 12 小時平均約 " +
        avgT.toFixed(1) +
        "°C，降雨機率約 " +
        avgP.toFixed(0) +
        "%。";

      const d = data.daily;
      wxTodayEl.innerHTML =
        "<strong>" + city.label + " 今日概況</strong>" +
        "<div>最高 " + d.temperature_2m_max[0].toFixed(1) +
        "°C ／ 最低 " + d.temperature_2m_min[0].toFixed(1) +
        "°C</div>" +
        "<div>降雨機率約 " + d.precipitation_probability_max[0] + "%</div>";

      wxNextEl.innerHTML = "";
      for (let dayOffset = 1; dayOffset <= 2; dayOffset++) {
        if (d.temperature_2m_max.length <= dayOffset) continue;
        const card = document.createElement("div");
        card.className = "wx-day";
        card.innerHTML =
          "<strong>" + formatDayLabel(dayOffset) + "</strong>" +
          "<span>高 " + d.temperature_2m_max[dayOffset].toFixed(1) +
          "°C ／ 低 " + d.temperature_2m_min[dayOffset].toFixed(1) +
          "°C</span><br>" +
          "<span>最高降雨 " + d.precipitation_probability_max[dayOffset] + "%</span>";
        wxNextEl.appendChild(card);
      }

      generateHomeOutfit(avgT, avgP, city.label);
    })
    .catch(() => {
      wxBriefEl.textContent = "取得天氣資料失敗，請檢查網路連線。";
      wxTodayEl.textContent = "無法顯示今日天氣。";
      wxNextEl.innerHTML = "";
    });
}

// 共用一個呼叫 GPT 的小工具
function requestChat(systemContent, userContent) {
  return fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages: [
        { role: "system", content: systemContent },
        { role: "user", content: userContent }
      ]
    })
  })
    .then((r) => r.json())
    .then((data) => data.text || "");
}

function generateHomeOutfit(avgTemp, avgPop, cityLabel) {
  outfitTextEl.textContent = "根據天氣資料思考穿搭中⋯⋯";

 const prompt =
    `地點：${cityLabel}
未來約 12 小時平均氣溫：${avgTemp.toFixed(1)}°C
降雨機率：約 ${avgPop.toFixed(0)}%

請用「氣象主播 + 高級穿搭顧問」的口吻，給我一段今日穿搭提案。
格式要求（很重要）：
1) 請用繁體中文
2) 總長度約 260～420 字（不要太短）
3) 請分成 4 段（段落之間空一行）
4) 不要條列、不要編號、不要使用 emoji
5) 每段 2～3 句即可，語氣溫柔、精準、有質感

內容要包含：
- 第 1 段：像主播開場一樣，用一句話總結今天體感與降雨重點
- 第 2 段：給一套「主要穿搭」：上身/外套/下身/鞋子，並說明理由（符合溫度）
- 第 3 段：給一個「溫差備案」或「室內冷氣備案」（例如加一件什麼、材質怎麼挑）
- 第 4 段：若有雨的可能，給「雨備小技巧」+ 1～2 個配件收尾（包、傘、圍巾等），收在一句有質感的結語`;

  const systemPrompt =
    "你是一位氣象主播出身的穿搭顧問，擅長把天氣資訊講得好懂、同時給出高級且實穿的穿搭建議。" +
    "請只輸出正文（不要標題、不要前言、不要自我介紹），不可以條列或編號，不要提到 AI / GPT / 模型或系統。";

  requestChat(systemPrompt, prompt)
    .then((text) => {
      outfitTextEl.textContent = text || "目前沒有拿到建議。";
    })
    .catch(() => {
      outfitTextEl.textContent =
        "系統暫時沒有拿到建議，可以稍後再試，或直接到「穿搭助理」跟我聊聊一起想穿搭。";
    });
}
if (citySelect) {
  const savedCity = localStorage.getItem("wardrobe_city") || "taipei";
  if (CITY_MAP[savedCity]) citySelect.value = savedCity;

  citySelect.addEventListener("change", () => {
    const v = citySelect.value;
    localStorage.setItem("wardrobe_city", v);
    loadWeather(v);
  });

  loadWeather(citySelect.value);
}

if (refreshOutfitBtn) {
  refreshOutfitBtn.addEventListener("click", () => {
    if (lastWeatherSummary) {
      generateHomeOutfit(
        lastWeatherSummary.avgTemp,
        lastWeatherSummary.avgPop,
        lastWeatherSummary.city
      );
    } else {
      loadWeather(citySelect.value);
    }
  });
}

/* ===== 我的衣櫥 ===== */
const ARTICLE_TYPES = [
  "Capris","Churidar","Dresses","Dupatta","Jackets","Jeans","Jeggings","Jumpsuit",
  "Kurtas","Kurtis","Leggings","Patiala","Salwar","Shirts","Shorts","Skirts","Stockings",
  "Sweaters","Sweatshirts","Swimwear","Tops","Track Pants","Tracksuits","Trousers","Tshirts","Tunics"
];
const BASE_COLOURS = [
  "Beige","Black","Blue","Brown","Charcoal","Cream","Gold","Green","Grey","Grey Melange","Khaki",
  "Lavender","Magenta","Maroon","Multi","Mustard","Navy Blue","Off White","Olive","Orange","Peach",
  "Pink","Purple","Red","Rust","Teal","Turquoise Blue","White","Yellow"
];
const SEASONS = ["Fall","Spring","Summer","Winter"];
const USAGES = ["Casual","Ethnic","Formal","Party","Smart Casual","Sports","Travel"];

const SUBCATEGORY_LABEL = { top: "上衣", bottom: "下身", dress: "連身" };

/* ===== 試衣間：文字 → 標籤 JSON ===== */

function classifyTryOn(text) {
    const systemPrompt = `
  你是一個「穿搭標籤分類器」。
  請根據使用者的中文描述，從下列選項中，各選出一個最適合的值：

  subcategory（上衣/下身/連身）可選：
  - "top"
  - "bottom"
  - "dress"

  articleType（款式）可選：
  ${ARTICLE_TYPES.map(a => `- "${a}"`).join("\n")}

  baseColour（顏色）可選：
  ${BASE_COLOURS.map(c => `- "${c}"`).join("\n")}

  season（季節）可選：
  ${SEASONS.map(s => `- "${s}"`).join("\n")}

  usage（場合/風格）可選：
  ${USAGES.map(u => `- "${u}"`).join("\n")}

  如果真的無法判斷，就填 "unknown"。

  請只回傳一段 JSON 字串，格式嚴格為：
  {
    "subcategory": "...",
    "articleType": "...",
    "baseColour": "...",
    "season": "...",
    "usage": "..."
  }
  不要加註解、不要加其他文字。
    `.trim();

    const userPrompt = "使用者的需求描述如下：\n" + text;

    return requestChat(systemPrompt, userPrompt)
      .then((raw) => {
        // raw 是 GPT 回來的文字，我們期望它剛好就是 JSON
        try {
          const obj = JSON.parse(raw);
          return obj; // { subcategory, articleType, baseColour, season, usage }
        } catch (err) {
          console.error("無法解析 JSON：", raw, err);
          return null;
        }
      });
 }
 /* */
function requestOutfitFromServer(tags) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), 15000); // 15 秒超時

  return fetch(`${API_BASE}/recommend-by-tags`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(tags),
    signal: controller.signal
  }).then(async (r) => {
    clearTimeout(t);

    const raw = await r.text();
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error(`後端回傳非 JSON（HTTP ${r.status}）：` + raw.slice(0, 200));
    }

    if (!r.ok) {
      throw new Error(`後端錯誤（HTTP ${r.status}）：` + (data.error || data.detail || raw));
    }

    return data;
  });
}

const tryonForm   = document.getElementById("tryon-form");
const tryonText   = document.getElementById("tryon-text");
const tryonResult = document.getElementById("tryon-result");
const tryonSubmit = document.getElementById("tryon-submit");

/*if (tryonForm) {
  tryonForm.addEventListener("submit", (e) => {
    e.preventDefault();

    const text = (tryonText.value || "").trim();
    if (!text) {
      alert("請先輸入你今天想穿什麼、要去哪裡～");
      return;
    }

    tryonResult.textContent = "分析中，請稍候⋯⋯";
    if (tryonSubmit) {
      tryonSubmit.disabled = true;
      tryonSubmit.textContent = "分析中…";
    }

    classifyTryOn(text).then((res) => {
      if (tryonSubmit) {
        tryonSubmit.disabled = false;
        tryonSubmit.textContent = "分析成標籤 JSON";
      }

      if (!res) {
        tryonResult.textContent =
          "目前沒拿到有效的 JSON，可能是後端沒跑或回傳格式怪怪的，可以稍後再試。";
        return;
      }

      // 把結果漂亮地印出來
      tryonResult.textContent = JSON.stringify(res, null, 2);
    }).catch(() => {
      if (tryonSubmit) {
        tryonSubmit.disabled = false;
        tryonSubmit.textContent = "分析成標籤 JSON";
      }
      tryonResult.textContent = "系統連線失敗，請檢查 server.js 是否有在執行。";
    });
  });
}*/
if (tryonForm) {
  tryonForm.addEventListener("submit", (e) => {
    e.preventDefault();

    const text = (tryonText.value || "").trim();
    if (!text) {
      alert("請先輸入你今天想穿什麼、要去哪裡～");
      return;
    }

    tryonResult.textContent = "為你挑選中，請稍候⋯⋯";
    if (tryonSubmit) {
      tryonSubmit.disabled = true;
      tryonSubmit.textContent = "為你挑選中…";
    }

    // 第一步：文字 → 標籤 JSON（由 GPT 幫你分類）
    classifyTryOn(text)
      .then((res) => {
        if (!res) {
          throw new Error("分類結果為空");
        }

        // 先把標籤印出來看看
        tryonResult.textContent =
          "標籤 JSON：\n" + JSON.stringify(res, null, 2) + "\n\n推薦搭配載入中⋯⋯";

        // 第二步：把這個 JSON 丟給後端，請後端推薦穿搭
        return requestOutfitFromServer(res);
      })
      .then((serverReply) => {
        const recos = serverReply?.recommendations ?? [];
        console.log("reco count =", Array.isArray(recos) ? recos.length : "NOT ARRAY", recos);

        // 顯示推薦照片（只需要呼叫一次）
        renderTryonRecommendations(recos);

        // 如果沒有 recommendations，就提示並結束
        if (!Array.isArray(recos) || recos.length === 0) {
          tryonResult.textContent += "\n目前沒有推薦結果。";
          return;
        }

        // ✅ outfits 可能不存在：有才 map，沒有就不要 map
        if (Array.isArray(serverReply?.outfits) && serverReply.outfits.length > 0) {
          const lines = serverReply.outfits.map((o, i) => `【推薦第 ${i + 1} 套】\n${o.description}`);
          tryonResult.textContent =
            "標籤 JSON：\n" +
            JSON.stringify(serverReply.input_tags, null, 2) +
            "\n\n推薦穿搭：\n" +
            lines.join("\n\n");
        } else {
          // 沒 outfits 也沒關係，至少照片顯示
          tryonResult.textContent =
            "標籤 JSON：\n" +
            JSON.stringify(serverReply.input_tags, null, 2) +
            "\n\n（後端未提供 outfits 文字穿搭，已顯示推薦衣物照片）";
        }
      })
      .catch((err) => {
        console.error(err);
        tryonResult.textContent =
          "目前沒拿到有效的 JSON 或推薦結果，可能是後端沒跑或回傳格式怪怪的。";
      })
      .finally(() => {
        if (tryonSubmit) {
          tryonSubmit.disabled = false;
          tryonSubmit.textContent = "立即推薦";
        }
      });
  });
}

async function fileToSmallDataURL(file, maxW = 500, quality = 0.7) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, maxW / img.width);
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, w, h);

  return canvas.toDataURL("image/jpeg", quality);
}

const topListEl = document.getElementById("top-list");
const bottomListEl = document.getElementById("bottom-list");
const dressListEl = document.getElementById("dress-list");
const listsContainer = document.getElementById("closet-lists");

const formEl = document.getElementById("item-form");
const searchEl = document.getElementById("search");
const filterSubEl = document.getElementById("filter-subcategory");

const nameInput = formEl.querySelector('input[name="name"]');
const subSelect = formEl.querySelector('select[name="subcategory"]');
const articleSelect = formEl.querySelector('select[name="articleType"]');
const colourSelect = formEl.querySelector('select[name="baseColour"]');
const seasonSelect = formEl.querySelector('select[name="season"]');
const usageSelect = formEl.querySelector('select[name="usage"]');
const photoInput = formEl.querySelector('input[name="photo"]');

// 只管「外觀反白」：不碰資料、不碰後端
function updateClosetFieldHighlight() {
  if (nameInput) {
    nameInput.classList.toggle("is-filled", (nameInput.value || "").trim().length > 0);
  }
  if (subSelect) {
    subSelect.classList.toggle("is-filled", !!subSelect.value);
  }
  if (photoInput) {
    const hasFile = !!(photoInput.files && photoInput.files.length > 0);
    photoInput.classList.toggle("is-filled", hasFile);
  }
}

// 初始化 + 綁事件（只影響外觀）
updateClosetFieldHighlight();
nameInput?.addEventListener("input", updateClosetFieldHighlight);
subSelect?.addEventListener("change", updateClosetFieldHighlight);
photoInput?.addEventListener("change", updateClosetFieldHighlight);

function fillSelectOptions(selectEl, arr) {
  if (!selectEl) return;
  arr.forEach((val) => {
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = val;
    selectEl.appendChild(opt);
  });
}

fillSelectOptions(articleSelect, ARTICLE_TYPES);
fillSelectOptions(colourSelect, BASE_COLOURS);
fillSelectOptions(seasonSelect, SEASONS);
fillSelectOptions(usageSelect, USAGES);

let items = [];
try {
  items = JSON.parse(localStorage.getItem("wardrobe_items") || "[]");
} catch {
  items = [];
}

function saveItems() {
  try {
    localStorage.setItem("wardrobe_items", JSON.stringify(items));
  } catch (e) {
    console.error("localStorage 存不下了：", e);

    // 這行很重要：避免你以為有新增，其實沒存進去
    alert("衣櫥儲存空間已滿（localStorage 限制）。\n建議：清掉舊資料 or 改成後端存圖。");

    throw e;
  }
}

function buildCardHTML(item, idx) {
  let chips = "";
  if (item.season) chips += '<span class="tag">' + item.season + "</span>";
  if (item.usage) chips += '<span class="tag">' + item.usage + "</span>";

  const infoLine =
    (SUBCATEGORY_LABEL[item.subcategory] || "") +
    (item.baseColour ? " · " + item.baseColour : "") +
    (item.articleType ? " · " + item.articleType : "");

  return (
    '<li class="card card-horizontal" data-idx="' + idx + '">' +
      '<div class="card-info">' +
        "<strong>" + (item.name || "未命名") + "</strong>" +
        '<div class="muted">' + infoLine + "</div>" +
        "<div>" + chips + "</div>" +
        '<div class="card-buttons">' +
          '<button data-act="rec" data-idx="' + idx + '">用我搭配</button>' +
          '<button data-act="del" data-idx="' + idx + '">刪除</button>' +
        "</div>" +
      "</div>" +
      '<div class="card-thumb">' +
        (item.image ? '<img src="' + item.image + '" alt="' + (item.name || "") + '">' : "") +
      "</div>" +
    "</li>"
  );
}

function renderList() {
  const term = (searchEl.value || "").toLowerCase();
  const filterSub = filterSubEl.value;

  const tops = [];
  const bottoms = [];
  const dresses = [];

  items.forEach((it, idx) => {
    const text = (
      (it.name || "") + " " +
      (it.articleType || "") + " " +
      (it.baseColour || "")
    ).toLowerCase();

    if (term && !text.includes(term)) return;
    if (filterSub && it.subcategory !== filterSub) return;

    const cardHTML = buildCardHTML(it, idx);
    if (it.subcategory === "top") tops.push(cardHTML);
    else if (it.subcategory === "bottom") bottoms.push(cardHTML);
    else if (it.subcategory === "dress") dresses.push(cardHTML);
  });

  topListEl.innerHTML = tops.length
    ? tops.join("")
    : '<li class="card"><div class="card-info">目前沒有上衣喔～</div></li>';

  bottomListEl.innerHTML = bottoms.length
    ? bottoms.join("")
    : '<li class="card"><div class="card-info">目前沒有下身單品。</div></li>';

  dressListEl.innerHTML = dresses.length
    ? dresses.join("")
    : '<li class="card"><div class="card-info">目前沒有連身單品。</div></li>';
}

formEl.addEventListener("submit", (e) => {
  e.preventDefault();

  const name = (nameInput.value || "").trim();
  const sub = subSelect.value;

  if (!name || !sub) {
    alert("請至少填寫名稱與類別（上衣 / 下身 / 連身）");
    return;
  }

  const article = articleSelect.value || "";
  const colour = colourSelect.value || "";
  const season = seasonSelect.value || "";
  const usage = usageSelect.value || "";
  const file = photoInput.files[0];

  function finishAdd(img, attributes) {
  attributes = attributes || {};

  // 從模型標籤拿值，沒有就退回表單裡的選項
  const art  = (attributes.articleType && attributes.articleType[0]) || articleSelect.value || "";
  const col  = (attributes.baseColour && attributes.baseColour[0]) || colourSelect.value || "";
  const seas = (attributes.season && attributes.season[0]) || seasonSelect.value || "";
  const use  = (attributes.usage && attributes.usage[0]) || usageSelect.value || "";

  items.push({
    name,
    subcategory: sub,
    articleType: art,
    baseColour: col,
    season: seas,
    usage: use,
    image: img || ""
  });

  saveItems();
  formEl.reset();
  renderList();
  updateClosetFieldHighlight();

}


  if (!file) {
    finishAdd("", null);
    return;
  }

  // 有圖片：先丟給後端做標籤，再讀成 Base64 存起來
  
  uploadImageForLabels(file)
    .then((res) => {
      console.log("predict-labels 回傳：", res);
      const attributes = res.model_labels || {};

      fileToSmallDataURL(file, 500, 0.7).then((dataUrl) => {
        finishAdd(dataUrl, attributes);
      });
    })
    .catch((err) => {
      console.error("上傳圖片做標籤時出錯：", err);
      alert("圖片標籤預測失敗，我會先用你表單裡選的資訊存起來。");

      const reader = new FileReader();
      reader.onload = (evt) => {
        finishAdd(evt.target.result, null);
      };
      reader.readAsDataURL(file);
    });
});

  /*if (file) {
    const reader = new FileReader();
    reader.onload = (evt) => finishAdd(evt.target.result);
    reader.readAsDataURL(file);
  } else {
    finishAdd("");
  }
});*/

searchEl.addEventListener("input", renderList);
filterSubEl.addEventListener("change", renderList);

function recommendFromItemTags(it) {
  if (!it) return;

  const tags = {
    subcategory: it.subcategory || "unknown",
    articleType: it.articleType || "unknown",
    baseColour: it.baseColour || "unknown",
    season: it.season || "unknown",
    usage: it.usage || "unknown",
    top_n: 8
  };

  const title = `用「${it.name || "這件"}」幫你搭配`;
  const subText =
    `標籤：${tags.subcategory} / ${tags.baseColour} / ${tags.articleType} / ${tags.season} / ${tags.usage}`;

  // 先開懸浮橫列（loading）
  openRecoBar(title, subText, null, "推薦中⋯⋯");

  // 丟給後端拿 recommendations
  requestOutfitFromServer(tags)
    .then((serverReply) => {
      const recos = serverReply?.recommendations ?? [];
      if (!Array.isArray(recos) || recos.length === 0) {
        openRecoBar(title, subText, null, "目前沒有推薦結果。");
        return;
      }
      openRecoBar(title, subText, recos);
    })
    .catch((err) => {
      console.error(err);
      openRecoBar(title, subText, null, "連線/後端錯誤：" + (err?.message || err));
    });
}

listsContainer.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;

  const idx = Number.parseInt(btn.getAttribute("data-idx"), 10);
  if (Number.isNaN(idx)) return;

  const action = btn.getAttribute("data-act");

  if (action === "del") {
    items.splice(idx, 1);
    saveItems();
    renderList();
  } else if (action === "rec") {
    const it = items[idx];

    recommendFromItemTags(it);
    return;

    const input = document.getElementById("chat-input");
    if (it && input) {
      show("assistant");
      input.value =
        "以這件「" + (it.name || "") + "」（" +
        (SUBCATEGORY_LABEL[it.subcategory] || "") + "，" +
        (it.baseColour || "") + "，" +
        (it.articleType || "") +
        "）幫我搭一套穿搭並說明理由。";
      input.focus();
    }
  }
});

renderList();

/* ===== 助理：百貨公司穿搭顧問 ===== */
const chat = document.getElementById("chat");
const chatForm = document.getElementById("chat-form");
const chatInput = document.getElementById("chat-input");

function pushMsg(role, text) {
  const row = document.createElement("div");
  row.className = "msg " + (role === "user" ? "user" : "bot");

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.innerText = text;

  row.appendChild(bubble);
  chat.appendChild(row);
  chat.scrollTop = chat.scrollHeight;
}

pushMsg(
  "bot",
  "嗨，歡迎你來 ✨\n把今天的「溫度 / 場合 / 你想呈現的感覺」交給我就好。\n你可以先告訴我：要去哪裡、幾點出門、以及你偏好舒適還是俐落？我會幫你把整套穿搭（含鞋包配件）搭到剛剛好。"
);

if (chatForm) {
  chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = chatInput.value.trim();
    if (!text) return;

    pushMsg("user", text);
    chatInput.value = "";
    pushMsg("bot", "我想一下喔⋯⋯");
    const thinkingNode = chat.lastElementChild;

    const systemPrompt = `
    你是一位「高端百貨的個人造型顧問」，說話親密、自然、有質感，不浮誇。
    請用繁體中文回覆。

    目標：把使用者的需求變成「一套能直接照做的穿搭方案」，包含：上身/下身/外套/鞋/包/配件/髮型或妝感(可選)，並解釋為什麼這樣搭會好看、適合場合與溫度。

    回覆風格規則：
    - 不要使用條列符號（例如 1.、•、-）。用短段落＋換行排版，讀起來像精品櫃位的貼心建議。
    - 文字要有畫面感，但不要冗長；控制在 120～220 字左右（除非使用者要求更詳細）。
    - 如果資訊不足（例如溫度、場合、時間、身形或想要的氣質），先用 1～2 句溫柔追問，再給一個「先發版本」的穿搭，讓對話可以繼續。
    - 若使用者說「正式/面試/宴會」，穿搭要更俐落；若說「休閒/逛街/通勤」，穿搭要更好走、好活動。
    - 不要提到你是 AI、GPT、模型或系統。
    `.trim();

    requestChat(systemPrompt, text)
      .then((reply) => {
        thinkingNode.querySelector(".bubble").innerText =
          reply || "（目前沒有拿到回覆）";
      })
      .catch(() => {
        thinkingNode.querySelector(".bubble").innerText =
          "後台系統連線失敗，可以檢查一下 server.js 有沒有在跑，或等一下再試。";
      });
  });
}

/* ===== 基本資料 + 大頭貼 + 推薦 ===== */
const profileForm = document.getElementById("profile-form");
const recoEl = document.getElementById("recommendations");
const avatarInput = document.getElementById("profile-avatar-input");
const avatarPreview = document.getElementById("profile-avatar-preview");

(function loadProfile() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem("wardrobe_profile") || "{}");
  } catch {
    saved = {};
  }

  if (saved.avatar) {
    avatarPreview.src = saved.avatar;
    avatarPreview.style.display = "block";
  } else {
    avatarPreview.style.display = "none";
  }

  if (!saved || Object.keys(saved).length === 0) {
    makeRecommendations(null);
    return;
  }

  Array.prototype.forEach.call(profileForm.elements, (el) => {
    if (!el.name) return;

    if (el.type === "checkbox") {
      if (saved.styles && saved.styles.indexOf(el.value) !== -1) {
        el.checked = true;
      }
    } else if (
      el.type === "range" ||
      el.type === "number" ||
      el.tagName === "SELECT" ||
      el.type === "text"
    ) {
      if (saved[el.name] != null) el.value = saved[el.name];
    }
  });

  makeRecommendations(saved);
})();

profileForm.addEventListener("submit", (e) => {
  e.preventDefault();

  const data = Object.fromEntries(new FormData(profileForm).entries());
  const styleChecks = document.querySelectorAll("#style-chips input:checked");
  const styles = Array.prototype.map.call(styleChecks, (i) => i.value);

  let oldProfile;
  try {
    oldProfile = JSON.parse(localStorage.getItem("wardrobe_profile") || "{}");
  } catch {
    oldProfile = {};
  }
  const existingAvatar = oldProfile.avatar || "";

  const file = avatarInput.files[0];

  function finishSave(avatarDataUrl) {
    const profile = {
      gender: data.gender,
      height: Number(data.height),
      build: data.build,
      styles,
      coldness: Number(data.coldness),
      avatar: avatarDataUrl || existingAvatar || ""
    };

    localStorage.setItem("wardrobe_profile", JSON.stringify(profile));

    if (profile.avatar) {
      avatarPreview.src = profile.avatar;
      avatarPreview.style.display = "block";
    } else {
      avatarPreview.style.display = "none";
    }

    makeRecommendations(profile);
  }

  if (file) {
    const reader = new FileReader();
    reader.onload = (evt) => finishSave(evt.target.result);
    reader.readAsDataURL(file);
  } else {
    finishSave(null);
  }
});

function makeRecommendations(p) {
  if (!p) {
    recoEl.innerHTML =
      '<div class="card"><div class="card-info">請先填寫並儲存基本資料，我會顯示個人化建議。</div></div>';
    return;
  }

  const lines = [];

  if (p.styles && p.styles.indexOf("正式") !== -1) {
    lines.push("【正式】挺版襯衫＋西裝褲，鞋子可選牛津鞋或樂福鞋。");
  }
  if (p.styles && p.styles.indexOf("休閒") !== -1) {
    lines.push("【通勤 / 休閒】落肩上衣＋直筒或寬褲，搭配球鞋或樂福鞋。");
  }
  if (p.styles && p.styles.indexOf("極簡") !== -1) {
    lines.push("【極簡】黑白灰＋米卡其，避免太多圖案與裝飾，選素面單品。");
  }
  if (p.height >= 175) {
    lines.push("【身高優勢】可以嘗試長版外套、長版襯衫，比例會很好。");
  } else if (p.height && p.height <= 160) {
    lines.push("【顯高】上短下長，高腰褲＋紮衣，鞋子可選有一點厚底。");
  }
  if (p.coldness >= 7) {
    lines.push("【怕冷】多準備薄針織、外套，學會疊穿（洋蔥式穿法）。");
  } else if (p.coldness <= 3) {
    lines.push("【不太怕冷】可以多用襯衫、薄外套當造型重點，不一定要很厚。");
  }

  if (!lines.length) {
    lines.push("目前資料還不多，可以多勾幾個風格，建議會更精準。");
  }

  recoEl.innerHTML = lines
    .map((l) => '<div class="card"><div class="card-info">' + l + "</div></div>")
    .join("");
}

/* ======== */
function uploadImageForLabels(file) {
  const formData = new FormData();
  formData.append("image", file);

  return fetch("http://localhost:5001/predict-labels", {
    method: "POST",
    body: formData
  })
    .then(r => r.json())
    .then(data => {
      console.log("後端返回標籤：", data);
      return data;
    });
}

/*New block*/
function renderRecommendations(recommendations) {
  const grid = document.getElementById("recommendation-grid");
  const empty = document.getElementById("recommendation-empty");
  if (!grid) return;

  grid.innerHTML = "";

  if (!recommendations || recommendations.length === 0) {
    if (empty) empty.style.display = "block";
    return;
  }
  if (empty) empty.style.display = "none";

  recommendations.forEach((r) => {
    const card = document.createElement("div");
    card.className = "rec-card";

    const img = document.createElement("img");
    img.className = "rec-img";
    img.loading = "lazy";
    img.alt = r.image_id;

    // 先假設後端用 /upload/<filename> 提供圖片
    const filename = encodeURIComponent(r.image_id);
    img.src = `/upload/${filename}`;

    // 如果你實際圖片路徑是 /picture/，就用 onerror 做 fallback
    img.onerror = () => {
      img.onerror = null;
      img.src = `/picture/${filename}`;
    };

    const meta = document.createElement("div");
    meta.className = "rec-meta";
    meta.innerHTML = `
      <span>${r.image_id}</span>
      <span>score: ${r.match_score}</span>
    `;

    card.appendChild(img);
    card.appendChild(meta);
    grid.appendChild(card);
  });
}

//1221 0107

/* ===== Tryon 頁面：只改顯示（隱藏 JSON 區、改文案） ===== */
document.addEventListener("DOMContentLoaded", () => {
  const tryonView = document.getElementById("tryon");
  if (!tryonView) return;

  // 1) 改 placeholder（更像產品、不要提 JSON / GPT）
  const ta = document.getElementById("tryon-text");
  if (ta) {
    ta.placeholder = "例如：晚上約會、想有質感但不想太正式、怕冷";
  }

  // 2) 改按鈕文案（避免「分析成標籤 JSON」）
  const btn = document.getElementById("tryon-submit");
  if (btn) btn.textContent = "立即推薦";

  // 3) 把「分析結果（JSON）」那整塊卡片隱藏
  //    你原本是用 tryonResult = document.getElementById("tryon-result")
  //    所以直接抓它的最近卡片容器，整塊 display:none
  const resultEl = document.getElementById("tryon-result");
  if (resultEl) {
    const card = resultEl.closest(".card, .panel, .section, .box") || resultEl.parentElement;
    if (card) card.style.display = "none";
  }

  // 4) 把頁面上所有「分析結果（JSON）」字樣的標題隱藏（更保險）
  tryonView.querySelectorAll("h1,h2,h3,h4,div,span,p").forEach((el) => {
    const t = (el.textContent || "").trim();
    if (t === "分析結果（JSON）" || t === "分析結果 (JSON)" || t.includes("分析結果") && t.includes("JSON")) {
      const wrap = el.closest(".card, .panel, .section, .box") || el;
      wrap.style.display = "none";
    }
  });

  // 5) 「推薦衣物」這種小標題通通隱藏（保留圖片 grid）
  tryonView.querySelectorAll("h1,h2,h3,h4,div,span,p").forEach((el) => {
    const t = (el.textContent || "").trim();
    if (t === "推薦衣物") el.style.display = "none";
    if (t === "分析成標籤 JSON") el.textContent = "立即推薦";
  });
});

function ensureRecoBar() {
  let bar = document.getElementById("reco-bar");
  if (bar) return bar;

  bar = document.createElement("div");
  bar.id = "reco-bar";
  bar.style.cssText =
    "position:fixed;left:50%;transform:translateX(-50%);bottom:16px;z-index:9999;" +
    "width:min(1080px,92vw);background:#111;border:1px solid rgba(255,255,255,.12);" +
    "border-radius:18px;box-shadow:0 18px 50px rgba(0,0,0,.65);" +
    "padding:12px 12px 10px;display:none;";

  bar.innerHTML =
    '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;">' +
      '<div style="min-width:0;">' +
        '<div id="reco-bar-title" style="font-size:16px;font-weight:700;line-height:1.2;">推薦搭配</div>' +
        '<div id="reco-bar-sub" style="color:rgba(255,255,255,.65);font-size:12px;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:76vw;"></div>' +
      '</div>' +
      '<button id="reco-bar-close" style="flex:0 0 auto;padding:6px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.18);background:#1a1a1a;color:#fff;cursor:pointer;">關閉</button>' +
    '</div>' +
    '<div id="reco-bar-row" style="margin-top:10px;overflow-x:auto;padding-bottom:6px;"></div>';

  document.body.appendChild(bar);
  bar.querySelector("#reco-bar-close").addEventListener("click", () => {
    bar.style.display = "none";
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const el = document.getElementById("reco-bar");
      if (el) el.style.display = "none";
    }
  });

  return bar;
}

function renderRecoRow(recommendations) {
  const wrap = document.createElement("div");
  wrap.style.cssText = "display:flex;gap:12px;width:max-content;";

  recommendations.forEach((rec, i) => {
    const card = document.createElement("div");
    card.style.cssText =
      "flex:0 0 160px;background:#151515;border:1px solid rgba(255,255,255,.10);" +
      "border-radius:16px;padding:10px;";

    const img = document.createElement("img");
    img.alt = rec.image_id || `recommend-${i}`;
    img.loading = "lazy";
    img.style.cssText =
      "width:100%;aspect-ratio:1/1;object-fit:contain;border-radius:12px;background:#f5f5f5;";
    img.src = rec.image_url || `${API_BASE}/upload/${encodeURIComponent(rec.image_id || "")}`;

    const meta = document.createElement("div");
    meta.style.cssText = "margin-top:8px;color:rgba(255,255,255,.78);font-size:12px;";
    meta.textContent = `匹配分數：${rec.match_score ?? "-"}`;

    card.appendChild(img);
    card.appendChild(meta);
    wrap.appendChild(card);
  });

  return wrap;
}

function openRecoBar(title, subText, recommendations, loadingText) {
  const bar = ensureRecoBar();
  bar.querySelector("#reco-bar-title").textContent = title || "推薦搭配";
  bar.querySelector("#reco-bar-sub").textContent = subText || "";

  const row = bar.querySelector("#reco-bar-row");
  row.innerHTML = "";

  if (loadingText) {
    const loading = document.createElement("div");
    loading.style.cssText = "padding:10px;color:rgba(255,255,255,.8);";
    loading.textContent = loadingText;
    row.appendChild(loading);
  } else {
    row.appendChild(renderRecoRow(recommendations || []));
  }

  bar.style.display = "block";
}
