let kategoriAktif = document.querySelector(".kategori-pill.aktif")?.dataset.kategori || "";
let produkTerpilih = null;
let keranjangIndexTerpilih = null;

const tabelProdukKasir   = document.getElementById("tabelProdukKasir");
const labelDipilih       = document.getElementById("labelDipilih");
const daftarKeranjang    = document.getElementById("daftarKeranjang");
const jumlahItemKeranjang= document.getElementById("jumlahItemKeranjang");
const totalKeranjangEl   = document.getElementById("totalKeranjang");
const btnTambah          = document.getElementById("btnTambah");
const btnHapusItem       = document.getElementById("btnHapusItem");
const btnBayar           = document.getElementById("btnBayar");

// ---------- PILIH KATEGORI ----------
document.querySelectorAll(".kategori-pill").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".kategori-pill").forEach(b => b.classList.remove("aktif"));
    btn.classList.add("aktif");
    kategoriAktif = btn.dataset.kategori;
    muatProdukKasir();
  });
});

// ---------- MUAT DAFTAR PRODUK ----------
async function muatProdukKasir() {
  tabelProdukKasir.innerHTML = `<tr><td colspan="4" class="empty-state">Memuat data...</td></tr>`;
  produkTerpilih = null;
  labelDipilih.textContent = "Belum ada produk dipilih";
  labelDipilih.classList.remove("aktif");

  try {
    const data = await apiCall(`/api/kasir/produk?kategori=${encodeURIComponent(kategoriAktif)}`);
    if (!data.length) {
      tabelProdukKasir.innerHTML = `<tr><td colspan="4" class="empty-state">Belum ada produk pada kategori ini.</td></tr>`;
      return;
    }
    tabelProdukKasir.innerHTML = "";
    data.forEach(p => {
      const tr = document.createElement("tr");
      if (p.stok <= 0) tr.classList.add("badge-habis");
      tr.innerHTML = `
        <td>${p.nama}</td>
        <td>${formatRupiah(p.harga)}</td>
        <td class="center">${p.stok}</td>
        <td>${p.deskripsi ?? ""}</td>`;
      tr.addEventListener("click", () => pilihProdukKasir(p, tr));
      tabelProdukKasir.appendChild(tr);
    });
  } catch (err) {
    tabelProdukKasir.innerHTML = `<tr><td colspan="4" class="empty-state">${err.message}</td></tr>`;
    tampilkanToast(err.message, "gagal");
  }
}

function pilihProdukKasir(p, tr) {
  document.querySelectorAll("#tabelProdukKasir tr").forEach(r => r.classList.remove("terpilih"));
  tr.classList.add("terpilih");
  produkTerpilih = p;
  labelDipilih.textContent = `Dipilih: ${p.nama}  •  ${formatRupiah(p.harga)}  •  Sisa stok ${p.sisa_efektif}`;
  labelDipilih.classList.add("aktif");
}

// ---------- TAMBAH KE KERANJANG ----------
btnTambah.addEventListener("click", async () => {
  if (!produkTerpilih) {
    tampilkanToast("Pilih produk terlebih dahulu!", "gagal");
    return;
  }
  const jumlah = parseInt(document.getElementById("jumlah").value, 10);
  const catatan = document.getElementById("catatan").value;

  try {
    const data = await apiCall("/api/kasir/keranjang/tambah", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nama: produkTerpilih.nama,
        harga: produkTerpilih.harga,
        stok: produkTerpilih.stok,
        jumlah: jumlah,
        note: catatan,
      }),
    });
    renderKeranjang(data.keranjang, data.total);
    document.getElementById("catatan").value = "";
    document.getElementById("jumlah").value = 1;
    tampilkanToast(`${produkTerpilih.nama} ditambahkan ke keranjang`, "sukses");
    muatProdukKasir();
  } catch (err) {
    tampilkanToast(err.message, "gagal");
  }
});

// ---------- RENDER KERANJANG ----------
function renderKeranjang(keranjang, total) {
  keranjangIndexTerpilih = null;
  jumlahItemKeranjang.textContent = `${keranjang.length} item di keranjang`;
  totalKeranjangEl.textContent = formatRupiah(total);
  btnBayar.disabled = keranjang.length === 0;

  if (!keranjang.length) {
    daftarKeranjang.innerHTML = `<div class="keranjang-kosong">Keranjang masih kosong</div>`;
    return;
  }

  daftarKeranjang.innerHTML = "";
  keranjang.forEach((item, idx) => {
    const div = document.createElement("div");
    div.className = "keranjang-item";
    div.innerHTML = `
      <div>
        <div class="nama">${item.menu}</div>
        <div class="meta">${item.jumlah}x  •  ${item.note}</div>
      </div>
      <div>${formatRupiah(item.total)}</div>`;
    div.addEventListener("click", () => {
      document.querySelectorAll(".keranjang-item").forEach(el => el.classList.remove("terpilih"));
      div.classList.add("terpilih");
      keranjangIndexTerpilih = idx;
    });
    daftarKeranjang.appendChild(div);
  });
}

async function muatKeranjang() {
  const data = await apiCall("/api/kasir/keranjang");
  renderKeranjang(data.keranjang, data.total);
}

// ---------- HAPUS ITEM ----------
btnHapusItem.addEventListener("click", async () => {
  if (keranjangIndexTerpilih === null) {
    tampilkanToast("Pilih item keranjang yang ingin dihapus!", "gagal");
    return;
  }
  try {
    const data = await apiCall("/api/kasir/keranjang/hapus", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ index: keranjangIndexTerpilih }),
    });
    renderKeranjang(data.keranjang, data.total);
    muatProdukKasir();
  } catch (err) {
    tampilkanToast(err.message, "gagal");
  }
});

// ---------- BAYAR ----------
btnBayar.addEventListener("click", async () => {
  try {
    const data = await apiCall("/api/kasir/bayar", { method: "POST" });
    tampilkanStruk(data.struk);
    renderKeranjang([], 0);
    muatProdukKasir();
  } catch (err) {
    tampilkanToast(err.message, "gagal");
  }
});

function tampilkanStruk(struk) {
  document.getElementById("strukSub").textContent = `Order #${struk.nomor_order}  •  ${struk.waktu}`;
  const body = document.getElementById("strukBody");
  body.innerHTML = "";
  struk.items.forEach(item => {
    const row = document.createElement("div");
    row.className = "struk-item";
    row.innerHTML = `<span>${item.menu} x${item.jumlah}</span><span>${formatRupiah(item.total)}</span>`;
    body.appendChild(row);
  });
  const totalRow = document.createElement("div");
  totalRow.className = "struk-total";
  totalRow.innerHTML = `<span>TOTAL BAYAR</span><span>${formatRupiah(struk.total)}</span>`;
  body.appendChild(totalRow);

  document.getElementById("modalStruk").classList.remove("hidden");
}

document.getElementById("btnTutupStruk").addEventListener("click", () => {
  document.getElementById("modalStruk").classList.add("hidden");
});

// ---------- INISIALISASI ----------
muatProdukKasir();
muatKeranjang();
