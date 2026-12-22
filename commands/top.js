const fmt = (n) => Number(n).toLocaleString("vi-VN");
const MEDALS = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣"];

module.exports = {
  name: "top",
  aliases: ["rank"],
  description: "Bảng xếp hạng top 5 người nhiều xu nhất",
  usage: "top",
  cooldown: 5,
  async run({ api, event, usersData, reply, getName }) {
    const all = Object.entries(usersData.getAll()).filter(([id]) => id !== String(global.botID));
    if (!all.length) return reply("📭 Chưa có ai trong bảng xếp hạng.");

    const sorted = all.sort((a, b) => b[1].money - a[1].money);
    const top5 = sorted.slice(0, 5);
    const names = await Promise.all(top5.map(([id]) => getName(api, id)));

    const lines = top5.map(([id, u], i) => `${MEDALS[i]} ${names[i]} — ${fmt(u.money)} xu (🏆${u.wins})`);
    const myRank = sorted.findIndex(([id]) => id === String(event.senderID)) + 1;

    return reply(
      `🏆 TOP 5 ĐẠI GIA 🏆\n${lines.join("\n")}` +
        (myRank > 0 ? `\n\n📍 Hạng của bạn: #${myRank}/${sorted.length}` : "")
    );
  },
};
