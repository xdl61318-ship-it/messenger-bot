/**
 * Lấy tên người dùng (có cache trong usersData) – tương thích nhiều bản fca:
 *  - ws3-fca: getUserInfo(id) → { name, ... }
 *  - fca cũ : getUserInfo(id) → { [id]: { name, ... } }
 */
const usersData = require("./usersData");

const withTimeout = (p, ms) =>
  Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);

async function getName(api, id) {
  id = String(id);
  const cached = usersData.get(id).name;
  if (cached && cached !== "Facebook User") return cached;
  try {
    const info = await withTimeout(Promise.resolve(api.getUserInfo(id)), 8000);
    const name = info?.name || info?.[id]?.name || null;
    if (name) {
      usersData.set(id, { name });
      return name;
    }
  } catch (_) {
    /* bỏ qua – dùng fallback */
  }
  return cached || `User ${id.slice(-4)}`;
}

module.exports = { getName };
