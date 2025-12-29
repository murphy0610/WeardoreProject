/*
 * server.js：Express + OpenAI API 代理
 * 使用 Node 18 內建的 fetch。
 */
const express = require("express");
const dotenv = require("dotenv");

dotenv.config();

const app = express();

app.use(express.json());
app.use(express.static(".")); // 提供 index.html 等靜態檔案

app.post("/api/chat", async (req, res) => {
  try {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return res
        .status(500)
        .json({ text: "尚未在 .env 設定 OPENAI_API_KEY。" });
    }

    const payload = {
      model: "gpt-4.1-mini",
      messages: req.body.messages || [],
      temperature: 0.7
    };

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + apiKey
      },
      body: JSON.stringify(payload)
    });

    const result = await response.json();

    if (!response.ok) {
      const msg = result.error?.message || "OpenAI API 發生未知錯誤。";
      return res.status(500).json({ text: "OpenAI API 錯誤：" + msg });
    }

    const text =
      result.choices?.[0]?.message?.content || "（沒有拿到 GPT 回覆）";
    res.json({ text });
  } catch (err) {
    console.error("❌ Server error:", err);
    res
      .status(500)
      .json({ text: "後端錯誤，請檢查 server.js 或網路連線。" });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log("後端啟動在 http://localhost:" + PORT);
});
