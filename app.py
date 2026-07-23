"""
Sistem Utama Restoran - Versi Web
Konversi dari aplikasi desktop (Tkinter) ke Flask + mysql-connector-python.
Struktur, alur data, dan validasi bisnis dibuat sama persis dengan
versi desktop (restoran.py) - hanya lapisan tampilannya yang berubah
menjadi web (HTML/CSS/JS) dengan palet warna brand yang sama.
"""

from flask import Flask, render_template, request, jsonify, session
from datetime import datetime
import mysql.connector
from mysql.connector import Error as MySQLError

app = Flask(__name__)
app.secret_key = "kunci-rahasia-restoran-2026" 

# ======================================================
# KONFIGURASI DATABASE (samakan dengan restoran.py)
# ======================================================
DB_CONFIG = {
    "host": "localhost",
    "user": "root",
    "password": "",
    "database": "db_restoran",
}

# Daftar kategori dipakai bersama oleh tab Kasir & Gudang (sama seperti desktop)
KATEGORI_OPSI = ["Makanan Ringan", "Makanan Berat", "Makanan Penutup", "Minuman", "Menu Tambahan"]


def get_koneksi():
    """Membuka koneksi baru ke MySQL. Dipanggil per-request lalu ditutup
    lagi di akhir (lihat pola try/finally pada tiap route) supaya tidak
    ada koneksi yang menggantung antar pengguna."""
    return mysql.connector.connect(**DB_CONFIG)


# ======================================================
# HELPER KERANJANG (disimpan per-sesi browser, pengganti
# variabel global keranjang_saat_ini pada versi desktop)
# ======================================================
def get_keranjang():
    return session.setdefault("keranjang", [])


def jumlah_di_keranjang(nama_produk):
    """Menghitung berapa banyak produk dengan nama tertentu yang sudah
    ada di keranjang sesi ini, agar validasi stok tetap akurat sebelum
    pembayaran benar-benar disimpan ke database."""
    return sum(o["jumlah"] for o in get_keranjang() if o["menu"] == nama_produk)


# ======================================================
# HALAMAN (mirip 3 tab pada versi desktop)
# ======================================================
@app.route("/")
def index():
    return render_template("kasir.html", kategori_opsi=KATEGORI_OPSI, tab_aktif="kasir")


@app.route("/kasir")
def halaman_kasir():
    return render_template("kasir.html", kategori_opsi=KATEGORI_OPSI, tab_aktif="kasir")


@app.route("/dapur")
def halaman_dapur():
    return render_template("dapur.html", tab_aktif="dapur")


@app.route("/gudang")
def halaman_gudang():
    return render_template("gudang.html", kategori_opsi=KATEGORI_OPSI, tab_aktif="gudang")


# ======================================================
# API - TAB KASIR
# ======================================================
@app.route("/api/kasir/produk")
def api_kasir_produk():
    """Sama seperti ambil_produk_untuk_kasir() pada versi desktop."""
    kategori = request.args.get("kategori", KATEGORI_OPSI[0])
    conn = None
    try:
        conn = get_koneksi()
        cur = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT nama, harga, stok, deskripsi FROM produk WHERE kategori = %s",
            (kategori,),
        )
        baris = cur.fetchall()
        cur.close()
    except MySQLError as err:
        return jsonify({"error": f"Gagal mengambil data produk: {err}"}), 500
    finally:
        if conn is not None and conn.is_connected():
            conn.close()

    hasil = []
    for p in baris:
        sisa_efektif = p["stok"] - jumlah_di_keranjang(p["nama"])
        hasil.append({
            "nama": p["nama"],
            "harga": p["harga"],
            "stok": p["stok"],
            "sisa_efektif": sisa_efektif,
            "deskripsi": p["deskripsi"],
        })
    return jsonify(hasil)


@app.route("/api/kasir/keranjang", methods=["GET"])
def api_keranjang_get():
    keranjang = get_keranjang()
    total = sum(o["total"] for o in keranjang)
    return jsonify({"keranjang": keranjang, "total": total})


@app.route("/api/kasir/keranjang/tambah", methods=["POST"])
def api_keranjang_tambah():
    """Sama seperti tambah_ke_keranjang() pada versi desktop."""
    data = request.get_json(force=True)
    nama = data.get("nama")
    harga = data.get("harga")
    stok = data.get("stok")
    jumlah = data.get("jumlah")
    note = (data.get("note") or "").strip() or "Tidak ada"

    try:
        jumlah = int(jumlah)
    except (TypeError, ValueError):
        return jsonify({"error": "Jumlah harus berupa angka!"}), 400

    if jumlah <= 0:
        return jsonify({"error": "Jumlah harus lebih dari 0!"}), 400

    sisa_stok = stok - jumlah_di_keranjang(nama)
    if jumlah > sisa_stok:
        return jsonify({"error": f"Sisa stok {nama}: {sisa_stok}"}), 400

    keranjang = get_keranjang()
    keranjang.append({
        "menu": nama,
        "harga": harga,
        "jumlah": jumlah,
        "total": harga * jumlah,
        "note": note,
        "time": datetime.now().strftime("%H:%M:%S"),
    })
    session["keranjang"] = keranjang
    session.modified = True

    total = sum(o["total"] for o in keranjang)
    return jsonify({"keranjang": keranjang, "total": total})


@app.route("/api/kasir/keranjang/hapus", methods=["POST"])
def api_keranjang_hapus():
    """Sama seperti hapus_item_keranjang() pada versi desktop."""
    data = request.get_json(force=True)
    idx = data.get("index")
    keranjang = get_keranjang()

    if idx is None or not (0 <= idx < len(keranjang)):
        return jsonify({"error": "Pilih item keranjang yang ingin dihapus!"}), 400

    del keranjang[idx]
    session["keranjang"] = keranjang
    session.modified = True

    total = sum(o["total"] for o in keranjang)
    return jsonify({"keranjang": keranjang, "total": total})


@app.route("/api/kasir/bayar", methods=["POST"])
def api_bayar():
    """Sama seperti proses_bayar() pada versi desktop: menyimpan seluruh
    isi keranjang ke log_pesanan, mengurangi stok, lalu mengembalikan
    data struk untuk ditampilkan di halaman."""
    keranjang = get_keranjang()
    if not keranjang:
        return jsonify({"error": "Keranjang masih kosong!"}), 400

    conn = None
    try:
        conn = get_koneksi()
        cur = conn.cursor(dictionary=True)

        cur.execute("SELECT MAX(nomor_order) AS terakhir FROM log_pesanan")
        row = cur.fetchone()
        nomor_order = int(row["terakhir"]) + 1 if row and row["terakhir"] is not None else 1

        query_insert_log = """
            INSERT INTO log_pesanan (nomor_order, time, menu, harga, jumlah, total, note)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
        """
        query_update_stok = "UPDATE produk SET stok = stok - %s WHERE nama = %s"

        total_final = 0
        for order in keranjang:
            cur.execute(query_insert_log, (
                nomor_order, order["time"], order["menu"], order["harga"],
                order["jumlah"], order["total"], order["note"],
            ))
            cur.execute(query_update_stok, (order["jumlah"], order["menu"]))
            total_final += order["total"]

        conn.commit()
        cur.close()
    except MySQLError as err:
        if conn is not None:
            conn.rollback()
        return jsonify({"error": f"Gagal menyimpan pesanan: {err}"}), 500
    finally:
        if conn is not None and conn.is_connected():
            conn.close()

    struk = {
        "nomor_order": f"{nomor_order:0>4}",
        "items": keranjang,
        "total": total_final,
        "waktu": datetime.now().strftime("%H:%M:%S"),
    }

    session["keranjang"] = []
    session.modified = True

    return jsonify({"struk": struk})


# ======================================================
# API - TAB DAPUR
# ======================================================
@app.route("/api/dapur/pesanan")
def api_dapur_pesanan():
    """Sama seperti ambil_pesanan_dari_db() pada versi desktop."""
    conn = None
    try:
        conn = get_koneksi()
        cur = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT id_log, nomor_order, time, menu, jumlah, note "
            "FROM log_pesanan ORDER BY nomor_order, id_log"
        )
        data = cur.fetchall()
        cur.close()
    except MySQLError as err:
        return jsonify({"error": f"Gagal mengambil data pesanan: {err}"}), 500
    finally:
        if conn is not None and conn.is_connected():
            conn.close()

    hasil = [{
        "id_log": r["id_log"],
        "nomor_order": f"{r['nomor_order']:0>4}",
        "waktu": str(r["time"]),
        "menu": r["menu"],
        "jumlah": r["jumlah"],
        "note": r["note"],
    } for r in data]

    jumlah_order_unik = len({r["nomor_order"] for r in data})
    return jsonify({"data": hasil, "order_aktif": jumlah_order_unik, "total_baris": len(hasil)})


@app.route("/api/dapur/selesai", methods=["POST"])
def api_dapur_selesai():
    """Sama seperti selesaikan_pesanan_dapur() pada versi desktop:
    hanya menghapus SATU baris menu (id_log), bukan seluruh order."""
    data = request.get_json(force=True)
    id_log = data.get("id_log")
    if id_log is None:
        return jsonify({"error": "Pilih salah satu baris menu yang ingin diselesaikan!"}), 400

    conn = None
    try:
        conn = get_koneksi()
        cur = conn.cursor()
        cur.execute("DELETE FROM log_pesanan WHERE id_log = %s", (id_log,))
        conn.commit()
        cur.close()
    except MySQLError as err:
        if conn is not None:
            conn.rollback()
        return jsonify({"error": f"Gagal menyelesaikan pesanan: {err}"}), 500
    finally:
        if conn is not None and conn.is_connected():
            conn.close()

    return jsonify({"status": "ok"})


# ======================================================
# API - TAB GUDANG
# ======================================================
@app.route("/api/gudang/produk")
def api_gudang_produk():
    """Sama seperti ambil_data_dari_db() / update_tampilan_tabel()
    pada versi desktop."""
    kategori = request.args.get("kategori", KATEGORI_OPSI[0])
    conn = None
    try:
        conn = get_koneksi()
        cur = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT nama, harga, stok, deskripsi FROM produk WHERE kategori = %s",
            (kategori,),
        )
        data = cur.fetchall()
        cur.close()
    except MySQLError as err:
        return jsonify({"error": f"Gagal mengambil data: {err}"}), 500
    finally:
        if conn is not None and conn.is_connected():
            conn.close()

    hasil = []
    for p in data:
        status = "habis" if p["stok"] <= 0 else ("menipis" if p["stok"] <= 5 else "aman")
        hasil.append({
            "nama": p["nama"], "harga": p["harga"], "stok": p["stok"],
            "deskripsi": p["deskripsi"], "status": status,
        })
    return jsonify({"data": hasil, "kategori": kategori})


if __name__ == "__main__":
    app.run(debug=True)