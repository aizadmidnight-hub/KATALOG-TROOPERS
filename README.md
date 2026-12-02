# Katalog Baju

Website ini menggunakan HTML, CSS dan JavaScript. Buka `index.html` selepas extract ZIP untuk melihat contoh hitam-merah dalam browser.

## Setup sekali

1. Dalam `config.js`, isi `whatsappNumber` dengan nombor Customer Service dalam format antarabangsa. Untuk nombor Malaysia, tukar 0 pertama kepada 60. Masukkan angka sahaja. Tukar `shopName` jika mahu guna nama kedai awak.
2. Simpan logo PNG awak sebagai `assets/logo.png`. Logo akan muncul di kiri atas selepas publish.
3. Letakkan isi folder projek di root repo GitHub. Pastikan `index.html`, `assets`, `images`, `scripts` dan `.github/workflows/pages.yml` masuk dalam repo.
4. Dalam **Settings → Pages → Source**, pilih **GitHub Actions**. Dalam tab **Actions**, buka **Kemas kini katalog dan publish** dan tekan **Run workflow** untuk deployment pertama.

Butang **Mesej Customer Service** buka WhatsApp dengan nama design dan pautan gambar apabila nombor sudah diisi dan katalog dibuka melalui HTTPS.

## Tambah design

Upload gambar terus ke folder `images` dan commit. Boleh upload banyak gambar sekali gus. Nama fail `prison-fighter-2027.jpg` akan dipaparkan sebagai **PRISON FIGHTER 2027**. Katalog dikemas kini selepas setiap publish dan mockup contoh hilang sebaik sahaja folder `images` mengandungi gambar design.

Format gambar yang disokong ialah JPG, JPEG, PNG, WebP, AVIF dan GIF. Gunakan satu gambar untuk setiap design. Tiada perubahan pada HTML atau senarai design diperlukan.

Untuk melihat gambar baharu secara tempatan sebelum upload, jalankan `python scripts/bina_katalog.py` dan buka `dist/index.html`.
