# 🤖 Messenger Bot (biar-fca + Express + Gemini)

Bot chat Messenger dùng **`biar-fca`** (bản fork mới nhất của `ws3-fca`), kiến trúc **Command Handler dạng module**: minigame, kinh tế ảo, chat AI Gemini, phát nhạc YouTube. Có sẵn web server Express để giữ bot sống trên Render/Railway.

## 📁 Cấu trúc

```
messenger-bot/
├── index.js            # Express keep-alive, đọc cookie, nạp lệnh, listenMqtt, điều phối
├── config.js           # PREFIX, ADMIN_ID, giới hạn... (ghi đè được bằng biến môi trường)
├── commands/           # Mỗi lệnh 1 file
│   ├── help.js  ping.js  reset.js
│   ├── daily.js bal.js   taixiu.js doanso.js top.js
│   └── sing.js
├── utils/
│   ├── usersData.js    # Đọc/ghi data/users.json (debounce + ghi atomic)
│   ├── gemini.js       # Chat AI, lịch sử theo threadID
│   ├── youtube.js      # Tìm + tải audio có giới hạn thời lượng/dung lượng
│   └── names.js        # Lấy tên người dùng (có cache)
├── data/users.json     # Tự tạo khi chạy: { senderID: { money, wins, dailyCount, lastDaily, name } }
└── cache/              # File nhạc tạm (tự xoá sau khi gửi)
```

## 🚀 Chạy local

```bash
npm install
# Đặt cookie vào appstate.json (đã được .gitignore)
export ADMIN_ID=1000xxxxxxxxxxx   # UID nick chính của bạn
export GEMINI_API_KEY=xxxxx        # https://aistudio.google.com/apikey
npm start
```

Mở `http://localhost:3000/` → thấy `Bot is alive!`.

## ☁️ Deploy Render / Railway

1. Push code lên GitHub (**không** có `appstate.json` – đã nằm trong `.gitignore`).
2. Render → New **Web Service** → Build: `npm install` · Start: `npm start`.
3. Thêm biến môi trường:

| Biến | Bắt buộc | Ghi chú |
|---|---|---|
| `APPSTATE` | ✅ | Toàn bộ nội dung appstate.json (JSON 1 dòng). Hỗ trợ cả base64 hoặc chuỗi cookie `c_user=...; xs=...` |
| `ADMIN_ID` | ✅ | UID nick chính (admin không bị cooldown, được huỷ game của người khác) |
| `GEMINI_API_KEY` | ✅ cho AI | Khoá Gemini API |
| `GEMINI_MODEL` | | Mặc định `gemini-3.5-flash-lite` |
| `BOT_NAME`, `BOT_PERSONA` | | Tên & tính cách khi roleplay |
| `PREFIX` | | Mặc định `!` |

> ⚠️ Gói free của Render tự ngủ sau ~15 phút không có request HTTP. Dùng UptimeRobot / cron-job.org ping URL `/` mỗi 5–10 phút. Ổ đĩa Render free **không bền vững**: `data/users.json` sẽ reset khi redeploy/restart (muốn lưu lâu dài hãy gắn Persistent Disk hoặc chuyển sang DB).

## 💬 Lệnh

| Lệnh | Mô tả | Cooldown |
|---|---|---|
| `!help [lệnh]` | Tự liệt kê mọi lệnh trong `commands/` | 3s |
| `!ping` | Pong! + độ trễ, uptime, RAM | 3s |
| `!daily` | Điểm danh nhận 500 + (0–300) xu mỗi 24h | 5s |
| `!bal [@tag]` | Xem số xu, số lần thắng, số lần điểm danh | 3s |
| `!taixiu <tai/xiu> <xu\|all>` | 3 xúc xắc: Tài 11–17, Xỉu 4–10, bão = nhà cái ăn | 5s |
| `!doanso` / `!doanso stop` | Bot chọn số 1–100, gửi số trực tiếp để đoán (có gợi ý cao/thấp), đúng +300 xu | 5s |
| `!top` | Top 5 nhiều xu nhất + hạng của bạn | 5s |
| `!sing <tên bài>` | Tìm YouTube, gửi file audio (≤10 phút, ≤25MB), xoá file tạm ngay sau khi gửi | 5s |
| `!reset` | Xoá lịch sử chat AI của nhóm | 5s |
| **Tag @bot / reply bot** | Chat/roleplay bằng Gemini (chat riêng thì trả lời mọi tin) | – |

## ➕ Thêm lệnh mới

Tạo file `commands/tenlenh.js`, khởi động lại là xong (help tự cập nhật):

```js
module.exports = {
  name: "hello",
  aliases: ["hi"],          // tuỳ chọn
  description: "Chào hỏi",
  usage: "hello",
  cooldown: 3,              // giây
  adminOnly: false,         // tuỳ chọn
  async run({ api, event, args, usersData, reply }) {
    await reply("Xin chào 👋");
  },
  // tuỳ chọn: nhận mọi tin nhắn không có prefix, return true nếu đã xử lý
  // async handleEvent({ api, event, usersData, reply }) { return false; }
};
```

Mọi lệnh đều chạy trong `try/catch` → 1 lệnh lỗi chỉ báo lỗi vào nhóm, không làm sập bot. Ngoài ra có bắt `unhandledRejection` / `uncaughtException` toàn cục.

## 🎵 Ghi chú về `!sing`

- Dùng `yt-search` để tìm, `@distube/ytdl-core` để tải (ưu tiên định dạng `.m4a`), kiểm tra dung lượng cả trước và **trong lúc tải** (vượt 25MB là huỷ ngay).
- Nếu YouTube chặn ytdl-core và máy có `yt-dlp` (hoặc đặt `YTDLP_PATH`), bot tự dùng yt-dlp làm dự phòng.
- Giới hạn 1 bài tải cùng lúc (`SING_MAX_CONCURRENT`) để không tràn RAM gói free.
- YouTube thường chặn IP datacenter (Render/Railway). Nếu báo "YouTube chặn tải", hãy `npm update @distube/ytdl-core` hoặc thử lại sau. Muốn có thêm phương án dự phòng trên Render, đặt Build Command: `npm install && pip install yt-dlp` (yt-dlp sẽ được dùng tự động nếu có trong PATH).
- `@distube/ytdl-core` v5 là ESM-only → cần **Node ≥ 22.22.2** (đã khai báo trong `engines` và `.node-version`, Render tự đọc).

> ⚠️ Bot dùng cookie tài khoản thật qua API không chính thức – có rủi ro Facebook checkpoint/khoá nick. Nên dùng nick phụ cho bot.
