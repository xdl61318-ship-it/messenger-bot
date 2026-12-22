module.exports = {
  name: "help",
  aliases: ["menu"],
  description: "Xem danh sách lệnh hoặc chi tiết 1 lệnh",
  usage: "help [tên lệnh]",
  cooldown: 3,
  async run({ args, reply, commands, config }) {
    const p = config.PREFIX;

    if (args[0]) {
      const q = args[0].toLowerCase().replace(p, "");
      const cmd = commands.find((c) => c.name === q || (c.aliases || []).includes(q));
      if (!cmd) return reply(`❓ Không có lệnh "${q}".`);
      return reply(
        `📖 ${p}${cmd.name}\n` +
          `• Mô tả: ${cmd.description || "Không có"}\n` +
          `• Cách dùng: ${p}${cmd.usage || cmd.name}\n` +
          `• Cooldown: ${cmd.cooldown ?? config.DEFAULT_COOLDOWN}s` +
          (cmd.aliases?.length ? `\n• Tên khác: ${cmd.aliases.map((a) => p + a).join(", ")}` : "") +
          (cmd.adminOnly ? "\n• 🔒 Chỉ admin" : "")
      );
    }

    const lines = [...commands]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((c) => `• ${p}${c.name}: ${c.description || ""}`);

    return reply(
      `📜 DANH SÁCH LỆNH (${commands.length})\n${lines.join("\n")}\n\n` +
        `💬 Tag @${config.BOT_NAME} hoặc reply tin nhắn của bot để chat với AI.\n` +
        `👉 ${p}help <lệnh> để xem chi tiết.`
    );
  },
};
