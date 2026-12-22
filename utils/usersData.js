/**
 * Lưu dữ liệu người dùng đơn giản vào data/users.json theo senderID.
 * - Dữ liệu được giữ trong RAM, ghi xuống đĩa có debounce + ghi atomic (tmp → rename)
 *   để tránh hỏng file khi bot bị tắt giữa chừng.
 */
const fs = require("fs");
const path = require("path");
const config = require("../config");

const DATA_DIR = path.join(__dirname, "..", "data");
const FILE = path.join(DATA_DIR, "users.json");

let users = {};
let saveTimer = null;

function load() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(FILE)) fs.writeFileSync(FILE, "{}");
    const raw = fs.readFileSync(FILE, "utf8").trim();
    users = raw ? JSON.parse(raw) : {};
  } catch (e) {
    console.error("[usersData] Không đọc được users.json, dùng dữ liệu rỗng:", e.message);
    users = {};
  }
}

function saveNow() {
  try {
    const tmp = FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(users, null, 2));
    fs.renameSync(tmp, FILE);
  } catch (e) {
    console.error("[usersData] Lỗi ghi users.json:", e.message);
  }
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 1000);
}

function defaultUser() {
  return { name: null, money: config.START_MONEY, wins: 0, dailyCount: 0, lastDaily: 0 };
}

/** Lấy (và tự tạo nếu chưa có) dữ liệu của 1 user */
function get(id) {
  id = String(id);
  if (!users[id]) {
    users[id] = defaultUser();
    save();
  }
  // bổ sung field thiếu nếu file cũ (sửa tại chỗ để các tham chiếu cũ vẫn đúng)
  const u = users[id];
  for (const [k, v] of Object.entries(defaultUser())) if (u[k] === undefined) u[k] = v;
  return u;
}

/** Cập nhật một phần dữ liệu */
function set(id, patch) {
  const u = get(id);
  Object.assign(u, patch);
  save();
  return u;
}

/** Cộng/trừ xu (amount âm để trừ). Không cho âm tiền. */
function addMoney(id, amount) {
  const u = get(id);
  u.money = Math.max(0, Math.floor(u.money + amount));
  save();
  return u.money;
}

function addWin(id, n = 1) {
  const u = get(id);
  u.wins += n;
  save();
  return u.wins;
}

function getAll() {
  return users;
}

load();

// Ghi ngay khi tiến trình tắt (Render gửi SIGTERM khi redeploy)
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.once(sig, () => {
    saveNow();
    process.exit(0);
  });
}

module.exports = { get, set, addMoney, addWin, getAll, save, saveNow };
