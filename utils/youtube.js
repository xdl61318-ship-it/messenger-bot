/**
 * Tìm & tải audio YouTube với giới hạn thời lượng / dung lượng.
 *  - Ưu tiên @distube/ytdl-core (thuần Node, không cần cài thêm gì trên Render)
 *  - Dự phòng: yt-dlp nếu máy có cài (YTDLP_PATH)
 */
const fs = require("fs");
const path = require("path");
const { spawn, spawnSync } = require("child_process");
const yts = require("yt-search");
const config = require("../config");

const CACHE_DIR = path.join(__dirname, "..", "cache");

// Dọn file tạm còn sót lại từ lần chạy trước
try {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  for (const f of fs.readdirSync(CACHE_DIR)) fs.rmSync(path.join(CACHE_DIR, f), { force: true });
} catch (_) {}

class UserError extends Error {} // lỗi "thân thiện" – hiển thị nguyên văn cho người dùng

const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const fmtMB = (b) => (b / 1024 / 1024).toFixed(1) + "MB";

/** Tìm video phù hợp: ưu tiên kết quả đầu, bỏ qua livestream & bài quá dài */
async function search(query) {
  const res = await yts(query);
  const videos = (res.videos || []).slice(0, 8);
  if (!videos.length) throw new UserError(`🔍 Không tìm thấy bài nào cho "${query}".`);

  const ok = videos.find((v) => v.seconds > 0 && v.seconds <= config.SING_MAX_DURATION);
  if (!ok) {
    const first = videos[0];
    throw new UserError(
      `⏱️ Bài "${first.title}" dài ${first.timestamp || "?"} – vượt giới hạn ${fmtTime(config.SING_MAX_DURATION)}.\n` +
        `Thử từ khoá cụ thể hơn (vd: thêm "audio", "lyrics") nhé.`
    );
  }
  return ok;
}

/** @distube/ytdl-core v5 (ESM, API dạng class). Nạp lười để Node cũ không làm sập bot lúc khởi động. */
let ytdlLib = null;
let ytClient = null;
function getYtdl() {
  if (!ytClient) {
    ytdlLib = require("@distube/ytdl-core");
    ytClient = new ytdlLib.Ytdl(config.YT_COOKIE ? { cookie: config.YT_COOKIE } : undefined);
  }
  return { lib: ytdlLib, yt: ytClient };
}

/** Tải bằng @distube/ytdl-core, giới hạn dung lượng trong lúc tải */
async function downloadWithYtdl(url, basePath) {
  const { lib, yt } = getYtdl();
  const info = await yt.getInfo(url);
  const length = Number(info.videoDetails?.lengthSeconds || 0);
  if (length > config.SING_MAX_DURATION) {
    throw new UserError(`⏱️ Bài dài ${fmtTime(length)}, vượt giới hạn ${fmtTime(config.SING_MAX_DURATION)}.`);
  }

  const audio = info.formats.filter((f) => f.hasAudio && !f.hasVideo && !f.isDrm && !f.isOtf && !f.isLive);
  if (!audio.length) throw new Error("Không có định dạng audio khả dụng");
  // Ưu tiên m4a (mp4 container, bản gốc không DRC) vì Messenger phát mượt hơn webm/opus
  const m4a = audio
    .filter((f) => f.container === "mp4")
    .sort((a, b) => Number(a.isDrc) - Number(b.isDrc) || (b.audioBitrate || 0) - (a.audioBitrate || 0));
  const format = m4a[0] || lib.chooseFormat(audio, { quality: "highestaudio" });

  const declared = Number(format.contentLength || 0);
  if (declared > config.SING_MAX_BYTES) {
    throw new UserError(`📦 File audio ${fmtMB(declared)} vượt giới hạn ${fmtMB(config.SING_MAX_BYTES)}.`);
  }

  const ext = format.container === "mp4" ? "m4a" : format.container || "webm";
  const file = `${basePath}.${ext}`;

  await new Promise((resolve, reject) => {
    const stream = yt.download(info, { format });
    const out = fs.createWriteStream(file);
    let bytes = 0;
    let done = false;
    const finish = (err) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (err) {
        stream.destroy();
        out.destroy();
        reject(err);
      } else resolve();
    };
    const timer = setTimeout(() => finish(new UserError("⌛ Tải quá lâu, YouTube có thể đang giới hạn tốc độ.")), config.SING_DOWNLOAD_TIMEOUT * 1000);

    stream.on("data", (chunk) => {
      bytes += chunk.length;
      if (bytes > config.SING_MAX_BYTES) finish(new UserError(`📦 File audio vượt ${fmtMB(config.SING_MAX_BYTES)}, đã huỷ tải.`));
    });
    stream.on("error", finish);
    out.on("error", finish);
    out.on("finish", () => finish());
    stream.pipe(out);
  });

  return file;
}

let ytdlpAvailable = null;
function hasYtdlp() {
  if (ytdlpAvailable === null) {
    try {
      ytdlpAvailable = spawnSync(config.YTDLP_PATH, ["--version"], { timeout: 5000 }).status === 0;
    } catch (_) {
      ytdlpAvailable = false;
    }
  }
  return ytdlpAvailable;
}

/** Dự phòng bằng yt-dlp (nếu có cài) */
function downloadWithYtdlp(url, basePath) {
  return new Promise((resolve, reject) => {
    const maxMB = Math.floor(config.SING_MAX_BYTES / 1024 / 1024);
    const args = [
      "-f", "bestaudio[ext=m4a]/bestaudio",
      "--max-filesize", `${maxMB}M`,
      "--no-playlist", "--no-progress", "--quiet",
      "-o", `${basePath}.%(ext)s`,
      url,
    ];
    const proc = spawn(config.YTDLP_PATH, args);
    let stderr = "";
    proc.stderr.on("data", (d) => (stderr += d));
    const timer = setTimeout(() => proc.kill("SIGKILL"), config.SING_DOWNLOAD_TIMEOUT * 1000);
    proc.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    proc.on("close", (code) => {
      clearTimeout(timer);
      const prefix = path.basename(basePath);
      const file = fs.readdirSync(CACHE_DIR).map((f) => path.join(CACHE_DIR, f)).find((f) => path.basename(f).startsWith(prefix) && !f.endsWith(".part"));
      if (code === 0 && file) return resolve(file);
      reject(new Error(`yt-dlp lỗi (code ${code}): ${stderr.trim().split("\n").pop() || "không rõ"}`));
    });
  });
}

/** Xoá mọi file tạm bắt đầu bằng basePath */
function cleanup(basePath) {
  const prefix = path.basename(basePath);
  try {
    for (const f of fs.readdirSync(CACHE_DIR)) {
      if (f.startsWith(prefix)) fs.rmSync(path.join(CACHE_DIR, f), { force: true });
    }
  } catch (_) {}
}

/**
 * Tải audio về file tạm. Trả về đường dẫn file.
 * Ném UserError cho lỗi cần báo người dùng, Error cho lỗi kỹ thuật.
 */
async function downloadAudio(video) {
  const basePath = path.join(CACHE_DIR, `${video.videoId}_${Date.now()}`);
  let file;
  try {
    file = await downloadWithYtdl(video.url, basePath);
  } catch (e) {
    if (e instanceof UserError) {
      cleanup(basePath);
      throw e;
    }
    console.warn("[sing] ytdl-core lỗi:", e.message);
    cleanup(basePath);
    if (!hasYtdlp()) {
      throw new UserError(
        "🚫 YouTube đang chặn tải bài này (hoặc thư viện cần cập nhật). Thử bài khác hoặc lát nữa thử lại nhé."
      );
    }
    try {
      file = await downloadWithYtdlp(video.url, basePath);
    } catch (e2) {
      cleanup(basePath);
      console.warn("[sing] yt-dlp lỗi:", e2.message);
      throw new UserError("🚫 YouTube chặn tải bài này. Thử bài khác nhé.");
    }
  }

  const size = fs.statSync(file).size;
  if (size > config.SING_MAX_BYTES) {
    cleanup(basePath);
    throw new UserError(`📦 File audio ${fmtMB(size)} vượt giới hạn ${fmtMB(config.SING_MAX_BYTES)}.`);
  }
  return { file, size, cleanup: () => cleanup(basePath) };
}

module.exports = { search, downloadAudio, UserError, fmtMB };
