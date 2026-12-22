module.exports = {
  name: "ping",
  description: "Kiểm tra bot còn sống và độ trễ",
  usage: "ping",
  cooldown: 3,
  async run({ api, event, reply }) {
    const start = Date.now();
    const ts = Number(event.timestamp);
    const receiveLag = Number.isFinite(ts) && ts > 0 ? Math.max(0, start - ts) : null;
    const up = process.uptime();
    const uptime = `${Math.floor(up / 3600)}h ${Math.floor((up % 3600) / 60)}m ${Math.floor(up % 60)}s`;
    const ram = (process.memoryUsage().rss / 1024 / 1024).toFixed(1);

    await reply(
      `🏓 Pong!\n` +
        (receiveLag !== null ? `📶 Độ trễ nhận tin: ${receiveLag}ms\n` : "") +
        `⏱️ Uptime: ${uptime}\n💾 RAM: ${ram}MB`
    );
    console.log(`[ping] gửi phản hồi mất ${Date.now() - start}ms (thread ${event.threadID})`);
  },
};
