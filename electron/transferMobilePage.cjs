const mobilePage = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>NextJSON 手机互传</title>
<style>
:root{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;color:#e5ecf8;background:#101722}*{box-sizing:border-box}body{margin:0;padding:24px 17px 42px;max-width:620px;margin-inline:auto}header{display:flex;align-items:center;gap:12px;margin-bottom:25px}.logo{width:42px;height:42px;border-radius:12px;display:grid;place-items:center;background:#36477f;color:#dbe4ff;font-size:24px;font-weight:700}h1{font-size:21px;margin:0}header p{margin:3px 0 0;color:#92a1b7;font-size:12px}.badge{margin-left:auto;color:#9fdfbd;background:#244237;padding:6px 9px;border-radius:99px;font-size:11px}section{border:1px solid #3a4658;border-radius:14px;background:#1a2533;margin-bottom:16px;overflow:hidden}.head{padding:16px;border-bottom:1px solid #334153;font-weight:700;font-size:14px}.body{padding:16px}.hint{color:#9aa9bd;font-size:12px;line-height:1.6;margin:0 0 15px}.pick{display:flex;align-items:center;justify-content:center;min-height:90px;border:1px dashed #7182bc;border-radius:11px;background:#24324b;color:#d9e2ff;font-weight:700;font-size:14px;cursor:pointer}.pick input{display:none}.status{min-height:20px;margin-top:12px;color:#9eddbd;font-size:12px;line-height:1.5}.status.error{color:#ffb0b0}.items{display:grid;gap:10px}.item{display:flex;align-items:center;gap:12px;min-width:0;padding:10px;border:1px solid #3c4a5e;border-radius:10px;background:#202d3e}.item img{width:66px;height:66px;flex:none;object-fit:cover;border-radius:7px;background:#344154}.info{min-width:0;flex:1}.info strong{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}.info small{display:block;margin-top:5px;color:#9baabe;font-size:11px}.item a{flex:none;padding:9px 11px;border-radius:7px;background:#7589eb;color:white;text-decoration:none;font-size:12px;font-weight:700}.empty{padding:20px 5px;text-align:center;color:#8191a8;font-size:12px}footer{color:#73849b;font-size:11px;line-height:1.6;text-align:center}
</style></head><body><header><div class="logo">↔</div><div><h1>NextJSON 手机互传</h1><p>与 Mac 在同一 Wi-Fi 下传输图片</p></div><span class="badge" id="badge">已连接</span></header>
<section><div class="head">手机 → Mac</div><div class="body"><p class="hint">选择截图或照片，上传后会出现在 Mac 的 NextJSON 中。</p><label class="pick">＋ 选择图片上传<input id="picker" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/heic,image/heif" multiple></label><div class="status" id="status"></div></div></section>
<section><div class="head">Mac → 手机</div><div class="body"><div class="items" id="files"><div class="empty">等待 Mac 添加图片…</div></div><p class="hint" style="margin:14px 0 0">点“下载”保存文件；在 iPhone 上也可长按图片存入照片。</p></div></section>
<footer>图片只在当前局域网会话中传输。关闭 Mac 端共享后，本页面将失效。</footer>
<script>
const token = location.pathname.split('/').pop();
const picker = document.getElementById('picker');
const status = document.getElementById('status');
const files = document.getElementById('files');
const badge = document.getElementById('badge');
let connected = true;
let uploading = false;
function message(text, error) { status.textContent = text; status.classList.toggle('error', !!error); }
function formatSize(size) { return size >= 1048576 ? (size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(size / 1024)) + ' KB'; }
async function refresh() {
  try {
    const response = await fetch('/api/state', { headers: { 'X-Transfer-Token': token }, cache: 'no-store' });
    if (!response.ok) throw new Error('会话已结束');
    const list = (await response.json()).filter(item => item.direction === 'outgoing');
    files.replaceChildren();
    if (!list.length) { const empty = document.createElement('div'); empty.className = 'empty'; empty.textContent = '等待 Mac 添加图片…'; files.append(empty); }
    for (const item of list.slice().reverse()) {
      const row = document.createElement('div'); row.className = 'item';
      const img = document.createElement('img'); img.alt = item.name; img.src = '/api/preview/' + encodeURIComponent(item.id) + '?token=' + token;
      const info = document.createElement('div'); info.className = 'info';
      const name = document.createElement('strong'); name.textContent = item.name;
      const size = document.createElement('small'); size.textContent = formatSize(item.size);
      info.append(name, size);
      const link = document.createElement('a'); link.href = '/api/file/' + encodeURIComponent(item.id) + '?token=' + token; link.download = item.name; link.textContent = '下载';
      row.append(img, info, link); files.append(row);
    }
    connected = true; badge.textContent = '已连接'; badge.style.color = '#9fdfbd'; picker.disabled = uploading;
  } catch {
    connected = false; badge.textContent = '连接已断开'; badge.style.color = '#ffb0b0'; picker.disabled = true;
    files.replaceChildren(); const empty = document.createElement('div'); empty.className = 'empty'; empty.textContent = 'Mac 已停止共享'; files.append(empty);
    message('会话已结束，请在 Mac 上重新开启并扫描新的二维码。', true);
  }
}
picker.addEventListener('change', async () => {
  if (!connected) return;
  const selected = Array.from(picker.files || []); uploading = true; picker.disabled = true;
  for (let index = 0; index < selected.length; index++) {
    const file = selected[index];
    if (file.size > 20 * 1024 * 1024) { message(file.name + ' 超过 20 MB', true); continue; }
    message('正在上传 ' + (index + 1) + '/' + selected.length + '：' + file.name, false);
    try {
      const response = await fetch('/api/upload?name=' + encodeURIComponent(file.name), { method: 'POST', headers: { 'X-Transfer-Token': token, 'Content-Type': 'application/octet-stream' }, body: file });
      if (!response.ok) throw new Error(await response.text());
      const saved = await response.json();
      message('已成功保存到 Mac 下载文件夹：' + saved.name, false);
    } catch (error) { message(file.name + ' 上传失败：' + error.message, true); }
  }
  picker.value = ''; uploading = false; picker.disabled = !connected;
});
refresh(); setInterval(refresh, 2000);
</script></body></html>`

module.exports = { mobilePage }
