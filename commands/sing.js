const fs = require("fs");
const yt = require("../utils/youtube");

let active = 0; // số bài đang tải (giới hạn để tiết kiệm RAM Render)
const busyThreads = new Set();

module.exports = {
  name: "sing",
  aliases: ["nhac", "play"],
  description: "Tìm & gửi file nhạc từ YouTube (≤10 phút, ≤25MB)",
  usage: "sing <tên bài hát>",
  cooldown: 5,
  async run({ api, event, args, reply, config }) {
    const query = args.join(" ").trim();
    if (!query) return reply(`🎵 Cách dùng: ${config.PREFIX}sing <tên bài hát>\nVD: ${config.PREFIX}sing nơi này có anh`);

    if (busyThreads.has(event.threadID)) return reply("⏳ Nhóm này đang có bài đang tải, đợi xíu nhé!");
    if (active >= config.SING_MAX_CONCURRENT) return reply("⏳ Bot đang bận tải bài cho nhóm khác, thử lại sau vài giây nhé!");

    active++;
    busyThreads.add(event.threadID);
    let dl = null;
    try {
      const video = await yt.search(query);
      await reply(`🔎 Tìm thấy: ${video.title} (${video.timestamp})\n⏳ Đang tải audio...`);

      dl = await yt.downloadAudio(video);

      await api.sendMessage(
        {
          body:
            `🎶 ${video.title}\n` +
            `👤 ${video.author?.name || "Không rõ"} • ⏱️ ${video.timestamp} • 📦 ${yt.fmtMB(dl.size)}\n` +
            `🔗 ${video.url}`,
          attachment: fs.createReadStream(dl.file),
        },
        event.threadID,
        event.messageID
      );
    } catch (e) {
      if (e instanceof yt.UserError) return reply(e.message);
      console.error("[sing]", e);
      const msg = String(e?.message || e);
      if (/upload|attachment|too large|1545/i.test(msg)) return reply("📤 Messenger từ chối file (có thể quá lớn). Thử bài ngắn hơn nhé.");
      return reply(`❌ Không phát được bài này: ${msg.slice(0, 200)}`);
    } finally {
      dl?.cleanup(); // luôn xoá file tạm, kể cả khi gửi lỗi
      active--;
      busyThreads.delete(event.threadID);
    }
  },
};
