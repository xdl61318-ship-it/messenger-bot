/**
 * index.js – Khởi động bot Messenger
 *  1. Mở web server Express (giữ bot sống trên Render/Railway)
 *  2. Đọc cookie từ biến môi trường APPSTATE hoặc file appstate.json
 *  3. Nạp lệnh từ thư mục commands/
 *  4. Lắng nghe tin nhắn qua api.listenMqtt và điều phối lệnh / Gemini AI
 */
const fs = require("fs");
const path = require("path");
const express = require("express");
const { login } = require("biar-fca");

const config = require("./config");
const usersData = require("./utils/usersData");
const gemini = require("./utils/gemini");
const { getName } = require("./utils/names");

// ───────────────────────── Chống crash toàn cục ─────────────────────────
process.on("unhandledRejection", (reason) => console.error("[unhandledRejection]", reason));
process.on("uncaughtException", (err) => console.error("[uncaughtException]", err));

// ───────────────────────── 1. Express keep-alive ─────────────────────────
const app = express();
const startedAt = Date.now();
app.get("/", (_req, res) => res.send("Bot is alive!"));
app.get("/health", (_req, res) =>
  res.json({ ok: true, uptime: Math.floor((Date.now() - startedAt) / 1000), loggedIn: Boolean(global.botID) })
);
app.listen(config.PORT, () => console.log(`🌐 Web server chạy ở cổng ${config.PORT}`));

// ───────────────────────── 2. Đọc appstate ─────────────────────────
function loadAppState() {
  const raw = process.env.APPSTATE?.trim();
  if (raw) {
    // Hỗ trợ: JSON string, JSON đã mã hoá base64, hoặc chuỗi cookie "c_user=...; xs=..."
    for (const candidate of [raw, safeBase64(raw)]) {
      if (!candidate) continue;
      try {
        const parsed = JSON.parse(candidate);
        console.log("🔑 Đọc cookie từ biến môi trường APPSTATE");
        return Array.isArray(parsed) ? parsed : parsed.cookies || parsed;
      } catch (_) {}
    }
    if (raw.includes("c_user=")) {
      console.log("🔑 Đọc cookie (dạng chuỗi) từ biến môi trường APPSTATE");
      return raw;
    }
    throw new Error("Biến môi trường APPSTATE không phải JSON hợp lệ.");
  }
  const file = path.join(__dirname, "appstate.json");
  if (!fs.existsSync(file)) {
    throw new Error("Không tìm thấy appstate.json và cũng không có biến môi trường APPSTATE.");
  }
  console.log("🔑 Đọc cookie từ file appstate.json");
  const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
  return Array.isArray(parsed) ? parsed : parsed.cookies || parsed;
}

function safeBase64(str) {
  try {
    return Buffer.from(str, "base64").toString("utf8");
  } catch (_) {
    return null;
  }
}

// ───────────────────────── 3. Nạp lệnh ─────────────────────────
const commands = new Map(); // name/alias -> command module
const commandList = []; // danh sách lệnh duy nhất (cho !help)

function loadCommands() {
  const dir = path.join(__dirname, "commands");
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".js"))) {
    try {
      const cmd = require(path.join(dir, file));
      if (!cmd.name || typeof cmd.run !== "function") {
        console.warn(`⚠️  Bỏ qua ${file}: thiếu name hoặc run()`);
        continue;
      }
      cmd.name = cmd.name.toLowerCase();
      commands.set(cmd.name, cmd);
      for (const alias of cmd.aliases || []) commands.set(alias.toLowerCase(), cmd);
      commandList.push(cmd);
      console.log(`🔧 Đã nạp lệnh: ${config.PREFIX}${cmd.name}`);
    } catch (e) {
      console.error(`❌ Lỗi nạp lệnh ${file}:`, e.message);
    }
  }
}
loadCommands();

// ───────────────────────── Cooldown / anti-spam ─────────────────────────
const cooldowns = new Map(); // `${cmd}:${uid}` -> { until, warned }

/** Trả về số giây còn phải chờ (0 = được dùng) */
function checkCooldown(cmd, uid) {
  if (String(uid) === String(config.ADMIN_ID)) return 0; // admin không bị giới hạn
  const key = `${cmd.name}:${uid}`;
  const now = Date.now();
  const entry = cooldowns.get(key);
  if (entry && entry.until > now) return Math.ceil((entry.until - now) / 1000);
  const seconds = cmd.cooldown ?? config.DEFAULT_COOLDOWN;
  cooldowns.set(key, { until: now + seconds * 1000, warned: false });
  return 0;
}
// dọn Map định kỳ để tránh phình RAM
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of cooldowns) if (v.until < now) cooldowns.delete(k);
}, 60_000).unref();

// ───────────────────────── Tiện ích gửi tin ─────────────────────────
function makeReply(api, event) {
  return async (msg) => {
    try {
      return await api.sendMessage(msg, event.threadID, event.messageID);
    } catch (e) {
      console.error("[sendMessage]", e?.message || e);
      return null;
    }
  };
}

// ───────────────────────── 4. Xử lý tin nhắn ─────────────────────────
async function handleMessage(api, event) {
  if (!["message", "message_reply"].includes(event.type)) return;
  if (String(event.senderID) === String(global.botID)) return;

  const body = (event.body || "").trim();
  const reply = makeReply(api, event);
  const ctx = { api, event, usersData, reply, commands: commandList, config, getName };

  // ── Lệnh có PREFIX ──
  if (body.startsWith(config.PREFIX)) {
    const args = body.slice(config.PREFIX.length).trim().split(/\s+/).filter(Boolean);
    const name = (args.shift() || "").toLowerCase();
    if (!name) return;

    const cmd = commands.get(name);
    if (!cmd) return reply(`❓ Lệnh "${config.PREFIX}${name}" không tồn tại. Gõ ${config.PREFIX}help để xem danh sách.`);

    if (cmd.adminOnly && String(event.senderID) !== String(config.ADMIN_ID)) {
      return reply("⛔ Lệnh này chỉ dành cho admin bot.");
    }

    const wait = checkCooldown(cmd, event.senderID);
    if (wait > 0) {
      const entry = cooldowns.get(`${cmd.name}:${event.senderID}`);
      if (entry && !entry.warned) {
        entry.warned = true; // chỉ nhắc 1 lần để tránh chính bot bị spam
        reply(`⏱️ Từ từ thôi! Chờ ${wait}s nữa mới dùng lại ${config.PREFIX}${cmd.name} nhé.`);
      }
      return;
    }

    try {
      await cmd.run({ ...ctx, args });
    } catch (e) {
      console.error(`❌ Lỗi khi chạy lệnh ${cmd.name}:`, e);
      reply(`❌ Lệnh ${config.PREFIX}${cmd.name} gặp lỗi: ${e?.message || e}`);
    }
    return;
  }

  // ── Listener không cần prefix (vd: đoán số) ──
  for (const cmd of commandList) {
    if (typeof cmd.handleEvent !== "function") continue;
    try {
      if (await cmd.handleEvent(ctx)) return; // true = tin nhắn đã được xử lý
    } catch (e) {
      console.error(`❌ Lỗi handleEvent của ${cmd.name}:`, e);
    }
  }

  // ── Gemini: tag @bot, reply bot, hoặc chat riêng ──
  const botID = String(global.botID);
  const mentioned = event.mentions && Object.keys(event.mentions).includes(botID);
  const repliedToBot = event.type === "message_reply" && String(event.messageReply?.senderID) === botID;
  const isDM = event.isGroup === false && config.AI_REPLY_IN_DM;
  if (!(mentioned || repliedToBot || isDM)) return;

  let text = body;
  if (mentioned) text = text.replace(event.mentions[botID], "").trim();
  if (!text) return reply(`Gọi ${config.BOT_NAME} có gì hông? 👀`);

  try {
    api.sendTypingIndicator?.(true, event.threadID)?.catch?.(() => {});
    const senderName = await getName(api, event.senderID);
    const answer = await gemini.ask(event.threadID, text, senderName);
    await reply(answer.slice(0, 19000)); // Messenger giới hạn ~20k ký tự
  } catch (e) {
    console.error("[Gemini]", e?.message || e);
    reply(`🤖 AI đang lỗi: ${e?.message || e}`);
  }
}

// ───────────────────────── Chuẩn hoá api.sendMessage ─────────────────────────
// Hỗ trợ cả Promise lẫn callback (err, info), ưu tiên gửi text qua MQTT (/ls_req) rồi fallback sang HTTP
function patchSendMessage(api) {
  const httpSend = api.sendMessage.bind(api);
  const mqttSend = typeof api.sendMessageMqtt === "function" ? api.sendMessageMqtt.bind(api) : null;

  api.sendMessage = async (msg, threadID, replyToMessage, callback) => {
    let cb = typeof callback === "function" ? callback : null;
    let replyId = replyToMessage;
    if (typeof replyToMessage === "function") {
      cb = replyToMessage;
      replyId = undefined;
    }

    const isPlainText =
      typeof msg === "string" ||
      (msg &&
        typeof msg === "object" &&
        !msg.attachment &&
        !msg.mentions &&
        !msg.location &&
        !msg.url &&
        !msg.sticker &&
        !msg.emoji);

    try {
      let res;
      if (isPlainText && mqttSend) {
        try {
          res = await mqttSend(msg, threadID, replyId);
          if (!res) throw new Error("MQTT trả về null (1545012/transient)");
        } catch (mqttErr) {
          console.warn("[sendMessage] MQTT lỗi, chuyển sang HTTP:", mqttErr?.message || mqttErr);
          res = await httpSend(msg, threadID, replyId);
        }
      } else {
        res = await httpSend(msg, threadID, replyId);
      }
      if (cb) cb(null, res);
      return res;
    } catch (err) {
      if (cb) {
        cb(err);
        return null;
      }
      throw err;
    }
  };
}

// ───────────────────────── Đăng nhập ─────────────────────────
function start() {
  let appState;
  try {
    appState = loadAppState();
  } catch (e) {
    console.error("❌", e.message);
    console.error("   → Web server vẫn chạy, hãy cấu hình cookie rồi khởi động lại.");
    return;
  }

  console.log("⏳ Đang đăng nhập Facebook (biar-fca)...");
  login(
    { appState },
    {
      online: true,
      updatePresence: true,
      selfListen: false,
      listenEvents: true,
      autoReconnect: true,
      autoMarkDelivery: false,
      autoMarkRead: false,
    },
    (err, api) => {
      if (err) {
        console.error("❌ Đăng nhập thất bại (cookie hết hạn/sai?):", err?.error || err?.message || err);
        return;
      }
      patchSendMessage(api);
      global.botID = api.getCurrentUserID();
      console.log(`✅ Đăng nhập thành công! Bot UID: ${global.botID}`);

      api.listenMqtt((listenErr, event) => {
        if (listenErr) return console.error("[listenMqtt]", listenErr?.error || listenErr?.message || listenErr);
        if (!event) return;
        console.log("Nhận event:", event?.type, "|", event?.body);
        handleMessage(api, event).catch((e) => console.error("[handleMessage]", e));
      });

      const testUID = process.env.TEST_UID || config.ADMIN_ID;
      if (testUID && !testUID.startsWith("DAN_UID")) {
        setTimeout(() => {
          console.log(`📨 Đang gửi tin nhắn test tới UID ${testUID}...`);
          api.sendMessage("Bot test gửi tin nhắn!", testUID, (sendErr) => {
            if (sendErr) console.error("❌ Gửi thử thất bại:", sendErr);
            else console.log("✅ Gửi thử thành công!");
          });
        }, 3000);
      } else {
        console.warn("⚠️  Bạn chưa đặt ADMIN_ID (config.js hoặc biến môi trường Render) nên chưa thể gửi tin nhắn test.");
      }
    }
  );
}

start();
