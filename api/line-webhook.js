import crypto from 'crypto';

export default async function handler(req, res) {
  // รองรับการเปิดเช็กลิงก์ผ่านเบราว์เซอร์ (GET)
  if (req.method === 'GET') {
    return res.status(200).json({ status: 'OK', service: 'LenSong LINE Webhook' });
  }

  // รับข้อมูลจาก LINE Platform (POST)
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const channelSecret = process.env.LINE_CHANNEL_SECRET;
    const signature = req.headers['x-line-signature'];

    // ตรวจสอบความปลอดภัย (Signature Verification)
    if (channelSecret && signature) {
      const bodyString = JSON.stringify(req.body);
      const hash = crypto
        .createHmac('sha256', channelSecret)
        .update(bodyString)
        .digest('base64');

      if (hash !== signature) {
        return res.status(401).json({ error: 'Invalid LINE signature' });
      }
    }

    const events = req.body?.events || [];

    // ประมวลผล Event เวลาคนแอดไลน์หรือพิมพ์ข้อความเข้ามา
    for (const event of events) {
      const userId = event.source?.userId;
      console.log('LINE Event:', event.type, 'UserID:', userId);
    }

    // ตอบกลับ 200 OK ทันทีเพื่อให้ LINE กด Verify ผ่าน
    return res.status(200).json({ status: 'success' });
  } catch (error) {
    console.error('Webhook Error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}
