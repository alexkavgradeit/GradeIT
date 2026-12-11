// This is the "kitchen": it runs on the server, so your secret key is never exposed.
export const config = { api: { bodyParser: { sizeLimit: '4mb' } } };

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  const { item, images } = req.body || {};
  if (!Array.isArray(images) || images.length === 0 || images.length > 6) {
    return res.status(400).json({ error: 'Please send between 1 and 6 photos.' });
  }
  const name = String(item || 'an item for sale').slice(0, 120);
  const prompt = `You are a strict, fair condition grader for second-hand goods, like a trading card grader. Grade ${name} from the attached photos on a 1–10 scale (10 = mint/like new, 7 = good with light wear, 4 = heavy wear, 1 = broken or unusable). Judge only what is visible. Be honest and consistent.
Return ONLY JSON with this shape:
{"grade":number (one decimal),"label":"short label like Mint, Excellent, Good, Fair, Poor","summary":"one sentence","scores":{"Surface & cosmetics":number,"Wear & damage":number,"Cleanliness":number,"Completeness":number},"flaws":["..."],"good_points":["..."],"photo_tips":["extra photos or angles that would make the grade more reliable"]}`;

  const content = images.map(data => ({
    type: 'image',
    source: { type: 'base64', media_type: 'image/jpeg', data }
  }));
  content.push({ type: 'text', text: prompt });

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: 'The ANTHROPIC_API_KEY setting is missing in Vercel. Add it, then redeploy.' });
  }
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-5-5',
        max_tokens: 1000,
        messages: [{ role: 'user', content }]
      })
    });
    const data = await r.json();
    if (!r.ok) {
      const detail = (data && data.error && data.error.message) || ('status ' + r.status);
      return res.status(502).json({ error: 'Grading service error: ' + detail });
    }
    const text = (data.content || []).map(b => b.text || '').join('');
    const json = JSON.parse(text.replace(/```json|```/g, '').trim());
    return res.status(200).json(json);
  } catch (e) {
    return res.status(500).json({ error: 'Could not grade this item. Please try again.' });
  }
}
