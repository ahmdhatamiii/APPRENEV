/**
 * ==============================================================================
 * ZettBOT: code.gs - Backend Controller & API Handler
 * PLANOVA - Planning, Analyzing, Evaluation, dan Reporting (Hirezy Style)
 * ==============================================================================
 * Mengelola antarmuka doGet, otentikasi login, generator penomoran otomatis
 * sekuensial dengan LockService, pembacaan indeks kolom baku, dan manipulasi data.
 * ==============================================================================
 */

// Konstanta Pemetaan Indeks Kolom (0-based Index Mapping)
var COL_JOB = {
  KODE: 0,        // Kolom A: Kode Pekerjaan (JOB-YYYYMM-XXX)
  TANGGAL: 1,     // Kolom B: Tanggal & Waktu Input
  NAMA: 2,        // Kolom C: Nama Pekerjaan
  KATEGORI: 3,    // Kolom D: Kategori / Divisi
  PIC: 4,         // Kolom E: Penanggung Jawab
  TGL_MULAI: 5,   // Kolom F: Tanggal Mulai
  TGL_SELESAI: 6, // Kolom G: Tenggat Waktu / Selesai
  PRIORITAS: 7,   // Kolom H: Tingkat Prioritas
  STATUS: 8,      // Kolom I: Status Pengerjaan
  CATATAN: 9      // Kolom J: Catatan Rinci
};

var COL_USER = {
  ID: 0,          // Kolom A: User ID
  USERNAME: 1,    // Kolom B: Username
  PASSWORD: 2,    // Kolom C: Password
  NAMA: 3,        // Kolom D: Nama Lengkap
  ROLE: 4,        // Kolom E: Role / Jabatan
  STATUS: 5       // Kolom F: Status Akun
};

var COL_ANGGARAN = {
  KODE: 0,        // Kolom A: Kode Anggaran (OPR-YYYY-XXX / INV-YYYY-XXX)
  URAIAN: 1,      // Kolom B: Uraian Kegiatan
  DIVISI: 2,      // Kolom C: Divisi
  PAGU: 3,        // Kolom D: Pagu Anggaran
  REALISASI: 4,   // Kolom E: Realisasi
  SISA: 5,        // Kolom F: Sisa Anggaran
  PERSEN: 6,      // Kolom G: Persentase
  STATUS: 7,      // Kolom H: Status
  CATATAN: 8,     // Kolom I: Catatan
  TGL_UPDATE: 9   // Kolom J: Tanggal Update
};

var COL_JADWAL = {
  NO: 0,               // Kolom A: NO
  NO_WO: 1,            // Kolom B: NO.WO
  NO_NOTIFICATION: 2,  // Kolom C: NO. NOTIFICATION
  LOKASI: 3,           // Kolom D: LOKASI
  URAIAN_PEKERJAAN: 4, // Kolom E: URAIAN PEKERJAAN
  PERALATAN_PADAM: 5,  // Kolom F: PERALATAN PADAM
  RENCANA_AWAL: 6,     // Kolom G: RENCANA AWAL
  RENCANA_AKHIR: 7,    // Kolom H: RENCANA AKHIR
  TARGET_HAR: 8,       // Kolom I: TARGET HAR
  REALISASI: 9,        // Kolom J: REALISASI
  REALISASI_HAR: 10,   // Kolom K: REALISASI HAR
  BAY: 11,             // Kolom L: BAY
  ULTG: 12,            // Kolom M: ULTG
  STATUS: 13           // Kolom N: STATUS
};

var COL_KINERJA = {
  URUTAN: 0,           // Kolom A: Nomor urut baris (kunci baris)
  UNIT: 1,             // Kolom B: Unit kerja
  TAHUN: 2,            // Kolom C: Tahun periode
  BULAN: 3,            // Kolom D: Nama bulan
  NO: 4,               // Kolom E: Nomor indikator dalam kelompok
  INDIKATOR: 5,        // Kolom F: Teks indikator (induk + sub a./b.)
  SATUAN: 6,           // Kolom G: Satuan
  BOBOT: 7,            // Kolom H: Bobot
  TARGET: 8,           // Kolom I: Target
  REALISASI: 9,        // Kolom J: Realisasi
  PERSEN: 10,          // Kolom K: Persentase capaian
  NILAI: 11,           // Kolom L: Nilai terbobot
  KETERANGAN: 12       // Kolom M: baik / masalah
};

var KINERJA_COL_COUNT = 13;

/**
 * Endpoint Utama Web App (doGet)
 * Mendukung tampilan HTML langsung di GAS maupun pemanggilan JSON API (?action=...)
 */
function doGet(e) {
  if (e && e.parameter && e.parameter.action) {
    return handleApiRequest_(e.parameter.action, e.parameter.params);
  }
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('PLANOVA - Planning, Analyzing, Evaluation, dan Reporting')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Endpoint JSON API (doPost) untuk Vercel Serverless Proxy (/api/gas)
 */
function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var payload = JSON.parse(raw);
    return handleApiRequest_(payload.action, payload.params);
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: 'Payload POST tidak valid: ' + (err && err.message ? err.message : String(err))
    });
  }
}

/**
 * Dispatcher aman: hanya mengizinkan pemanggilan fungsi publik berawalan "api"
 */
function handleApiRequest_(action, rawParams) {
  try {
    var fnName = String(action || '').trim();
    if (!/^api[A-Za-z0-9_]+$/.test(fnName)) {
      return jsonResponse_({ ok: false, error: 'Action tidak diizinkan: ' + fnName });
    }

    var params = [];
    if (Array.isArray(rawParams)) {
      params = rawParams;
    } else if (typeof rawParams === 'string' && rawParams.trim() !== '') {
      var parsed = JSON.parse(rawParams);
      params = Array.isArray(parsed) ? parsed : [parsed];
    }

    var globalScope = (typeof globalThis !== 'undefined') ? globalThis : this;
    if (typeof globalScope[fnName] !== 'function') {
      return jsonResponse_({ ok: false, error: 'Fungsi backend tidak ditemukan: ' + fnName });
    }

    var result = globalScope[fnName].apply(globalScope, params);
    return jsonResponse_({ ok: true, result: result });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err)
    });
  }
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Mengambil referensi Spreadsheet aktif
 */
function getDb_() {
  try {
    return SpreadsheetApp.getActiveSpreadsheet();
  } catch (err) {
    var propId = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
    if (propId) {
      return SpreadsheetApp.openById(propId);
    }
    throw new Error('Spreadsheet tidak ditemukan. Pastikan skrip terikat pada Google Sheets atau SPREADSHEET_ID sudah diatur.');
  }
}

/**
 * ==============================================================================
 * 1. KEAMANAN OTENTIKASI, HASHING SHA-256 & TOKEN SESI SERVER
 * ==============================================================================
 */
var AUTH_SALT_ = 'SIMORA_SALT_V1::';
var SESSION_TTL_SEC_ = 21600; // 6 jam

/**
 * Menghasilkan hash SHA-256 dengan salt aplikasi
 */
function hashPassword_(plain) {
  var raw = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    AUTH_SALT_ + String(plain || ''),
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
 * Memverifikasi password (mendukung hash SHA-256 maupun migrasi otomatis data lama)
 */
function verifyPasswordAndUpgrade_(sheetUser, targetRowNumber, inputPass, storedPass) {
  var cleanStored = String(storedPass || '').trim();
  var cleanInput = String(inputPass || '').trim();
  if (!cleanStored || !cleanInput) return false;

  if (cleanStored.indexOf('SHA256:') === 0) {
    return hashPassword_(cleanInput) === cleanStored;
  }

  // Kompatibilitas data lama (plaintext) + upgrade otomatis ke SHA-256 saat berhasil
  if (cleanStored === cleanInput) {
    try {
      sheetUser.getRange(targetRowNumber, COL_USER.PASSWORD + 1).setValue(hashPassword_(cleanInput));
    } catch (ignore) {}
    return true;
  }
  return false;
}

/**
 * Membuat & menyimpan token sesi aman di CacheService server
 */
function createSession_(user) {
  var token = Utilities.getUuid() + '-' + Utilities.getUuid();
  var payload = {
    id: user.id,
    username: user.username,
    nama: user.nama,
    role: user.role,
    exp: Date.now() + (SESSION_TTL_SEC_ * 1000)
  };
  CacheService.getScriptCache().put('AUTH_' + token, JSON.stringify(payload), SESSION_TTL_SEC_);
  return token;
}

/**
 * Gerbang Otorisasi Wajib: Memvalidasi token sesi di server sebelum eksekusi API
 */
function requireAuth_(token) {
  var cleanToken = String(token || '').trim();
  if (!cleanToken) return null;

  var cache = CacheService.getScriptCache();
  var raw = cache.get('AUTH_' + cleanToken);
  if (!raw) return null;

  try {
    var session = JSON.parse(raw);
    if (!session || !session.username || (session.exp && Date.now() > session.exp)) {
      cache.remove('AUTH_' + cleanToken);
      return null;
    }
    return session;
  } catch (e) {
    return null;
  }
}

function unauthorizedResponse_() {
  return {
    success: false,
    authError: true,
    message: 'Akses ditolak: Sesi login tidak valid atau telah berakhir. Silakan masuk ulang.'
  };
}

/**
 * 1A. API LOGIN & VERIFIKASI AKUN (DENGAN PROTEKSI BRUTE-FORCE)
 */
function apiLogin(username, password) {
  try {
    if (!username || !password) {
      return { success: false, message: 'Username dan Password wajib diisi!' };
    }

    var cleanUser = String(username).trim().toLowerCase();
    var cleanPass = String(password).trim();
    var cache = CacheService.getScriptCache();

    // Cek kunci brute-force sementara
    if (cache.get('LOGIN_LOCK_' + cleanUser) === '1') {
      return {
        success: false,
        message: 'Terlalu banyak percobaan login gagal. Akun dikunci sementara selama 5 menit.'
      };
    }

    var ss = getDb_();
    var sheetUser = ss.getSheetByName('DataPengguna');
    if (!sheetUser) {
      initDatabase();
      sheetUser = ss.getSheetByName('DataPengguna');
    }

    var lastRow = sheetUser.getLastRow();
    if (lastRow <= 1) {
      return { success: false, message: 'Tabel pengguna masih kosong. Jalankan initDatabase() terlebih dahulu.' };
    }

    var data = sheetUser.getRange(2, 1, lastRow - 1, 6).getValues();

    for (var i = 0; i < data.length; i++) {
      var row = data[i];
      var uName = String(row[COL_USER.USERNAME] || '').trim().toLowerCase();
      var uStatus = String(row[COL_USER.STATUS] || '').trim();

      if (uName === cleanUser) {
        if (uStatus.toLowerCase() === 'nonaktif') {
          return { success: false, message: 'Akun Anda sedang dinonaktifkan. Hubungi Administrator.' };
        }
        if (verifyPasswordAndUpgrade_(sheetUser, i + 2, cleanPass, row[COL_USER.PASSWORD])) {
          cache.remove('LOGIN_FAIL_' + cleanUser);
          var userObj = {
            id: String(row[COL_USER.ID] || ''),
            username: String(row[COL_USER.USERNAME] || ''),
            nama: String(row[COL_USER.NAMA] || 'User'),
            role: String(row[COL_USER.ROLE] || 'Staff')
          };
          var token = createSession_(userObj);
          return {
            success: true,
            message: 'Login berhasil!',
            token: token,
            user: userObj
          };
        }
      }
    }

    // Catat kegagalan untuk proteksi brute-force
    var failCount = parseInt(cache.get('LOGIN_FAIL_' + cleanUser) || '0', 10) + 1;
    if (failCount >= 5) {
      cache.put('LOGIN_LOCK_' + cleanUser, '1', 300);
      cache.remove('LOGIN_FAIL_' + cleanUser);
      return {
        success: false,
        message: 'Percobaan login gagal 5 kali. Akses dikunci sementara selama 5 menit.'
      };
    }
    cache.put('LOGIN_FAIL_' + cleanUser, String(failCount), 300);

    return { success: false, message: 'Username atau Password salah.' };
  } catch (err) {
    return { success: false, message: 'Terjadi kesalahan sistem login: ' + err.message };
  }
}

/**
 * 1B. API VERIFIKASI TOKEN SESI SAAT RELOAD HALAMAN
 */
function apiVerifySession(token) {
  var session = requireAuth_(token);
  if (!session) {
    return unauthorizedResponse_();
  }
  return {
    success: true,
    user: {
      id: session.id,
      username: session.username,
      nama: session.nama,
      role: session.role
    }
  };
}

/**
 * 1C. API LOGOUT (MENCABUT TOKEN SESI DI SERVER)
 */
function apiLogout(token) {
  var cleanToken = String(token || '').trim();
  if (cleanToken) {
    CacheService.getScriptCache().remove('AUTH_' + cleanToken);
  }
  return { success: true };
}

/**
 * Helper Internal: Menghasilkan ID Pekerjaan Sekuensial
 */
function generateNextJobIdInSheet_(sheet) {
  var now = new Date();
  var year = now.getFullYear();
  var month = ('0' + (now.getMonth() + 1)).slice(-2);
  var prefix = 'JOB-' + year + month + '-';

  var lastRow = sheet.getLastRow();
  var maxSeq = 0;

  if (lastRow > 1) {
    var codes = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < codes.length; i++) {
      var strCode = String(codes[i][0] || '').trim();
      if (strCode.indexOf(prefix) === 0) {
        var numPart = parseInt(strCode.substring(prefix.length), 10);
        if (!isNaN(numPart) && numPart > maxSeq) {
          maxSeq = numPart;
        }
      }
    }
  }

  return prefix + ('000' + (maxSeq + 1)).slice(-3);
}

/**
 * 2. API GENERATOR KODE UNIK OTOMATIS & SEKUENSIAL (LOCK SERVICE)
 */
function apiGenerateNextJobId(token) {
  if (!requireAuth_(token)) return unauthorizedResponse_();

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var ss = getDb_();
    var sheet = ss.getSheetByName('DataPekerjaan');
    if (!sheet) {
      initDatabase();
      sheet = ss.getSheetByName('DataPekerjaan');
    }

    return {
      success: true,
      nextId: generateNextJobIdInSheet_(sheet)
    };
  } catch (err) {
    return {
      success: false,
      message: 'Gagal menghasilkan ID unik: ' + err.message
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 3. API MENGAMBIL SELURUH DATA REKAP & METRIK
 */
function apiGetDashboardData(token) {
  if (!requireAuth_(token)) return unauthorizedResponse_();

  try {
    var ss = getDb_();
    var sheet = ss.getSheetByName('DataPekerjaan');
    if (!sheet) {
      initDatabase();
      sheet = ss.getSheetByName('DataPekerjaan');
    }

    var lastRow = sheet.getLastRow();
    var jobs = [];
    var metrics = {
      total: 0,
      selesai: 0,
      proses: 0,
      pending: 0
    };

    if (lastRow > 1) {
      var numCols = 10;
      var rawData = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();

      for (var i = 0; i < rawData.length; i++) {
        var row = rawData[i];
        var kode = String(row[COL_JOB.KODE] || '').trim();
        if (!kode) continue;

        var status = String(row[COL_JOB.STATUS] || 'Pending').trim();
        var jobItem = {
          kode: kode,
          tglInput: formatDateValue_(row[COL_JOB.TANGGAL]),
          nama: String(row[COL_JOB.NAMA] || ''),
          kategori: String(row[COL_JOB.KATEGORI] || 'Umum'),
          pic: String(row[COL_JOB.PIC] || '-'),
          tglMulai: formatDateValue_(row[COL_JOB.TGL_MULAI]),
          tglSelesai: formatDateValue_(row[COL_JOB.TGL_SELESAI]),
          prioritas: String(row[COL_JOB.PRIORITAS] || 'Sedang'),
          status: status,
          catatan: String(row[COL_JOB.CATATAN] || ''),
          rowNumber: i + 2
        };

        jobs.push(jobItem);
        metrics.total++;
        var lowerStatus = status.toLowerCase();
        if (lowerStatus === 'selesai') {
          metrics.selesai++;
        } else if (lowerStatus === 'dalam proses' || lowerStatus === 'proses') {
          metrics.proses++;
        } else {
          metrics.pending++;
        }
      }
    }

    jobs.reverse();
    var nextJobId = generateNextJobIdInSheet_(sheet);

    return {
      success: true,
      jobs: jobs,
      metrics: metrics,
      nextJobId: nextJobId
    };
  } catch (err) {
    return {
      success: false,
      message: 'Gagal mengambil data rekap: ' + err.message
    };
  }
}

/**
 * 4. API MENYIMPAN PEKERJAAN BARU (FORM INPUT)
 */
function apiSaveJob(token, form) {
  if (!requireAuth_(token)) return unauthorizedResponse_();

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    if (!form || !form.nama) {
      return { success: false, message: 'Nama pekerjaan wajib diisi!' };
    }

    var ss = getDb_();
    var sheet = ss.getSheetByName('DataPekerjaan');
    if (!sheet) {
      initDatabase();
      sheet = ss.getSheetByName('DataPekerjaan');
    }

    var kodePekerjaan = generateNextJobIdInSheet_(sheet);
    var now = new Date();
    var timeFormatted = Utilities.formatDate(now, Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd HH:mm');

    var newRow = [
      kodePekerjaan,
      timeFormatted,
      String(form.nama || '').trim(),
      String(form.kategori || 'Umum').trim(),
      String(form.pic || '-').trim(),
      String(form.tglMulai || '').trim(),
      String(form.tglSelesai || '').trim(),
      String(form.prioritas || 'Sedang').trim(),
      String(form.status || 'Pending').trim(),
      String(form.catatan || '').trim()
    ];

    sheet.appendRow(newRow);

    return {
      success: true,
      message: 'Pekerjaan ' + kodePekerjaan + ' berhasil disimpan!',
      kode: kodePekerjaan
    };
  } catch (err) {
    return {
      success: false,
      message: 'Gagal menyimpan pekerjaan: ' + err.message
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 5. API MEMPERBARUI STATUS PEKERJAAN
 */
function apiUpdateJobStatus(token, kode, newStatus) {
  if (!requireAuth_(token)) return unauthorizedResponse_();

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    if (!kode || !newStatus) {
      return { success: false, message: 'Kode pekerjaan dan status baru harus disertakan!' };
    }

    var ss = getDb_();
    var sheet = ss.getSheetByName('DataPekerjaan');
    if (!sheet) {
      return { success: false, message: 'Tab DataPekerjaan tidak ditemukan.' };
    }

    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      return { success: false, message: 'Tidak ada data pekerjaan.' };
    }

    var codes = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    var targetRow = -1;

    for (var i = 0; i < codes.length; i++) {
      if (String(codes[i][0] || '').trim() === String(kode).trim()) {
        targetRow = i + 2;
        break;
      }
    }

    if (targetRow === -1) {
      return { success: false, message: 'Pekerjaan dengan kode ' + kode + ' tidak ditemukan.' };
    }

    sheet.getRange(targetRow, COL_JOB.STATUS + 1).setValue(String(newStatus).trim());

    return {
      success: true,
      message: 'Status pekerjaan ' + kode + ' berhasil diubah menjadi: ' + newStatus
    };
  } catch (err) {
    return {
      success: false,
      message: 'Gagal memperbarui status: ' + err.message
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 6. API MENGHAPUS PEKERJAAN
 */
function apiDeleteJob(token, kode) {
  if (!requireAuth_(token)) return unauthorizedResponse_();

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    if (!kode) {
      return { success: false, message: 'Kode pekerjaan harus diisi!' };
    }

    var ss = getDb_();
    var sheet = ss.getSheetByName('DataPekerjaan');
    if (!sheet) {
      return { success: false, message: 'Tab DataPekerjaan tidak ditemukan.' };
    }

    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      return { success: false, message: 'Tidak ada data yang dapat dihapus.' };
    }

    var codes = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    var targetRow = -1;

    for (var i = 0; i < codes.length; i++) {
      if (String(codes[i][0] || '').trim() === String(kode).trim()) {
        targetRow = i + 2;
        break;
      }
    }

    if (targetRow === -1) {
      return { success: false, message: 'Pekerjaan dengan kode ' + kode + ' tidak ditemukan.' };
    }

    sheet.deleteRow(targetRow);

    return {
      success: true,
      message: 'Pekerjaan ' + kode + ' berhasil dihapus dari sistem.'
    };
  } catch (err) {
    return {
      success: false,
      message: 'Gagal menghapus data: ' + err.message
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Helper Memformat Nilai Tanggal agar Bersih dan Konsisten
 */
function formatDateValue_(val) {
  if (!val) return '-';
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd');
  }
  return String(val);
}

/**
 * ==============================================================================
 * 7. MODUL ANGGARAN OPERASI & ANGGARAN INVESTASI
 * ==============================================================================
 */

/**
 * Mengembalikan konfigurasi nama tab dan prefix kode berdasarkan tipe anggaran
 */
function getBudgetConfig_(type) {
  var normalized = String(type || '').toLowerCase().trim();
  if (normalized === 'anggaran-investasi' || normalized === 'investasi' || normalized === 'capex') {
    throw new Error('Gunakan API khusus Anggaran Investasi.');
  }
  return {
    sheetName: 'AnggaranOperasi',
    prefix: 'OPR',
    label: 'Anggaran Operasi'
  };
}

/**
 * Mengambil sheet anggaran dan menjalankan initDatabase() jika belum tersedia
 */
function getOrInitBudgetSheet_(sheetName) {
  var ss = getDb_();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    initDatabase();
    sheet = ss.getSheetByName(sheetName);
  }
  return sheet;
}

/**
 * Menghasilkan kode anggaran sekuensial berikutnya (PREFIX-YYYY-XXX)
 */
function generateNextBudgetIdInSheet_(sheet, prefix) {
  var year = new Date().getFullYear();
  var fullPrefix = prefix + '-' + year + '-';
  var lastRow = sheet.getLastRow();
  var maxSeq = 0;

  if (lastRow > 1) {
    var codes = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < codes.length; i++) {
      var strCode = String(codes[i][0] || '').trim();
      if (strCode.indexOf(fullPrefix) === 0) {
        var numPart = parseInt(strCode.substring(fullPrefix.length), 10);
        if (!isNaN(numPart) && numPart > maxSeq) {
          maxSeq = numPart;
        }
      }
    }
  }

  return fullPrefix + ('000' + (maxSeq + 1)).slice(-3);
}

/**
 * Menghitung sisa anggaran, persentase serapan, dan status otomatis
 */
function computeBudgetValues_(pagu, realisasi) {
  var cleanPagu = Number(pagu) || 0;
  var cleanReal = Number(realisasi) || 0;
  var sisa = cleanPagu - cleanReal;
  var persenNum = cleanPagu > 0 ? (cleanReal / cleanPagu) * 100 : 0;
  var persenStr = persenNum.toFixed(1) + '%';

  var status = 'Belum Terserap';
  if (cleanReal > 0 && cleanReal < cleanPagu) {
    status = 'Berjalan';
  } else if (cleanPagu > 0 && cleanReal >= cleanPagu) {
    status = 'Terserap Penuh';
  }

  return {
    pagu: cleanPagu,
    realisasi: cleanReal,
    sisa: sisa,
    persenNum: Number(persenNum.toFixed(1)),
    persenStr: persenStr,
    status: status
  };
}

/**
 * API: Generator Kode Anggaran Sekuensial (LockService)
 */
function apiGenerateNextBudgetId(token, type) {
  if (!requireAuth_(token)) return unauthorizedResponse_();

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var cfg = getBudgetConfig_(type);
    var sheet = getOrInitBudgetSheet_(cfg.sheetName);
    return {
      success: true,
      nextKode: generateNextBudgetIdInSheet_(sheet, cfg.prefix)
    };
  } catch (err) {
    return { success: false, message: 'Gagal membuat kode anggaran: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * API: Mengambil Seluruh Data & Metrik Anggaran Operasi / Investasi
 */
function apiGetBudgetData(token, type) {
  if (!requireAuth_(token)) return unauthorizedResponse_();

  try {
    var cfg = getBudgetConfig_(type);
    var sheet = getOrInitBudgetSheet_(cfg.sheetName);
    var lastRow = sheet.getLastRow();

    var items = [];
    var totalPagu = 0;
    var totalRealisasi = 0;

    if (lastRow > 1) {
      var rawData = sheet.getRange(2, 1, lastRow - 1, 10).getValues();
      for (var i = 0; i < rawData.length; i++) {
        var row = rawData[i];
        var kode = String(row[COL_ANGGARAN.KODE] || '').trim();
        if (!kode) continue;

        var pagu = Number(row[COL_ANGGARAN.PAGU]) || 0;
        var realisasi = Number(row[COL_ANGGARAN.REALISASI]) || 0;
        var calc = computeBudgetValues_(pagu, realisasi);

        totalPagu += calc.pagu;
        totalRealisasi += calc.realisasi;

        items.push({
          kode: kode,
          uraian: String(row[COL_ANGGARAN.URAIAN] || ''),
          divisi: String(row[COL_ANGGARAN.DIVISI] || 'Umum'),
          pagu: calc.pagu,
          realisasi: calc.realisasi,
          sisa: calc.sisa,
          persenNum: calc.persenNum,
          persen: String(row[COL_ANGGARAN.PERSEN] || calc.persenStr),
          status: String(row[COL_ANGGARAN.STATUS] || calc.status),
          catatan: String(row[COL_ANGGARAN.CATATAN] || ''),
          tglUpdate: formatDateValue_(row[COL_ANGGARAN.TGL_UPDATE]),
          rowNumber: i + 2
        });
      }
    }

    items.reverse();

    var totalSisa = totalPagu - totalRealisasi;
    var persenSerapan = totalPagu > 0 ? Number(((totalRealisasi / totalPagu) * 100).toFixed(1)) : 0;
    var nextKode = generateNextBudgetIdInSheet_(sheet, cfg.prefix);

    return {
      success: true,
      items: items,
      metrics: {
        totalPagu: totalPagu,
        totalRealisasi: totalRealisasi,
        totalSisa: totalSisa,
        persenSerapan: persenSerapan,
        totalPos: items.length
      },
      nextKode: nextKode
    };
  } catch (err) {
    return {
      success: false,
      message: 'Gagal memuat data anggaran: ' + err.message
    };
  }
}

/**
 * Alias kompatibilitas untuk pemanggilan apiGetBudgetModuleData
 */
function apiGetBudgetModuleData(token, type) {
  return apiGetBudgetData(token, type);
}

/**
 * API: Menyimpan Pos Anggaran Baru
 */
function apiSaveBudgetItem(token, type, form) {
  if (!requireAuth_(token)) return unauthorizedResponse_();

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    if (!form || !String(form.uraian || '').trim()) {
      return { success: false, message: 'Uraian kegiatan wajib diisi!' };
    }

    var pagu = Number(form.pagu);
    var realisasi = Number(form.realisasi || 0);

    if (isNaN(pagu) || pagu <= 0) {
      return { success: false, message: 'Nominal Pagu Anggaran harus lebih dari 0!' };
    }
    if (isNaN(realisasi) || realisasi < 0) {
      return { success: false, message: 'Nominal Realisasi Awal tidak boleh negatif!' };
    }
    if (realisasi > pagu) {
      return { success: false, message: 'Realisasi awal tidak boleh melebihi nominal Pagu Anggaran!' };
    }

    var cfg = getBudgetConfig_(type);
    var sheet = getOrInitBudgetSheet_(cfg.sheetName);
    var kodeBaru = generateNextBudgetIdInSheet_(sheet, cfg.prefix);
    var calc = computeBudgetValues_(pagu, realisasi);
    var timeFormatted = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd HH:mm');

    var newRow = [
      kodeBaru,
      String(form.uraian || '').trim(),
      String(form.divisi || 'Operasional').trim(),
      calc.pagu,
      calc.realisasi,
      calc.sisa,
      calc.persenStr,
      calc.status,
      String(form.catatan || '').trim(),
      timeFormatted
    ];

    sheet.appendRow(newRow);

    return {
      success: true,
      message: cfg.label + ' (' + kodeBaru + ') berhasil disimpan!',
      kode: kodeBaru
    };
  } catch (err) {
    return { success: false, message: 'Gagal menyimpan pos anggaran: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * API: Menambah Nominal Realisasi pada Pos Anggaran Eksisting
 */
function apiUpdateBudgetRealization(token, type, kode, addedAmount, catatanTambahan) {
  if (!requireAuth_(token)) return unauthorizedResponse_();

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    var addVal = Number(addedAmount);
    if (!kode || isNaN(addVal) || addVal <= 0) {
      return { success: false, message: 'Kode anggaran dan nominal realisasi tambahan (> 0) wajib diisi!' };
    }

    var cfg = getBudgetConfig_(type);
    var sheet = getOrInitBudgetSheet_(cfg.sheetName);
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      return { success: false, message: 'Data anggaran belum tersedia.' };
    }

    var data = sheet.getRange(2, 1, lastRow - 1, 10).getValues();
    var targetRow = -1;
    var rowValues = null;

    for (var i = 0; i < data.length; i++) {
      if (String(data[i][COL_ANGGARAN.KODE] || '').trim() === String(kode).trim()) {
        targetRow = i + 2;
        rowValues = data[i];
        break;
      }
    }

    if (targetRow === -1) {
      return { success: false, message: 'Pos anggaran ' + kode + ' tidak ditemukan.' };
    }

    var pagu = Number(rowValues[COL_ANGGARAN.PAGU]) || 0;
    var realisasiLama = Number(rowValues[COL_ANGGARAN.REALISASI]) || 0;
    var realisasiBaru = realisasiLama + addVal;

    if (realisasiBaru > pagu) {
      return {
        success: false,
        message: 'Total realisasi melebihi Pagu Anggaran! Sisa tersedia hanya Rp ' + (pagu - realisasiLama)
      };
    }

    var calc = computeBudgetValues_(pagu, realisasiBaru);
    var timeFormatted = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy-MM-dd HH:mm');
    var existingNote = String(rowValues[COL_ANGGARAN.CATATAN] || '').trim();
    var cleanExtra = String(catatanTambahan || '').trim();
    var finalNote = cleanExtra ? (existingNote ? existingNote + ' | ' + cleanExtra : cleanExtra) : existingNote;

    sheet.getRange(targetRow, COL_ANGGARAN.REALISASI + 1, 1, 6).setValues([[
      calc.realisasi,
      calc.sisa,
      calc.persenStr,
      calc.status,
      finalNote,
      timeFormatted
    ]]);

    return {
      success: true,
      message: 'Realisasi ' + kode + ' berhasil diperbarui menjadi ' + calc.persenStr + '.'
    };
  } catch (err) {
    return { success: false, message: 'Gagal memperbarui realisasi: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * API: Menghapus Pos Anggaran
 */
function apiDeleteBudgetItem(token, type, kode) {
  if (!requireAuth_(token)) return unauthorizedResponse_();

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    if (!kode) {
      return { success: false, message: 'Kode anggaran wajib diisi!' };
    }

    var cfg = getBudgetConfig_(type);
    var sheet = getOrInitBudgetSheet_(cfg.sheetName);
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      return { success: false, message: 'Tidak ada data untuk dihapus.' };
    }

    var codes = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    var targetRow = -1;
    for (var i = 0; i < codes.length; i++) {
      if (String(codes[i][0] || '').trim() === String(kode).trim()) {
        targetRow = i + 2;
        break;
      }
    }

    if (targetRow === -1) {
      return { success: false, message: 'Pos anggaran ' + kode + ' tidak ditemukan.' };
    }

    sheet.deleteRow(targetRow);
    return {
      success: true,
      message: 'Pos anggaran ' + kode + ' berhasil dihapus.'
    };
  } catch (err) {
    return { success: false, message: 'Gagal menghapus pos anggaran: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * ==============================================================================
 * 8. MODUL JADWAL PENYALURAN (14 KOLOM SESUAI TABEL OPERASIONAL)
 * ==============================================================================
 */

/**
 * Mengambil atau menginisialisasi tab JadwalPenyaluran
 */
function getOrInitJadwalSheet_() {
  var ss = getDb_();
  var sheet = ss.getSheetByName('JadwalPenyaluran');
  if (!sheet) {
    initDatabase();
    sheet = ss.getSheetByName('JadwalPenyaluran');
  }
  return sheet;
}

/**
 * Menghasilkan nomor urut NO berikutnya (MAX + 1) agar aman jika ada baris terhapus
 */
function generateNextJadwalNo_(sheet) {
  var lastRow = sheet.getLastRow();
  var maxNo = 0;
  if (lastRow > 1) {
    var colVals = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < colVals.length; i++) {
      var n = parseInt(colVals[i][0], 10);
      if (!isNaN(n) && n > maxNo) {
        maxNo = n;
      }
    }
  }
  return maxNo + 1;
}

function isJadwalSelesaiStatus_(status) {
  var s = String(status || '').toLowerCase().trim();
  return s === 'selesai' || s === 'close' || s === 'closed' || s === 'done' || s === 'sudah' || s === 'terlaksana' || s === 'complete' || s === 'completed' || s === '100%';
}

function isJadwalAbkStatus_(status) {
  var s = String(status || '').toLowerCase().trim();
  return s === 'abk' || s === 'berjalan' || s === 'proses' || s === 'in progress';
}

/**
 * API: Mengambil Seluruh Data & Metrik Jadwal Penyaluran
 */
function apiGetJadwalPenyaluran(token) {
  if (!requireAuth_(token)) return unauthorizedResponse_();

  try {
    var sheet = getOrInitJadwalSheet_();
    var lastRow = sheet.getLastRow();
    var items = [];
    var metrics = { total: 0, terjadwal: 0, abk: 0, selesai: 0, berjalan: 0 };

    if (lastRow > 1) {
      var rawData = sheet.getRange(2, 1, lastRow - 1, 14).getValues();
      for (var i = 0; i < rawData.length; i++) {
        var row = rawData[i];
        var noVal = String(row[COL_JADWAL.NO] || '').trim();
        var woVal = String(row[COL_JADWAL.NO_WO] || '').trim();
        var bayVal = String(row[COL_JADWAL.BAY] || '').trim();
        var uraianVal = String(row[COL_JADWAL.URAIAN_PEKERJAAN] || '').trim();
        if (!noVal && !woVal && !bayVal && !uraianVal) continue;

        var status = String(row[COL_JADWAL.STATUS] || 'Terjadwal').trim();
        var rawTargetHar = row[COL_JADWAL.TARGET_HAR];
        var targetHarStr = (rawTargetHar instanceof Date) ? formatDateValue_(rawTargetHar) : String(rawTargetHar === null || rawTargetHar === undefined ? '' : rawTargetHar);
        var rawRealHar = row[COL_JADWAL.REALISASI_HAR];
        var realHarStr = (rawRealHar instanceof Date) ? formatDateValue_(rawRealHar) : String(rawRealHar === null || rawRealHar === undefined ? '' : rawRealHar);

        var item = {
          no: noVal || String(i + 1),
          noWo: woVal,
          noNotification: String(row[COL_JADWAL.NO_NOTIFICATION] || ''),
          lokasi: String(row[COL_JADWAL.LOKASI] || ''),
          uraianPekerjaan: uraianVal,
          peralatanPadam: String(row[COL_JADWAL.PERALATAN_PADAM] || ''),
          rencanaAwal: formatDateValue_(row[COL_JADWAL.RENCANA_AWAL]),
          rencanaAkhir: formatDateValue_(row[COL_JADWAL.RENCANA_AKHIR]),
          targetHar: targetHarStr,
          realisasi: formatDateValue_(row[COL_JADWAL.REALISASI]),
          realisasiHar: realHarStr,
          bay: bayVal,
          ultg: String(row[COL_JADWAL.ULTG] || ''),
          status: status,
          rowNumber: i + 2
        };

        items.push(item);
        metrics.total++;
        if (isJadwalSelesaiStatus_(status)) {
          metrics.selesai++;
        } else if (isJadwalAbkStatus_(status)) {
          metrics.abk++;
          metrics.berjalan++;
        } else {
          metrics.terjadwal++;
        }
      }
    }

    items.reverse();
    return {
      success: true,
      items: items,
      metrics: metrics,
      nextNo: generateNextJadwalNo_(sheet)
    };
  } catch (err) {
    return {
      success: false,
      message: 'Gagal memuat data Jadwal Penyaluran: ' + err.message
    };
  }
}

/**
 * API: Menyimpan Entri Baru ke JadwalPenyaluran
 */
function apiSaveJadwalPenyaluran(token, form) {
  if (!requireAuth_(token)) return unauthorizedResponse_();

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    if (!form || !String(form.noWo || '').trim() || !String(form.uraianPekerjaan || '').trim()) {
      return { success: false, message: 'NO.WO dan URAIAN PEKERJAAN wajib diisi!' };
    }
    if (form.rencanaAwal && form.rencanaAkhir && form.rencanaAkhir < form.rencanaAwal) {
      return { success: false, message: 'RENCANA AKHIR tidak boleh lebih awal dari RENCANA AWAL!' };
    }

    var sheet = getOrInitJadwalSheet_();
    var nextNo = generateNextJadwalNo_(sheet);

    var newRow = [
      nextNo,
      String(form.noWo || '').trim(),
      String(form.noNotification || '').trim(),
      String(form.lokasi || '').trim(),
      String(form.uraianPekerjaan || '').trim(),
      String(form.peralatanPadam || '').trim(),
      String(form.rencanaAwal || '').trim(),
      String(form.rencanaAkhir || '').trim(),
      String(form.targetHar || '').trim(),
      String(form.realisasi || '').trim(),
      String(form.realisasiHar || '').trim(),
      String(form.bay || '').trim(),
      String(form.ultg || '').trim(),
      String(form.status || 'Terjadwal').trim()
    ];

    sheet.appendRow(newRow);

    return {
      success: true,
      message: 'Jadwal Penyaluran NO #' + nextNo + ' (' + newRow[COL_JADWAL.NO_WO] + ') berhasil disimpan!',
      no: nextNo
    };
  } catch (err) {
    return { success: false, message: 'Gagal menyimpan Jadwal Penyaluran: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * API: Memperbarui Status & Realisasi Jadwal Penyaluran
 */
function apiUpdateJadwalPenyaluran(token, no, payload) {
  if (!requireAuth_(token)) return unauthorizedResponse_();

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    if (!no || !payload || !payload.status) {
      return { success: false, message: 'Nomor urut dan status baru wajib diisi!' };
    }

    var sheet = getOrInitJadwalSheet_();
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      return { success: false, message: 'Data Jadwal Penyaluran kosong.' };
    }

    var noList = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    var targetRow = -1;
    for (var i = 0; i < noList.length; i++) {
      if (String(noList[i][0] || '').trim() === String(no).trim()) {
        targetRow = i + 2;
        break;
      }
    }

    if (targetRow === -1) {
      return { success: false, message: 'Jadwal NO #' + no + ' tidak ditemukan.' };
    }

    if (payload.realisasi !== undefined) {
      sheet.getRange(targetRow, COL_JADWAL.REALISASI + 1).setValue(String(payload.realisasi || '').trim());
    }
    if (payload.realisasiHar !== undefined) {
      sheet.getRange(targetRow, COL_JADWAL.REALISASI_HAR + 1).setValue(String(payload.realisasiHar || '').trim());
    }
    sheet.getRange(targetRow, COL_JADWAL.STATUS + 1).setValue(String(payload.status).trim());

    return {
      success: true,
      message: 'Jadwal NO #' + no + ' berhasil diperbarui menjadi ' + payload.status + '.'
    };
  } catch (err) {
    return { success: false, message: 'Gagal memperbarui Jadwal Penyaluran: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * API: Menghapus Baris Jadwal Penyaluran
 */
function apiDeleteJadwalPenyaluran(token, no) {
  if (!requireAuth_(token)) return unauthorizedResponse_();

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    if (!no) {
      return { success: false, message: 'Nomor urut jadwal wajib diisi!' };
    }

    var sheet = getOrInitJadwalSheet_();
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) {
      return { success: false, message: 'Tidak ada data untuk dihapus.' };
    }

    var noList = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    var targetRow = -1;
    for (var i = 0; i < noList.length; i++) {
      if (String(noList[i][0] || '').trim() === String(no).trim()) {
        targetRow = i + 2;
        break;
      }
    }

    if (targetRow === -1) {
      return { success: false, message: 'Jadwal NO #' + no + ' tidak ditemukan.' };
    }

    sheet.deleteRow(targetRow);
    return {
      success: true,
      message: 'Jadwal Penyaluran NO #' + no + ' berhasil dihapus.'
    };
  } catch (err) {
    return { success: false, message: 'Gagal menghapus Jadwal Penyaluran: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}


function getInvestmentSheet_() {
  return getInvestmentOptions_().sheet;
}

function readInvestmentRows_(sheet) {
  var count = Math.max(0, sheet.getLastRow() - 1);
  var ids = investmentRowIds_(sheet);
  return (count ? sheet.getRange(2, 1, count, INVESTMENT_HEADERS.length).getValues() : []).map(function (cells, i) {
    if (!cells.some(function (value) { return value !== ''; })) return null;
    return { id: ids.get(i + 2) || '', cells: cells.map(function (value) {
      return value instanceof Date ? Utilities.formatDate(value, sheet.getParent().getSpreadsheetTimeZone(), 'yyyy-MM-dd') : value;
    }) };
  }).filter(Boolean).reverse();
}

function investmentCodYear_(value) {
  var text = String(value).trim();
  if (value instanceof Date) return Utilities.formatDate(value, Session.getScriptTimeZone() || 'Asia/Jakarta', 'yyyy');
  return /^[1-9]\d{3}$/.test(text) ? text : '';
}

function investmentStatusStage_(value) {
  var prefix = /^\s*(TERKONTRAK|ENJINIRING|RENDAN|LAKSDA|BATAL)\s*-/i.exec(String(value || ''));
  return prefix ? prefix[1].toUpperCase() : 'LAINNYA';
}

function investmentAnalytics_(rows) {
  var clustersByName = new Map();
  var codYears = new Map();
  var budgetYears = new Map();
  var stageColors = { TERKONTRAK: '#0F9D76', ENJINIRING: '#E8A33D', RENDAN: '#38BDF8', LAKSDA: '#6772D6', BATAL: '#E11D48', LAINNYA: '#94A3B8' };
  var stageLabels = { TERKONTRAK: 'Terkontrak', ENJINIRING: 'Enjiniring', RENDAN: 'Rendan', LAKSDA: 'LAKSDA', BATAL: 'Batal', LAINNYA: 'Belum Ada' };
  var stageCounts = new Map();
  rows.forEach(function (row) {
    var budgetYear = String(row.cells[0]).trim();
    if (budgetYear) budgetYears.set(budgetYear, (budgetYears.get(budgetYear) || 0) + 1);
    var cluster = String(row.cells[2]).trim() || 'Tanpa cluster';
    var entry = clustersByName.get(cluster) || { label: cluster, count: 0, amount: 0, contractedAmount: 0 };
    entry.count++;
    entry.amount += Number(row.cells[5]) || 0;
    if (investmentStatusStage_(row.cells[7]) === 'TERKONTRAK') entry.contractedAmount += Number(row.cells[5]) || 0;
    clustersByName.set(cluster, entry);
    var cod = investmentCodYear_(row.cells[6]);
    if (cod) codYears.set(cod, (codYears.get(cod) || 0) + 1);
    var stage = investmentStatusStage_(row.cells[7]);
    stageCounts.set(stage, (stageCounts.get(stage) || 0) + 1);
  });
  var statusStages = Array.from(stageCounts, function (entry) {
    return { label: stageLabels[entry[0]], count: entry[1], color: stageColors[entry[0]], key: entry[0] };
  }).sort(function (a, b) { return b.count - a.count; });
  return {
    clusters: Array.from(clustersByName.values()).sort(function (a, b) { return b.amount - a.amount; }),
    statusStages: statusStages,
    codYears: Array.from(codYears, function (entry) { return { year: entry[0], count: entry[1] }; }).sort(function (a, b) { return b.year.localeCompare(a.year); }),
    budgetYears: Array.from(budgetYears, function (entry) { return { year: entry[0], count: entry[1] }; }).sort(function (a, b) { return b.year.localeCompare(a.year); })
  };
}

function apiGetInvestments(token, year, cluster, page, progress, analyticsYear) {
  if (!requireAuth_(token)) return unauthorizedResponse_();
  try {
    var options = getInvestmentOptions_();
    var rows = readInvestmentRows_(options.sheet);
    var years = Array.from(new Set(rows.map(function (row) { return String(row.cells[0]); }).filter(Boolean))).sort().reverse();
    var filtered = rows.filter(function (row) {
      return (!year || String(row.cells[0]) === year) && (!cluster || row.cells[2] === cluster) &&
        (!progress || String(row.cells[7]).trim() === progress);
    });
    var analyticsRows = analyticsYear ? rows.filter(function (row) { return String(row.cells[0]) === String(analyticsYear); }) : filtered;
    var size = 25;
    var pages = Math.max(1, Math.ceil(filtered.length / size));
    var current = Math.min(pages, Math.max(1, parseInt(page, 10) || 1));
    var totalAmount = 0, runningAmount = 0, runningCount = 0, contractedAmount = 0, contractedCount = 0, skkiPendingAmount = 0, skkiPendingCount = 0, codFilled = 0;
    filtered.forEach(function (row) {
      var val = Number(row.cells[5]) || 0;
      var prog = String(row.cells[7]).trim();
      var isPending = /^ENJINIRING\s*-\s*Belum Ada Tahapan$/i.test(prog) || /belum\s+terbit/i.test(prog);
      var isContracted = /^TERKONTRAK\s*-/i.test(prog);
      totalAmount += val;
      if (isPending) { skkiPendingAmount += val; skkiPendingCount++; }
      else { runningAmount += val; runningCount++; }
      if (isContracted) { contractedAmount += val; contractedCount++; }
      if (investmentCodYear_(row.cells[6]) !== '') codFilled++;
    });
    return { success: true, headers: INVESTMENT_HEADERS, planning: options.planning, clusters: options.clusters, physicalProgress: options.physicalProgress, years: years,
      items: filtered.slice((current - 1) * size, current * size), page: current, pages: pages,
      total: filtered.length, amount: totalAmount,
      runningAmount: runningAmount, runningCount: runningCount,
      contractedAmount: contractedAmount, contractedCount: contractedCount, contracted: contractedCount,
      skkiPendingAmount: skkiPendingAmount, skkiPendingCount: skkiPendingCount,
      codFilled: codFilled, analytics: investmentAnalytics_(analyticsRows) };
  } catch (err) { return { success: false, message: 'Data investasi gagal dimuat.', debug: String((err && err.message) || err) }; }
}

function apiExportInvestments(token, year, cluster, progress) {
  if (!requireAuth_(token)) return unauthorizedResponse_();
  try {
    var rows = readInvestmentRows_(getInvestmentSheet_()).filter(function (row) {
      return (!year || String(row.cells[0]) === year) && (!cluster || row.cells[2] === cluster) &&
        (!progress || String(row.cells[7]).trim() === progress);
    });
    var csv = [INVESTMENT_HEADERS].concat(rows.map(function (row) { return row.cells; })).map(function (row) {
      return row.map(function (value) {
        var text = String(value);
        if (typeof value === 'string' && /^[\s\uFEFF]*[=+\-@]/.test(text)) text = "'" + text;
        return '"' + text.replace(/"/g, '""') + '"';
      }).join(',');
    }).join('\r\n');
    return { success: true, csv: csv };
  } catch (err) { return { success: false, message: 'Ekspor investasi gagal: ' + err.message }; }
}

function apiSaveInvestment(token, id, form) {
  if (!requireAuth_(token)) return unauthorizedResponse_();
  var lock = LockService.getScriptLock();
  try {
    if (!Array.isArray(form) || form.length !== INVESTMENT_HEADERS.length || !form.every(function (value) { return typeof value === 'string'; })) throw new Error('Isian investasi tidak valid.');
    var values = form.map(function (value) { return value.trim(); });
    var amount = Number(values[5]);
    if (!/^[1-9]\d{3}$/.test(values[0]) || !values[1] || values[1].length > 100 || !values[2] || values[2].length > 100 ||
        !values[3] || values[3].length > 1000 || !values[4] || values[4].length > 500 ||
        !/^\d+(\.\d{1,2})?$/.test(values[5]) || !Number.isFinite(amount) || amount > Number.MAX_SAFE_INTEGER / 100 ||
        !/^[1-9]\d{3}$/.test(values[6]) ||
        !values[7] || values[7].length > 200 || values[8].length > 500) throw new Error('Periksa tahun anggaran, perencanaan, cluster, uraian, lokasi, nilai anggaran (ribu rupiah), COD (tahun selesai), progres fisik, dan judul dokumen.');
    values[0] = Number(values[0]);
    values[5] = amount;
    values[6] = Number(values[6]);
    lock.waitLock(10000);
    var sheet = getInvestmentOptions_().sheet;
    var row = sheet.getLastRow() + 1;
    if (id) {
      row = 0;
      investmentRowIds_(sheet).forEach(function (value, number) { if (value === id) row = number; });
      if (row < 2 || row > sheet.getLastRow() || !sheet.getRange(row, 1, 1, INVESTMENT_HEADERS.length).getValues()[0].some(function (value) { return value !== ''; })) {
        throw new Error('Pekerjaan tidak ditemukan. Sinkronkan data sebelum mengedit.');
      }
    } else {
      if (row > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 1);
      if (!investmentRowIds_(sheet).has(row)) addInvestmentRowId_(sheet, row, Utilities.getUuid());
    }
    writeInvestmentRow_(sheet, row, values);
    SpreadsheetApp.flush();
    return { success: true };
  } catch (err) { return { success: false, message: err.message }; }
  finally { if (lock.hasLock()) lock.releaseLock(); }
}

/**
 * ==============================================================================
 * 9. MODUL KINERJA (13 KOLOM: URUTAN, UNIT, TAHUN, BULAN, No, Indikator Kinerja,
 *    Satuan, Bobot, Target, Realisasi, %, Nilai, Keterangan)
 * ==============================================================================
 * Baris induk dan sub-indikator (a., b.) berada pada satu sel kolom Indikator
 * Kinerja. Baris diidentifikasi oleh kolom URUTAN (nomor urut baris dari server).
 */

var KINERJA_BULAN_ = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
// Keterangan boleh kosong: '' dianggap "tidak diisi", bukan pelanggaran validasi.
var KINERJA_KETERANGAN_ = ['baik', 'hati-hati', 'masalah'];
var KINERJA_UNIT_ = ['UPT Semarang', 'UPT Salatiga', 'UPT Cirebon', 'UPT Purwokerto'];

function getOrInitKinerjaSheet_() {
  var ss = getDb_();
  var sheet = ss.getSheetByName('DataKinerja');
  if (!sheet) {
    initDatabase();
    sheet = ss.getSheetByName('DataKinerja');
  }
  return sheet;
}

/**
 * Nomor urut baris berikutnya (MAX + 1) agar aman bila ada baris dihapus
 */
function generateNextKinerjaUrutan_(sheet) {
  var lastRow = sheet.getLastRow();
  var maxNo = 0;
  if (lastRow > 1) {
    var colVals = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < colVals.length; i++) {
      var n = parseInt(colVals[i][0], 10);
      if (!isNaN(n) && n > maxNo) maxNo = n;
    }
  }
  return maxNo + 1;
}

/**
 * Indikator "main" = baris yang kolom No (E) terisi (berisi angka/nomor).
 * Baris tanpa No adalah judul kelompok (induk) dan tidak dihitung sebagai indikator.
 */
function isKinerjaMainRow_(row) {
  return String(row[COL_KINERJA.NO] || '').trim() !== '';
}

/**
 * Baris induk = teks indikator terisi tetapi kolom No kosong.
 */
function isKinerjaParentRow_(row) {
  return String(row[COL_KINERJA.INDIKATOR] || '').trim() !== '' && !isKinerjaMainRow_(row);
}

function normalizeKinerjaNumber_(value) {
  if (value === null || value === undefined || value === '') return '';
  var num = Number(value);
  return isNaN(num) ? '' : num;
}

function normalizeKinerjaRow_(row, rowNumber) {
  return {
    urutan: String(row[COL_KINERJA.URUTAN] || '').trim(),
    unit: String(row[COL_KINERJA.UNIT] || '').trim(),
    tahun: String(row[COL_KINERJA.TAHUN] || '').trim(),
    bulan: String(row[COL_KINERJA.BULAN] || '').trim(),
    no: String(row[COL_KINERJA.NO] || '').trim(),
    indikator: String(row[COL_KINERJA.INDIKATOR] || ''),
    satuan: String(row[COL_KINERJA.SATUAN] || '').trim(),
    bobot: normalizeKinerjaNumber_(row[COL_KINERJA.BOBOT]),
    target: normalizeKinerjaNumber_(row[COL_KINERJA.TARGET]),
    realisasi: normalizeKinerjaNumber_(row[COL_KINERJA.REALISASI]),
    persen: normalizeKinerjaNumber_(row[COL_KINERJA.PERSEN]),
    nilai: normalizeKinerjaNumber_(row[COL_KINERJA.NILAI]),
    keterangan: String(row[COL_KINERJA.KETERANGAN] || '').trim(),
    isParent: isKinerjaParentRow_(row),
    isMain: isKinerjaMainRow_(row),
    rowNumber: rowNumber
  };
}

/**
 * Validasi & normalisasi form menjadi larik 13 kolom siap tulis.
 * Melempar Error dengan pesan siap tampil.
 */
function buildKinerjaRow_(form, urutan) {
  if (!form) throw new Error('Data kinerja tidak boleh kosong.');
  var unit = String(form.unit || '').trim();
  var indikator = String(form.indikator || '').trim();
  var bulan = String(form.bulan || '').trim();
  var keterangan = String(form.keterangan || '').trim().toLowerCase();
  var tahun = String(form.tahun || '').trim();

  if (!indikator) throw new Error('Indikator Kinerja wajib diisi!');
  if (indikator.length > 2000) throw new Error('Indikator Kinerja terlalu panjang (maks 2000 karakter).');
  if (KINERJA_UNIT_.indexOf(unit) === -1) throw new Error('UNIT wajib dipilih salah satu dari: ' + KINERJA_UNIT_.join(', ') + '.');
  if (!/^\d{4}$/.test(tahun)) throw new Error('TAHUN wajib berupa 4 digit angka, contoh: 2026.');
  if (KINERJA_BULAN_.indexOf(bulan) === -1) throw new Error('BULAN wajib dipilih dari daftar bulan.');
  if (keterangan && KINERJA_KETERANGAN_.indexOf(keterangan) === -1) throw new Error('Keterangan hanya boleh "baik", "hati-hati", atau "masalah".');

  var numeric = [['Bobot', form.bobot], ['Target', form.target], ['Realisasi', form.realisasi], ['%', form.persen], ['Nilai', form.nilai]];
  var numbers = {};
  for (var i = 0; i < numeric.length; i++) {
    var label = numeric[i][0];
    var raw = numeric[i][1];
    if (raw === null || raw === undefined || String(raw).trim() === '') {
      numbers[label] = '';
      continue;
    }
    var num = Number(raw);
    if (!isFinite(num) || num < 0) throw new Error(label + ' harus berupa angka dan tidak boleh negatif.');
    numbers[label] = num;
  }

  // Teks berawalan '=' atau '-' tetap disimpan sebagai teks literal (anti formula injection).
  var cellText = function (value) {
    var text = String(value || '').trim();
    return /^[='+\-@]/.test(text) ? "'" + text : text;
  };

  return [
    parseInt(urutan, 10) || '',
    cellText(unit),
    parseInt(tahun, 10),
    bulan,
    cellText(form.no),
    cellText(indikator),
    cellText(form.satuan),
    numbers['Bobot'],
    numbers['Target'],
    numbers['Realisasi'],
    numbers['%'],
    numbers['Nilai'],
    keterangan
  ];
}

/**
 * API: Mengambil seluruh data & metrik Kinerja
 */
function apiGetKinerjaData(token) {
  if (!requireAuth_(token)) return unauthorizedResponse_();

  try {
    var sheet = getOrInitKinerjaSheet_();
    var lastRow = sheet.getLastRow();
    var items = [];
    var metrics = {
      total: 0, totalInduk: 0, totalIndikator: 0, totalBobot: 0, totalNilai: 0,
      rataPersen: 0, jumlahDinilai: 0, jumlahTercapai: 0, jumlahHatiHati: 0, jumlahMasalah: 0
    };

    if (lastRow > 1) {
      var rawData = sheet.getRange(2, 1, lastRow - 1, KINERJA_COL_COUNT).getValues();
      var persenSum = 0, persenCount = 0;

      for (var i = 0; i < rawData.length; i++) {
        var row = rawData[i];
        if (!String(row[COL_KINERJA.INDIKATOR] || '').trim()) continue;

        var item = normalizeKinerjaRow_(row, i + 2);
        items.push(item);
        metrics.total++;
        if (item.isParent) {
          metrics.totalInduk++;
        } else {
          metrics.totalIndikator++;
          metrics.totalBobot += Number(item.bobot) || 0;
          metrics.totalNilai += Number(item.nilai) || 0;
        }
        if (item.persen !== '') {
          var pct = Number(item.persen) || 0;
          persenSum += pct;
          persenCount++;
          metrics.jumlahDinilai++;
          if (pct >= 100) metrics.jumlahTercapai++;
          else if (pct >= 95) metrics.jumlahHatiHati++;
          else metrics.jumlahMasalah++;
        }
      }

      metrics.rataPersen = persenCount ? Number((persenSum / persenCount).toFixed(2)) : 0;
      metrics.totalBobot = Number(metrics.totalBobot.toFixed(2));
      metrics.totalNilai = Number(metrics.totalNilai.toFixed(2));
    }

    return {
      success: true,
      items: items,
      metrics: metrics,
      nextUrutan: generateNextKinerjaUrutan_(sheet)
    };
  } catch (err) {
    return { success: false, message: 'Gagal memuat data Kinerja: ' + err.message };
  }
}

/**
 * API: Menyimpan indikator kinerja baru
 */
function apiSaveKinerjaItem(token, form) {
  if (!requireAuth_(token)) return unauthorizedResponse_();

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    var sheet = getOrInitKinerjaSheet_();
    var urutan = generateNextKinerjaUrutan_(sheet);
    var newRow = buildKinerjaRow_(form, urutan);
    sheet.appendRow(newRow);

    return {
      success: true,
      message: 'Indikator kinerja (URUTAN #' + urutan + ') berhasil disimpan!',
      urutan: urutan
    };
  } catch (err) {
    return { success: false, message: 'Gagal menyimpan data Kinerja: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * API: Memperbarui satu baris indikator kinerja (kunci: kolom URUTAN)
 */
function apiUpdateKinerjaItem(token, urutan, form) {
  if (!requireAuth_(token)) return unauthorizedResponse_();

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    var cleanUrutan = String(urutan || '').trim();
    if (!cleanUrutan) return { success: false, message: 'URUTAN baris wajib disertakan.' };

    var sheet = getOrInitKinerjaSheet_();
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) return { success: false, message: 'Data Kinerja masih kosong.' };

    var urutanList = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    var targetRow = -1;
    for (var i = 0; i < urutanList.length; i++) {
      if (String(urutanList[i][0] || '').trim() === cleanUrutan) {
        targetRow = i + 2;
        break;
      }
    }

    if (targetRow === -1) {
      return { success: false, message: 'Baris dengan URUTAN #' + cleanUrutan + ' tidak ditemukan. Sinkronkan data lalu coba lagi.' };
    }

    var updatedRow = buildKinerjaRow_(form, cleanUrutan);
    sheet.getRange(targetRow, 1, 1, KINERJA_COL_COUNT).setValues([updatedRow]);

    return {
      success: true,
      message: 'Indikator kinerja (URUTAN #' + cleanUrutan + ') berhasil diperbarui.'
    };
  } catch (err) {
    return { success: false, message: 'Gagal memperbarui data Kinerja: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

/**
 * API: Menghapus satu baris indikator kinerja (kunci: kolom URUTAN)
 */
function apiDeleteKinerjaItem(token, urutan) {
  if (!requireAuth_(token)) return unauthorizedResponse_();

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    var cleanUrutan = String(urutan || '').trim();
    if (!cleanUrutan) return { success: false, message: 'URUTAN baris wajib diisi!' };

    var sheet = getOrInitKinerjaSheet_();
    var lastRow = sheet.getLastRow();
    if (lastRow <= 1) return { success: false, message: 'Tidak ada data untuk dihapus.' };

    var urutanList = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    var targetRow = -1;
    for (var i = 0; i < urutanList.length; i++) {
      if (String(urutanList[i][0] || '').trim() === cleanUrutan) {
        targetRow = i + 2;
        break;
      }
    }

    if (targetRow === -1) {
      return { success: false, message: 'Baris dengan URUTAN #' + cleanUrutan + ' tidak ditemukan.' };
    }

    sheet.deleteRow(targetRow);

    return {
      success: true,
      message: 'Indikator kinerja (URUTAN #' + cleanUrutan + ') berhasil dihapus.'
    };
  } catch (err) {
    return { success: false, message: 'Gagal menghapus data Kinerja: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}
