# Sinz Store — Showcase 3D

Halaman uji coba dan showcase 3D interaktif untuk 4 model iPhone (`18 Pro`, `17 Pro`, `16e`, `14 Plus`) menggunakan **Vite**, **Three.js**, dan **GSAP ScrollTrigger**.

> **Catatan:** Halaman ini dibuat hanya untuk uji coba model 3D — tanpa nomor HP, WhatsApp, ataupun harga. Komponen dalam (baterai & papan mesin) bersifat **ilustrasi** karena model 3D hanya berisi bagian luar. **Sinz Store bukan situs resmi Apple.**

## Fitur Utama
- **Alur scroll 5 bab (3D tetap di belakang teks):**
  1. **Hero** — nama model, bodi berputar halus, latar mengikuti warna HP (`Biru Muda`, `Oranye`, `Putih`, `Kuning`)
  2. **Spesifikasi** — HP menghadap depan (`+Z`), kartu spek sesuai data
  3. **Bongkar HP** — layar, kaca depan, rangka, dan kaca belakang terpisah di sumbu Z + baterai & papan mesin ilustratif dengan label callout
  4. **Bongkar Kamera** — zoom ke `Back_Cam_Lens`, lapisan optik keluar satu per satu beserta info tiap lensa
  5. **Rakit Kembali** — komponen kembali menyatu ke posisi awal + disclaimer
- **Ganti 4 model** lewat dock bawah (lazy load per model + loading bar)
- **Geser untuk memutar** (drag horizontal dengan inersia, tetap ramah scroll vertikal di HP)
- **Kualitas studio** — `ACESFilmicToneMapping`, pixel ratio maks `2`, pencahayaan softbox PMREM, kompresi Draco (`gltf-transform`), decoder Draco lokal offline, dan fallback jika WebGL tidak tersedia

## Mengganti dengan Model GLB Asli
Saat ini `public/models/` berisi **model stand-in prosedural** (sudah dikompres dengan `gltf-transform`, hemat ~96% ukuran) karena file GLB asli belum diunggah ke repositori.

Untuk memakai model asli (satuan meter, depan `+Z`, atas `+Y`):
1. Taruh 4 file berikut di `public/models/`:
   - `iphone-18-pro.glb`
   - `iphone-17-pro.glb`
   - `iphone-16e.glb`
   - `iphone-14-plus.glb`
2. Periksa nama node asli:
   ```bash
   npm run models:inspect
   ```
3. Kompres ulang dengan `gltf-transform` (tetap mempertahankan UV & material):
   ```bash
   node scripts/compress-models.mjs public/models public/models
   ```
4. Jalankan build produksi:
   ```bash
   npm run build
   ```

## Pengembangan Lokal
```bash
npm install
npm run dev
```
