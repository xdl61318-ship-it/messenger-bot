const fmt = (n) => Number(n).toLocaleString("vi-VN");
const DICE = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];

function parseChoice(s = "") {
  const v = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (["tai", "t", "big"].includes(v)) return "tai";
  if (["xiu", "x", "small"].includes(v)) return "xiu";
  return null;
}

module.exports = {
  name: "taixiu",
  aliases: ["tx"],
  description: "Tung 3 xúc xắc cược Tài (11-17) / Xỉu (4-10)",
  usage: "taixiu <tai/xiu> <số xu | all>",
  cooldown: 5,
  async run({ event, args, usersData, reply, config }) {
    const p = config.PREFIX;
    const choice = parseChoice(args[0]);
    if (!choice || !args[1]) {
      return reply(`🎲 Cách chơi: ${p}taixiu <tai/xiu> <số xu | all>\nVD: ${p}taixiu tai 100\n• Tài: 11-17 | Xỉu: 4-10 | Bộ ba (bão) nhà cái ăn hết.`);
    }

    const user = usersData.get(event.senderID);
    const bet = ["all", "allin", "hết"].includes(args[1].toLowerCase()) ? user.money : parseInt(args[1].replace(/[.,]/g, ""), 10);

    if (!Number.isInteger(bet) || bet <= 0) return reply("❌ Số xu cược không hợp lệ.");
    if (bet < config.TAIXIU_MIN_BET) return reply(`❌ Cược tối thiểu ${fmt(config.TAIXIU_MIN_BET)} xu.`);
    if (bet > user.money) return reply(`❌ Bạn không đủ xu! Số dư: ${fmt(user.money)} xu. Dùng ${p}daily để nhận thêm.`);

    const dice = Array.from({ length: 3 }, () => 1 + Math.floor(Math.random() * 6));
    const total = dice.reduce((a, b) => a + b, 0);
    const triple = dice[0] === dice[1] && dice[1] === dice[2];
    const result = total >= 11 ? "tai" : "xiu";
    const win = !triple && result === choice;

    const money = usersData.addMoney(event.senderID, win ? bet : -bet);
    if (win) usersData.addWin(event.senderID);

    const label = (r) => (r === "tai" ? "TÀI" : "XỈU");
    return reply(
      `🎲 ${dice.map((d) => DICE[d]).join(" ")}  →  ${dice.join(" + ")} = ${total}\n` +
        (triple ? `🌪️ BÃO ${dice[0]}! Nhà cái ăn hết.\n` : `📢 Kết quả: ${label(result)} (bạn chọn ${label(choice)})\n`) +
        (win ? `🎉 Thắng +${fmt(bet)} xu!` : `💸 Thua -${fmt(bet)} xu!`) +
        `\n👛 Số dư: ${fmt(money)} xu`
    );
  },
};
