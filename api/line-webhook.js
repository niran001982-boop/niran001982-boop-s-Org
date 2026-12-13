export default async function handler(req, res) {
  if (req.method === 'GET') {
    return res.status(200).json({ status: 'OK', service: 'LenSong LINE Webhook' });
  }
  return res.status(200).json({ status: 'success' });
}
