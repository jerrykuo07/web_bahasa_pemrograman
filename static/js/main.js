// Helper bersama untuk seluruh halaman

function formatRupiah(angka) {
  return "Rp " + Number(angka).toLocaleString("id-ID");
}

function tampilkanToast(pesan, jenis) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.textContent = pesan;
  toast.className = "toast show " + (jenis || "info");
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => {
    toast.className = "toast";
  }, 3200);
}

async function apiCall(url, options) {
  const res = await fetch(url, options);
  let data = {};
  try { data = await res.json(); } catch (e) { /* respons kosong */ }
  if (!res.ok) {
    throw new Error(data.error || "Terjadi kesalahan pada server.");
  }
  return data;
}
