let kategoriAktifGudang = document.querySelector("#kategoriListGudang .kategori-pill.aktif")?.dataset.kategori || "";

const tabelGudang = document.getElementById("tabelGudang");
const statusGudang = document.getElementById("statusGudang");

document.querySelectorAll("#kategoriListGudang .kategori-pill").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("#kategoriListGudang .kategori-pill").forEach(b => b.classList.remove("aktif"));
    btn.classList.add("aktif");
    kategoriAktifGudang = btn.dataset.kategori;
    muatGudang();
  });
});

async function muatGudang() {
  tabelGudang.innerHTML = `<tr><td colspan="4" class="empty-state">Memuat data...</td></tr>`;
  try {
    const res = await apiCall(`/api/gudang/produk?kategori=${encodeURIComponent(kategoriAktifGudang)}`);
    if (!res.data.length) {
      tabelGudang.innerHTML = `<tr><td colspan="4" class="empty-state">Belum ada produk pada kategori ini.</td></tr>`;
      statusGudang.textContent = `0 item pada kategori "${res.kategori}"`;
      return;
    }
    tabelGudang.innerHTML = "";
    res.data.forEach(p => {
      const tr = document.createElement("tr");
      let kelasStok = "";
      if (p.status === "habis") kelasStok = "badge-stok-habis";
      else if (p.status === "menipis") kelasStok = "badge-stok-menipis";
      tr.innerHTML = `
        <td>${p.nama}</td>
        <td class="center">${formatRupiah(p.harga)}</td>
        <td class="center ${kelasStok}">${p.stok}</td>
        <td>${p.deskripsi ?? ""}</td>`;
      tabelGudang.appendChild(tr);
    });
    statusGudang.textContent = `${res.data.length} item pada kategori "${res.kategori}"`;
  } catch (err) {
    tabelGudang.innerHTML = `<tr><td colspan="4" class="empty-state">${err.message}</td></tr>`;
    tampilkanToast(err.message, "gagal");
  }
}

muatGudang();
