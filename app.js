"use strict";
{
// jangan tampil di dalam bingkai situs lain
if (window.top !== window.self) { document.body.textContent = ""; throw new Error("Umma tidak bisa dibuka di dalam situs lain."); }
const $ = i => document.getElementById(i), isi = $('isi');
// semua teks dari pengguna lain wajib lewat esc() sebelum masuk ke halaman
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const rp = n => 'Rp' + Number(n).toLocaleString('id-ID');
const jam = t => new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
const NAMA = { menunggu: 'Menunggu', dijemput: 'Menuju jemputan', diantar: 'Diantar', selesai: 'Selesai', batal: 'Batal', aktif: 'Aktif', ditolak: 'Ditolak', diblokir: 'Diblokir' };
const K = window.UMMA;
let sb, D = null, layar = '', selisih = 0, pm, am, tm, pins = [null, null], fld = 0, tab = 'pesanan', baruSaja = null, kenal = null, audio, saluran, tersambung = false;

const menit = t => Math.max(0, Math.floor((Date.now() + selisih - new Date(t)) / 60000));
const wa = hp => `https://wa.me/${encodeURIComponent(hp)}`;
const petaHtml = (id, tinggi, ket, cls = '') => `<div class="map ${cls}" id="${id}" style="height:${tinggi}"><canvas aria-label="${ket}"></canvas><div class="z"><button type="button" aria-label="Perbesar peta">+</button><button type="button" aria-label="Perkecil peta">−</button></div><small>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></small></div>`;
const rute = o => `<div><strong>${esc(o.a_nama)}</strong><br>ke ${esc(o.b_nama)}<br><span class="mute">${kmt(o.meter)}</span></div>`;
const tbl = (aksi, id, teks, c) => `<button type="button" class="${c}" data-aksi="${aksi}" data-id="${esc(id)}">${teks}</button>`;

let tPesan;
function kabar(t) { const e = $('pesan'); e.textContent = t; e.hidden = false; clearTimeout(tPesan); tPesan = setTimeout(() => e.hidden = true, 8000); }
function tanya(t) { return new Promise(r => { const d = $('tanya'); d.querySelector('p').textContent = t; d.returnValue = ''; d.onclose = () => r(d.returnValue === 'ya'); d.showModal(); }); }
$('tanya').onclick = e => { const b = e.target.closest('button'); if (b) $('tanya').close(b.value); };

async function rpc(nama, arg) {
  const { data, error } = await sb.rpc(nama, arg);
  if (error) throw new Error(/fetch|network/i.test(error.message) ? 'Tidak ada sambungan internet. Coba lagi.' : error.message);
  return data;
}
// menjalankan satu tindakan, lalu mengambil keadaan terbaru
let sibuk = false, ulahSendiri = false;
async function jalankan(f) { if (sibuk) return false; sibuk = true; try { await f(); return true; } catch (e) { kabar(e.message); return false; } finally { sibuk = false; ulahSendiri = true; try { await segarkan(); } finally { ulahSendiri = false; } } }

/* ---------- foto, KTP, STNK ---------- */
const BERKAS = { foto: 'Foto wajah', ktp: 'Foto KTP', stnk: 'Foto STNK motor' }, KET = { foto: 'Wajah terlihat jelas. Kerudung tidak masalah.', ktp: 'Semua tulisan harus terbaca.', stnk: 'Nomor plat harus terbaca.' };
const isianBerkas = (j, wajib) => `<label>${BERKAS[j]}${wajib ? '' : ' (boleh dilewati)'}<input type="file" accept="image/*" id="b${j}" ${wajib ? 'required' : ''}><span class="mute">${KET[j]}</span></label>`;
// gambar dikecilkan di HP, sekaligus membuang data lokasi yang sering terselip di dalam foto
async function kecilkan(f, maks) {
  let g; try { g = await createImageBitmap(f); } catch { throw new Error('Gambar tidak bisa dibaca. Pakai foto JPG atau PNG.'); }
  let s = Math.min(1, maks / Math.max(g.width, g.height)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(g.width * s)); c.height = Math.max(1, Math.round(g.height * s)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(g, 0, 0, c.width, c.height);
  for (const q of [.82, .65, .45]) { const b = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); if (b && b.size < 1400000) return b; } throw new Error('Gambar terlalu besar.');
}
const ambilIsian = async () => { const h = {}; for (const j of Object.keys(BERKAS)) { const f = $('b' + j)?.files[0]; if (f && !$('b' + j).closest('[hidden]')) h[j] = await kecilkan(f, j === 'foto' ? 640 : 1600); } return h; };
async function unggah(h, ganti) {
  const { id } = await rpc('berkas_saya');
  for (const j in h) { const { error } = await sb.storage.from('berkas').upload(`${id}/${j}.jpg`, h[j], { contentType: 'image/jpeg', upsert: ganti, cacheControl: '0' }); if (error) throw new Error(`${BERKAS[j]} belum terkirim. Coba lagi.`); simpanan.delete(`${id}/${j}.jpg`); }
}
const simpanan = new Map();
const ambilGambar = n => { if (!simpanan.has(n)) simpanan.set(n, sb.storage.from('berkas').download(n).then(({ data, error }) => { if (error || !data) throw 0; return URL.createObjectURL(data); }).catch(() => { simpanan.delete(n); return null; })); return simpanan.get(n); };
// lingkaran foto: huruf awal dulu, lalu diganti foto kalau ada
const muka = (nama, cls = '') => `<span class="muka ${cls}">${esc((nama || '?')[0].toUpperCase())}</span>`;
async function pasangMuka(el, id) { if (!el || !id) return; const u = await ambilGambar(`${id}/foto.jpg`); if (u && el.isConnected) { const g = new Image(); g.alt = 'Foto ' + (el.dataset.nama || ''); g.src = u; el.replaceChildren(g); el.classList.add('bisa'); el.onclick = () => lihatGambar(u, 'Foto profil'); } }
let idPasangan = {};
async function mukaPasangan(o) { try { const k = o.id + (o.nama || ''); idPasangan[k] ??= await rpc('pasangan', { p_id: o.id }); document.querySelectorAll('[data-pasangan]').forEach(e => pasangMuka(e, idPasangan[k])); } catch { } }
function lihatGambar(u, judul) { const d = $('gambar'); d.innerHTML = `<h2></h2><img alt=""><button class="go">Tutup</button>`; d.querySelector('h2').textContent = judul; d.querySelector('img').src = u; d.querySelector('button').onclick = () => d.close(); d.showModal(); }

/* ---------- masuk dan daftar ---------- */
const rapikanHp = v => { let n = v.replace(/\D/g, ''); if (n.startsWith('0')) n = '62' + n.slice(1); else if (n.startsWith('8')) n = '62' + n; return /^628\d{7,11}$/.test(n) ? n : null; };
function layarMasuk() {
  layar = 'masuk'; isi.className = ''; $('siapa').textContent = ''; $('keluar').hidden = true;
  isi.innerHTML = `<h1>Ojek dari perempuan, untuk perempuan</h1><form id="fm">
    <label>Nomor WhatsApp<input id="hp" type="tel" inputmode="tel" autocomplete="username" placeholder="08…" required></label>
    <label>Kata sandi<input id="sandi" type="password" autocomplete="current-password" required></label>
    <button class="go">Masuk</button></form>
    <p class="mute">Lupa kata sandi? Hubungi pengelola Umma lewat WhatsApp.</p>
    <h2>Belum punya akun?</h2><button class="alt" id="kedaftar" style="width:100%">Daftar</button>`;
  $('kedaftar').onclick = layarDaftar;
  $('fm').onsubmit = async e => { e.preventDefault(); const hp = rapikanHp($('hp').value); if (!hp) return kabar('Nomor WhatsApp belum benar.');
    const b = e.submitter || e.target.querySelector('button'); b.disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: `${hp}@${K.domainAkun}`, password: $('sandi').value });
    b.disabled = false; if (error) return kabar(/invalid/i.test(error.message) ? 'Nomor atau kata sandi salah.' : 'Belum bisa masuk. Coba lagi sebentar.'); await mulai(); };
}
// alamat dengan #pengelola: formulir untuk calon pengelola. Akunnya tetap menunggu; peran pengelola hanya bisa diberikan lewat Supabase.
function layarDaftar() {
  const kelola = location.hash === '#pengelola';
  layar = 'daftar';
  isi.innerHTML = `<h1>${kelola ? 'Daftar pengelola Umma' : 'Daftar Umma'}</h1><form id="fd">
    <label${kelola ? ' hidden' : ''}>Daftar sebagai<select id="peran"><option value="penumpang">Penumpang</option><option value="pengemudi">Pengemudi</option></select></label>
    <label>Nama lengkap<input id="nama" autocomplete="name" minlength="2" maxlength="60" required></label>
    <label>Nomor WhatsApp<input id="hp" type="tel" inputmode="tel" autocomplete="username" placeholder="08…" required></label>
    <label id="lplat" hidden>Nomor plat motor<input id="plat" maxlength="15" placeholder="BL 1234 AB"></label>
    <label>Buat kata sandi<input id="sandi" type="password" autocomplete="new-password" minlength="8" required><span class="mute">Minimal 8 huruf atau angka</span></label>
    <div id="ibf" class="isian" ${kelola ? 'hidden' : ''}>${isianBerkas('foto', false)}</div><div id="ibd" class="isian" hidden>${isianBerkas('ktp', true)}${isianBerkas('stnk', true)}<p class="mute">KTP dan STNK hanya bisa dilihat pengelola Umma, untuk memastikan pengemudi dan motornya benar.</p></div>
    <label class="cek"><input id="setuju" type="checkbox" required><span>${kelola ? 'Saya mendaftar sebagai pengelola Umma. Saya setuju nama dan nomor WhatsApp saya disimpan Umma, dan saya akan menjaga kerahasiaan data penumpang dan pengemudi.' : 'Saya perempuan. Saya setuju nama, nomor WhatsApp, dan tempat jemput saya dipakai Umma untuk melayani pesanan. Nomor dan foto saya hanya terlihat oleh pengelola dan pasangan pesanan yang sedang berjalan. Kalau akun saya hapus, nama, nomor, dan riwayat perjalanan disimpan pengelola paling lama 2 tahun.<b id="sktp" hidden> Saya setuju KTP dan STNK saya diperiksa pengelola Umma.</b>'}</span></label>
    <button class="go">Daftar</button></form><p><button class="alt" id="kemasuk" style="width:100%">Sudah punya akun</button></p>`;
  $('kemasuk').onclick = layarMasuk;
  const ubah = () => { const d = $('peran').value === 'pengemudi'; $('lplat').hidden = !d; $('plat').required = d; $('ibd').hidden = !d; $('bktp').required = $('bstnk').required = d; $('bfoto').required = d; $('bfoto').parentNode.firstChild.textContent = BERKAS.foto + (d ? '' : ' (boleh dilewati)'); if ($('sktp')) $('sktp').hidden = !d; }; $('peran').onchange = ubah; ubah();
  $('fd').onsubmit = async e => { e.preventDefault(); const hp = rapikanHp($('hp').value); if (!hp) return kabar('Nomor WhatsApp belum benar.');
    const b = $('fd').querySelector('.go'), kirim = { p_nama: $('nama').value, p_peran: $('peran').value, p_plat: $('plat').value }; b.disabled = true; b.textContent = 'Mengirim…';
    try { const berkas = await ambilIsian(); const { data, error } = await sb.auth.signUp({ email: `${hp}@${K.domainAkun}`, password: $('sandi').value });
      if (error) throw new Error(/already/i.test(error.message) ? 'Nomor ini sudah terdaftar. Silakan masuk.' : /password/i.test(error.message) ? 'Kata sandi terlalu lemah.' : 'Belum bisa mendaftar. Coba lagi sebentar.');
      if (!data.session) throw new Error('Nomor ini sudah terdaftar, atau konfirmasi email di Supabase belum dimatikan.');
      await rpc('daftar', kirim); let gagal = ''; try { await unggah(berkas, true); } catch (x) { gagal = x.message; } await mulai(); if (gagal) kabar(gagal + ' Kirim ulang di halaman ini.');
    } catch (x) { kabar(x.message); b.disabled = false; b.textContent = 'Daftar'; } };
}
// akun sudah ada tetapi data dirinya belum tersimpan (misalnya internet putus saat mendaftar)
function layarLengkapi() {
  layar = 'lengkapi';
  isi.innerHTML = `<h1>Lengkapi data Anda</h1><form id="fl"><label>Daftar sebagai<select id="peran"><option value="penumpang">Penumpang</option><option value="pengemudi">Pengemudi</option></select></label>
    <label>Nama lengkap<input id="nama" minlength="2" maxlength="60" required></label><label>Nomor plat motor (khusus pengemudi)<input id="plat" maxlength="15"></label><button class="go">Simpan</button></form>`;
  $('fl').onsubmit = e => { e.preventDefault(); const a = { p_nama: $('nama').value, p_peran: $('peran').value, p_plat: $('plat').value }; jalankan(() => rpc('daftar', a)); };
}
function layarTunggu(p) {
  if (layar === 'tunggu' + p.status) return; layar = 'tunggu' + p.status; isi.className = '';
  isi.innerHTML = p.status === 'menunggu'
    ? `<h1>Terima kasih, ${esc(p.nama)}</h1><p>Pendaftaran Anda sedang diperiksa pengelola Umma. Anda mungkin dihubungi lewat WhatsApp di nomor ${esc(p.hp)}.</p><p>Halaman ini terbuka sendiri setelah akun disetujui.</p><div id="kurang"></div>`
    : `<h1>Akun tidak aktif</h1><p>Akun ini ${p.status === 'ditolak' ? 'tidak disetujui' : 'diblokir'}. Hubungi pengelola Umma kalau ini keliru.</p>`;
  if (p.status === 'menunggu') berkasKurang(p);
}
// formulir untuk berkas yang belum terkirim
async function berkasKurang(p) {
  let ada, beres; try { ({ ada, beres } = await rpc('berkas_saya')); } catch { return; } const e = $('kurang'); if (!e) return; if (beres) { e.innerHTML = ''; return; }
  const wajib = p.peran === 'pengemudi', kurang = (wajib ? ['foto', 'ktp', 'stnk'] : ['foto']).filter(j => !ada.includes(j)); if (!kurang.length || (p.peran === 'pengemudi' && p.status === 'aktif' && D.aktif)) { e.innerHTML = ''; return; }
  e.innerHTML = `<div class="job on"><h2 style="margin:0">${wajib ? 'Berkas belum lengkap' : 'Tambah foto profil'}</h2>${wajib ? '<p>Pengemudi wajib mengirim foto wajah, KTP, dan STNK. KTP dan STNK hanya dilihat pengelola.</p>' : ''}<form id="fb">${kurang.map(j => isianBerkas(j, wajib)).join('')}<button class="go">Kirim</button></form></div>`;
  $('fb').onsubmit = async v => { v.preventDefault(); const b = $('fb').querySelector('.go'); b.disabled = true; b.textContent = 'Mengirim…'; try { await unggah(await ambilIsian(), p.status === 'menunggu'); kabar('Terkirim. Terima kasih.'); } catch (x) { kabar(x.message); } berkasKurang(p); };
}

/* ---------- penumpang ---------- */
const semuaTempat = () => [...(D?.tempat || []).map(t => ({ ...t, k: 'Tempat Umma' })), ...(G?.S || [])];
const ongkos = m => D.setelan.dasar + Math.ceil(Math.max(0, m - D.setelan.dasar_meter) / 500) * D.setelan.tambah;
const jauh = () => pins[0] && pins[1] && Math.hypot(pins[0].x - pins[1].x, pins[0].y - pins[1].y) >= 60;
function layarPesan() {
  layar = 'pesan'; isi.className = '';
  isi.innerHTML = `${petaHtml('pmap', '38vh', 'Peta Banda Aceh, ketuk untuk memilih tempat', 'penuh')}<div id="tutup" class="job on" hidden><strong>Umma sedang tutup</strong></div><form id="fp">
    <div class="pick" data-k="A"><input id="from" role="combobox" aria-expanded="false" aria-label="Jemput di" placeholder="Jemput di mana?" autocomplete="off"><div class="sug" id="sfrom" hidden></div></div>
    <button type="button" class="alt" id="disini">Jemput di lokasi saya sekarang</button>
    <div class="pick b" data-k="B"><input id="to" role="combobox" aria-expanded="false" aria-label="Tujuan" placeholder="Mau ke mana?" autocomplete="off"><div class="sug" id="sto" hidden></div></div>
    <label>Patokan jemput<input id="note" maxlength="120" placeholder="Misalnya: depan kantin"></label>
    <div class="fare"><span>Ongkos<br><span class="mute" id="km">Bayar tunai</span></span><b class="rp" id="fare">–</b></div>
    <p class="mute" id="err" role="status"></p><button class="go" id="kirim">Pesan ojek</button></form><div id="poin"></div><div id="riwayat"></div><div id="fotosaya"></div>
    <p class="mute" style="margin-top:32px"><button class="alt" id="hapusakun">Hapus akun saya</button></p>`;
  if (D.setelan.poin_aktif) rpc('poin_saya').then(n => { if ($('poin')) $('poin').innerHTML = `<div class="fare" style="margin-top:20px"><span>Poin Anda<br><span class="mute">1 poin tiap kelipatan ${rp(D.setelan.poin_tiap)} dari ongkos</span></span><b class="rp">${n}</b></div>`; }).catch(() => { });
  fotoSaya();
  pm = mk($('pmap'), (x, y) => { document.activeElement?.blur?.(); pin(fld, { n: label(x, y), x: Math.round(x), y: Math.round(y) }); });
  ['from', 'to'].forEach(pasangCari);
  $('disini').onclick = () => { if (!navigator.geolocation) return kabar('HP ini tidak mendukung lokasi.'); $('disini').disabled = true;
    navigator.geolocation.getCurrentPosition(l => { $('disini') && ($('disini').disabled = false); const p = keXY(l.coords.latitude, l.coords.longitude); if (!diWilayah(p)) return kabar('Lokasi Anda di luar wilayah Umma.'); if (l.coords.accuracy > 150) kabar('Lokasi kurang tepat. Periksa titiknya di peta.'); if (layar === 'pesan') pin(0, { n: label(p.x, p.y), ...p }); },
      () => { $('disini') && ($('disini').disabled = false); kabar('Lokasi tidak terbaca. Izinkan akses lokasi, atau ketuk di peta.'); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }); };
  $('fp').onsubmit = e => { e.preventDefault(); if (!harga() || !G) return; const [a, b] = pins, m = path(a, b).m, note = $('note').value;
    pasangPush(true); $('kirim').disabled = true; jalankan(() => rpc('pesan', { p_a: a.n.slice(0, 120), p_ax: a.x, p_ay: a.y, p_b: b.n.slice(0, 120), p_bx: b.x, p_by: b.y, p_patokan: note, p_meter: m })).then(ok => { if (ok) pins = [null, null]; else if ($('kirim')) $('kirim').disabled = false; }); };
  $('hapusakun').onclick = async () => { if (await tanya('Hapus akun Anda? Foto Anda dihapus. Demi keamanan, nama, nomor, dan riwayat perjalanan tetap disimpan pengelola paling lama 2 tahun.') && await (async () => { let b = null; try { b = (await rpc('berkas_saya')).id; } catch { } await lepasPush(); const ok = await jalankan(() => rpc('hapus_akun')); if (ok && b) await sb.storage.from('berkas').remove(['foto', 'ktp', 'stnk'].map(j => `${b}/${j}.jpg`)); return ok; })()) { await sb.auth.signOut({ scope: 'local' }); layarMasuk(); } };
  ['from', 'to'].forEach((id, i) => $(id).value = pins[i]?.n || ''); fld = pins[0] ? 1 : 0; harga(); lihat(true);
}
function pin(i, p) { pins[i] = p; $(['from', 'to'][i]).value = p ? p.n : ''; fld = i === 0 && !pins[1] ? 1 : i; harga(); lihat(true); }
function harga() {
  ['from', 'to'].forEach((id, i) => $(id).parentNode.classList.toggle('on', i === fld)); const ok = jauh() && G, m = ok ? path(...pins).m : 0;
  $('fare').textContent = ok ? rp(ongkos(m)) : '–'; $('km').textContent = ok ? kmt(m) + ', bayar tunai' : 'Bayar tunai';
  $('err').textContent = !pins[0] ? 'Cari tempat jemput, atau ketuk di peta.' : !pins[1] ? 'Cari tujuan, atau ketuk di peta.' : ok ? '' : 'Jemput dan tujuan terlalu dekat.'; return ok;
}
function lihat(pas) { if (!G || !pm) return; const [a, b] = pins, L = jauh() ? path(a, b).L : null; pm.rs = L ? [{ L }] : []; pm.ps = AB(a, b); if (pas) { if (L) pm.fit(L); else if (a || b) { const p = a || b; pm.v = { x: p.x, y: p.y, k: Math.max(pm.v.k, .13) }; } } pm.draw(); }
function pasangCari(id, i) {
  const e = $(id), el = $('s' + id), tutup = () => { el.hidden = true; e.setAttribute('aria-expanded', false); }; let L = [];
  const cari = () => { const q = e.value.trim().toLowerCase().split(/\s+/).filter(Boolean), semua = semuaTempat();
    L = q.length ? semua.map(p => { const n = p.n.toLowerCase(), k = w => n.includes(w) || (w === 'usk' && /unsyiah|syiah kuala/.test(n)) || (w === 'jl' && n.includes('jalan')) || (w === 'masjid' && n.includes('mesjid')); return [q.every(k) ? (p.k === 'Tempat Umma' ? -5 : 0) + (n.startsWith(q[0]) ? 0 : 1) + (p.k === 'Jalan' ? 2 : 0) + n.length / 200 : 99, p]; }).filter(x => x[0] < 99).sort((a, b) => a[0] - b[0]).slice(0, 8).map(x => x[1])
      : [...semua.filter(p => p.k === 'Tempat Umma'), ...['Universitas Syiah Kuala', 'UIN Ar-Raniry', 'Masjid Raya Baiturrahman'].map(n => semua.find(p => p.n === n)).filter(Boolean)].slice(0, 12);
    el.hidden = false; e.setAttribute('aria-expanded', true); el.innerHTML = L.map((p, j) => `<button type="button" data-j="${j}">${esc(p.n)}<br><span class="mute">${esc(p.k)}</span></button>`).join('') || '<p class="mute" style="padding:12px">Tidak ketemu. Ketuk tempatnya langsung di peta.</p>'; };
  const pilih = p => { pin(i, { n: p.n, x: p.x, y: p.y }); tutup(); e.blur(); };
  e.onfocus = () => { fld = i; harga(); e.select(); cari(); }; e.oninput = () => { pins[i] = null; harga(); lihat(); cari(); }; e.onblur = () => setTimeout(() => { if (!el.contains(document.activeElement)) tutup(); }, 150);
  e.onkeydown = k => { if (k.key === 'Escape') tutup(); if (k.key === 'Enter') { k.preventDefault(); if (L[0] && !el.hidden) pilih(L[0]); } if (k.key === 'ArrowDown') { k.preventDefault(); el.querySelector('button')?.focus(); } };
  el.onmousedown = k => k.preventDefault(); el.onclick = k => { const t = k.target.closest('button'); if (t) pilih(L[+t.dataset.j]); };
  el.onkeydown = k => { const d = k.key === 'ArrowDown' ? 'nextElementSibling' : k.key === 'ArrowUp' ? 'previousElementSibling' : 0; if (d) { k.preventDefault(); (document.activeElement[d] || e).focus(); } };
}
const petaRute = (o, id) => { const c = document.querySelector(`#${id} canvas`); if (!c || !G) return; const m = mk($(id)), a = { x: o.ax, y: o.ay }, b = { x: o.bx, y: o.by_ }, L = path(a, b).L; m.rs = [{ L }]; m.ps = AB(a, b); m.fit(L); };
function layarJalan(o) {
  const cap = 'jalan' + o.id + o.status + !!o.bantuan + !!o.ditangani + !!G; if (layar === cap) return; layar = cap; isi.className = ''; baruSaja = o.id;
  const n = ['menunggu', 'dijemput', 'diantar'].indexOf(o.status), d = esc(o.nama);
  isi.innerHTML = `${petaHtml('rmap', '32vh', 'Rute perjalanan', 'penuh')}<h1>${n === 0 ? 'Mencari pengemudi' : n === 1 ? d + ' menuju ke Anda' : 'Diantar oleh ' + d}</h1>
    ${n ? `<div class="job on"><div class="row" style="flex-wrap:nowrap;justify-content:flex-start">${muka(o.nama, 'besar').replace('<span', '<span data-pasangan')}<strong>${d}</strong></div><div class="row"><span>Plat motor</span><b class="rp">${esc(o.plat)}</b></div><p class="mute">Cocokkan plat motornya sebelum naik.</p><a class="alt" style="background:#fff" href="${wa(o.hp)}" target="_blank" rel="noopener">WhatsApp ${d}</a></div>` : '<p>Pesanan Anda sudah terlihat oleh semua pengemudi yang siap.</p>'}
    <div class="job">${rute(o)}<div class="row"><span class="mute">Bayar tunai</span><b class="rp">${rp(o.ongkos)}</b></div></div>
    <ul class="steps">${['Pesanan terkirim', 'Pengemudi mengambil', 'Sudah dijemput', 'Sampai tujuan'].map((s, i) => `<li class="${i <= n ? 'ok' : i === n + 1 ? 'now' : ''}">${s}</li>`).join('')}</ul>
    <p>${n ? (o.bantuan && !o.ditangani ? '<strong class="late">Pengelola sudah diberi tahu.</strong>' : tbl('bantuan', o.id, 'Minta bantuan pengelola', 'sos')) : ''}</p>${n < 2 ? tbl('batalkan', o.id, 'Batalkan pesanan', 'alt') : ''}
    <p class="mute">Dalam bahaya? Telepon polisi di <a href="tel:110">110</a>.</p>`;
  petaRute(o, 'rmap'); if (n) mukaPasangan(o);
}
async function fotoSaya() {
  let b; try { b = await rpc('berkas_saya'); } catch { return; } const e = $('fotosaya'); if (!e) return; const ada = b.ada.includes('foto');
  e.innerHTML = `<h2>Foto profil</h2><div class="row" style="justify-content:flex-start">${muka(D.profil.nama, 'besar')}<label class="alt pilih">${ada ? 'Ganti foto' : 'Tambah foto'}<input type="file" accept="image/*" id="gfoto"></label></div><p class="mute">Hanya dilihat pengelola dan pengemudi yang sedang menjemput Anda.</p>`;
  if (ada) pasangMuka(e.querySelector('.muka'), b.id);
  $('gfoto').onchange = async v => { const f = v.target.files[0]; if (!f) return; kabar('Mengirim foto…'); try { await unggah({ foto: await kecilkan(f, 640) }, true); kabar('Foto tersimpan.'); } catch (x) { kabar(x.message); } fotoSaya(); };
}
function riwayat() { const e = $('riwayat'); if (e) e.innerHTML = D.riwayat.length ? '<h2>Perjalanan terakhir</h2>' + D.riwayat.map(o => `<div class="job"><div class="row"><span>${new Date(o.dibuat).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' })}, ${jam(o.dibuat)}</span><span class="tag">${NAMA[o.status]}</span></div><div>${esc(o.a_nama)}<br>ke ${esc(o.b_nama)}</div><div class="row"><span class="mute">${esc(o.nama || '')}</span><strong>${rp(o.ongkos)}</strong></div></div>`).join('') : ''; }

/* ---------- pengemudi ---------- */
// Suara baru boleh menyala setelah layar disentuh sekali, jadi sentuhan pertama dipakai untuk menyalakannya.
function nyalakanSuara() { try { audio ??= new AudioContext(); if (audio.state !== 'running') audio.resume(); } catch { } }
for (const k of ['pointerdown', 'keydown']) addEventListener(k, nyalakanSuara, { passive: true });
function bunyi() {
  try { navigator.vibrate?.([600, 150, 600, 150, 600]); } catch { }
  try { if (audio?.state !== 'running') return; const k = audio.createDynamicsCompressor(); k.connect(audio.destination);
    [988, 1319, 988, 1319, 988, 1319].forEach((f, i) => { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * .22; o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(.9, t); g.gain.setValueAtTime(.9, t + .16); g.gain.linearRampToValueAtTime(0, t + .19); o.connect(g).connect(k); o.start(t); o.stop(t + .2); }); } catch { }
}
// Panggilan satu layar penuh. Berbunyi berulang sampai ditutup, paling lama `detik`.
let tBunyi, panggilan = null;
function tutupPanggilan() { clearInterval(tBunyi); try { navigator.vibrate?.(0); } catch { } panggilan = null; $('panggil').hidden = true; navigator.serviceWorker?.getRegistration().then(g => g?.getNotifications({ tag: 'umma' })).then(l => l?.forEach(n => n.close())).catch(() => { }); }
async function panggil({ judul, html, teks, tombol = '', tutup = 'Baik', detik = 20, id = null, merah = false }) {
  clearInterval(tBunyi); panggilan = { id }; const e = $('panggil'), akhir = Date.now() + detik * 1000; e.className = merah ? 'merah' : '';
  e.innerHTML = `<div><h1 id="pjudul">${judul}</h1>${html}<div class="ptombol">${tombol}<button type="button" class="ptutup">${tutup}</button></div></div>`; e.hidden = false; e.querySelector('button').focus();
  bunyi(); tBunyi = setInterval(() => Date.now() < akhir ? bunyi() : clearInterval(tBunyi), 2200);
  if (push !== 'aktif' && document.hidden && window.Notification?.permission === 'granted') try { const g = await navigator.serviceWorker?.getRegistration(); await g?.showNotification(e.querySelector('h1').textContent, { body: teks, icon: 'aset/ikon-192.png', tag: 'umma', renotify: true, requireInteraction: true, vibrate: [600, 150, 600, 150, 600] }); } catch { }
}
$('panggil').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; tutupPanggilan(); if (b.dataset.keakun) tab = 'akun'; if (b.dataset.aksi) AKSI[b.dataset.aksi](b.dataset.id); else if (D) gambar(); });
// Notifikasi yang tetap masuk saat Umma ditutup. Harus dimulai dari sentuhan tombol karena HP meminta izin.
let push = '';
const iPhone = /iPhone|iPad/.test(navigator.userAgent), dariIkon = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
async function pasangPush(minta) {
  if (!('serviceWorker' in navigator) || !window.PushManager || !window.Notification) { push = iPhone && !dariIkon ? 'ikon' : 'tidak'; return; }
  try {
    if (minta && Notification.permission === 'default') await Notification.requestPermission();
    if (Notification.permission !== 'granted') { push = Notification.permission === 'denied' ? 'ditolak' : 'belum'; return; }
    const kunci = await rpc('push_kunci_publik'); if (!kunci) { push = 'gagal'; return; }
    const g = await navigator.serviceWorker.ready, k = Uint8Array.from(atob(kunci.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)); let l = await g.pushManager.getSubscription();
    if (l && b64u(l.options?.applicationServerKey) !== kunci) { await l.unsubscribe(); l = null; }
    l ??= await g.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k });
    await rpc('push_daftar', { p_endpoint: l.endpoint, p_p256dh: b64u(l.getKey('p256dh')), p_auth: b64u(l.getKey('auth')) }); push = 'aktif';
  } catch { push = 'gagal'; } finally { if (D) gambar(); }
}
const b64u = b => b ? btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : '';
async function lepasPush() { try { const l = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription(); if (l) { await rpc('push_lepas', { p_endpoint: l.endpoint }); await l.unsubscribe(); } } catch { } push = ''; }
const ketPush = kalau => ({ aktif: `<p>${kalau}</p>`, belum: `<p class="late">Notifikasi belum menyala.</p>${tbl('push', 0, 'Nyalakan notifikasi', 'go')}`, gagal: `<p class="late">Notifikasi gagal dinyalakan.</p>${tbl('push', 0, 'Coba lagi', 'go')}`,
  ditolak: '<p class="late">Notifikasi diblokir di HP ini. Buka setelan Chrome, pilih Setelan situs, Notifikasi, lalu izinkan app.ummamuda.my.id.</p>', ikon: '<p class="late">Di iPhone, tekan tombol Bagikan, pilih Tambahkan ke Layar Utama, lalu buka Umma dari ikon itu.</p>', tidak: '<p class="late">Peramban ini tidak mendukung notifikasi. Buka Umma lewat Chrome dan biarkan tetap terbuka.</p>' }[push] || '');
navigator.serviceWorker?.addEventListener('message', e => { if (e.data === 'segarkan' && D) segarkan(); });
// layar HP dijaga tetap menyala selama siap menerima pesanan atau sedang dalam perjalanan
let kunciLayar = null;
async function jagaLayar() { const perlu = !!D && D.profil?.status === 'aktif' && (D.profil.siap || !!D.aktif) && !document.hidden; try { if (perlu && !kunciLayar) { kunciLayar = 'minta'; kunciLayar = await navigator.wakeLock?.request('screen') ?? null; kunciLayar?.addEventListener('release', () => { kunciLayar = null; }); } else if (!perlu && kunciLayar?.release) { await kunciLayar.release(); kunciLayar = null; } } catch { kunciLayar = null; } }
// membandingkan keadaan lama dan baru, lalu memanggil pemilik HP kalau perubahannya bukan karena tombolnya sendiri
let dulu;
function pantau() {
  const p = D.profil, o = D.aktif || null, l = dulu, sendiri = sibuk || ulahSendiri; dulu = { o }; if (l === undefined || p.peran === 'pengelola') return;
  const a = l.o, ruteTeks = x => `${x.a_nama} ke ${x.b_nama}, ${rp(x.ongkos)}`;
  if (p.peran === 'pengemudi') {
    if (sendiri) return;
    if (o && a?.id !== o.id) panggil({ judul: 'Anda ditunjuk pengelola', html: `<p class="pbesar">Jemput ${esc(o.nama)}</p>${rute(o)}<p class="pbesar">${rp(o.ongkos)}</p>`, teks: ruteTeks(o), tutup: 'Lihat pesanan', detik: 60 });
    else if (a && !o) panggil({ judul: 'Pesanan dibatalkan', html: `<p>Pesanan ${esc(a.nama)} sudah dibatalkan. Tidak perlu dijemput.</p>`, teks: ruteTeks(a), merah: true });
    return;
  }
  if (!a || sendiri) return;
  if (o?.id === a.id) {
    if (a.status === 'menunggu' && o.status !== 'menunggu') panggil({ judul: 'Pengemudi ditemukan', html: `${muka(o.nama, 'raksasa').replace('<span', '<span data-pasangan')}<p class="pbesar">${esc(o.nama)} menuju ke Anda</p><p>Plat motor</p><p class="pplat">${esc(o.plat)}</p><p>Cocokkan plat motornya sebelum naik.</p>`, teks: `${o.nama} menuju ke Anda. Plat ${o.plat}.`, detik: 30 }), mukaPasangan(o);
    else if (a.status !== 'menunggu' && o.status === 'menunggu') panggil({ judul: 'Mencari pengemudi lain', html: '<p>Pengemudi tadi tidak jadi menjemput. Pesanan Anda masih berjalan.</p>', teks: 'Pengemudi tadi tidak jadi menjemput. Pesanan Anda masih berjalan.' });
    else if (a.status === 'dijemput' && o.status === 'diantar') { bunyi(); kabar('Perjalanan dimulai. Selamat jalan.'); }
  } else if (!o) {
    const r = D.riwayat.find(x => x.id === a.id); if (!r) return; baruSaja = null;
    if (r.status === 'selesai') panggil({ judul: 'Sudah sampai', html: `<p>Terima kasih sudah memakai Umma.</p><p>Bayar tunai</p><p class="pplat">${rp(r.ongkos)}</p>`, teks: `Bayar tunai ${rp(r.ongkos)}.`, detik: 5 });
    else panggil({ judul: 'Pesanan dibatalkan', html: `<p>${r.batal_oleh === 'pengelola' ? 'Pengelola Umma membatalkan pesanan ini.' : 'Pesanan ini sudah dibatalkan.'}</p>`, teks: 'Buka Umma untuk memesan lagi.', merah: true });
  }
}
function layarPengemudi() {
  const p = D.profil, o = D.aktif, ada = new Set(D.tunggu.map(x => x.id));
  const baru = p.siap && !o ? D.tunggu.find(x => !kenal?.has(x.id)) : null;
  if (panggilan?.id && (o || !p.siap || !ada.has(panggilan.id))) { const hilang = !o && p.siap; tutupPanggilan(); if (hilang) kabar('Pesanan tadi sudah tidak tersedia.'); }
  if (baru && !panggilan) panggil({ id: baru.id, judul: 'Pesanan baru', html: `<p class="pplat">${rp(baru.ongkos)}</p><p>Jemput</p><p class="pbesar">${esc(baru.a_nama)}</p><p>Antar ke</p><p class="pbesar">${esc(baru.b_nama)}</p><p>${esc(baru.nama)}, ${kmt(baru.meter)}</p>`, teks: `${baru.a_nama} ke ${baru.b_nama}, ${rp(baru.ongkos)}`, tombol: tbl('ambil', baru.id, 'Ambil', 'pambil'), tutup: 'Lewati', detik: 60 });
  kenal = p.siap ? new Set([...[...(kenal || [])].filter(x => ada.has(x)), ...(panggilan?.id ? [panggilan.id] : []), ...(o ? [o.id] : [])]) : null; isi.className = '';
  const cap = 'kemudi' + JSON.stringify([o, D.tunggu.map(x => [x.id, menit(x.dibuat)]), p.siap, D.hari, !!G, audio?.state, push]); if (layar === cap) return; layar = cap;
  if (o) {
    const naik = o.status === 'dijemput', t = naik ? [o.ax, o.ay] : [o.bx, o.by_];
    isi.innerHTML = `${petaHtml('rmap', '32vh', 'Rute pesanan', 'penuh')}<div class="row" style="flex-wrap:nowrap;justify-content:flex-start;margin-top:16px">${muka(o.nama, 'besar').replace('<span', '<span data-pasangan')}<h1 style="margin:0">${naik ? 'Jemput ' : 'Antar '}${esc(o.nama)}</h1></div><div class="job on">${rute(o)}${o.patokan ? `<p>Patokan: <strong>${esc(o.patokan)}</strong></p>` : ''}<div class="row"><span>Tunai</span><b class="rp">${rp(o.ongkos)}</b></div></div>
      <div class="dua"><a class="alt" href="https://www.google.com/maps/dir/?api=1&destination=${keLatLon(...t)}&travelmode=two-wheeler" target="_blank" rel="noopener">Buka Google Maps</a>${o.hp ? `<a class="alt" href="${wa(o.hp)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div>
      <p>${naik ? tbl('diantar', o.id, 'Sudah dijemput', 'go') : tbl('selesai', o.id, 'Selesai, ongkos diterima', 'go')}</p><div class="dua">${naik ? tbl('lepas', o.id, 'Lepas pesanan', 'alt') : ''}${o.bantuan && !o.ditangani ? '<strong class="late">Pengelola sudah diberi tahu.</strong>' : tbl('bantuan', o.id, 'Minta bantuan', 'sos')}</div>`;
    petaRute(o, 'rmap'); mukaPasangan(o); return;
  }
  isi.innerHTML = `<div class="row" style="margin-top:20px"><div><strong>${D.hari.n} perjalanan hari ini</strong><br><span class="mute">Ongkos ${rp(D.hari.rp)}</span></div>${tbl(p.siap ? 'istirahat' : 'siap', 0, p.siap ? 'Istirahat' : 'Saya siap', p.siap ? 'alt' : 'go').replace('class="go"', 'class="go" style="width:auto"')}</div>`
    + (!p.siap ? '<h1>Anda sedang istirahat</h1><p>Tekan <strong>Saya siap</strong> untuk melihat pesanan.</p><div id="kurang"></div>'
      : `<h1>${D.tunggu.length ? D.tunggu.length + ' pesanan menunggu' : 'Belum ada pesanan'}</h1>${ketPush('Notifikasi menyala. Pesanan tetap masuk walau Umma ditutup atau layar HP mati.')}<p>Pastikan volume HP penuh. Bunyi paling keras kalau Umma tetap terbuka.</p>${audio?.state === 'running' ? '' : '<p class="late">Suara belum menyala. Tekan Coba bunyi.</p>'}${tbl('coba', 0, 'Coba bunyi', 'alt')}` + D.tunggu.map(x => `<div class="job"><div class="row"><span>${esc(x.nama)}, ${menit(x.dibuat)} menit lalu</span><b class="rp">${rp(x.ongkos)}</b></div>${rute(x)}${tbl('ambil', x.id, 'Ambil', 'go')}</div>`).join(''));
  if (!p.siap) berkasKurang(p);
}

/* ---------- pengelola ---------- */
let daftarAkun = [];
function layarKelola() {
  if (layar !== 'kelola' + tab) {
    layar = 'kelola' + tab; isi.className = 'lebar';
    isi.innerHTML = `<div class="tabs">${[['pesanan', 'Pesanan'], ['rekap', 'Rekap'], ['akun', 'Akun'], ['atur', 'Tarif dan tempat']].map(([k, n]) => `<button data-tab="${k}" aria-pressed="${k === tab}">${n}<span id="n${k}"></span></button>`).join('')}</div>` + {
      pesanan: `<div id="alarm"></div><div id="ketpush"></div><div class="figs" id="figs"></div>${petaHtml('amap', 'min(400px,50vh)', 'Peta pesanan yang berjalan')}<div class="dua" style="margin-top:14px"><input id="q" type="search" aria-label="Cari pesanan" placeholder="Cari nama atau tempat"><select id="flt" aria-label="Saring status"><option value="">Semua hari ini</option><option value="menunggu">Menunggu</option><option value="jalan">Sedang jalan</option><option value="selesai">Selesai</option><option value="batal">Batal</option></select></div><div id="list"></div>`,
      akun: `<div class="dua"><input id="qa" type="search" aria-label="Cari akun" placeholder="Cari nama, nomor, atau plat"><select id="fa" aria-label="Saring akun"><option value="menunggu">Menunggu persetujuan</option><option value="aktif">Aktif</option><option value="diblokir">Diblokir</option><option value="ditolak">Ditolak</option><option value="">Semua</option></select></div><p class="mute">Hubungi nomornya lewat WhatsApp dan pastikan orangnya sebelum menyetujui.</p><div id="lakun"></div>`,
      rekap: `<label style="max-width:320px">Rentang waktu<select id="rw"><option value="hari">Hari ini</option><option value="minggu">7 hari terakhir</option><option value="bulan">Bulan ini</option><option value="lalu">Bulan lalu</option></select></label><div id="lrekap"></div>`,
      atur: `<div class="dua3"><section><h2>Tarif</h2><form id="ft"><label>Ongkos awal (Rp)<input id="t1" type="number" min="0" step="500" required></label><label>Berlaku sampai jarak (meter)<input id="t2" type="number" min="0" step="100" required></label><label>Tambahan tiap 500 meter (Rp)<input id="t3" type="number" min="0" step="100" required></label><label class="cek"><input id="t4" type="checkbox"><span>Umma buka, penumpang bisa memesan</span></label><p class="mute" id="ct"></p><button class="go">Simpan tarif</button></form>
        <h2>Poin penumpang</h2><form id="fpn"><label class="cek"><input id="p1" type="checkbox"><span>Beri poin untuk setiap perjalanan yang selesai</span></label><label>1 poin tiap kelipatan ongkos (Rp)<input id="p2" type="number" min="1000" step="500" required></label><p class="mute">Perubahan berlaku untuk perjalanan berikutnya. Poin lama tidak berubah.</p><button class="go">Simpan poin</button></form></section>
        <section><h2>Tempat Umma</h2><p class="mute">Ketuk peta, beri nama, lalu simpan. Tempat ini muncul paling atas saat penumpang mencari.</p>${petaHtml('tmap', '300px', 'Ketuk untuk menambah tempat')}<form id="fn" style="margin-top:12px"><label>Nama tempat<input id="nt" minlength="2" maxlength="80" placeholder="Misalnya: Gerbang UBBG" required></label><button class="go">Simpan tempat</button></form><div id="ltempat"></div></section></div>` }[tab];
    if (tab === 'pesanan') { am = mk($('amap')); am.fit([[900, 3700], [7700, 1300]]); $('q').oninput = $('flt').onchange = daftarPesanan; }
    if (tab === 'rekap') $('rw').onchange = muatRekap;
    if (tab === 'akun') { let t; $('qa').oninput = () => { clearTimeout(t); t = setTimeout(muatAkun, 300); }; $('fa').onchange = muatAkun; }
    if (tab === 'atur') {
      const s = D.setelan; $('t1').value = s.dasar; $('t2').value = s.dasar_meter; $('t3').value = s.tambah; $('t4').checked = s.buka;
      const c = () => { const h = m => +$('t1').value + Math.ceil(Math.max(0, m - $('t2').value) / 500) * $('t3').value; $('ct').textContent = `Contoh: 1 km ${rp(h(1000))}, 3 km ${rp(h(3000))}, 8 km ${rp(h(8000))}`; }; c(); $('ft').oninput = c;
      $('ft').onsubmit = e => { e.preventDefault(); const a = { p_dasar: +$('t1').value, p_dasar_meter: +$('t2').value, p_tambah: +$('t3').value, p_buka: $('t4').checked }; jalankan(() => rpc('atur_setelan', a)).then(ok => ok && kabar('Tarif tersimpan.')); };
      $('p1').checked = s.poin_aktif; $('p2').value = s.poin_tiap; $('fpn').onsubmit = e => { e.preventDefault(); const a = { p_aktif: $('p1').checked, p_tiap: +$('p2').value }; jalankan(() => rpc('atur_poin', a)).then(ok => ok && kabar('Pengaturan poin tersimpan.')); };
      tm = mk($('tmap'), (x, y) => { tm.titik = { x: Math.round(x), y: Math.round(y) }; gambarTempat(); $('nt').focus(); });
      $('fn').onsubmit = e => { e.preventDefault(); if (!tm.titik) return kabar('Ketuk dulu letaknya di peta.'); const a = { p_nama: $('nt').value, p_x: tm.titik.x, p_y: tm.titik.y }; jalankan(() => rpc('tambah_tempat', a)).then(ok => { if (ok) { tm.titik = null; $('nt').value = ''; gambarTempat(); kabar('Tempat tersimpan.'); } }); };
    }
  }
  cekDaftarUlang(); $('nakun').textContent = D.baru ? ` (${D.baru})` : '';
  if (tab === 'pesanan') {
    const P = D.pesanan, hitung = (...s) => P.filter(o => s.includes(o.status)).length, minta = P.filter(o => o.bantuan), kunci = new Set(minta.map(o => o.id));
    if (kenal && minta.some(o => !kenal.has(o.id))) { const b = minta.find(o => !kenal.has(o.id)); panggil({ judul: 'Ada yang minta bantuan', html: `<p class="pbesar">${esc(b.nama)}</p>${rute(b)}<p>Pengemudi ${esc(b.pengemudi || '-')}</p>`, teks: 'Buka halaman pengelola sekarang.', tutup: 'Lihat', merah: true, detik: 60 }); } kenal = kunci;
    $('ketpush').innerHTML = push === 'aktif' ? '' : ketPush(''); $('alarm').innerHTML = minta.map(o => `<div class="alarm"><span><strong>Minta bantuan: ${esc(o.nama)}</strong>${o.hp ? `, <a href="${wa(o.hp)}" target="_blank" rel="noopener">${esc(o.hp)}</a>` : ''}<br>Pengemudi ${esc(o.pengemudi || '-')}${o.pengemudi_hp ? `, <a href="${wa(o.pengemudi_hp)}" target="_blank" rel="noopener">${esc(o.pengemudi_hp)}</a>` : ''}</span>${tbl('tangani', o.id, 'Sudah ditangani', '')}</div>`).join('');
    $('figs').innerHTML = [[hitung('menunggu'), 'menunggu'], [hitung('dijemput', 'diantar'), 'sedang jalan'], [hitung('selesai'), 'selesai hari ini'], [hitung('batal'), 'dibatalkan hari ini'], [rp(P.filter(o => o.status === 'selesai').reduce((s, o) => s + o.ongkos, 0)), 'ongkos hari ini']].map(f => `<div><b>${f[0]}</b>${f[1]}</div>`).join('');
    if (G) { const J = P.filter(o => ['menunggu', 'dijemput', 'diantar'].includes(o.status)); am.rs = J.filter(o => o.status !== 'menunggu').map(o => ({ L: path({ x: o.ax, y: o.ay }, { x: o.bx, y: o.by_ }).L })); am.ps = J.map(o => ({ x: o.ax, y: o.ay, t: o.nama[0].toUpperCase(), c: o.status === 'menunggu' ? '#f2b705' : '#a3195b', i: o.status === 'menunggu' ? '#2a0f1d' : '#fff' })); am.draw(); }
    if (!$('list').contains(document.activeElement)) daftarPesanan();
  }
  if (tab === 'akun') muatAkun();
  if (tab === 'rekap') muatRekap();
  if (tab === 'atur') { $('ltempat').innerHTML = D.tempat.map(t => `<div class="row" style="border-bottom:1px solid var(--line);padding:6px 0"><span>${esc(t.n)}</span>${tbl('hapustempat', t.id, 'Hapus', 'alt')}</div>`).join(''); gambarTempat(); }
}
function gambarTempat() { if (!tm) return; tm.ps = [...D.tempat.map(t => ({ x: t.x, y: t.y, t: t.n[0].toUpperCase(), c: '#a3195b' })), ...(tm.titik ? [{ ...tm.titik, t: '+', c: '#1d6b57' }] : [])]; tm.draw(); }
function daftarPesanan() {
  const q = $('q').value.trim().toLowerCase(), f = $('flt').value;
  $('list').innerHTML = D.pesanan.filter(o => (!f || (f === 'jalan' ? ['dijemput', 'diantar'].includes(o.status) : o.status === f)) && (!q || [o.nama, o.a_nama, o.b_nama, o.pengemudi].join(' ').toLowerCase().includes(q))).map(o => {
    const tunggu = o.status === 'menunggu', lama = tunggu && menit(o.dibuat) >= 5, ajak = encodeURIComponent(`Ada penumpang menunggu di Umma: ${o.a_nama} ke ${o.b_nama}, ${rp(o.ongkos)}. Ambil di aplikasi: ${location.origin}${location.pathname}`);
    return `<div class="ord"><span>${jam(o.dibuat)}</span><div><strong>${esc(o.nama)}</strong>, ${rp(o.ongkos)}, ${kmt(o.meter)}<br><span class="mute">${esc(o.a_nama)} ke ${esc(o.b_nama)}</span>${o.hp ? `<br><a href="${wa(o.hp)}" target="_blank" rel="noopener">${esc(o.hp)}</a>` : ''}</div><div><span class="tag ${o.status}">${NAMA[o.status]}</span>${lama ? `<br><span class="late">Sudah ${menit(o.dibuat)} menit</span>` : ''}${o.pengemudi ? `<br>${esc(o.pengemudi)}` : ''}</div><div style="display:grid;gap:6px">${tunggu ? `<select data-tunjuk="${o.id}" aria-label="Tunjuk pengemudi untuk ${esc(o.nama)}"><option value="">${D.pengemudi.length ? 'Tunjuk pengemudi' : 'Tidak ada yang siap'}</option>${D.pengemudi.map(d => `<option value="${esc(d.id)}">${esc(d.nama)}</option>`).join('')}</select>${lama ? `<a class="alt" href="https://wa.me/?text=${ajak}" target="_blank" rel="noopener">Kirim ke grup WA</a>` : ''}` : ''}${['menunggu', 'dijemput', 'diantar'].includes(o.status) ? tbl('batalkelola', o.id, 'Batalkan', 'alt') : ''}</div></div>`; }).join('') || '<p class="tengah">Tidak ada pesanan.</p>';
}
const tglWIB = (g = 0) => new Date(Date.now() + selisih + 7 * 3600e3 + g * 864e5).toISOString().slice(0, 10);
async function muatRekap() {
  const k = $('rw').value, h = tglWIB(), [t, b] = h.split('-').map(Number), iso = (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
  const [dari, sampai] = k === 'hari' ? [h, h] : k === 'minggu' ? [tglWIB(-6), h] : k === 'bulan' ? [iso(t, b - 1, 1), h] : [iso(t, b - 2, 1), iso(t, b - 1, 0)];
  try { const r = await rpc('rekap', { p_dari: dari, p_sampai: sampai }), e = $('lrekap'); if (!e || $('rw').value !== k) return; const j = r.jumlah;
    const tabel = (kepala, baris, kosong) => baris.length ? `<div class="gulung"><table><thead><tr>${kepala.map((x, i) => `<th${i ? ' class="n"' : ''}>${x}</th>`).join('')}</tr></thead><tbody>${baris.map(x => `<tr>${x.map((y, i) => `<td${i ? ' class="n"' : ''}>${y}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<p class="mute">${kosong}</p>`;
    e.innerHTML = `<div class="figs tiga">${[[j.selesai, 'selesai'], [j.batal, 'dibatalkan'], [rp(j.ongkos), 'total ongkos']].map(f => `<div><b>${f[0]}</b>${f[1]}</div>`).join('')}</div>${j.batal ? `<p class="mute">Dibatalkan penumpang ${j.batal_penumpang}, dibatalkan pengelola ${j.batal_pengelola}.</p>` : ''}
      <h2>Pendapatan pengemudi</h2>${tabel(['Pengemudi', 'Selesai', 'Batal', 'Pendapatan'], r.pengemudi.map(d => [`<strong>${esc(d.nama)}</strong><br><span class="mute">${esc(d.plat)}</span>`, d.n, d.batal, `<strong>${rp(d.rp)}</strong>`]), 'Belum ada pengemudi aktif.')}<p class="mute">Pendapatan adalah ongkos tunai yang diterima pengemudi, belum dipotong apa pun.</p>
      <h2>Poin penumpang</h2>${D.setelan.poin_aktif ? '' : '<p class="late">Poin sedang dimatikan.</p>'}<p class="mute">Semua poin sejak awal, tidak mengikuti rentang waktu. 1 poin tiap kelipatan ${rp(D.setelan.poin_tiap)}. Atur di Tarif dan tempat.</p>${tabel(['Penumpang', 'Perjalanan', 'Poin'], r.poin.map(c => [`<strong>${esc(c.nama)}</strong><br><span class="mute">${esc(c.hp)}</span>`, c.n, `<strong>${c.poin}</strong>`]), 'Belum ada penumpang aktif.')}`;
  } catch (e) { kabar(e.message); }
}
const PERAN = { penumpang: 'penumpang', pengemudi: 'pengemudi' }, tgl = t => new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' });
const dataLama = l => !l ? '' : `<div class="lama ${l.status === 'diblokir' ? 'bahaya' : ''}"><strong>${l.status === 'diblokir' ? 'Pernah diblokir, lalu menghapus akun' : 'Nomor ini pernah menghapus akun'}</strong> (${l.kali} kali, terakhir ${tgl(l.dihapus)})<br>Data lama: ${esc(l.nama)}, ${PERAN[l.peran] || ''}${l.plat ? ', ' + esc(l.plat) : ''}. Terdaftar ${tgl(l.terdaftar)}, status terakhir ${(NAMA[l.status] || l.status).toLowerCase()}.<br>${l.selesai} perjalanan selesai, ${l.batal} batal, ${l.poin} poin.${l.dipulihkan ? ' Riwayatnya sudah dikembalikan.' : ' Riwayat dan poinnya kembali kalau akun ini disetujui.'}</div>`;
// memanggil pengelola kalau ada nomor lama yang mendaftar lagi
const sudahKabar = new Set(); let baruTerakhir = -1;
async function cekDaftarUlang() { if (D.baru === baruTerakhir) return; baruTerakhir = D.baru; if (!D.baru) return; try { const a = (await rpc('daftar_ulang')).filter(x => !sudahKabar.has(x.id)); if (!a.length || panggilan) { if (a.length) baruTerakhir = -1; return; } a.forEach(x => sudahKabar.add(x.id)); const x = a[0];
  panggil({ judul: 'Nomor lama mendaftar lagi', html: `<p class="pbesar">${esc(x.nama)}</p><p>${esc(x.hp)}</p>${dataLama(x.lama)}${a.length > 1 ? `<p>Dan ${a.length - 1} nomor lain.</p>` : ''}`, teks: `${x.lama.nama} pernah terdaftar dan mendaftar lagi sebagai ${x.nama}.`, tombol: '<button type="button" data-keakun="1">Periksa di menu Akun</button>', tutup: 'Nanti', merah: x.lama.status === 'diblokir', detik: 10 }); } catch { baruTerakhir = -1; } }
async function muatAkun() {
  try { const a = await rpc('akun', { p_status: $('fa').value, p_cari: $('qa').value.trim() }); if (!$('lakun')) return; daftarAkun = a;
    $('lakun').innerHTML = a.map(p => `<div class="ord akun"><div>${muka(p.nama, 'besar').replace('<span', `<span data-muka="${esc(p.berkas.includes('foto') ? p.id : '')}"`)}</div><div style="grid-column:auto"><strong>${esc(p.nama)}</strong><br><a href="${wa(p.hp)}" target="_blank" rel="noopener">${esc(p.hp)}</a></div><div style="grid-column:auto">${p.peran === 'pengemudi' ? 'Pengemudi, ' + esc(p.plat) : p.peran === 'pengelola' ? 'Pengelola' : 'Penumpang'}<br><span class="tag ${p.status === 'aktif' ? 'aktif' : ''}">${NAMA[p.status]}</span>${p.peran === 'pengemudi' && !p.diperiksa && ['foto', 'ktp', 'stnk'].some(j => !p.berkas.includes(j)) ? `<br><span class="late">Belum ada ${['foto', 'ktp', 'stnk'].filter(j => !p.berkas.includes(j)).map(j => j === 'foto' ? 'foto' : j.toUpperCase()).join(', ')}</span>` : ''}</div><div style="grid-column:auto;display:flex;flex-wrap:wrap;gap:6px">${['ktp', 'stnk'].filter(j => p.berkas.includes(j)).map(j => tbl('lihat' + j, p.id, 'Lihat ' + j.toUpperCase(), 'alt')).join('')}${p.peran === 'pengemudi' && p.status === 'aktif' && !p.diperiksa && ['foto', 'ktp', 'stnk'].every(j => p.berkas.includes(j)) ? tbl('periksa', p.id, 'Berkas sudah saya periksa', 'go') : ''}${p.status !== 'menunggu' && p.diperiksa && (p.berkas.includes('ktp') || p.berkas.includes('stnk')) ? tbl('hapusberkas', p.id, 'Hapus KTP dan STNK', 'alt') : ''}${p.peran === 'pengelola' ? '' : (p.status !== 'aktif' ? tbl('setujui', p.id, 'Setujui', 'go') : tbl('blokir', p.id, 'Blokir', 'alt') + tbl('sandi', p.id, 'Ganti sandi', 'alt')) + (p.status === 'menunggu' ? tbl('tolak', p.id, 'Tolak', 'alt') : '')}</div>${dataLama(p.lama)}</div>`).join('') || '<p class="tengah">Tidak ada akun di sini.</p>'; $('lakun').querySelectorAll('[data-muka]').forEach(e => pasangMuka(e, e.dataset.muka));
  } catch (e) { kabar(e.message); }
}

/* ---------- tombol ---------- */
const acak = () => { const h = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint32Array(10)); return [...r].map(n => h[n % h.length]).join(''); };
async function bukaBerkas(id, j) { const u = await ambilGambar(`${id}/${j}.jpg`); if (u) lihatGambar(u, `${j.toUpperCase()} ${daftarAkun.find(x => x.id === id)?.nama || ''}`); else kabar('Gambar belum bisa dibuka. Coba lagi.'); }
async function buangBerkas(id) { const n = ['ktp', 'stnk'].map(j => `${id}/${j}.jpg`), { error } = await sb.storage.from('berkas').remove(n); if (error) throw new Error('Gambar belum terhapus. Coba lagi.'); n.forEach(x => simpanan.delete(x)); }
const AKSI = {
  batalkan: async id => await tanya('Batalkan pesanan ini?') && jalankan(() => rpc('batalkan', { p_id: +id })),
  bantuan: async id => await tanya('Beri tahu pengelola bahwa Anda butuh bantuan?') && jalankan(() => rpc('minta_bantuan', { p_id: +id })),
  push: () => pasangPush(true),
  coba: async () => { nyalakanSuara(); try { await audio?.resume(); } catch { } bunyi(); if (D) { layar = ''; gambar(); } },
  siap: () => { nyalakanSuara(); pasangPush(true); return jalankan(() => rpc('atur_siap', { p_siap: true })); },
  istirahat: () => jalankan(() => rpc('atur_siap', { p_siap: false })),
  ambil: id => jalankan(() => rpc('ambil', { p_id: +id })),
  lepas: async id => await tanya('Lepas pesanan ini supaya pengemudi lain bisa mengambil?') && jalankan(() => rpc('lepas', { p_id: +id })),
  diantar: id => jalankan(() => rpc('lanjut', { p_id: +id, p_ke: 'diantar' })),
  selesai: id => jalankan(() => rpc('lanjut', { p_id: +id, p_ke: 'selesai' })),
  tangani: id => jalankan(() => rpc('kelola', { p_id: +id, p_aksi: 'tangani', p_pengemudi: null })),
  batalkelola: async id => await tanya('Batalkan pesanan ini?') && jalankan(() => rpc('kelola', { p_id: +id, p_aksi: 'batal', p_pengemudi: null })),
  setujui: id => jalankan(() => rpc('atur_akun', { p_id: id, p_status: 'aktif' })),
  tolak: async id => await tanya('Tolak pendaftaran ini? KTP dan STNK-nya ikut dihapus.') && jalankan(async () => { await rpc('atur_akun', { p_id: id, p_status: 'ditolak' }); await buangBerkas(id); }),
  lihatktp: id => bukaBerkas(id, 'ktp'), lihatstnk: id => bukaBerkas(id, 'stnk'),
  periksa: async id => await tanya('KTP, STNK, dan wajahnya sudah cocok?') && jalankan(() => rpc('atur_akun', { p_id: id, p_status: 'aktif' })),
  hapusberkas: async id => await tanya('Hapus gambar KTP dan STNK ini selamanya? Pengemudinya tetap aktif.') && jalankan(() => buangBerkas(id)),
  blokir: async id => await tanya('Blokir akun ini?') && jalankan(() => rpc('atur_akun', { p_id: id, p_status: 'diblokir' })),
  sandi: async id => { const p = daftarAkun.find(x => x.id === id); if (!await tanya(`Buat kata sandi baru untuk ${p?.nama}?`)) return; const s = acak(); if (await jalankan(() => rpc('sandi_baru', { p_id: id, p_sandi: s }))) { $('tanya').querySelector('p').textContent = `Kata sandi baru ${p?.nama}: ${s}. Catat dan kirim langsung ke orangnya.`; $('tanya').onclose = null; $('tanya').showModal(); } },
  hapustempat: async id => await tanya('Hapus tempat ini?') && jalankan(() => rpc('hapus_tempat', { p_id: +id })),
};
isi.addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; return gambar(); } const b = e.target.closest('[data-aksi]'); if (b) AKSI[b.dataset.aksi](b.dataset.id); });
isi.addEventListener('change', e => { const id = e.target.dataset.tunjuk, v = e.target.value; if (id && v) { e.target.blur(); jalankan(() => rpc('kelola', { p_id: +id, p_aksi: 'tunjuk', p_pengemudi: v })); } });
$('keluar').onclick = async () => { if (!await tanya('Keluar dari Umma?')) return; if (D?.profil?.siap) try { await rpc('atur_siap', { p_siap: false }); } catch { } await lepasPush(); await sb.auth.signOut({ scope: 'local' }); D = null; kenal = null; dulu = undefined; tutupPanggilan(); jagaLayar(); pins = [null, null]; layarMasuk(); };

/* ---------- menggambar dan menyegarkan ---------- */
function gambar() {
  const p = D.profil; $('keluar').hidden = false; $('siapa').textContent = p?.nama || '';
  if (!p) { if (layar !== 'lengkapi') layarLengkapi(); return; }
  if (p.status !== 'aktif') return layarTunggu(p);
  pantau(); jagaLayar();
  if (p.peran === 'pengemudi') return layarPengemudi();
  if (p.peran === 'pengelola') return layarKelola();
  if (D.aktif) return layarJalan(D.aktif);
  if (layar !== 'pesan') { if (baruSaja) { const r = D.riwayat.find(o => o.id === baruSaja); baruSaja = null; if (r) kabar(r.status === 'selesai' ? 'Sudah sampai. Terima kasih sudah memakai Umma.' : r.batal_oleh === 'pengelola' ? 'Pesanan dibatalkan pengelola.' : 'Pesanan dibatalkan.'); } layarPesan(); }
  $('tutup').hidden = D.setelan.buka; $('kirim').disabled = !D.setelan.buka || sibuk; harga(); riwayat();
}
let jalan = null, lagi = false;
async function segarkan() {
  if (jalan) { lagi = true; return jalan; }
  jalan = (async () => { do { lagi = false; try { const d = await rpc('beranda'); const { data } = await sb.auth.getSession(); if (!data.session) return; D = d; if (d.jam) selisih = new Date(d.jam) - Date.now(); $('pita').hidden = true; gambar(); } catch (e) { $('pita').textContent = 'Sambungan terputus. Mencoba lagi…'; $('pita').hidden = false; } } while (lagi); })();
  try { await jalan; } finally { jalan = null; }
}
async function mulai() {
  const { data } = await sb.auth.getSession(); if (!data.session) return location.hash === '#pengelola' ? layarDaftar() : layarMasuk(); layar = '';
  await segarkan(); if (D?.profil?.status === 'aktif') pasangPush(false);
  if (saluran) sb.removeChannel(saluran); let t;
  saluran = sb.channel('denyut').on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'denyut' }, () => { clearTimeout(t); t = setTimeout(() => { if (!document.hidden || D?.profil?.siap || D?.aktif) segarkan(); }, 200 + Math.random() * 600); }).subscribe(s => { tersambung = s === 'SUBSCRIBED'; });
}
let terakhir = 0;
setInterval(async () => { if (!D || layar === 'masuk' || layar === 'daftar' || (document.hidden && !D.profil?.siap && !D.aktif)) return; if (Date.now() - terakhir < (tersambung ? 120000 : 20000)) return; terakhir = Date.now(); segarkan(); }, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && D && layar !== 'masuk') segarkan(); });
addEventListener('online', () => D && segarkan());

(async () => {
  if (!K?.url || !K?.kunci) { isi.innerHTML = '<h1>Belum tersambung</h1><p>Isi alamat dan kunci Supabase di berkas <strong>konfig.js</strong>.</p>'; return; }
  sb = window.supabase.createClient(K.url, K.kunci);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
  fetch('aset/peta.json').then(r => r.json()).then(j => { build(j); if (D) { if (layar === 'pesan') { harga(); lihat(true); } gambar(); } }).catch(() => kabar('Peta gagal dimuat. Muat ulang halaman ini.'));
  await mulai();
})();
}
