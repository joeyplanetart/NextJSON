const mobilePage = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>NextJSON 手机互传</title>
<style>
:root{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;color:#e5ecf8;background:#101722}*{box-sizing:border-box}body{margin:0;padding:24px 17px 42px;max-width:620px;margin-inline:auto}header{display:flex;align-items:center;gap:12px;margin-bottom:25px}.logo{width:42px;height:42px;border-radius:12px;display:grid;place-items:center;background:#36477f;color:#dbe4ff;font-size:24px;font-weight:700}h1{font-size:21px;margin:0}header p{margin:3px 0 0;color:#92a1b7;font-size:12px}.badge{margin-left:auto;color:#9fdfbd;background:#244237;padding:6px 9px;border-radius:99px;font-size:11px}section{border:1px solid #3a4658;border-radius:14px;background:#1a2533;margin-bottom:16px;overflow:hidden}.head{padding:16px;border-bottom:1px solid #334153;font-weight:700;font-size:14px}.body{padding:16px}.hint{color:#9aa9bd;font-size:12px;line-height:1.6;margin:0 0 15px}.pick{display:flex;align-items:center;justify-content:center;min-height:90px;border:1px dashed #7182bc;border-radius:11px;background:#24324b;color:#d9e2ff;font-weight:700;font-size:14px;cursor:pointer}.pick input{display:none}.status{min-height:20px;margin-top:12px;color:#9eddbd;font-size:12px;line-height:1.5}.status.error{color:#ffb0b0}.items{display:grid;gap:10px}.item{display:grid;grid-template-columns:66px minmax(0,1fr);align-items:center;gap:10px;min-width:0;padding:10px;border:1px solid #3c4a5e;border-radius:10px;background:#202d3e}.item img{width:66px;height:66px;object-fit:cover;border-radius:7px;background:#344154}.info{min-width:0}.info strong{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}.info small{display:block;margin-top:5px;color:#9baabe;font-size:11px}.item-actions{grid-column:1/-1;display:flex;gap:8px}.item-actions button,.item-actions a{flex:1;min-height:36px;display:grid;place-items:center;border:0;border-radius:7px;background:#7589eb;color:white;text-decoration:none;font-size:12px;font-weight:700}.item-actions button{background:#354864}.empty{padding:20px 5px;text-align:center;color:#8191a8;font-size:12px}footer{color:#73849b;font-size:11px;line-height:1.6;text-align:center}.viewer[hidden]{display:none!important}.viewer{position:fixed;inset:0;z-index:20;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:15px;padding:18px;background:#080d16f2}.viewer img{display:block;max-width:100%;max-height:68vh;object-fit:contain;border-radius:6px}.viewer strong{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}.viewer p{max-width:420px;margin:0;color:#b8c7da;text-align:center;font-size:12px;line-height:1.6}.viewer button{padding:10px 22px;border:1px solid #7485a3;border-radius:7px;background:#26364a;color:#e6edf8;font-size:12px}
</style></head><body><header><div class="logo">↔</div><div><h1>NextJSON 手机互传</h1><p>与 Mac 在同一 Wi-Fi 下传输图片</p></div><span class="badge" id="badge">已连接</span></header>
<section><div class="head">手机 → Mac</div><div class="body"><p class="hint">选择截图或照片，上传后会出现在 Mac 的 NextJSON 中。</p><label class="pick">＋ 选择图片上传<input id="picker" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/heic,image/heif" multiple></label><div class="status" id="status"></div></div></section>
<section><div class="head">Mac → 手机</div><div class="body"><div class="items" id="files"><div class="empty">等待 Mac 添加图片…</div></div><p class="hint" style="margin:14px 0 0">“下载文件”会进入浏览器下载目录；要存入 iPhone 相册，请打开原图后长按。</p></div></section>
<div class="viewer" id="viewer" role="dialog" aria-label="查看原图" hidden><strong id="viewer-name"></strong><img id="viewer-image" alt="原图"><p id="viewer-help">长按图片，选择保存到照片。</p><button id="viewer-close" type="button">关闭预览</button></div>
<footer>图片只在当前局域网会话中传输。关闭 Mac 端共享后，本页面将失效。</footer>
<script>
const token = location.pathname.split('/').pop();
const picker = document.getElementById('picker');
const status = document.getElementById('status');
const files = document.getElementById('files');
const badge = document.getElementById('badge');
const viewer = document.getElementById('viewer');
const viewerImage = document.getElementById('viewer-image');
const viewerName = document.getElementById('viewer-name');
const viewerHelp = document.getElementById('viewer-help');
let connected = true;
let uploading = false;
function closeViewer() { viewer.hidden = true; viewerImage.removeAttribute('src'); }
function openViewer(item) {
  viewerName.textContent = item.name;
  viewerImage.src = '/api/preview/' + encodeURIComponent(item.id) + '?token=' + token;
  viewerHelp.textContent = /iPad|iPhone|iPod/.test(navigator.userAgent) ? '长按原图，选择“保存到照片”。' : '长按原图并使用浏览器的保存选项。Android 的保存位置由浏览器和相册应用决定，可能仍在 Downloads。';
  viewer.hidden = false;
}
document.getElementById('viewer-close').addEventListener('click', closeViewer);
viewer.addEventListener('click', event => { if (event.target === viewer) closeViewer(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeViewer(); });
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
      const actions = document.createElement('div'); actions.className = 'item-actions';
      const preview = document.createElement('button'); preview.type = 'button'; preview.textContent = '查看原图 / 存相册'; preview.addEventListener('click', () => openViewer(item));
      const link = document.createElement('a'); link.href = '/api/file/' + encodeURIComponent(item.id) + '?token=' + token; link.download = item.name; link.textContent = '下载文件';
      actions.append(preview, link); row.append(img, info, actions); files.append(row);
    }
    connected = true; badge.textContent = '已连接'; badge.style.color = '#9fdfbd'; picker.disabled = uploading;
  } catch {
    connected = false; badge.textContent = '连接已断开'; badge.style.color = '#ffb0b0'; picker.disabled = true;
    closeViewer();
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
