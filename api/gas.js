/**
 * Vercel Serverless Proxy untuk Google Apps Script (PLANOVA)
 * Meneruskan permintaan RPC dari frontend Vercel ke GAS Web App (GAS_EXEC_URL)
 * sambil menangani redirect 302 khas Google Apps Script dan CORS secara transparan.
 */
module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const gasUrl = (process.env.GAS_EXEC_URL || '').trim();
  if (!gasUrl) {
    return res.status(500).json({
      ok: false,
      error: 'Environment variable GAS_EXEC_URL belum diatur di Vercel (Settings -> Environment Variables).'
    });
  }

  let action = '';
  let params = [];

  try {
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      action = String(body.action || '').trim();
      params = Array.isArray(body.params) ? body.params : [];
    } else if (req.method === 'GET') {
      action = String(req.query.action || '').trim();
      if (req.query.params) {
        const parsedParams = JSON.parse(String(req.query.params));
        params = Array.isArray(parsedParams) ? parsedParams : [parsedParams];
      }
    } else {
      return res.status(405).json({ ok: false, error: 'Method tidak didukung.' });
    }
  } catch (parseErr) {
    return res.status(400).json({
      ok: false,
      error: 'Payload JSON tidak valid: ' + parseErr.message
    });
  }

  if (!action || !/^api[A-Za-z0-9_]+$/.test(action)) {
    return res.status(400).json({
      ok: false,
      error: 'Parameter action tidak valid.'
    });
  }

  try {
    const response = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, params }),
      redirect: 'follow'
    });

    let text = await response.text();

    // Tangani meta-refresh atau JS redirect jika Google mengembalikan halaman perantara
    if (/<!doctype html|<html/i.test(text)) {
      const metaMatch = text.match(/content=["']0;\s*url=(.*?)["']/i);
      const jsMatch = text.match(/location\.(?:replace|href)\s*[\(=]\s*["'](https:\/\/[^"']+)["']/);
      const redirectUrl = (metaMatch && metaMatch[1]) || (jsMatch && jsMatch[1]);
      if (redirectUrl) {
        const redirResp = await fetch(redirectUrl, { redirect: 'follow' });
        text = await redirResp.text();
      }
    }

    // Jika masih berupa HTML, biasanya deployment GAS belum "Who has access: Anyone" atau belum punya doPost
    if (/<!doctype html|<html/i.test(text)) {
      return res.status(502).json({
        ok: false,
        error: 'Google Apps Script mengembalikan halaman HTML, bukan JSON. Pastikan GAS sudah di-deploy ulang sebagai Web App dengan akses "Anyone" dan kode doPost terbaru.'
      });
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.status(response.ok ? 200 : response.status).send(text);
  } catch (err) {
    return res.status(502).json({
      ok: false,
      error: 'Gagal menghubungi Google Apps Script: ' + (err && err.message ? err.message : String(err))
    });
  }
};
