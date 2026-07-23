let idLogTerpilih = null;
let menuTerpilih = null;
let nomorOrderTerpilih = null;

const tabelDapur = document.getElementById("tabelDapur");
const statusDapur = document.getElementById("statusDapur");

async function muatDapur() {
  tabelDapur.innerHTML = `<tr><td colspan="5" class="empty-state">Memuat data...</td></tr>`;
  idLogTerpilih = null;

  try {
    const res = await apiCall("/api/dapur/pesanan");
    if (!res.data.length) {
      tabelDapur.innerHTML = `<tr><td colspan="5" class="empty-state"><div class="ikon">🍽</div>Belum ada pesanan masuk.</td></tr>`;
      statusDapur.textContent = "Belum ada pesanan masuk.";
      statusDapur.classList.remove("aktif");
      return;
    }

    tabelDapur.innerHTML = "";
    res.data.forEach(row => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td class="center">${row.nomor_order}</td>
        <td class="center">${row.waktu}</td>
        <td>${row.menu}</td>
        <td class="center">${row.jumlah}</td>
        <td>${row.note}</td>`;
      tr.addEventListener("click", () => {
        document.querySelectorAll("#tabelDapur tr").forEach(r => r.classList.remove("terpilih"));
        tr.classList.add("terpilih");
        idLogTerpilih = row.id_log;
        menuTerpilih = row.menu;
        nomorOrderTerpilih = row.nomor_order;
      });
      tabelDapur.appendChild(tr);
    });

    statusDapur.textContent = `${res.order_aktif} order aktif  •  ${res.total_baris} baris pesanan`;
    statusDapur.classList.add("aktif");
  } catch (err) {
    tabelDapur.innerHTML = `<tr><td colspan="5" class="empty-state">${err.message}</td></tr>`;
    tampilkanToast(err.message, "gagal");
  }
}

document.getElementById("btnRefreshDapur").addEventListener("click", muatDapur);

document.getElementById("btnSelesaiDapur").addEventListener("click", async () => {
  if (idLogTerpilih === null) {
    tampilkanToast("Pilih salah satu baris menu yang ingin diselesaikan!", "gagal");
    return;
  }
  const yakin = confirm(`Tandai "${menuTerpilih}" (Order #${nomorOrderTerpilih}) sebagai selesai?\n(Baris menu ini akan dihapus dari antrean)`);
  if (!yakin) return;

  try {
    await apiCall("/api/dapur/selesai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id_log: idLogTerpilih }),
    });
    tampilkanToast(`"${menuTerpilih}" (Order #${nomorOrderTerpilih}) berhasil diselesaikan.`, "sukses");
    muatDapur();
  } catch (err) {
    tampilkanToast(err.message, "gagal");
  }
});

muatDapur();
