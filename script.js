/* ============================================================
   OPTIMASI PJU — JavaScript Application
   Algoritma Genetika untuk Penempatan PJU
   Port dari PHP ke JavaScript murni
   ============================================================ */

// ============================================================
// 1. SPLASH SCREEN
// ============================================================
window.addEventListener('load', function () {
    setTimeout(function () {
        const splash = document.getElementById('splash-screen');
        splash.classList.add('hidden-splash');
        setTimeout(() => { splash.style.display = 'none'; }, 800);
    }, 3000);
});

// ============================================================
// 2. SIDEBAR TOGGLE (Mobile)
// ============================================================
const sidebarToggle = document.getElementById('sidebarToggle');
const sidebar = document.getElementById('sidebar');

sidebarToggle.addEventListener('click', function () {
    sidebar.classList.toggle('open');
});

// Close sidebar when clicking on the map (mobile)
document.getElementById('map').addEventListener('click', function () {
    if (sidebar.classList.contains('open')) {
        sidebar.classList.remove('open');
    }
});

// ============================================================
// 3. INISIALISASI PETA LEAFLET
// ============================================================
const map = L.map('map').setView([-7.9526, 112.6138], 14);

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap Contributors'
}).addTo(map);

// State variables
let markerA = null;
let markerB = null;
let routingLine = null;
let ruteData = null;
let lampuMarkers = [];

// Icon kustom untuk lampu jalan
const lampIcon = L.icon({
    iconUrl: 'https://cdn-icons-png.flaticon.com/512/702/702797.png',
    iconSize: [30, 30],
    iconAnchor: [15, 30],
    popupAnchor: [0, -30]
});

// Marker icon kustom (titik A - Teal)
const iconA = L.divIcon({
    className: 'custom-marker-a',
    html: '<div style="width:28px;height:28px;background:linear-gradient(135deg,#14b8a6,#06b6d4);border-radius:50%;border:3px solid #fff;box-shadow:0 0 12px rgba(45,212,191,0.5);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;color:#fff;">A</div>',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -18]
});

// Marker icon kustom (titik B - Orange)
const iconB = L.divIcon({
    className: 'custom-marker-b',
    html: '<div style="width:28px;height:28px;background:linear-gradient(135deg,#f97316,#ea580c);border-radius:50%;border:3px solid #fff;box-shadow:0 0 12px rgba(249,115,22,0.5);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;color:#fff;">B</div>',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -18]
});

// ============================================================
// 4. EVENT KLIK PETA
// ============================================================
map.on('click', function (e) {
    if (markerA === null) {
        markerA = L.marker(e.latlng, { icon: iconA }).addTo(map).bindPopup('Titik A (Awal)').openPopup();
        document.getElementById('coordA').value = e.latlng.lat.toFixed(5) + ', ' + e.latlng.lng.toFixed(5);
    } else if (markerB === null) {
        markerB = L.marker(e.latlng, { icon: iconB }).addTo(map).bindPopup('Titik B (Akhir)').openPopup();
        document.getElementById('coordB').value = e.latlng.lat.toFixed(5) + ', ' + e.latlng.lng.toFixed(5);

        // Ambil rute dari OSRM
        ambilRute(markerA.getLatLng(), markerB.getLatLng());
    }
});

// ============================================================
// 5. FUNGSI AMBIL RUTE (OSRM)
// ============================================================
function ambilRute(start, end) {
    document.getElementById('loading').style.display = 'flex';
    const url = `https://router.project-osrm.org/route/v1/driving/${start.lng},${start.lat};${end.lng},${end.lat}?overview=full&geometries=geojson`;

    fetch(url)
        .then(res => res.json())
        .then(data => {
            document.getElementById('loading').style.display = 'none';
            if (data.code === 'Ok') {
                ruteData = data.routes[0];
                routingLine = L.geoJSON(ruteData.geometry, {
                    style: {
                        color: '#22c55e',
                        weight: 5,
                        opacity: 0.75,
                    }
                }).addTo(map);

                map.fitBounds(routingLine.getBounds(), { padding: [50, 50] });

                // Update distance card
                const jarak = Math.round(ruteData.distance);
                document.getElementById('infoRute').classList.remove('hidden');
                document.getElementById('jarakTeks').innerText = jarak.toLocaleString('id-ID');

                // Animate the distance bar (max ~10km for full bar)
                const persen = Math.min((jarak / 10000) * 100, 100);
                setTimeout(() => {
                    document.getElementById('distanceBarFill').style.width = persen + '%';
                }, 100);

                document.getElementById('btnProses').disabled = false;
            }
        })
        .catch(err => {
            document.getElementById('loading').style.display = 'none';
            Swal.fire({
                title: 'Gagal!',
                text: 'Tidak dapat mengambil data rute dari OSRM.',
                icon: 'error',
                background: '#1e2329',
                color: '#e2e8f0',
                confirmButtonColor: '#14b8a6'
            });
        });
}

// ============================================================
// 6. ALGORITMA GENETIKA (Port dari PHP ke JavaScript)
// ============================================================

/**
 * Menghitung jarak antara dua koordinat (Haversine Formula)
 */
function hitungJarakBumi(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

function toRad(deg) {
    return deg * (Math.PI / 180);
}

/**
 * Membuat titik-titik kandidat penempatan lampu (diskritisasi setiap ~10 meter)
 */
function buatKandidatTitik(kumpulanKoordinat) {
    const kandidat = [];
    let jarakKumulatif = 0;
    let titikSebelumnya = kumpulanKoordinat[0];
    kandidat.push(titikSebelumnya);

    for (let i = 1; i < kumpulanKoordinat.length; i++) {
        const titikSekarang = kumpulanKoordinat[i];
        const jarakSegmen = hitungJarakBumi(
            titikSebelumnya[1], titikSebelumnya[0],
            titikSekarang[1], titikSekarang[0]
        );
        jarakKumulatif += jarakSegmen;

        if (jarakKumulatif >= 10) {
            kandidat.push(titikSekarang);
            jarakKumulatif = 0;
        }
        titikSebelumnya = titikSekarang;
    }

    kandidat.push(kumpulanKoordinat[kumpulanKoordinat.length - 1]);
    return kandidat;
}

/**
 * Fungsi Fitness — Menilai kualitas penempatan lampu
 */
function hitungFitness(kromosom, kandidatTitik) {
    const jarakMaksimalTerang = 40;
    let jumlahLampu = 0;
    let penaltiKerasAreaGelap = 0;
    let penaltiPadatMembazir = 0;
    let indeksLampuSebelumnya = -1;
    const kumpulanJarak = [];

    for (let i = 0; i < kromosom.length; i++) {
        if (kromosom[i] === 1) {
            jumlahLampu++;

            if (indeksLampuSebelumnya !== -1) {
                const titik1 = kandidatTitik[indeksLampuSebelumnya];
                const titik2 = kandidatTitik[i];
                const jarakAntarLampu = hitungJarakBumi(titik1[1], titik1[0], titik2[1], titik2[0]);

                kumpulanJarak.push(jarakAntarLampu);

                if (jarakAntarLampu > jarakMaksimalTerang) {
                    const kelebihanJarak = jarakAntarLampu - jarakMaksimalTerang;
                    penaltiKerasAreaGelap += (kelebihanJarak * kelebihanJarak) * 50;
                } else if (jarakAntarLampu < 30) {
                    const kekuranganJarak = 30 - jarakAntarLampu;
                    penaltiPadatMembazir += (kekuranganJarak * kekuranganJarak) * 10;
                }
            }
            indeksLampuSebelumnya = i;
        }
    }

    // Penalti Variansi (Keseragaman)
    let penaltiKetidakseragaman = 0;
    if (kumpulanJarak.length > 1) {
        const rataRataJarak = kumpulanJarak.reduce((a, b) => a + b, 0) / kumpulanJarak.length;
        let variansi = 0;
        for (const jrk of kumpulanJarak) {
            const selisih = jrk - rataRataJarak;
            variansi += (selisih * selisih);
        }
        penaltiKetidakseragaman = variansi * 2;
    }

    const skorZ = (jumlahLampu * 200) + penaltiKerasAreaGelap + penaltiPadatMembazir + penaltiKetidakseragaman;
    return 1 / (1 + skorZ);
}

/**
 * Algoritma Genetika Utama
 */
function jalankanAlgoritmaGenetika(koordinatJalan) {
    const populasiSize = 60;
    const generasiMax = 300;
    const mutasiRate = 0.2;

    const kandidatTitik = buatKandidatTitik(koordinatJalan);
    const panjangKromosom = kandidatTitik.length;

    // A. Inisialisasi Populasi Awal
    let populasi = [];
    for (let i = 0; i < populasiSize; i++) {
        const kromosom = [];
        for (let j = 0; j < panjangKromosom; j++) {
            if (j === 0 || j === panjangKromosom - 1) {
                kromosom.push(1);
            } else {
                kromosom.push(Math.random() > 0.8 ? 1 : 0);
            }
        }
        populasi.push(kromosom);
    }

    let kromosomTerbaik = [];
    let fitnessTertinggi = 0;

    // B. Looping Generasi
    for (let g = 0; g < generasiMax; g++) {
        for (const kromosom of populasi) {
            const nilaiFitness = hitungFitness(kromosom, kandidatTitik);
            if (nilaiFitness > fitnessTertinggi) {
                fitnessTertinggi = nilaiFitness;
                kromosomTerbaik = [...kromosom];
            }
        }

        // Seleksi & Crossover
        const populasiBaru = [];
        for (let i = 0; i < populasiSize; i++) {
            const parent1 = populasi[Math.floor(Math.random() * populasiSize)];
            const parent2 = populasi[Math.floor(Math.random() * populasiSize)];
            const titikPotong = Math.floor(Math.random() * (panjangKromosom - 2)) + 1;

            const child = [
                ...parent1.slice(0, titikPotong),
                ...parent2.slice(titikPotong)
            ];

            // Mutasi
            for (let m = 1; m < panjangKromosom - 1; m++) {
                if (Math.random() <= mutasiRate) {
                    child[m] = child[m] === 1 ? 0 : 1;
                }
            }
            populasiBaru.push(child);
        }
        populasi = populasiBaru;
    }

    // C. Dekode Kromosom Terbaik
    const titikLampuFinal = [];
    for (let i = 0; i < kromosomTerbaik.length; i++) {
        if (kromosomTerbaik[i] === 1) {
            titikLampuFinal.push([kandidatTitik[i][1], kandidatTitik[i][0]]);
        }
    }

    return titikLampuFinal;
}

// ============================================================
// 7. TOMBOL PROSES — Menjalankan Optimasi
// ============================================================
document.getElementById('btnProses').addEventListener('click', function () {
    const btn = this;
    btn.innerHTML = '<span class="btn-spinner"></span> Menghitung...';
    btn.disabled = true;

    setTimeout(() => {
        try {
            const koordinat = ruteData.geometry.coordinates;
            const hasilLampu = jalankanAlgoritmaGenetika(koordinat);

            // Hapus lampu lama
            lampuMarkers.forEach(m => map.removeLayer(m));
            lampuMarkers = [];

            // Render lampu
            hasilLampu.forEach((titik, i) => {
                const m = L.marker([titik[0], titik[1]], { icon: lampIcon })
                    .bindPopup('<strong>Tiang PJU #' + (i + 1) + '</strong><br>Lat: ' + titik[0].toFixed(5) + '<br>Lng: ' + titik[1].toFixed(5))
                    .addTo(map);
                lampuMarkers.push(m);
            });

            // Hitung rata-rata jarak antar lampu
            let totalJarak = 0;
            for (let i = 1; i < hasilLampu.length; i++) {
                totalJarak += hitungJarakBumi(hasilLampu[i - 1][0], hasilLampu[i - 1][1], hasilLampu[i][0], hasilLampu[i][1]);
            }
            const rataJarak = hasilLampu.length > 1 ? Math.round(totalJarak / (hasilLampu.length - 1)) : 0;

            // Tampilkan panel hasil
            document.getElementById('hasilPanel').classList.remove('hidden');
            document.getElementById('hasilJumlahLampu').innerText = hasilLampu.length;
            document.getElementById('hasilJarakRata').innerText = rataJarak;

            btn.innerHTML = 'Start Optimization <span class="material-symbols-outlined btn-mat-icon">bolt</span>';
            btn.disabled = false;

            // SweetAlert2
            Swal.fire({
                title: 'Optimasi Berhasil!',
                html: '<b>' + hasilLampu.length + '</b> titik lampu telah ditempatkan secara optimal.<br><small style="color:#94a3b8">Jarak rata-rata antar lampu: <b>' + rataJarak + ' meter</b></small>',
                icon: 'success',
                background: '#1e2329',
                color: '#e2e8f0',
                confirmButtonColor: '#14b8a6',
                confirmButtonText: 'Lihat Peta'
            });

        } catch (err) {
            btn.innerHTML = 'Start Optimization <span class="material-symbols-outlined btn-mat-icon">bolt</span>';
            btn.disabled = false;
            Swal.fire({
                title: 'Error',
                text: 'Terjadi kesalahan saat proses optimasi.',
                icon: 'error',
                background: '#1e2329',
                color: '#e2e8f0',
                confirmButtonColor: '#14b8a6'
            });
            console.error(err);
        }
    }, 100);
});

// ============================================================
// 8. TOMBOL RESET
// ============================================================
document.getElementById('btnReset').addEventListener('click', function () {
    if (markerA) map.removeLayer(markerA);
    if (markerB) map.removeLayer(markerB);
    if (routingLine) map.removeLayer(routingLine);
    lampuMarkers.forEach(m => map.removeLayer(m));

    markerA = null;
    markerB = null;
    routingLine = null;
    ruteData = null;
    lampuMarkers = [];

    document.getElementById('coordA').value = '';
    document.getElementById('coordB').value = '';
    document.getElementById('btnProses').disabled = true;
    document.getElementById('infoRute').classList.add('hidden');
    document.getElementById('hasilPanel').classList.add('hidden');
    document.getElementById('distanceBarFill').style.width = '0%';
});
