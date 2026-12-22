/**
 * Cấu hình bot. Mọi giá trị đều có thể ghi đè bằng biến môi trường
 * (Render / Railway → Environment Variables) để không phải sửa code.
 */
const toInt = (v, def) => (Number.isFinite(Number(v)) && v !== "" && v != null ? Number(v) : def);

module.exports = {
  // ===== Cơ bản =====
  PREFIX: process.env.PREFIX || "!",
  // 👉 Dán UID nick chính của bạn vào đây (hoặc đặt biến môi trường ADMIN_ID)
  ADMIN_ID: process.env.ADMIN_ID || "DAN_UID_NICK_CHINH_CUA_BAN_VAO_DAY",
  BOT_NAME: process.env.BOT_NAME || "Mimi",
  PORT: toInt(process.env.PORT, 3000),

  // Cooldown mặc định (giây) nếu file lệnh không khai báo
  DEFAULT_COOLDOWN: toInt(process.env.DEFAULT_COOLDOWN, 3),

  // ===== Kinh tế ảo =====
  START_MONEY: toInt(process.env.START_MONEY, 1000), // số xu khi user mới xuất hiện
  DAILY_REWARD: toInt(process.env.DAILY_REWARD, 500), // xu cơ bản mỗi lần điểm danh
  DAILY_BONUS_MAX: toInt(process.env.DAILY_BONUS_MAX, 300), // thưởng ngẫu nhiên thêm 0..N
  DOANSO_REWARD: toInt(process.env.DOANSO_REWARD, 300), // thưởng đoán số đúng
  DOANSO_TIMEOUT_MIN: toInt(process.env.DOANSO_TIMEOUT_MIN, 5), // game tự kết thúc sau N phút
  TAIXIU_MIN_BET: toInt(process.env.TAIXIU_MIN_BET, 10),

  // ===== Gemini AI =====
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || "",
  GEMINI_MODEL: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  GEMINI_MAX_HISTORY: toInt(process.env.GEMINI_MAX_HISTORY, 20), // số lượt hỏi-đáp giữ lại mỗi nhóm
  AI_REPLY_IN_DM: (process.env.AI_REPLY_IN_DM || "true") === "true", // chat riêng: trả lời mọi tin không phải lệnh
  BOT_PERSONA:
    process.env.BOT_PERSONA ||
    "Bạn là Mimi, một cô bạn thân dễ thương, hài hước, nói tiếng Việt tự nhiên kiểu Gen Z trong nhóm chat Messenger. " +
      "Trả lời ngắn gọn (1-4 câu), có thể dùng emoji vừa phải, không dùng markdown (không **, không #). " +
      "Mỗi tin nhắn người dùng có dạng 'Tên: nội dung' để bạn biết ai đang nói.",

  // ===== Phát nhạc =====
  SING_MAX_DURATION: toInt(process.env.SING_MAX_DURATION, 600), // giây (10 phút)
  SING_MAX_BYTES: toInt(process.env.SING_MAX_BYTES, 25 * 1024 * 1024), // 25MB
  SING_DOWNLOAD_TIMEOUT: toInt(process.env.SING_DOWNLOAD_TIMEOUT, 120), // giây
  SING_MAX_CONCURRENT: toInt(process.env.SING_MAX_CONCURRENT, 1), // số bài tải cùng lúc (tiết kiệm RAM Render)
  YT_COOKIE: process.env.YT_COOKIE || "", // tuỳ chọn: cookie YouTube nếu IP Render bị chặn bot
  YTDLP_PATH: process.env.YTDLP_PATH || "yt-dlp", // dùng làm phương án dự phòng nếu có cài
};
