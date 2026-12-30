/**
 * ==============================================================================
 * ZettBOT: setup.gs - Inisialisasi Database Google Sheets & Safe Migration
 * PLANOVA - Planning, Analyzing, Evaluation, dan Reporting (Hirezy Style)
 * ==============================================================================
 * Dokumen ini bertanggung jawab menyiapkan tab lembar kerja Google Sheets
 * secara idempoten (Aman dijalankan berulang kali tanpa merusak data pengguna).
 * 
 * ATURAN STANDAR:
 * 1. Dilarang menggunakan karakter underscore (_) pada nama sheet.
 * 2. Tab database: 'DataPekerjaan' dan 'DataPengguna'.
 * 3. Indeks kolom bersifat stabil dan baku.
 * ==============================================================================
 */

// Konstanta Nama Sheet (Bebas Karakter Underscore)
var SHEET_NAMES = {
  PEKERJAAN: 'DataPekerjaan',
  PENGGUNA: 'DataPengguna',
  ANGGARAN_OPERASI: 'AnggaranOperasi',
  ANGGARAN_INVESTASI: 'AnggaranInvestasi',
  JADWAL_PENYALURAN: 'JadwalPenyaluran',
  KINERJA: 'DataKinerja'
};

// Header Kolom Baku Tab DataKinerja (13 Kolom Sesuai Tabel Pengguna)
// Baris induk & sub-indikator disimpan dalam SATU sel kolom 'Indikator Kinerja'
// dengan pemisah baris (a., b., c.) — tidak memakai kolom tambahan.
var HEADERS_KINERJA = [
  'URUTAN',              // Col 0: Nomor urut baris (dibuat server, dipakai sebagai kunci baris)
  'UNIT',                // Col 1: Unit / ULTG penanggung jawab
  'TAHUN',               // Col 2: Tahun periode (YYYY)
  'BULAN',               // Col 3: Januari - Desember
  'No',                  // Col 4: Nomor indikator dalam kelompok (mis. 1, 1.1, 1.2)
  'Indikator Kinerja',   // Col 5: Teks induk + sub a./b. dalam satu sel
  'Satuan',              // Col 6: % / Hari / Kali / Unit
  'Bobot',               // Col 7: Bobot indikator (angka)
  'Target',              // Col 8: Nilai target
  'Realisasi',           // Col 9: Nilai realisasi
  '%',                   // Col 10: Persentase capaian (diisi user)
  'Nilai',               // Col 11: Nilai terbobot (diisi user)
  'Keterangan'           // Col 12: baik / masalah
];

var KINERJA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
// Keterangan boleh kosong: validasi memakai allowInvalid=true agar sel kosong tetap sah.
var KINERJA_KETERANGAN = ['baik', 'hati-hati', 'masalah'];
// Unit terbatas pada 4 UPT operasional.
var KINERJA_UNIT = ['UPT Semarang', 'UPT Salatiga', 'UPT Cirebon', 'UPT Purwokerto'];

// Header Kolom Baku Tab DataPekerjaan
var HEADERS_PEKERJAAN = [
  'Kode Pekerjaan',      // Col 0: JOB-YYYYMM-XXX
  'Tanggal Input',       // Col 1: YYYY-MM-DD HH:mm
  'Nama Pekerjaan',      // Col 2: Judul / Nama Tugas
  'Kategori',            // Col 3: Divisi / Kategori
  'Penanggung Jawab',    // Col 4: PIC Pelaksana
  'Tanggal Mulai',       // Col 5: YYYY-MM-DD
  'Tenggat Waktu',       // Col 6: YYYY-MM-DD
  'Prioritas',           // Col 7: Rendah / Sedang / Tinggi / Mendesak
  'Status',              // Col 8: Pending / Dalam Proses / Selesai
  'Catatan'              // Col 9: Rincian Catatan / Keterangan
];

// Header Kolom Baku Tab Anggaran
var HEADERS_ANGGARAN = [
  'Kode Anggaran',       // Col 0: OPR-YYYY-XXX atau INV-YYYY-XXX
  'Uraian Kegiatan',     // Col 1: Rincian pos belanja
  'Divisi',              // Col 2: Unit kerja penanggung jawab
  'Pagu Anggaran',       // Col 3: Nominal Pagu (Angka)
  'Realisasi',           // Col 4: Nominal Realisasi (Angka)
  'Sisa Anggaran',       // Col 5: Sisa (Pagu - Realisasi)
  'Persentase',          // Col 6: % Serapan
  'Status',              // Col 7: Belum Terserap / Berjalan / Terserap Penuh
  'Catatan',             // Col 8: Keterangan / Spesifikasi
  'Tanggal Update'       // Col 9: Waktu update terakhir
];

// Header Kolom Baku Tab DataPengguna
var HEADERS_PENGGUNA = [
  'User ID',             // Col 0: USR-001
  'Username',            // Col 1: username login
  'Password',            // Col 2: password
  'Nama Lengkap',        // Col 3: nama tampilan
  'Role',                // Col 4: jabatan/peran
  'Status'               // Col 5: Aktif / Nonaktif
];

// Header Kolom Baku Tab JadwalPenyaluran (14 Kolom Sesuai Tabel Pengguna)
var HEADERS_JADWAL_PENYALURAN = [
  'NO',                  // Col 0: Nomor urut sekuensial
  'NO.WO',               // Col 1: Nomor Work Order
  'NO. NOTIFICATION',    // Col 2: Nomor Notifikasi
  'LOKASI',              // Col 3: Lokasi / Gardu Induk
  'URAIAN PEKERJAAN',    // Col 4: Uraian pekerjaan pemeliharaan/penyaluran
  'PERALATAN PADAM',     // Col 5: Peralatan yang dipadamkan
  'RENCANA AWAL',        // Col 6: Tanggal rencana awal (YYYY-MM-DD)
  'RENCANA AKHIR',       // Col 7: Tanggal rencana akhir (YYYY-MM-DD)
  'TARGET HAR',          // Col 8: Target durasi / HAR
  'REALISASI',           // Col 9: Tanggal realisasi
  'REALISASI HAR',       // Col 10: Realisasi durasi / HAR
  'BAY',                 // Col 11: Nama / kode Bay
  'ULTG',                // Col 12: Unit Layanan Transmisi & Gardu Induk
  'STATUS'               // Col 13: Status pelaksanaan
];

/**
 * Fungsi Utama Inisialisasi Database Google Sheets (Safe Migration)
 * Jalankan fungsi ini pertama kali di Script Editor Google Apps Script.
 */
function initDatabase() {
  var ss = getSpreadsheet_();
  var logResult = [];

  // 1. Inisialisasi Tab DataPekerjaan
  var sheetJob = syncSheetWithHeaders_(ss, SHEET_NAMES.PEKERJAAN, HEADERS_PEKERJAAN);
  if (sheetJob.getLastRow() <= 1) {
    // Isi data awal contoh hanya jika sheet masih kosong (baru dibuat)
    seedInitialJobs_(sheetJob);
    logResult.push('Tab ' + SHEET_NAMES.PEKERJAAN + ': Berhasil dibuat & disuntik data sampel awal.');
  } else {
    logResult.push('Tab ' + SHEET_NAMES.PEKERJAAN + ': Sudah ada, header disinkronkan tanpa menghapus data riil.');
  }

  // 2. Inisialisasi Tab DataPengguna
  var sheetUser = syncSheetWithHeaders_(ss, SHEET_NAMES.PENGGUNA, HEADERS_PENGGUNA);
  if (sheetUser.getLastRow() <= 1) {
    // Isi data pengguna admin default jika masih kosong
    seedInitialUsers_(sheetUser);
    logResult.push('Tab ' + SHEET_NAMES.PENGGUNA + ': Akun pengguna awal berhasil disiapkan.');
  } else {
    logResult.push('Tab ' + SHEET_NAMES.PENGGUNA + ': Sudah ada, data pengguna dipertahankan.');
  }

  // 3. Inisialisasi Tab AnggaranOperasi
  var sheetOp = syncSheetWithHeaders_(ss, SHEET_NAMES.ANGGARAN_OPERASI, HEADERS_ANGGARAN);
  if (sheetOp.getLastRow() <= 1) {
    seedInitialBudgetOperasi_(sheetOp);
    logResult.push('Tab ' + SHEET_NAMES.ANGGARAN_OPERASI + ': Berhasil dibuat & disuntik data sampel awal.');
  } else {
    logResult.push('Tab ' + SHEET_NAMES.ANGGARAN_OPERASI + ': Sudah ada, header disinkronkan.');
  }

  // Migrasi tab lama hanya dijalankan secara eksplisit dari editor.
  if (!ss.getSheetByName(SHEET_NAMES.ANGGARAN_INVESTASI) && !ss.getSheetByName('ArsipAnggaranInvestasi') && !ss.getSheetByName('TahapMigrasiAnggaranInvestasi')) {
    createInvestmentSheet_(ss, SHEET_NAMES.ANGGARAN_INVESTASI);
  }

  // 5. Inisialisasi Tab JadwalPenyaluran
  var sheetJadwal = syncSheetWithHeaders_(ss, SHEET_NAMES.JADWAL_PENYALURAN, HEADERS_JADWAL_PENYALURAN);
  if (sheetJadwal.getLastRow() <= 1) {
    seedInitialJadwalPenyaluran_(sheetJadwal);
    logResult.push('Tab ' + SHEET_NAMES.JADWAL_PENYALURAN + ': Berhasil dibuat & disuntik data sampel awal.');
  } else {
    logResult.push('Tab ' + SHEET_NAMES.JADWAL_PENYALURAN + ': Sudah ada, header disinkronkan.');
  }

  // 6. Inisialisasi Tab DataKinerja
  var sheetKinerja = syncSheetWithHeaders_(ss, SHEET_NAMES.KINERJA, HEADERS_KINERJA);
  if (sheetKinerja.getLastRow() <= 1) {
    seedInitialKinerja_(sheetKinerja);
    logResult.push('Tab ' + SHEET_NAMES.KINERJA + ': Berhasil dibuat & disuntik data sampel awal.');
  } else {
    formatKinerjaSheet_(sheetKinerja);
    logResult.push('Tab ' + SHEET_NAMES.KINERJA + ': Sudah ada, header & format disinkronkan.');
  }

  Logger.log('=== HASIL SETUP DATABASE ===\n' + logResult.join('\n'));
  return {
    success: true,
    message: 'Setup database berhasil diselesaikan!',
    details: logResult
  };
}

/**
 * Sinkronisasi sheet dengan header secara non-destruktif.
 * Jika sheet belum ada, dibuatkan baru.
 * Jika sudah ada, kolom baru ditambahkan di sisi paling kanan tanpa mengubah data lama.
 */
function syncSheetWithHeaders_(ss, sheetName, targetHeaders) {
  var sheet = ss.getSheetByName(sheetName);
  
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    // Buat header baris 1
    sheet.getRange(1, 1, 1, targetHeaders.length).setValues([targetHeaders]);
    formatHeaderRow_(sheet, targetHeaders.length);
    return sheet;
  }

  // Jika sheet sudah ada, cek header yang ada
  var lastCol = sheet.getLastColumn();
  if (lastCol === 0) {
    sheet.getRange(1, 1, 1, targetHeaders.length).setValues([targetHeaders]);
    formatHeaderRow_(sheet, targetHeaders.length);
    return sheet;
  }

  var existingHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var missingHeaders = [];

  for (var i = 0; i < targetHeaders.length; i++) {
    if (existingHeaders.indexOf(targetHeaders[i]) === -1) {
      missingHeaders.push(targetHeaders[i]);
    }
  }

  // Jika ada header baru, tambahkan di sebelah kanan
  if (missingHeaders.length > 0) {
    sheet.getRange(1, lastCol + 1, 1, missingHeaders.length).setValues([missingHeaders]);
    formatHeaderRow_(sheet, lastCol + missingHeaders.length);
  }

  return sheet;
}

/**
 * Memformat baris header agar rapi dan profesional
 */
function formatHeaderRow_(sheet, totalCol) {
  var headerRange = sheet.getRange(1, 1, 1, totalCol);
  headerRange.setBackground('#1E1B4B'); // Dark Navy elegan
  headerRange.setFontColor('#FFFFFF');
  headerRange.setFontWeight('bold');
  headerRange.setHorizontalAlignment('center');
  headerRange.setVerticalAlignment('middle');
  sheet.setRowHeight(1, 38);
  sheet.setFrozenRows(1);
}

/**
 * Menyuntikkan data sampel pekerjaan awal jika sheet baru dibuat
 */
function seedInitialJobs_(sheet) {
  var sampleRows = [
    [
      'JOB-202611-001',
      '2026-11-10 09:00',
      'Perancangan Antarmuka Dashboard Hirezy Style',
      'Desain & UI/UX',
      'Mas Ayub',
      '2026-11-10',
      '2026-11-12',
      'Tinggi',
      'Selesai',
      'Tampilan antarmuka mengadopsi palet lavender dan lime clean'
    ],
    [
      'JOB-202611-002',
      '2026-11-11 08:30',
      'Integrasi Formulir Input & Auto-Numbering Sekuensial',
      'IT & Software',
      'Mas Ayub',
      '2026-11-11',
      '2026-11-13',
      'Mendesak',
      'Dalam Proses',
      'Menggunakan LockService backend anti-tabrakan multi-user'
    ],
    [
      'JOB-202611-003',
      '2026-11-11 10:15',
      'Penyusunan Modul Rekap & Filter Status Pekerjaan',
      'Operasional',
      'Budi Santoso',
      '2026-11-12',
      '2026-11-15',
      'Sedang',
      'Pending',
      'Menampilkan 4 kartu ringkasan metrik dan fitur ekspor data'
    ],
    [
      'JOB-202611-004',
      '2026-11-11 11:00',
      'Sosialisasi Penggunaan Web Input Pekerjaan Tim',
      'Administrasi & HR',
      'Siti Rahma',
      '2026-11-16',
      '2026-11-18',
      'Rendah',
      'Pending',
      'Pelatihan operasional untuk seluruh koordinator divisi'
    ]
  ];

  sheet.getRange(2, 1, sampleRows.length, sampleRows[0].length).setValues(sampleRows);
  sheet.autoResizeColumns(1, sampleRows[0].length);
}

/**
 * Menghasilkan hash SHA-256 dengan salt aplikasi agar password tidak tersimpan polos
 */
function hashPasswordForSeed_(plain) {
  var raw = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    'SIMORA_SALT_V1::' + String(plain || ''),
    Utilities.Charset.UTF_8
  );
  var hex = '';
  for (var i = 0; i < raw.length; i++) {
    var b = raw[i];
    if (b < 0) b += 256;
    var h = b.toString(16);
    hex += (h.length === 1 ? '0' + h : h);
  }
  return 'SHA256:' + hex;
}

/**
 * Menyuntikkan pengguna default (password ter-hash SHA-256)
 */
function seedInitialUsers_(sheet) {
  var sampleUsers = [
    [
      'USR-001',
      'admin',
      hashPasswordForSeed_('admin123'),
      'Mas Ayub',
      'Super Admin',
      'Aktif'
    ],
    [
      'USR-002',
      'staff',
      hashPasswordForSeed_('staff123'),
      'Staff Pelaksana',
      'Operator',
      'Aktif'
    ]
  ];

  sheet.getRange(2, 1, sampleUsers.length, sampleUsers[0].length).setValues(sampleUsers);
  sheet.autoResizeColumns(1, sampleUsers[0].length);
}

/**
 * Menyuntikkan sampel data Anggaran Operasi
 */
function seedInitialBudgetOperasi_(sheet) {
  var sampleRows = [
    [
      'OPR-2026-001',
      'Biaya Operasional & Pemeliharaan Server Cloud',
      'IT & Software',
      75000000,
      45000000,
      30000000,
      '60.0%',
      'Berjalan',
      'Kontrak langganan cloud hosting Q1 - Q3',
      '2026-11-20 10:00'
    ],
    [
      'OPR-2026-002',
      'Pengadaan Perlengkapan Kantor & ATK Divisi',
      'Administrasi & HR',
      35000000,
      28000000,
      7000000,
      '80.0%',
      'Berjalan',
      'Kebutuhan operasional semester II',
      '2026-11-22 14:30'
    ],
    [
      'OPR-2026-003',
      'Pemeliharaan Rutin Armada Lapangan & BBM',
      'Operasional',
      50000000,
      50000000,
      0,
      '100.0%',
      'Terserap Penuh',
      'Realisasi serapan pemeliharaan tuntas',
      '2026-11-24 09:15'
    ]
  ];

  sheet.getRange(2, 1, sampleRows.length, sampleRows[0].length).setValues(sampleRows);
  sheet.autoResizeColumns(1, sampleRows[0].length);
}

/**
 * Menyuntikkan sampel data Jadwal Penyaluran (14 Kolom Baku)
 */
function seedInitialJadwalPenyaluran_(sheet) {
  var sampleRows = [
    [1, 'WO-2026-001', 'NOTIF-2026-101', 'GI 150kV Waru', 'Pemeliharaan rutin IBT #1 dan proteksi', 'IBT 1 500/150kV', '2026-11-20', '2026-11-20', 8, '2026-11-20', 8, 'IBT', 'ULTG Sidoarjo', 'Selesai'],
    [2, 'WO-2026-002', 'NOTIF-2026-102', 'GI 150kV Gresik', 'Penggantian isolator tumpu dan uji SUTT LINE', 'PMS Line Gresik-Tandes', '2026-11-22', '2026-11-23', 14, '2026-11-23', 14, 'LINE', 'ULTG Gresik', 'Selesai'],
    [3, 'WO-2026-003', 'NOTIF-2026-103', 'GI 150kV Surabaya Barat', 'Kalibrasi rele diferensial dan uji TRAFO #1', 'Trafo Tenaga 60 MVA #1', '2026-11-25', '2026-11-26', 12, '', '', 'TRAFO', 'ULTG Surabaya', 'ABK'],
    [4, 'WO-2026-004', 'NOTIF-2026-104', 'GI 500kV Krian', 'Inspeksi bushing dan pendingin REAKTOR', 'Reaktor 50 MVAR', '2026-11-27', '2026-11-28', 6, '2026-11-28', 6, 'REAKTOR', 'ULTG Sidoarjo', 'Selesai'],
    [5, 'WO-2026-005', 'NOTIF-2026-105', 'GI 150kV Waru', 'Pengukuran tahanan kontak KOPEL Bus A-B', 'PMT Kopel 150kV', '2026-11-29', '2026-11-29', 5, '', '', 'KOPEL', 'ULTG Sidoarjo', 'Terjadwal'],
    [6, 'WO-2026-006', 'NOTIF-2026-106', 'GI 500kV Gresik', 'Uji keserempakan PMT DIA 500kV', 'PMT Diameter 1A', '2026-12-01', '2026-12-02', 9, '', '', 'PMT DIA', 'ULTG Gresik', 'Terjadwal'],
    [7, 'WO-2026-007', 'NOTIF-2026-107', 'GI 150kV Kupang', 'Pembersihan bank KAPASITOR 25 MVAR', 'Kapasitor Bank #2', '2026-12-03', '2026-12-03', 4, '2026-12-03', 4, 'KAPASITOR', 'ULTG Surabaya', 'Selesai'],
    [8, 'WO-2026-008', 'NOTIF-2026-108', 'GI 150kV Manyar', 'Pemeliharaan PMT & CT Bus SECTION', 'Bus Section 150kV', '2026-12-05', '2026-12-05', 3, '', '', 'SECTION', 'ULTG Gresik', 'ABK']
  ];

  sheet.getRange(2, 1, sampleRows.length, sampleRows[0].length).setValues(sampleRows);
  sheet.autoResizeColumns(1, sampleRows[0].length);
}

/**
 * Menyuntikkan sampel data Kinerja + format kolom (13 Kolom Baku).
 * 9 indikator inti. Kolom % = capaian (dasar warna/status), Nilai = nilai terbobot.
 */
function seedInitialKinerja_(sheet) {
  // [No, Indikator, Satuan, Bobot, Target, Realisasi, %, Nilai, Keterangan]
  var core = [
    ['1', 'Faktor Ketersediaan Trafo dan Transmisi', '%', 15, 99.00, 90.45, 91.36, 13.70, 'masalah'],
    ['2', 'Keandalan Line Transmisi dan Trafo Transmisi', '%', 15, 98.00, 98.90, 100.92, 15.14, 'baik'],
    ['3', 'Emergency Response Time (System Recovery Time)', 'Jam', 10, 2.00, 1.00, 100.00, 10.00, 'baik'],
    ['4', 'Pengendalian Proteksi Security', '%', 10, 100.00, 100.00, 100.00, 10.00, 'baik'],
    ['5', 'Pengendalian Penggunaan Anggaran Investasi dan Penghapusan ATTB', '%', 15, 100.00, 100.00, 100.00, 15.00, 'baik'],
    ['6', 'Penyelesaian Tahapan Proyek RUPTL', '%', 10, 100.00, 100.00, 100.00, 10.00, 'baik'],
    ['7', 'Penyelesaian Dokumen Legal Aset Tanah PLN, Komunikasi, dan TJSL', '%', 10, 100.00, 100.00, 100.00, 10.00, 'baik'],
    ['8', 'Tata Kelola Aset, Material Cadang, dan Pergudangan Transmisi', '%', 10, 100.00, 100.00, 100.00, 10.00, 'baik'],
    ['9', 'Kepatuhan, Maturity Level, dan Tata Kelola Perusahaan', 'Level', 5, 4.00, 3.98, 99.50, 4.98, 'hati-hati']
  ];

  var sampleRows = core.map(function (row, i) {
    return [i + 1, 'UPT Semarang', 2026, 'Desember', row[0], row[1], row[2], row[3], row[4], row[5], row[6], row[7], row[8]];
  });

  var startRow = Math.max(2, sheet.getLastRow() + 1);
  sheet.getRange(startRow, 1, sampleRows.length, HEADERS_KINERJA.length).setValues(sampleRows);
  formatKinerjaSheet_(sheet);
  sheet.autoResizeColumns(1, 5);
  sheet.setColumnWidth(6, 380);
}

/**
 * Format tab DataKinerja: lebar kolom, wrap teks indikator, dropdown BULAN & Keterangan,
 * serta format angka. Aman dipanggil berulang (tidak menyentuh isi baris).
 */
function formatKinerjaSheet_(sheet) {
  sheet.setFrozenRows(1);
  sheet.getRange('A:A').setNumberFormat('0');
  sheet.getRange('B:B').setNumberFormat('@');
  sheet.getRange('C:C').setNumberFormat('0');
  sheet.getRange('E:E').setNumberFormat('@');
  sheet.getRange('G:G').setNumberFormat('@');
  sheet.getRange('H:J').setNumberFormat('#,##0.00');
  sheet.getRange('K:L').setNumberFormat('#,##0.00');
  sheet.getRange('F2:F').setWrap(true).setVerticalAlignment('top');
  sheet.getRange('A2:B').setVerticalAlignment('top');
  sheet.getRange('C2:E').setVerticalAlignment('top');
  sheet.getRange('G2:M').setVerticalAlignment('top');
  sheet.getRange('F:F').setHorizontalAlignment('left');

  var bulanRule = SpreadsheetApp.newDataValidation().requireValueInList(KINERJA_BULAN, true).setAllowInvalid(false).build();
  sheet.getRange('D2:D').setDataValidation(bulanRule);

  var unitRule = SpreadsheetApp.newDataValidation().requireValueInList(KINERJA_UNIT, true).setAllowInvalid(false).build();
  sheet.getRange('B2:B').setDataValidation(unitRule);

  // allowInvalid=true: sel kosong (atau nilai lama) tetap sah, hanya membantu isian cepat.
  var keteranganRule = SpreadsheetApp.newDataValidation().requireValueInList(KINERJA_KETERANGAN, true).setAllowInvalid(true).build();
  sheet.getRange('M2:M').setDataValidation(keteranganRule);
}

/**
 * Mengambil Spreadsheet aktif
 */
function getSpreadsheet_() {
  try {
    var active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) return active;
    throw new Error('Spreadsheet aktif tidak tersedia.');
  } catch (err) {
    // Fallback jika menggunakan standalone script terikat property
    var propId = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
    if (propId) {
      return SpreadsheetApp.openById(propId);
    }
    throw new Error('Spreadsheet tidak terdeteksi. Hubungkan skrip ini ke Google Sheets atau pasang SPREADSHEET_ID pada Script Properties.');
  }
}


var INVESTMENT_HEADERS = ['Tahun Anggaran', 'Perencanaan', 'Cluster', 'Uraian Pekerjaan', 'Lokasi', 'Nilai Anggaran (ribu rupiah)', 'COD', 'Progres Fisik', 'Judul Dokumen'];
var INVESTMENT_PLANNING = ['Non RUPTL', 'RUPTL'];
var INVESTMENT_PHYSICAL_PROGRESS = [
  'ENJINIRING - Belum Ada Tahapan',
  'ENJINIRING - SKI Terbit & DRP',
  'ENJINIRING - Re Survey',
  'RENDAN - Desain Enjiniring / Dokumen Teknis',
  'RENDAN - Penyusunan Dokumen RKS',
  'LAKSDA - Dokumen Pengadaan / RKS',
  'LAKSDA - Persiapan Pengadaan (Izin Prinsip, HPS, Jadwal pengadaan)',
  'LAKSDA - Pengumuman Pengadaan',
  'LAKSDA - Pendaftaran & Pengambilan Dokumen Tender / RKS',
  'LAKSDA - Aanwijzing',
  'LAKSDA - Pemasukan Dokumen Penawaran',
  'LAKSDA - Pembukaan Dokumen dan Evaluasi',
  'LAKSDA - Klarifikasi dan Negosiasi Harga',
  'LAKSDA - Value for Money (VFM)',
  'LAKSDA - Izin Prinsip Tanda Tangan Kontrak',
  'LAKSDA - Usulan Penetapan Pemenang',
  'LAKSDA - Penetapan dan Pengumuman Pemenang',
  'LAKSDA - Sanggah',
  'LAKSDA - Penunjukan Penyedia Barang/Jasa',
  'LAKSDA - Contract Discussion Agreement (CDA)',
  'TERKONTRAK - Penandatanganan Kontrak / Kontrak Rinci',
  'LAKSDA - KHS Pusat',
  'TERKONTRAK - Non Kontrak',
  'ENJINIRING - Gagal Tender',
  'BATAL - Dibatalkan'
];
var LEGACY_INVESTMENT_HEADERS = ['Tahun', 'Uraian pekerjaan', 'lokasi', 'nilai anggaran', 'tahapan', 'COD (batas selesai)'];
var INVESTMENT_ID_KEY = 'PLANOVA_INVESTMENT_ID';

/**
 * Reads investment dropdown options (Perencanaan, Cluster, Progres Fisik) from the sheet.
 * Read-only on purpose: formatting/validation writes used to run on every page load and
 * could fail the whole request, leaving the table empty.
 */
function getInvestmentOptions_() {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(SHEET_NAMES.ANGGARAN_INVESTASI);
  if (!sheet) {
    // ponytail: create an empty schema; legacy data stays untouched until explicit migration.
    sheet = createInvestmentSheet_(ss, SHEET_NAMES.ANGGARAN_INVESTASI);
  }
  if (investmentHeadersMatch_(sheet, LEGACY_INVESTMENT_HEADERS) ||
      (typeof HEADERS_ANGGARAN !== 'undefined' && investmentHeadersMatch_(sheet, HEADERS_ANGGARAN))) {
    throw new Error('Skema investasi belum aktif. Jalankan migrateInvestmentSheet_ dari editor Apps Script.');
  }
  var count = Math.max(0, sheet.getLastRow() - 1);
  var column = function (index) {
    return count ? sheet.getRange(2, index, count, 1).getValues().flat().map(String).map(function (value) { return value.trim(); }).filter(Boolean) : [];
  };
  var planning = Array.from(new Set(column(2).concat(INVESTMENT_PLANNING)));
  var clusters = Array.from(new Set(column(3))).sort();
  var physicalProgress = Array.from(new Set(INVESTMENT_PHYSICAL_PROGRESS.concat(column(8))));
  return { sheet: sheet, planning: planning, clusters: clusters, physicalProgress: physicalProgress };
}

function investmentHeadersMatch_(sheet, headers) {
  return sheet.getLastColumn() === headers.length &&
    sheet.getRange(1, 1, 1, headers.length).getValues()[0].every(function (value, i) { return value === headers[i]; });
}

function createInvestmentSheet_(ss, name) {
  var sheet = ss.insertSheet(name);
  sheet.getRange(1, 1, 1, INVESTMENT_HEADERS.length).setValues([INVESTMENT_HEADERS]);
  sheet.getRange('D:E').setNumberFormat('@');
  sheet.getRange('G:I').setNumberFormat('@');
  sheet.getRange('F:F').setNumberFormat('#,##0.##');
  sheet.getRange('H2:H').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList(INVESTMENT_PHYSICAL_PROGRESS, true).setAllowInvalid(false).build());
  formatHeaderRow_(sheet, INVESTMENT_HEADERS.length);
  return sheet;
}

function investmentRowIds_(sheet) {
  var ids = new Map();
  var used = new Set();
  sheet.createDeveloperMetadataFinder().withKey(INVESTMENT_ID_KEY).find().forEach(function (meta) {
    var rowRange = meta.getLocation().getRow();
    if (!rowRange) return;
    var row = rowRange.getRow();
    var id = meta.getValue();
    if (!row || ids.has(row) || used.has(id)) throw new Error('Metadata investasi tidak unik.');
    ids.set(row, id);
    used.add(id);
  });
  return ids;
}

function addInvestmentRowId_(sheet, row, id) {
  sheet.getRange(row, 1, 1, sheet.getMaxColumns()).addDeveloperMetadata(INVESTMENT_ID_KEY, id);
}

function writeInvestmentRow_(sheet, row, values) {
  // Teks dengan awalan formula tetap disimpan sebagai teks literal.
  sheet.getRange(row, 2, 1, 4).setNumberFormat('@');
  sheet.getRange(row, 6, 1, 1).setNumberFormat('#,##0.##');
  sheet.getRange(row, 8, 1, 2).setNumberFormat('@');
  sheet.getRange(row, 1, 1, INVESTMENT_HEADERS.length).setValues([values.map(investmentCellInput_)]);
}

function investmentCellInput_(value) {
  return typeof value === 'string' && /^[=']/.test(value) ? "'" + value : value;
}

// Jalankan dari editor Apps Script; akhiran _ mencegah pemanggilan dari halaman web.
function migrateInvestmentSheet_() {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = getSpreadsheet_();
    var name = SHEET_NAMES.ANGGARAN_INVESTASI;
    var archive = 'ArsipAnggaranInvestasi';
    var staging = 'TahapMigrasiAnggaranInvestasi';
    var source = ss.getSheetByName(name);
    if (!source) {
      if (ss.getSheetByName(archive) || ss.getSheetByName(staging)) throw new Error('Migrasi tertunda. Periksa arsip dan tab sementara sebelum melanjutkan.');
      createInvestmentSheet_(ss, name);
      return 'Tab AnggaranInvestasi dibuat tanpa data contoh.';
    }
    if (investmentHeadersMatch_(source, INVESTMENT_HEADERS)) {
      var ids = investmentRowIds_(source);
      var currentCount = source.getLastRow() - 1;
      if (currentCount) source.getRange(2, 1, currentCount, INVESTMENT_HEADERS.length).getValues().forEach(function (row, i) {
        if (!ids.has(i + 2) && row.some(function (cell) { return cell !== ''; })) addInvestmentRowId_(source, i + 2, Utilities.getUuid());
      });
      return 'Skema sudah aktif. Tidak ada migrasi ulang.';
    }
    if (ss.getSheetByName(archive) || ss.getSheetByName(staging)) {
      throw new Error('Tab arsip atau sementara sudah ada. Periksa migrasi terdahulu sebelum melanjutkan.');
    }
    // ponytail: skema lama tidak dipetakan otomatis karena Cluster tidak punya padanan; tab asli diarsipkan utuh dan tab baru dibuat kosong.
    if (!investmentHeadersMatch_(source, LEGACY_INVESTMENT_HEADERS) || source.getLastColumn() !== LEGACY_INVESTMENT_HEADERS.length) {
      throw new Error('Header lama tidak cocok. Tidak ada data yang diubah.');
    }
    var originalCount = source.getLastRow() - 1;
    var snapshot = function () { return originalCount ? source.getRange(2, 1, originalCount, LEGACY_INVESTMENT_HEADERS.length).getValues() : []; };
    var original = snapshot();
    var target = ss.insertSheet(staging);
    target.getRange(1, 1, 1, INVESTMENT_HEADERS.length).setValues([INVESTMENT_HEADERS]);
    target.getRange('D:E').setNumberFormat('@');
    target.getRange('G:I').setNumberFormat('@');
    target.getRange('F:F').setNumberFormat('#,##0.##');
    target.getRange('H2:H').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(INVESTMENT_PHYSICAL_PROGRESS, true).setAllowInvalid(false).build());
    formatHeaderRow_(target, INVESTMENT_HEADERS.length);
    SpreadsheetApp.flush();
    if (!investmentHeadersMatch_(target, INVESTMENT_HEADERS) || target.getLastRow() !== 1 ||
        !investmentHeadersMatch_(source, LEGACY_INVESTMENT_HEADERS) || source.getLastRow() !== originalCount + 1 || JSON.stringify(snapshot()) !== JSON.stringify(original)) {
      throw new Error('Verifikasi migrasi gagal. Tab asal tidak diubah; periksa tab sementara.');
    }
    // Tab asal menjadi arsip utuh, termasuk formula, format, dan riwayat kolom lama.
    source.setName(archive);
    try { target.setName(name); }
    catch (err) { source.setName(name); throw err; }
    return 'Tab baru dibuat kosong. Data lama dipertahankan utuh di ' + archive + '.';
  } finally {
    lock.releaseLock();
  }
}
