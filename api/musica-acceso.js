const crypto = require('crypto');

function token(clave) {
  return crypto.createHmac('sha256', clave).update('radio-tienda').digest('hex');
}
function igual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const clave = process.env.MUSICA_CLAVE;
  if (!clave) return res.status(500).json({ ok: false });

  if (req.method === 'POST') {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    const intento = ((body && body.clave) || '').trim();
    if (!intento || !igual(intento, clave)) {
      await new Promise(r => setTimeout(r, 800));
      return res.status(401).json({ ok: false });
    }
    return res.status(200).json({ ok: true, token: token(clave) });
  }

  const t = (req.query && req.query.t) || '';
  return res.status(200).json({ ok: !!t && igual(t, token(clave)) });
};
