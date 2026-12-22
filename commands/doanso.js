const fmt = (n) => Number(n).toLocaleString("vi-VN");

// Trạng thái game theo threadID: { number, startedBy, attempts, timer, startedAt }
const games = new Map();

module.exports = {
  name: "doanso",
  aliases: ["guess"],
  description: "Bot chọn số 1-100, ai đoán đúng trước nhận thưởng xu",
  usage: "doanso | doanso stop",
  cooldown: 5,

  async run({ api, event, args, reply, config }) {
    const { threadID } = event;
    const p = config.PREFIX;

    if (["stop", "huy", "end"].includes((args[0] || "").toLowerCase())) {
      const g = games.get(threadID);
      if (!g) return reply("ℹ️ Nhóm này không có game đoán số nào đang chạy.");
      const isOwner = String(g.startedBy) === String(event.senderID) || String(event.senderID) === String(config.ADMIN_ID);
      if (!isOwner) return reply("⛔ Chỉ người tạo game hoặc admin mới được huỷ.");
      clearTimeout(g.timer);
      games.delete(threadID);
      return reply(`🛑 Đã huỷ game. Số bí mật là ${g.number}.`);
    }

    if (games.has(threadID)) {
      const g = games.get(threadID);
      return reply(`🎯 Đang có game rồi! Hãy gửi một số từ 1-100. (đã đoán ${g.attempts} lần)`);
    }

    const game = {
      number: 1 + Math.floor(Math.random() * 100),
      startedBy: event.senderID,
      attempts: 0,
      startedAt: Date.now(),
    };
    game.timer = setTimeout(() => {
      if (games.get(threadID) !== game) return;
      games.delete(threadID);
      Promise.resolve()
        .then(() => api.sendMessage(`⌛ Hết giờ! Không ai đoán trúng. Số bí mật là ${game.number}.`, threadID))
        .catch((e) => console.error("[doanso]", e?.message || e));
    }, config.DOANSO_TIMEOUT_MIN * 60 * 1000);
    games.set(threadID, game);

    return reply(
      `🎯 GAME ĐOÁN SỐ BẮT ĐẦU!\nMình đã chọn 1 số từ 1 đến 100.\n` +
        `👉 Gửi trực tiếp con số vào nhóm (không cần ${p}). Ai đúng trước nhận ${fmt(config.DOANSO_REWARD)} xu!\n` +
        `⏰ Thời gian: ${config.DOANSO_TIMEOUT_MIN} phút. Huỷ: ${p}doanso stop`
    );
  },

  /** Được index.js gọi cho mọi tin nhắn không có prefix. Trả true nếu đã xử lý. */
  async handleEvent({ api, event, usersData, reply, config, getName }) {
    const game = games.get(event.threadID);
    if (!game) return false;

    const text = (event.body || "").trim();
    if (!/^\d{1,3}$/.test(text)) return false;
    const guess = Number(text);
    if (guess < 1 || guess > 100) return false;

    game.attempts++;
    if (guess === game.number) {
      clearTimeout(game.timer);
      games.delete(event.threadID);
      const money = usersData.addMoney(event.senderID, config.DOANSO_REWARD);
      usersData.addWin(event.senderID);
      const name = await getName(api, event.senderID);
      await reply(
        `🎉 CHÍNH XÁC! ${name} đã đoán đúng số ${game.number} sau ${game.attempts} lượt đoán của cả nhóm!\n` +
          `💰 +${fmt(config.DOANSO_REWARD)} xu → Số dư: ${fmt(money)} xu`
      );
    } else {
      await reply(guess < game.number ? `🔼 ${guess} nhỏ quá, cao lên!` : `🔽 ${guess} lớn quá, thấp xuống!`);
    }
    return true;
  },
};
