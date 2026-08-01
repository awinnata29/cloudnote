const $ = (selector) => document.querySelector(selector);

const titleInput = $("#titleInput");
const noteInput = $("#noteInput");
const charCount = $("#charCount");
const saveStatus = $("#saveStatus");
const shareDialog = $("#shareDialog");
const resultDialog = $("#resultDialog");
const unlockDialog = $("#unlockDialog");
const shareForm = $("#shareForm");
const unlockForm = $("#unlockForm");
const shareError = $("#shareError");
const unlockError = $("#unlockError");
const createShareBtn = $("#createShareBtn");
const unlockBtn = $("#unlockBtn");
const toast = $("#toast");

const STORAGE_KEY = "cloudnote:draft:v1";
let saveTimer;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 2200);
}

function updateCount() {
  charCount.textContent = new Intl.NumberFormat("id-ID").format(noteInput.value.length);
}

function saveLocal() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    title: titleInput.value,
    content: noteInput.value,
    updatedAt: Date.now(),
  }));
  saveStatus.textContent = "Tersimpan lokal";
}

function scheduleSave() {
  saveStatus.textContent = "Menyimpan…";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveLocal, 350);
  updateCount();
}

function loadLocal() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved) return;
    titleInput.value = saved.title || "";
    noteInput.value = saved.content || "";
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }
  updateCount();
}

async function createShare(pin) {
  const response = await fetch("/api/share", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title: titleInput.value,
      content: noteInput.value,
      pin,
    }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Gagal membuat link.");
  return data;
}

async function unlockShare(id, pin) {
  const response = await fetch(`/api/share/${encodeURIComponent(id)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ pin }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Gagal membuka catatan.");
  return data;
}

function enterReadOnly(note) {
  titleInput.value = note.title || "Catatan tanpa judul";
  noteInput.value = note.content;
  titleInput.readOnly = true;
  noteInput.readOnly = true;
  document.body.classList.add("readonly");
  $("#shareBtn").textContent = "Salin teks";
  $("#newBtn").style.display = "inline-flex";
  saveStatus.textContent = "Mode baca";
  $(".editor-footer span:first-child").textContent = "Catatan dibagikan — hanya baca";
  updateCount();
}

titleInput.addEventListener("input", scheduleSave);
noteInput.addEventListener("input", scheduleSave);

$("#newBtn").addEventListener("click", () => {
  location.href = "/";
});

$("#shareBtn").addEventListener("click", async () => {
  if (document.body.classList.contains("readonly")) {
    await navigator.clipboard.writeText(noteInput.value);
    showToast("Teks disalin");
    return;
  }
  if (!noteInput.value.trim()) {
    showToast("Tulis catatan terlebih dahulu");
    noteInput.focus();
    return;
  }
  shareError.textContent = "";
  $("#pinInput").value = "";
  shareDialog.showModal();
  setTimeout(() => $("#pinInput").focus(), 50);
});

shareForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const pin = $("#pinInput").value.trim();
  shareError.textContent = "";
  createShareBtn.disabled = true;
  createShareBtn.textContent = "Membuat…";
  try {
    const data = await createShare(pin);
    $("#shareUrl").value = data.url;
    shareDialog.close();
    resultDialog.showModal();
  } catch (error) {
    shareError.textContent = error.message;
  } finally {
    createShareBtn.disabled = false;
    createShareBtn.textContent = "Buat link share";
  }
});

$("#copyBtn").addEventListener("click", async () => {
  await navigator.clipboard.writeText($("#shareUrl").value);
  $("#copyStatus").textContent = "Link berhasil disalin.";
});

unlockForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  unlockError.textContent = "";
  unlockBtn.disabled = true;
  unlockBtn.textContent = "Membuka…";
  const id = new URLSearchParams(location.search).get("share");
  try {
    const note = await unlockShare(id, $("#unlockPin").value);
    unlockDialog.close();
    enterReadOnly(note);
  } catch (error) {
    unlockError.textContent = error.message;
  } finally {
    unlockBtn.disabled = false;
    unlockBtn.textContent = "Buka catatan";
  }
});

document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
    event.preventDefault();
    saveLocal();
    showToast("Catatan tersimpan");
  }
});

const sharedId = new URLSearchParams(location.search).get("share");
if (sharedId) {
  titleInput.value = "Catatan terlindungi";
  noteInput.value = "Masukkan PIN untuk membuka isi catatan.";
  titleInput.readOnly = true;
  noteInput.readOnly = true;
  updateCount();
  unlockDialog.showModal();
} else {
  loadLocal();
  noteInput.focus();
}
