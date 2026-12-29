import { household, Pace } from '../server/pace.js';

export function paced(most) {
  const pace = new Pace(most);
  return (req, res) => {
    const from = household(String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim());
    if (!from || pace.takes(from)) return true;
    res.setHeader('Retry-After', '60');
    res.status(429).json({ error: 'too many requests' });
    return false;
  };
}
