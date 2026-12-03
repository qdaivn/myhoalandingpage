/**
 * Nhận form landing page -> chuyển sang webhook Lark Base ("Khách landing - Hoa Nguyễn").
 * Cấu hình trên Vercel (Settings -> Environment Variables):
 *   LARK_WEBHOOK_URL   = địa chỉ webhook (bước "When a webhook is received" trong Base)
 *   LARK_WEBHOOK_TOKEN = Bearer token của webhook đó
 * Địa chỉ và mã chỉ nằm trên máy chủ Vercel, không lộ trong mã nguồn trang.
 */
const FIELDS = ['ho_ten', 'dien_thoai', 'email', 'quan_tam', 'ghi_chu', 'can_nha', 'nguon'];
const ALLOWED_HOSTS = ['hoanguyen.azuraglobal.com.vn', 'localhost'];

function clean(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max || 1000);
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  // Chỉ nhận yêu cầu gửi từ chính landing page (hoặc bản xem trước trên Vercel)
  const origin = req.headers.origin || '';
  let host = '';
  try { host = new URL(origin).hostname; } catch (e) {}
  if (origin && !(ALLOWED_HOSTS.includes(host) || host.endsWith('.vercel.app'))) {
    return res.status(403).json({ success: false, message: 'Forbidden' });
  }

  let body = req.body || {};
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }

  if (body._honey) return res.status(200).json({ success: true }); // bot điền ô ẩn

  const data = {};
  FIELDS.forEach(function (k) { data[k] = clean(body[k], k === 'ghi_chu' ? 2000 : 300); });
  if (!data.ho_ten || !data.dien_thoai) {
    return res.status(400).json({ success: false, message: 'Thiếu họ tên hoặc số điện thoại' });
  }

  const url = process.env.LARK_WEBHOOK_URL;
  const token = process.env.LARK_WEBHOOK_TOKEN;
  if (!url) return res.status(500).json({ success: false, message: 'Chưa cấu hình LARK_WEBHOOK_URL' });

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const r = await fetch(url, { method: 'POST', headers: headers, body: JSON.stringify(data) });
    const text = await r.text();
    let j = {};
    try { j = JSON.parse(text); } catch (e) {}
    if (!r.ok || (j.code !== undefined && j.code !== 0)) {
      console.error('Lark webhook error', r.status, text.slice(0, 500));
      return res.status(502).json({ success: false, message: 'Lark chưa nhận được dữ liệu' });
    }
    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('Lark webhook request failed', err);
    return res.status(502).json({ success: false, message: 'Không kết nối được Lark' });
  }
};
