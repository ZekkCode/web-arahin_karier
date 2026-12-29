/**
 * ============================================================================
 * ARAHINKARIR.ID - 2-WAY GOOGLE FORM + GOOGLE SPREADSHEET + WEB SYNC SCRIPT
 * ============================================================================
 * Cara pakai (5 menit):
 * 1. Buka https://script.google.com -> New Project -> paste seluruh file ini.
 * 2. Ubah CONFIG di bawah (WEBHOOK_SECRET & ARAHIN_WEB_INTAKE_URL).
 * 3. Pilih fungsi `createArahinCvFormAndSheet` -> klik Run (izinkan akses Form & Sheet).
 *    -> Cek Execution Log untuk melihat URL Google Form & URL Google Spreadsheet!
 *    -> Salin SPREADSHEET_ID ke CONFIG.SPREADSHEET_ID.
 * 4. Klik Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone).
 *    -> Salin Web App URL (/exec) ke .env.local sebagai GOOGLE_SHEETS_WEBHOOK_URL
 *    -> Salin WEBHOOK_SECRET yang sama ke .env.local sebagai GOOGLE_SHEETS_WEBHOOK_SECRET
 * ============================================================================
 */

var CONFIG = {
  // Ganti dengan secret acak minimal 24 karakter (samakan dengan GOOGLE_SHEETS_WEBHOOK_SECRET di .env.local)
  WEBHOOK_SECRET: "GANTI_DENGAN_SECRET_ACAK_MINIMAL_24_KARAKTER",
  // Isi setelah menjalankan createArahinCvFormAndSheet() dari Execution Log
  SPREADSHEET_ID: "",
  SHEET_NAME: "Respon CV (A-N)",
  // URL API Web Arahin Karier untuk sinkron balik dari Google Form ke /track & Admin
  ARAHIN_WEB_INTAKE_URL: "https://karier.arahin.biz.id/api/orders/intake",
};

var HEADERS = [
  "Timestamp",
  "Kode Order",
  "Sumber",
  "Mode Isi",
  "Paket Layanan",
  "Nama Lengkap",
  "No WA",
  "Email",
  "Domisili",
  "Target Role & Tujuan",
  "Bahasa & Halaman",
  "Job Description / Link Lowongan",
  "LinkedIn / Portofolio / CV Lama",
  "C. Profil Singkat",
  "D. Pendidikan",
  "E. Pengalaman Kerja",
  "F. Proyek Unggulan",
  "G. Organisasi & Volunteer",
  "H. Program Duta & Mentor",
  "I. Prestasi & Penghargaan",
  "J. Publikasi / HKI",
  "K. Skills & Bahasa",
  "L. Sertifikasi & Pelatihan",
  "M. Referensi",
  "N. Catatan, Deadline & Lampiran",
  "Format WA Siap Copas",
  "Status Pengerjaan",
];

/**
 * 1-KLIK GENERATOR: Membuat Google Form lengkap (Bagian A-N) + Google Spreadsheet 27 kolom
 * sekaligus memasang trigger 2-arah `onFormSubmit`.
 */
function createArahinCvFormAndSheet() {
  var ss = SpreadsheetApp.create("Arahin Karier - Database Form Data CV (A-N)");
  var sheet = ss.getActiveSheet();
  sheet.setName(CONFIG.SHEET_NAME);

  // Format header emerald profesional
  sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  var headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
  headerRange
    .setBackground("#065F46")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold")
    .setWrap(true);
  sheet.setFrozenRows(1);
  sheet.setColumnWidths(1, HEADERS.length, 210);
  sheet.setColumnWidth(1, 155);
  sheet.setColumnWidth(2, 130);
  sheet.setColumnWidth(26, 360);
  sheet.setColumnWidth(27, 150);

  // Dropdown Status Pengerjaan di kolom terakhir (kolom 27 / AA)
  var statusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(
      ["Menunggu Data", "Sedang Disusun", "Quality Check", "Siap Dikirim"],
      true,
    )
    .build();
  sheet.getRange(2, HEADERS.length, 500, 1).setDataValidation(statusRule);

  // Buat Google Form Asli Lengkap Bagian A - N
  var form = FormApp.create("FORM DATA PEMBUATAN CV | ARAHINKARIR.ID");
  form.setDescription(
    "Halo Kak! Terima kasih sudah mempercayakan pembuatan CV di arahinkarir.id.\n\n" +
      "Panduan Singkat:\n" +
      "1. Punya CV lama (PDF/Word) atau LinkedIn lengkap? Cantumkan link-nya di Bagian B, lalu cukup isi bagian yang perlu ditambah/diperbarui.\n" +
      "2. Bagian yang tidak relevan boleh dikosongkan.\n" +
      "3. Semakin detail angka/hasil (jumlah proyek, tim, peserta, target, %), semakin tajam hasil CV ATS-nya.",
  );
  form.setConfirmationMessage(
    "Terima kasih! Data CV Kakak sudah masuk ke sistem arahinkarir.id. Silakan konfirmasi & kirim lampiran (foto/CV lama) ke WhatsApp admin ya!",
  );

  // --- BAGIAN A ---
  form.addSectionHeaderItem().setTitle("A. TARGET KARIER & KONFIGURASI CV");
  form
    .addMultipleChoiceItem()
    .setTitle("Paket Layanan")
    .setChoiceValues([
      "Jasa CV PDF ATS (Rp10.000)",
      "Paket CV + Surat Lamaran (Rp15.000 - Paling Laris)",
      "Review & Bedah CV (Rp10.000)",
      "Rebranding Profil LinkedIn (Rp20.000)",
    ])
    .setRequired(true);
  form
    .addMultipleChoiceItem()
    .setTitle("Tujuan penggunaan CV")
    .setChoiceValues([
      "Kerja Full-time",
      "Magang / MBKM",
      "Beasiswa",
      "Pertukaran Pelajar / Mahasiswa",
      "Freelance / Proyek Klien",
    ])
    .setRequired(true);
  form.addTextItem().setTitle("Target posisi / role utama").setRequired(true);
  form.addTextItem().setTitle("Target posisi alternatif (opsional)");
  form.addTextItem().setTitle("Bidang industri / perusahaan incaran (opsional)");
  form
    .addParagraphTextItem()
    .setTitle("Link / teks Job Description lowongan yang dilamar (opsional, untuk optimasi keyword ATS)");
  form
    .addMultipleChoiceItem()
    .setTitle("Bahasa CV")
    .setChoiceValues(["Indonesia", "Inggris", "Keduanya (ID + EN)"])
    .setRequired(true);
  form
    .addMultipleChoiceItem()
    .setTitle("Target jumlah halaman")
    .setChoiceValues([
      "Serahkan ke tim",
      "1 halaman ringkas",
      "2 halaman ideal",
      "3 halaman lengkap",
    ])
    .setRequired(true);
  form
    .addMultipleChoiceItem()
    .setTitle("Foto formal di CV")
    .setChoiceValues(["Tanpa foto", "Ya, saya kirim fotonya"])
    .setRequired(true);

  // --- BAGIAN B ---
  form.addPageBreakItem().setTitle("B. IDENTITAS & TAUTAN PROFESIONAL");
  form.addTextItem().setTitle("Nama lengkap (+ gelar jika ingin dicantumkan)").setRequired(true);
  form.addTextItem().setTitle("Headline / posisi di bawah nama (misal: Frontend Developer | UI/UX Designer)");
  form.addTextItem().setTitle("Nomor HP / WhatsApp aktif").setRequired(true);
  form
    .addTextItem()
    .setTitle("Email profesional")
    .setValidation(FormApp.createTextValidation().requireTextIsEmail().build())
    .setRequired(true);
  form.addTextItem().setTitle("Domisili (Kota, Provinsi)").setRequired(true);
  form.addTextItem().setTitle("Link LinkedIn (opsional)");
  form.addTextItem().setTitle("Link Portofolio / Website / GitHub / Behance / Drive karya (opsional)");
  form.addTextItem().setTitle("Link CV lama / folder Google Drive lampiran (opsional)");

  // --- BAGIAN C & D ---
  form.addPageBreakItem().setTitle("C. PROFIL SINGKAT & D. RIWAYAT PENDIDIKAN");
  form.addParagraphTextItem().setTitle("C. Status saat ini, 3 keahlian utama & fokus karier (Tentang Saya)");
  form
    .addMultipleChoiceItem()
    .setTitle("Gaya penulisan ringkasan")
    .setChoiceValues([
      "Padat dengan highlight pencapaian",
      "Naratif bersih tanpa angka",
    ]);
  form
    .addParagraphTextItem()
    .setTitle("D. Riwayat Pendidikan (urut dari terbaru: Kampus/Sekolah, Jurusan, Tahun, IPK, Tugas Akhir, Beasiswa)");

  // --- BAGIAN E & F ---
  form.addPageBreakItem().setTitle("E. PENGALAMAN KERJA & F. PROYEK UNGGULAN");
  form
    .addParagraphTextItem()
    .setTitle("E. Pengalaman Kerja / Magang / Freelance / Usaha (Jenis, Jabatan, Perusahaan, Lokasi, Periode, Tugas, HASIL ANGKA TERUKUR, Tools)");
  form
    .addParagraphTextItem()
    .setTitle("F. Proyek Unggulan / Portofolio (Nama proyek, Peran, Bulan/Tahun, Link demo/GitHub, Masalah & Pengerjaan, Tools, Skala/Hasil)");

  // --- BAGIAN G, H, I, J ---
  form.addPageBreakItem().setTitle("G-J. ORGANISASI, DUTA, PRESTASI & PUBLIKASI (OPSIONAL)");
  form
    .addParagraphTextItem()
    .setTitle("G. Organisasi, Kepanitiaan & Volunteer (Jabatan, Organisasi/Acara, Periode, Tanggung jawab, Skala/Hasil nyata)");
  form
    .addParagraphTextItem()
    .setTitle("H. Program Duta / Ambassador / Asisten / Mentoring (Program, Batch, Tahun & link, Selektivitas & kontribusi)");
  form
    .addParagraphTextItem()
    .setTitle("I. Prestasi & Penghargaan (Format: Peringkat | Nama Lomba | Penyelenggara & Tingkat | Bulan Tahun | Link)");
  form
    .addParagraphTextItem()
    .setTitle("J. Publikasi / Karya Ilmiah / HKI (Peran, Judul, Jurnal/Konferensi, Tahun, Link DOI/Scholar)");

  // --- BAGIAN K, L, M, N ---
  form.addPageBreakItem().setTitle("K-N. SKILLS, SERTIFIKASI, REFERENSI & LAMPIRAN");
  form
    .addParagraphTextItem()
    .setTitle("K. Kemampuan (Hard skills, Software/Tools, 3-5 Soft skills, Bahasa asing + skor TOEFL/IELTS/JLPT)");
  form
    .addParagraphTextItem()
    .setTitle("L. Sertifikasi, Lisensi & Pelatihan (Format: Nama Sertifikat | Lembaga | Tahun | Link kredensial)");
  form
    .addTextItem()
    .setTitle("M. Referensi / Kontak Rekomendasi (opsional: Nama | Jabatan & Perusahaan | Email/HP)");
  form
    .addParagraphTextItem()
    .setTitle("N. Catatan khusus & target deadline pakai CV");
  form
    .addCheckboxItem()
    .setTitle("Checklist lampiran yang akan dikirim via WhatsApp")
    .setChoiceValues([
      "File CV lama (PDF/Word)",
      "Foto formal latar polos (jika pakai foto)",
      "Screenshot / link sertifikat & portofolio",
      "Info / link lowongan yang dilamar",
    ]);

  // Hubungkan respon mentah Google Form ke tab terpisah di Spreadsheet yang sama
  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());

  // Pasang trigger otomatis onFormSubmit agar tiap submit Google Form masuk ke Sheet rapi & sinkron ke Web
  ScriptApp.newTrigger("onFormSubmit").forForm(form).onFormSubmit().create();

  Logger.log("=== BERHASIL DIBUAT ===");
  Logger.log("SPREADSHEET_ID (salin ke CONFIG.SPREADSHEET_ID): " + ss.getId());
  Logger.log("URL Google Spreadsheet: " + ss.getUrl());
  Logger.log("URL Google Form (Edit): " + form.getEditUrl());
  Logger.log("URL Google Form (Untuk Pembeli): " + form.getPublishedUrl());
}

/**
 * WEB -> GOOGLE SPREADSHEET (Webhook Receiver)
 * Deploy as Web App -> tempel URL ke .env.local sebagai GOOGLE_SHEETS_WEBHOOK_URL
 */
function doPost(e) {
  try {
    var payload = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (CONFIG.WEBHOOK_SECRET && payload.secret !== CONFIG.WEBHOOK_SECRET) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: false, error: "INVALID_SECRET" }),
      ).setMimeType(ContentService.MimeType.JSON);
    }

    if (!CONFIG.SPREADSHEET_ID) {
      return ContentService.createTextOutput(
        JSON.stringify({ ok: false, error: "MISSING_SPREADSHEET_ID" }),
      ).setMimeType(ContentService.MimeType.JSON);
    }

    var ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
    var sheet = ss.getSheetByName(CONFIG.SHEET_NAME) || ss.getSheets()[0];
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(HEADERS);
    }

    if (payload.op === "status-update" && payload.trackingCode && payload.statusLabel) {
      var last = sheet.getLastRow();
      if (last >= 2) {
        var codes = sheet.getRange(2, 2, last - 1, 1).getValues();
        for (var r = 0; r < codes.length; r++) {
          if (String(codes[r][0]).trim().toUpperCase() === String(payload.trackingCode).trim().toUpperCase()) {
            sheet.getRange(r + 2, HEADERS.length).setValue(String(payload.statusLabel));
            return ContentService.createTextOutput(
              JSON.stringify({ ok: true, updated: true, trackingCode: payload.trackingCode }),
            ).setMimeType(ContentService.MimeType.JSON);
          }
        }
      }
      return ContentService.createTextOutput(
        JSON.stringify({ ok: true, updated: false, trackingCode: payload.trackingCode }),
      ).setMimeType(ContentService.MimeType.JSON);
    }

    var row = Array.isArray(payload.rowValues) ? payload.rowValues : [];
    if (row.length > 0) {
      sheet.appendRow(row);
      var lastRow = sheet.getLastRow();
      sheet.getRange(lastRow, 1, 1, row.length).setWrap(true).setVerticalAlignment("top");
    }

    return ContentService.createTextOutput(
      JSON.stringify({ ok: true, trackingCode: payload.trackingCode || "" }),
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ ok: false, error: String(err) }),
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * GOOGLE FORM -> SPREADSHEET RAPI + SINKRON BALIK KE WEB (/api/orders/intake)
 */
function onFormSubmit(e) {
  if (!e || !e.response || !CONFIG.SPREADSHEET_ID) return;
  var items = e.response.getItemResponses();
  var answers = {};
  for (var i = 0; i < items.length; i++) {
    var title = items[i].getItem().getTitle();
    var val = items[i].getResponse();
    answers[title] = Array.isArray(val) ? val.join(", ") : String(val || "");
  }

  var code = "AK-" + new Date().getFullYear() + "-" + Math.floor(1000 + Math.random() * 9000);
  var nama = answers["Nama lengkap (+ gelar jika ingin dicantumkan)"] || "Klien";
  var wa = answers["Nomor HP / WhatsApp aktif"] || "-";
  var email = answers["Email profesional"] || "klien@example.com";
  var domisili = answers["Domisili (Kota, Provinsi)"] || "-";
  var role = answers["Target posisi / role utama"] || "-";
  var tujuan = answers["Tujuan penggunaan CV"] || "Kerja Full-time";
  var paketRaw = answers["Paket Layanan"] || "Paket CV + Surat Lamaran";
  var serviceProduct =
    paketRaw.indexOf("LinkedIn") >= 0
      ? "linkedin"
      : paketRaw.indexOf("Review") >= 0
        ? "review"
        : paketRaw.indexOf("Surat Lamaran") >= 0
          ? "bundle"
          : "cv";

  var waSummary =
    "Kode Order: " + code + "\n" +
    "Paket: " + paketRaw + "\n" +
    "Nama: " + nama + " (" + wa + " | " + email + " | " + domisili + ")\n" +
    "Target Role: " + role + " (" + tujuan + ")\n\n" +
    "C. Profil: " + (answers["C. Status saat ini, 3 keahlian utama & fokus karier (Tentang Saya)"] || "-") + "\n" +
    "D. Pendidikan: " + (answers["D. Riwayat Pendidikan (urut dari terbaru: Kampus/Sekolah, Jurusan, Tahun, IPK, Tugas Akhir, Beasiswa)"] || "-") + "\n" +
    "E. Pengalaman: " + (answers["E. Pengalaman Kerja / Magang / Freelance / Usaha (Jenis, Jabatan, Perusahaan, Lokasi, Periode, Tugas, HASIL ANGKA TERUKUR, Tools)"] || "-") + "\n" +
    "F. Proyek: " + (answers["F. Proyek Unggulan / Portofolio (Nama proyek, Peran, Bulan/Tahun, Link demo/GitHub, Masalah & Pengerjaan, Tools, Skala/Hasil)"] || "-") + "\n" +
    "K. Skills: " + (answers["K. Kemampuan (Hard skills, Software/Tools, 3-5 Soft skills, Bahasa asing + skor TOEFL/IELTS/JLPT)"] || "-") + "\n" +
    "N. Catatan: " + (answers["N. Catatan khusus & target deadline pakai CV"] || "-");

  var ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  var sheet = ss.getSheetByName(CONFIG.SHEET_NAME) || ss.getSheets()[0];
  sheet.appendRow([
    new Date().toISOString(),
    code,
    "Google Form",
    "Google Form A-N",
    paketRaw,
    nama,
    wa,
    email,
    domisili,
    role + " (" + tujuan + ")",
    (answers["Bahasa CV"] || "Indonesia") + " | " + (answers["Target jumlah halaman"] || "-"),
    answers["Link / teks Job Description lowongan yang dilamar (opsional, untuk optimasi keyword ATS)"] || "-",
    [
      answers["Link LinkedIn (opsional)"],
      answers["Link Portofolio / Website / GitHub / Behance / Drive karya (opsional)"],
      answers["Link CV lama / folder Google Drive lampiran (opsional)"],
    ]
      .filter(Boolean)
      .join(" | ") || "-",
    answers["C. Status saat ini, 3 keahlian utama & fokus karier (Tentang Saya)"] || "-",
    answers["D. Riwayat Pendidikan (urut dari terbaru: Kampus/Sekolah, Jurusan, Tahun, IPK, Tugas Akhir, Beasiswa)"] || "-",
    answers["E. Pengalaman Kerja / Magang / Freelance / Usaha (Jenis, Jabatan, Perusahaan, Lokasi, Periode, Tugas, HASIL ANGKA TERUKUR, Tools)"] || "-",
    answers["F. Proyek Unggulan / Portofolio (Nama proyek, Peran, Bulan/Tahun, Link demo/GitHub, Masalah & Pengerjaan, Tools, Skala/Hasil)"] || "-",
    answers["G. Organisasi, Kepanitiaan & Volunteer (Jabatan, Organisasi/Acara, Periode, Tanggung jawab, Skala/Hasil nyata)"] || "-",
    answers["H. Program Duta / Ambassador / Asisten / Mentoring (Program, Batch, Tahun & link, Selektivitas & kontribusi)"] || "-",
    answers["I. Prestasi & Penghargaan (Format: Peringkat | Nama Lomba | Penyelenggara & Tingkat | Bulan Tahun | Link)"] || "-",
    answers["J. Publikasi / Karya Ilmiah / HKI (Peran, Judul, Jurnal/Konferensi, Tahun, Link DOI/Scholar)"] || "-",
    answers["K. Kemampuan (Hard skills, Software/Tools, 3-5 Soft skills, Bahasa asing + skor TOEFL/IELTS/JLPT)"] || "-",
    answers["L. Sertifikasi, Lisensi & Pelatihan (Format: Nama Sertifikat | Lembaga | Tahun | Link kredensial)"] || "-",
    answers["M. Referensi / Kontak Rekomendasi (opsional: Nama | Jabatan & Perusahaan | Email/HP)"] || "-",
    answers["N. Catatan khusus & target deadline pakai CV"] || "-",
    waSummary,
    "Menunggu Data",
  ]);

  // Sinkron balik 2-arah ke Web Arahin Karier (termasuk semua ringkasan A-N agar lengkap di Panel Admin)
  if (CONFIG.ARAHIN_WEB_INTAKE_URL && CONFIG.WEBHOOK_SECRET) {
    try {
      UrlFetchApp.fetch(CONFIG.ARAHIN_WEB_INTAKE_URL, {
        method: "post",
        contentType: "application/json",
        headers: { "x-webhook-secret": CONFIG.WEBHOOK_SECRET },
        muteHttpExceptions: true,
        payload: JSON.stringify({
          source: "google_form",
          trackingCode: code,
          waSummaryOverride: waSummary,
          data: {
            mode: "full",
            serviceProduct: serviceProduct,
            purpose: tujuan,
            targetRole: role,
            altRole: answers["Target posisi alternatif (opsional)"] || "",
            industry: answers["Bidang industri / perusahaan incaran (opsional)"] || "",
            jobDescription:
              answers[
                "Link / teks Job Description lowongan yang dilamar (opsional, untuk optimasi keyword ATS)"
              ] || "",
            cvLanguage: answers["Bahasa CV"] || "Indonesia",
            targetPages: answers["Target jumlah halaman"] || "Serahkan ke tim",
            includePhoto: answers["Foto formal di CV"] || "Tanpa foto",
            fullName: nama,
            headline:
              answers[
                "Headline / posisi di bawah nama (misal: Frontend Developer | UI/UX Designer)"
              ] || "",
            phone: wa,
            email: email,
            domicile: domisili,
            linkedinUrl: answers["Link LinkedIn (opsional)"] || "",
            portfolioUrl:
              answers[
                "Link Portofolio / Website / GitHub / Behance / Drive karya (opsional)"
              ] || "",
            oldCvLink:
              answers["Link CV lama / folder Google Drive lampiran (opsional)"] || "",
            currentStatus:
              answers[
                "C. Status saat ini, 3 keahlian utama & fokus karier (Tentang Saya)"
              ] || "",
            achievements:
              answers[
                "I. Prestasi & Penghargaan (Format: Peringkat | Nama Lomba | Penyelenggara & Tingkat | Bulan Tahun | Link)"
              ] || "",
            hardSkills:
              answers[
                "K. Kemampuan (Hard skills, Software/Tools, 3-5 Soft skills, Bahasa asing + skor TOEFL/IELTS/JLPT)"
              ] || "",
            certifications:
              answers[
                "L. Sertifikasi, Lisensi & Pelatihan (Format: Nama Sertifikat | Lembaga | Tahun | Link kredensial)"
              ] || "",
            references:
              answers[
                "M. Referensi / Kontak Rekomendasi (opsional: Nama | Jabatan & Perusahaan | Email/HP)"
              ] || "",
            specialNotes:
              answers["N. Catatan khusus & target deadline pakai CV"] || "",
          },
        }),
      });
    } catch (err) {
      Logger.log("Web sync skipped: " + err);
    }
  }
}
