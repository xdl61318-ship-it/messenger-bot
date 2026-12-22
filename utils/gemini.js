/**
 * Chat/roleplay bằng Gemini (@google/genai), lịch sử hội thoại lưu theo threadID (trong RAM).
 */
const { GoogleGenAI } = require("@google/genai");
const config = require("../config");

let ai = null;
const histories = new Map(); // threadID -> [{ role, parts: [{ text }] }]
const queues = new Map(); // threadID -> Promise (xếp hàng để lịch sử không bị lẫn thứ tự)

function getClient() {
  if (!config.GEMINI_API_KEY) {
    throw new Error("Chưa cấu hình GEMINI_API_KEY (đặt trong biến môi trường).");
  }
  if (!ai) ai = new GoogleGenAI({ apiKey: config.GEMINI_API_KEY });
  return ai;
}

async function askOnce(threadID, text, senderName) {
  const client = getClient();
  const history = histories.get(threadID) || [];
  const userContent = { role: "user", parts: [{ text: senderName ? `${senderName}: ${text}` : text }] };

  const res = await client.models.generateContent({
    model: config.GEMINI_MODEL,
    contents: [...history, userContent],
    config: { systemInstruction: config.BOT_PERSONA, temperature: 0.9 },
  });

  const answer = (res.text || "").trim();
  if (!answer) throw new Error("Gemini không trả về nội dung (có thể bị bộ lọc an toàn chặn).");

  history.push(userContent, { role: "model", parts: [{ text: answer }] });
  // Giữ tối đa N lượt (mỗi lượt = 2 phần tử user + model)
  const max = config.GEMINI_MAX_HISTORY * 2;
  if (history.length > max) history.splice(0, history.length - max);
  histories.set(threadID, history);
  return answer;
}

/** Hỏi Gemini, tự xếp hàng theo từng nhóm */
function ask(threadID, text, senderName) {
  const prev = queues.get(threadID) || Promise.resolve();
  const next = prev.catch(() => {}).then(() => askOnce(threadID, text, senderName));
  queues.set(threadID, next);
  next.finally(() => {
    if (queues.get(threadID) === next) queues.delete(threadID);
  }).catch(() => {});
  return next;
}

function reset(threadID) {
  const had = histories.has(threadID);
  histories.delete(threadID);
  return had;
}

module.exports = { ask, reset };
