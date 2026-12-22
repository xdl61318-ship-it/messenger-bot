const gemini = require("../utils/gemini");

module.exports = {
  name: "reset",
  description: "Xoá lịch sử hội thoại AI của nhóm này",
  usage: "reset",
  cooldown: 5,
  async run({ event, reply }) {
    const had = gemini.reset(event.threadID);
    return reply(had ? "🧹 Đã xoá lịch sử trò chuyện AI của nhóm này!" : "🧹 Nhóm này chưa có lịch sử trò chuyện nào.");
  },
};
