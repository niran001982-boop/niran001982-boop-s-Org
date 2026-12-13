export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const { message, targetUserId } = req.body;
    const accessToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;

    if (!accessToken) {
      return res.status(500).json({ error: 'Missing LINE_CHANNEL_ACCESS_TOKEN' });
    }

    // ถ้ามี targetUserId จะส่งหาคนนั้นตรงๆ (Push) ถ้าไม่มีจะส่งแจ้งเตือนรวม (Broadcast)
    const endpoint = targetUserId
      ? 'https://api.line.me/v2/bot/message/push'
      : 'https://api.line.me/v2/bot/message/broadcast';

    const payload = targetUserId
      ? { to: targetUserId, messages: [{ type: 'text', text: message }] }
      : { messages: [{ type: 'text', text: message }] };

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json(data);
    }

    return res.status(200).json({ status: 'sent', data });
  } catch (error) {
    console.error('LINE Notify Error:', error);
    return res.status(500).json({ error: 'Failed to send LINE message' });
  }
}
