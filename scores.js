// Vercel Function: ortak liderlik tablosu (en hızlı 5). Upstash Redis REST API kullanır.
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const KEY = 'simigne:skorlar';

async function redis(...command) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify(command)
  });
  const data = await r.json();
  if (!r.ok || data.error) throw new Error(data.error || r.status);
  return data.result;
}

async function top5() {
  const flat = await redis('ZRANGE', KEY, 0, 4, 'WITHSCORES');
  const list = [];
  for (let i = 0; i < flat.length; i += 2) list.push({ name: flat[i], time: Number(flat[i + 1]) });
  return list;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!URL_ || !TOKEN) return res.status(503).json({ error: 'Veritabanı bağlı değil' });
  try {
    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
      const name = String(body.name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14);
      const time = Math.round(Number(body.time) * 10) / 10;
      if (!name || !(time >= 3 && time <= 36000)) return res.status(400).json({ error: 'Geçersiz skor' });
      // LT: aynı takma ad için yalnızca daha iyi süre yazılır
      await redis('ZADD', KEY, 'LT', time, name);
    } else if (req.method !== 'GET') {
      return res.status(405).json({ error: 'Desteklenmiyor' });
    }
    res.status(200).json(await top5());
  } catch (e) {
    res.status(500).json({ error: 'Skor tablosuna ulaşılamadı' });
  }
};
