const fmt = (n) => Number(n).toLocaleString("vi-VN");

module.exports = {
  name: "bal",
  aliases: ["money", "xu"],
  description: "Xem số xu hiện tại (của bạn hoặc người được tag/reply)",
  usage: "bal [@tag]",
  cooldown: 3,
  async run({ api, event, usersData, reply, getName }) {
    const mentionIDs = Object.keys(event.mentions || {});
    const targetID = mentionIDs[0] || (event.type === "message_reply" ? event.messageReply?.senderID : null) || event.senderID;
    const user = usersData.get(targetID);
    const name = await getName(api, targetID);
    const isSelf = String(targetID) === String(event.senderID);

    return reply(
      `👛 ${isSelf ? "Số dư của bạn" : `Số dư của ${name}`}: ${fmt(user.money)} xu\n` +
        `🏆 Thắng minigame: ${user.wins} lần\n📅 Điểm danh: ${user.dailyCount} lần`
    );
  },
};
