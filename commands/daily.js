const fmt = (n) => Number(n).toLocaleString("vi-VN");
const DAY = 24 * 60 * 60 * 1000;

module.exports = {
  name: "daily",
  aliases: ["diemdanh"],
  description: "Điểm danh nhận xu mỗi 24 giờ",
  usage: "daily",
  cooldown: 5,
  async run({ event, usersData, reply, config }) {
    const user = usersData.get(event.senderID);
    const now = Date.now();
    const next = (user.lastDaily || 0) + DAY;

    if (now < next) {
      const left = next - now;
      const h = Math.floor(left / 3600000);
      const m = Math.floor((left % 3600000) / 60000);
      return reply(`⏳ Bạn đã điểm danh rồi! Quay lại sau ${h} giờ ${m} phút nhé.`);
    }

    const bonus = Math.floor(Math.random() * (config.DAILY_BONUS_MAX + 1));
    const reward = config.DAILY_REWARD + bonus;
    usersData.set(event.senderID, { lastDaily: now, dailyCount: user.dailyCount + 1 });
    const money = usersData.addMoney(event.senderID, reward);

    return reply(
      `📅 Điểm danh thành công! (lần thứ ${user.dailyCount})\n` +
        `💰 +${fmt(reward)} xu (${fmt(config.DAILY_REWARD)} + thưởng ${fmt(bonus)})\n` +
        `👛 Số dư: ${fmt(money)} xu`
    );
  },
};
