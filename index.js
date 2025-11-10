const express = require('express');
const path = require('path');
const crypto = require('crypto');
const mysql = require('mysql2/promise'); // <-- Ganti FS dengan mysql2/promise
const app = express();
const port = 3000;

// --- KONEKSI DATABASE ---
// Buat "pool" koneksi. Ini lebih efisien daripada membuat koneksi baru setiap saat.
// Ganti dengan detail database Anda
const pool = mysql.createPool({
    host: 'localhost',       // atau alamat IP server DB Anda
    user: 'root',            // user DB Anda
    password: 'Saahkn_17', // password DB Anda
    database: 'api', // nama DB Anda
    waitForConnections: true,
    connectionLimit: 10,
    port: 3308,
    queueLimit: 0
});

// --- Middleware ---
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// --- MIDDLEWARE VALIDASI KUNCI (VERSI MYSQL) ---
const validateKey = async (req, res, next) => {
    const apiKey = req.headers['x-api-key'];

    if (!apiKey) {
        return res.status(401).json({ error: 'Akses ditolak. API key diperlukan.' });
    }

    try {
        // 1. Cek ke database
        // Query ini sangat efisien. '?' adalah prepared statement, aman dari SQL Injection
        const [rows] = await pool.query('SELECT 1 FROM api_keys WHERE api_key = ? LIMIT 1', [apiKey]);

        // 2. Cek hasil
        // Jika rows.length > 0, berarti datanya ada (key valid)
        if (rows.length > 0) {
            next(); // Kunci valid, lanjutkan ke rute
        } else {
            // Jika rows.length == 0, berarti data tidak ada (key tidak valid)
            return res.status(401).json({ error: 'Invalid API Key.' });
        }
    } catch (error) {
        // Tangani jika ada error koneksi DB
        console.error("Gagal validasi key:", error);
        return res.status(500).json({ error: 'Server error saat validasi.' });
    }
};

// --- Rute API (Tidak berubah) ---

// Rute ini PUBLIK (tidak perlu key)
app.post('/create', (req, res) => {
    let key = crypto.randomBytes(16).toString('hex');
    key = 'sk-ocvl-' + key;
    res.json({ apikey: key }); 
});

// Rute ini PUBLIK (tidak perlu key)
app.post('/savekey', async (req, res) => {
    const { apikey } = req.body;
    if (!apikey) {
        return res.status(400).json({ error: 'API key tidak ada.' });
    }
    try {
        await savekey(apikey); // Panggil fungsi savekey (versi MySQL)
        res.status(201).json({ message: 'Key berhasil disimpan.' });
    } catch (error) {
        // Tangani jika key-nya duplikat (karena kita set UNIQUE di SQL)
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ error: 'Key ini sudah ada.' });
        }
        console.error("Gagal menyimpan key:", error);
        res.status(500).json({ error: 'Gagal memproses kunci Anda.' });
    }
});

// --- RUTE BARU YANG DIPROTEKSI ---
// (Tidak berubah, middleware validateKey akan bekerja di sini)
app.get('/data-rahasia', validateKey, (req, res) => {
    res.json({
        message: 'Ini adalah data rahasia!',
        user: 'Anda berhasil masuk dengan API key Anda.'
    });
});


// --- FUNGSI SIMPAN KUNCI (VERSI MYSQL) ---
async function savekey(key) {
    try {
        // Jalankan query INSERT
        await pool.query('INSERT INTO api_keys (api_key) VALUES (?)', [key]);
        console.log(`[OK] Kunci baru disimpan ke MySQL: ${key}`);
    } catch (error) {
        // Biarkan error-nya "dilempar" agar bisa ditangkap oleh rute /savekey
        console.error(`Gagal insert key ${key}:`, error.message);
        throw error;
    }
}

// --- Jalankan Server ---
app.listen(port, () => {
  console.log(`Server berjalan di http://localhost:${port}`);
});