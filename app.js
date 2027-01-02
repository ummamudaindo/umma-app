"use strict";
{
// jangan tampil di dalam bingkai situs lain
if (window.top !== window.self) { document.body.textContent = ""; throw new Error("Umma tidak bisa dibuka di dalam situs lain."); }
const $ = i => document.getElementById(i), isi = $('isi');
// ikon layar depan: penumpang ungu dengan U putih, pengemudi putih dengan U ungu. Ikut manifest yang aktif saat halaman dibuka.
let peranIkon = ''; try { peranIkon = localStorage.getItem('peran') || ''; } catch { } if (location.search === '?pengemudi') peranIkon = 'pengemudi';
const ikonSopir = () => peranIkon === 'pengemudi', berkasIkon = n => `aset/ikon-${ikonSopir() ? 'pengemudi-' : ''}${n}.png`;
function pakaiIkon() { const m = ikonSopir() ? 'manifest-pengemudi.webmanifest' : 'manifest.webmanifest', l = document.querySelector('link[rel=manifest]'); if (l.getAttribute('href') !== m) l.setAttribute('href', m); document.querySelectorAll('link[rel=icon],link[rel=apple-touch-icon]').forEach(x => x.setAttribute('href', berkasIkon(192))); }
pakaiIkon(); const ikonAwal = ikonSopir();
function aturPeranIkon(q) { if (q !== 'penumpang' && q !== 'pengemudi' || q === peranIkon) return; peranIkon = q; try { localStorage.setItem('peran', q); } catch { } if (location.search === '?pengemudi' && q !== 'pengemudi') history.replaceState(null, '', './' + location.hash); pakaiIkon(); }
// semua teks dari pengguna lain wajib lewat esc() sebelum masuk ke halaman
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const rp = n => 'Rp' + Number(n).toLocaleString('id-ID');
const jam = t => new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' });
const NAMA = { menunggu: 'Menunggu', dijemput: 'Menuju jemputan', diantar: 'Diantar', selesai: 'Selesai', batal: 'Batal', aktif: 'Aktif', ditolak: 'Ditolak', diblokir: 'Diblokir' };
const K = window.UMMA;
// pengumuman tanggal mulai; hilang sendiri mulai 3 Januari 2027
if (Date.now() >= Date.parse('2027-01-16T00:00:00+07:00')) $('mulai').hidden = true;
let sb, D = null, layar = '', selisih = 0, pm, am, tm, pins = [null, null], fld = 0, tab = 'pesanan', baruSaja = null, kenal = null, audio, saluran, tersambung = false;

const menit = t => Math.max(0, Math.floor((Date.now() + selisih - new Date(t)) / 60000));
const wa = hp => `https://wa.me/${encodeURIComponent(hp)}`;
const petaHtml = (id, tinggi, ket, cls = '') => `<div class="map ${cls}" id="${id}" style="height:${tinggi}"><canvas aria-label="${ket}"></canvas><div class="z"><button type="button" aria-label="Perbesar peta">+</button><button type="button" aria-label="Perkecil peta">−</button></div><small>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></small></div>`;
const rute = o => `<div><strong>${esc(o.a_nama)}</strong><br>ke ${esc(o.b_nama)}<br><span class="mute">${kmt(o.meter)}</span></div>`;
const tbl = (aksi, id, teks, c) => `<button type="button" class="${c}" data-aksi="${aksi}" data-id="${esc(id)}">${teks}</button>`;

const namaKota = k => KOTA[k]?.n || KOTA.banda.n, pilihanKota = k => Object.entries(KOTA).map(([i, q]) => `<option value="${i}" ${i === k ? 'selected' : ''}>${q.n}</option>`).join('');
// peta satu kota dimuat saat diperlukan, lalu disimpan selama halaman terbuka
const petaJadi = {}; let muatKe = 0;
async function pakaiKota(k) {
  if (!KOTA[k]) k = 'banda'; const ke = ++muatKe; if (k === kota && G) return true; if (k !== kota) { kota = k; G = null; pins = [null, null]; favorit = []; if (layar === 'pesan') layar = ''; } ingat.tulis('kota', k);
  try { const g = petaJadi[k] || await (petaJadi['m' + k] ||= fetch(KOTA[k].f).then(r => { if (!r.ok) throw 0; return r.json(); })); if (ke !== muatKe) return false; G = petaJadi[k] || (petaJadi[k] = build(g, k)); delete petaJadi['m' + k]; }
  catch { delete petaJadi['m' + k]; if (ke === muatKe) kabar('Peta gagal dimuat. Muat ulang halaman ini.'); return false; }
  if (D) { if (layar === 'pesan') { harga(); lihat(true); } gambar(); } return true;
}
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
const BERKAS = { foto: 'Foto wajah', ktp: 'Foto KTP', stnk: 'Foto STNK motor', sim: 'Foto SIM C', ktm: 'Foto KTM' }, KET = { foto: 'Wajah menghadap kamera dan tampak minimal 80%. Tanpa masker, helm, atau kacamata hitam. Kerudung tidak masalah.', ktp: 'Semua tulisan harus terbaca.', stnk: 'Nomor plat harus terbaca.', sim: 'Nama dan masa berlaku harus terbaca.', ktm: 'Nama dan nama kampus harus terbaca.' };
const isianBerkas = (j, wajib) => `<label>${BERKAS[j]}${wajib ? '' : ' (boleh dilewati)'}<input type="file" accept="image/*" id="b${j}" ${wajib ? 'required' : ''}><span class="mute">${KET[j]}</span></label>${j === 'foto' ? `<div id="cfoto" class="cfoto" hidden><img alt="Foto yang Anda pilih"><label class="cek"><input type="checkbox" id="yafoto"><span>Wajah saya tampak minimal 80% di foto ini.</span></label></div>` : ''}`;
// foto wajah ditampilkan dulu, lalu pendaftar memastikan sendiri; pengelola memeriksanya lagi sebelum menyetujui
function aturFoto() { const b = $('bfoto'), c = $('cfoto'); if (!b || !c) return; let u; b.onchange = () => { if (u) URL.revokeObjectURL(u); const f = b.files[0]; c.hidden = !f; $('yafoto').checked = false; $('yafoto').required = !!f; if (f) c.querySelector('img').src = u = URL.createObjectURL(f); }; }
// pengemudi mengirim SIM C; yang belum punya mengirim KTM dulu
const isianKartu = () => `<label>SIM C atau KTM<select id="jkartu"><option value="sim">Kirim SIM C</option><option value="ktm">Belum punya SIM C, kirim KTM</option></select></label>${isianBerkas('sim', true)}${isianBerkas('ktm', true)}`;
function aturKartu(wajib) { const k = $('jkartu'); if (!k) return; const lukis = () => ['sim', 'ktm'].forEach(j => { const pilih = k.value === j; $('b' + j).parentNode.hidden = !pilih; $('b' + j).required = wajib && pilih; }); k.onchange = lukis; lukis(); }
const adaKartu = l => l.includes('sim') || l.includes('ktm');
const kurangApa = l => [...['foto', 'ktp', 'stnk'].filter(j => !l.includes(j)), ...(adaKartu(l) ? [] : ['kartu'])];
const namaKurang = j => j === 'foto' ? 'foto' : j === 'kartu' ? 'SIM C atau KTM' : j.toUpperCase();
// gambar dikecilkan di HP, sekaligus membuang data lokasi yang sering terselip di dalam foto
async function kecilkan(f, maks) {
  let g; try { g = await createImageBitmap(f); } catch { throw new Error('Gambar tidak bisa dibaca. Pakai foto JPG atau PNG.'); }
  let s = Math.min(1, maks / Math.max(g.width, g.height)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(g.width * s)); c.height = Math.max(1, Math.round(g.height * s)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(g, 0, 0, c.width, c.height);
  for (const q of [.82, .65, .45]) { const b = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); if (b && b.size < 1400000) return b; } throw new Error('Gambar terlalu besar.');
}
const ambilIsian = async () => { const h = {}; for (const j of Object.keys(BERKAS)) { const f = $('b' + j)?.files[0]; if (f && !$('b' + j).closest('[hidden]')) h[j] = await kecilkan(f, j === 'foto' ? 640 : 1600); } return h; };
async function unggah(h, ganti) {
  const { id } = await rpc('berkas_saya');
  for (const j in h) { const { error } = await sb.storage.from('berkas').upload(`${id}/${j}.jpg`, h[j], { contentType: 'image/jpeg', upsert: ganti, cacheControl: '0' }); if (error) throw new Error(`${BERKAS[j] || 'Gambar'} belum terkirim. Coba lagi.`); simpanan.delete(`${id}/${j}.jpg`); }
}
const simpanan = new Map();
const ambilGambar = n => { if (!simpanan.has(n)) simpanan.set(n, sb.storage.from('berkas').download(n).then(({ data, error }) => { if (error || !data) throw 0; return URL.createObjectURL(data); }).catch(() => { simpanan.delete(n); return null; })); return simpanan.get(n); };
// lingkaran foto: huruf awal dulu, lalu diganti foto kalau ada
const muka = (nama, cls = '') => `<span class="muka ${cls}">${esc((nama || '?')[0].toUpperCase())}</span>`;
async function pasangMuka(el, id, j = 'foto') { if (!el || !id) return; const u = await ambilGambar(`${id}/${j}.jpg`); if (u && el.isConnected) { const g = new Image(); g.alt = 'Foto ' + (el.dataset.nama || ''); g.src = u; el.replaceChildren(g); el.classList.add('bisa'); el.onclick = () => lihatGambar(u, 'Foto profil'); } }
let idPasangan = {};
async function mukaPasangan(o) { ratingPasangan(o); try { const k = o.id + (o.nama || ''); idPasangan[k] ??= await rpc('pasangan', { p_id: o.id }); document.querySelectorAll('[data-pasangan]').forEach(e => pasangMuka(e, idPasangan[k])); } catch { } }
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
// rincian persetujuan; jaga supaya selalu sama dengan cara aplikasi memakai data
function lihatSyarat(sopir) {
  const d = $('gambar');
  d.innerHTML = `<h2>Syarat dan ketentuan Umma</h2><ul style="padding-left:20px;margin:0 0 16px">
    <li>Umma khusus perempuan, baik penumpang maupun pengemudi.</li>
    <li>Penumpang dan pengemudi saling menghargai dan bersikap sopan.</li>
    <li>Nama, nomor WhatsApp, dan tempat jemput dipakai untuk melayani pesanan.</li>
    <li>Foto wajah wajib saat mendaftar, tampak minimal 80%. Pengelola memeriksanya sebelum menyetujui akun.</li>
    <li>Nomor dan foto hanya terlihat oleh pengelola dan pasangan pesanan yang sedang berjalan.</li>
    ${sopir ? '<li>KTP, STNK, dan SIM C atau KTM diperiksa dan hanya dilihat pengelola Umma.</li><li>Lokasi pengemudi terlihat pengelola selama siap atau mengantar.</li>' : ''}
    <li>Tempat favorit hanya terlihat oleh Anda.</li><li>Titik yang Anda ketuk di peta saat memesan dikirim ke pengelola untuk melengkapi peta Umma, tanpa menampilkan nama Anda ke penumpang lain. Rumah hanya disimpan untuk Anda sendiri, kecuali pengelola menilainya sebagai tempat umum seperti kos.</li>
    <li>Akun bisa dihapus kapan saja. Nama, nomor, dan riwayat perjalanan disimpan pengelola paling lama 2 tahun demi keamanan.</li></ul><button class="go">Tutup</button>`;
  d.querySelector('button').onclick = () => d.close(); d.showModal();
}
function layarDaftar() {
  const kelola = location.hash === '#pengelola';
  layar = 'daftar';
  isi.innerHTML = `<h1>${kelola ? 'Daftar pengelola Umma' : 'Daftar Umma'}</h1><form id="fd">
    <label${kelola ? ' hidden' : ''}>Daftar sebagai<select id="peran"><option value="penumpang">Penumpang</option><option value="pengemudi">Pengemudi</option></select></label>
    <label${kelola ? ' hidden' : ''}>Kota<select id="kota">${pilihanKota(ingat.baca('kota'))}</select></label>
    <label>Nama lengkap<input id="nama" autocomplete="name" minlength="2" maxlength="60" required></label>
    <label>Nomor WhatsApp<input id="hp" type="tel" inputmode="tel" autocomplete="username" placeholder="08…" required></label>
    <label id="lplat" hidden>Nomor plat motor<input id="plat" maxlength="15" placeholder="BL 1234 AB"></label>
    <label>Buat kata sandi<input id="sandi" type="password" autocomplete="new-password" minlength="8" required><span class="mute">Minimal 8 huruf atau angka</span></label>
    <div id="ibf" class="isian" ${kelola ? 'hidden' : ''}>${isianBerkas('foto', !kelola)}</div><div id="ibd" class="isian" hidden>${isianBerkas('ktp', true)}${isianBerkas('stnk', true)}${isianKartu()}<p class="mute">KTP, STNK, SIM, dan KTM hanya bisa dilihat pengelola Umma, untuk memastikan pengemudi dan motornya benar.</p></div>
    <label class="cek"><input id="setuju" type="checkbox" required><span>${kelola ? 'Saya mendaftar sebagai pengelola Umma. Saya setuju nama dan nomor WhatsApp saya disimpan Umma, dan saya akan menjaga kerahasiaan data penumpang dan pengemudi.' : 'Saya perempuan, menyetujui <a href="#" id="syarat">syarat dan ketentuan</a> Umma, serta akan bersikap sopan dan menghargai <span id="mitra">pengemudi</span>.'}</span></label>
    <button class="go">Daftar</button></form><p><button class="alt" id="kemasuk" style="width:100%">Sudah punya akun</button></p>`;
  $('kemasuk').onclick = layarMasuk; if ($('syarat')) $('syarat').onclick = e => { e.preventDefault(); lihatSyarat($('peran').value === 'pengemudi'); };
  const ubah = () => { const d = $('peran').value === 'pengemudi'; $('lplat').hidden = !d; $('plat').required = d; $('ibd').hidden = !d; $('bktp').required = $('bstnk').required = d; aturKartu(d); if ($('mitra')) $('mitra').textContent = d ? 'penumpang' : 'pengemudi'; }; $('peran').onchange = ubah; ubah(); const platKota = () => { $('plat').placeholder = KOTA[$('kota').value].plat; }; $('kota').onchange = platKota; platKota(); aturFoto();
  $('fd').onsubmit = async e => { e.preventDefault(); const hp = rapikanHp($('hp').value); if (!hp) return kabar('Nomor WhatsApp belum benar.');
    const b = $('fd').querySelector('.go'), kirim = { p_nama: $('nama').value, p_peran: $('peran').value, p_plat: $('plat').value, p_wilayah: $('kota').value }; b.disabled = true; b.textContent = 'Mengirim…';
    try { const berkas = await ambilIsian(); const { data, error } = await sb.auth.signUp({ email: `${hp}@${K.domainAkun}`, password: $('sandi').value });
      if (error) throw new Error(/already/i.test(error.message) ? 'Nomor ini sudah terdaftar. Silakan masuk.' : /password/i.test(error.message) ? 'Kata sandi terlalu lemah.' : 'Belum bisa mendaftar. Coba lagi sebentar.');
      if (!data.session) throw new Error('Nomor ini sudah terdaftar, atau konfirmasi email di Supabase belum dimatikan.');
      await rpc('daftar', kirim); let gagal = ''; try { await unggah(berkas, true); } catch (x) { gagal = x.message; } await mulai(); if (gagal) kabar(gagal + ' Kirim ulang di halaman ini.');
    } catch (x) { kabar(x.message); b.disabled = false; b.textContent = 'Daftar'; } };
}
// akun sudah ada tetapi data dirinya belum tersimpan (misalnya internet putus saat mendaftar)
function layarLengkapi() {
  layar = 'lengkapi';
  isi.innerHTML = `<h1>Lengkapi data Anda</h1><form id="fl"><label>Daftar sebagai<select id="peran"><option value="penumpang">Penumpang</option><option value="pengemudi">Pengemudi</option></select></label><label>Kota<select id="kota">${pilihanKota(ingat.baca('kota'))}</select></label>
    <label>Nama lengkap<input id="nama" minlength="2" maxlength="60" required></label><label>Nomor plat motor (khusus pengemudi)<input id="plat" maxlength="15"></label><button class="go">Simpan</button></form>`;
  $('fl').onsubmit = e => { e.preventDefault(); const a = { p_nama: $('nama').value, p_peran: $('peran').value, p_plat: $('plat').value, p_wilayah: $('kota').value }; jalankan(() => rpc('daftar', a)); };
}
function layarTunggu(p) {
  if (layar === 'tunggu' + p.status) return; layar = 'tunggu' + p.status; isi.className = '';
  isi.innerHTML = p.status === 'menunggu'
    ? `<h1>Terima kasih, ${esc(p.nama)}</h1><p>Pendaftaran Anda sedang diperiksa pengelola Umma. Anda mungkin dihubungi lewat WhatsApp di nomor ${esc(p.hp)}.</p>${p.peran === 'pengemudi' ? '<p id="ketiuran"></p>' : ''}<p>Halaman ini terbuka sendiri setelah akun disetujui.</p><div id="kurang"></div>`
    : `<h1>Akun tidak aktif</h1><p>Akun ini ${p.status === 'ditolak' ? 'tidak disetujui' : 'diblokir'}. Hubungi pengelola Umma kalau ini keliru.</p>`;
  if ($('ketiuran')) rpc('saldo_saya').then(s => { if (s?.aktif && $('ketiuran')) $('ketiuran').textContent = `Pengemudi membayar iuran tiap ${s.hari} hari, mulai ${rp(s.iuran)} dan mengikuti rating. Iuran pertama ${s.hari} hari setelah akun disetujui.`; }).catch(() => { });
  if (p.status === 'menunggu') berkasKurang(p);
}
// formulir untuk berkas yang belum terkirim
async function berkasKurang(p) {
  let ada, beres; try { ({ ada, beres } = await rpc('berkas_saya')); } catch { return; } const e = $('kurang'); if (!e) return; if (beres) { e.innerHTML = ''; return; }
  const wajib = p.peran === 'pengemudi', kurang = wajib ? kurangApa(ada).filter(j => j !== 'foto' || p.status !== 'aktif') : ['foto'].filter(j => !ada.includes(j)); if (!kurang.length || (p.peran === 'pengemudi' && p.status === 'aktif' && D.aktif)) { e.innerHTML = ''; return; }
  e.innerHTML = `<div class="job on"><h2 style="margin:0">${wajib ? 'Berkas belum lengkap' : 'Foto wajah belum ada'}</h2>${wajib ? '<p>Pengemudi wajib mengirim berkas ini. Kartu hanya dilihat pengelola.</p>' : '<p>Foto wajah wajib dikirim supaya pendaftaran bisa disetujui.</p>'}<form id="fb">${kurang.map(j => j === 'kartu' ? isianKartu() : isianBerkas(j, true)).join('')}<button class="go">Kirim</button></form></div>`;
  aturKartu(true); aturFoto(); $('fb').onsubmit = async v => { v.preventDefault(); const b = $('fb').querySelector('.go'); b.disabled = true; b.textContent = 'Mengirim…'; try { await unggah(await ambilIsian(), p.status === 'menunggu'); kabar('Terkirim. Terima kasih.'); } catch (x) { kabar(x.message); } berkasKurang(p); };
}

/* ---------- penumpang ---------- */
// tempat yang sering disebut penumpang dan belum ada di peta
const SERING = ['Gampong Limpok', 'Kampus UBBG', 'Lorong KRH', 'FISIP USK', 'FTK Tarbiyah UIN, Gedung B', 'Pasar Rukoh', 'Simpang Rukoh', 'Ibnu Sina', 'Ruko BBG', 'Asrama IDB 2 UIN', 'Masjid Fathun Qarib UIN', 'Penginapan Aliya', 'Fakultas Psikologi UIN', 'Gedung Teater UIN', 'Hijrah Printing', 'Warung Print', 'Lorong Bakti', 'Lorong Ayahanda', 'Lorong Banna', 'Lorong BISPA, Baet', 'Lorong T. Daud Silang, Rukoh', 'Barabung', 'Simpang Tungkop', 'Tibang', 'Meunasah Papeun', 'Meunasah Manyang', 'Lhong Raya', 'Kantin Fakultas Teknik USK', 'Pojok Rumah', 'JF Kupie', 'Mixue Darussalam', 'Kebab Jaya Rasa', 'Zikra', 'Fantasi'];
const belumAda = () => { if (kota !== 'banda') return []; const ada = new Set((D?.tempat || []).map(t => t.n.toLowerCase())); return SERING.filter(n => !ada.has(n.toLowerCase())); };
// tempat yang disimpan penumpang sendiri; hanya yang diusulkan dan diterima pengelola yang terlihat orang lain
let favorit = [], namaBaru = '';
const FAV = 'Favorit saya', PERNAH = 'Pernah Anda pakai', punyaku = k => k === FAV || k === PERNAH, USUL = { pribadi: 'Hanya Anda yang melihat', menunggu: 'Usulan sedang diperiksa pengelola', diterima: 'Sudah masuk peta Umma', ditolak: 'Usulan tidak dipakai, tetap tersimpan untuk Anda' };
async function muatFavorit() { try { favorit = (await rpc('tempat_saya')).filter(t => kotaDari(t.x) === kota); } catch { return; } gambarFavorit(); }
// titik yang diketuk sendiri di peta: namanya ditanyakan di formulir, lalu dikirim ke pengelola bersama pesanannya
const namaTitik = p => p.nama ? `${p.nama} (${p.dekat})`.slice(0, 120) : p.dekat;
function ketukPeta(x, y) {
  const e = $(['from', 'to'][fld]), nama = (namaBaru || (pins[fld] ? '' : e.value.trim().length > 2 ? e.value.trim() : '')).slice(0, 80), p = { x: Math.round(x), y: Math.round(y), dekat: label(x, y), nama, manual: true }; p.n = namaTitik(p); namaBaru = ''; pin(fld, p); }
let capTitik = '';
function gambarTitik() {
  const e = $('namatitik'); if (!e) return; const L = [0, 1].filter(i => pins[i]?.manual), tanda = L.map(i => [i, pins[i].x, pins[i].y].join()).join('|'); if (tanda === capTitik && (e.innerHTML || !L.length)) return; capTitik = tanda;
  e.innerHTML = L.length ? `<div class="job on">${L.map(i => `<label>Nama ${i ? 'tujuan' : 'tempat jemput'} yang Anda ketuk di peta<input data-titik="${i}" maxlength="80" placeholder="Misalnya: Kos Melati, rumah pagar hijau" value="${esc(pins[i].nama)}"></label><button type="button" class="alt" data-geser="${i}">Titik belum pas? Perbaiki</button>`).join('')}<p class="mute" style="margin:0">Pastikan titiknya pas supaya pengemudi mudah menemukan. Titik ini tersimpan untuk pesanan Anda berikutnya dan dikirim ke pengelola untuk melengkapi peta Umma.</p></div>` : '';
  e.onclick = v => { const b = v.target.closest('[data-geser]'); if (!b) return; const i = +b.dataset.geser, p = pins[i]; if (!p) return; fld = i; namaBaru = p.nama; harga(); pm.v = { x: p.x, y: p.y, k: .7 }; pm.draw(); $('pmap').scrollIntoView({ block: 'center' }); kabar(`Ketuk letak ${i ? 'tujuan' : 'jemput'} yang benar di peta.`); };
  e.oninput = v => { const i = v.target.dataset.titik; if (i === undefined || !pins[i]) return; pins[i].nama = v.target.value.trim(); pins[i].n = namaTitik(pins[i]); $(['from', 'to'][i]).value = pins[i].n; };
}
function mulaiTandai(nama, i) { namaBaru = nama; fld = i; harga(); $('pmap').scrollIntoView({ block: 'center' }); kabar(`Ketuk letak ${nama} di peta. Perbesar petanya dulu supaya tepat.`); }
function gambarFavorit() { const L = favorit.filter(t => !t.o); const e = $('favorit'); if (!e) return; const buka = e.querySelector('details')?.open;
  e.innerHTML = L.length ? `<details${buka ? ' open' : ''}><summary>Tempat favorit saya (${L.length})</summary>${L.map(t => `<div class="row" style="flex-wrap:nowrap"><span><strong>${esc(t.n)}</strong><br><span class="mute">${USUL[t.u] || ''}</span></span>${tbl('buangtempat', t.id, 'Hapus', 'alt')}</div>`).join('')}</details>` : ''; }
function simpanTempat() {
  const ada = [0, 1].filter(i => pins[i]), d = $('gambar'); if (!ada.length) return kabar('Pilih dulu letaknya di peta atau lewat pencarian.');
  const awal = ada[ada.length - 1];
  d.innerHTML = `<h2>Simpan tempat</h2><form id="fs"><label>Tempat yang mana<select id="s1">${ada.map(i => `<option value="${i}" ${i === awal ? 'selected' : ''}>${i ? 'Tujuan' : 'Jemput'}: ${esc(pins[i].n)}</option>`).join('')}</select></label>
    <label>Nama tempat<input id="s2" minlength="2" maxlength="80" placeholder="Misalnya: Kos Melati" required></label>
    <p class="mute">Hanya Anda yang melihat favorit ini.</p><button class="go">Simpan</button></form><button class="alt" id="s4" style="width:100%;margin-top:8px">Batal</button>`;
  const isi2 = () => { $('s2').value = pins[+$('s1').value]?.nama || ''; }; $('s1').onchange = isi2; isi2(); $('s4').onclick = () => d.close();
  $('fs').onsubmit = async e => { e.preventDefault(); const q = pins[+$('s1').value], b = d.querySelector('.go'); if (!q) return d.close(); b.disabled = true;
    try { await rpc('simpan_tempat', { p_nama: $('s2').value, p_x: Math.round(q.x), p_y: Math.round(q.y), p_usul: false }); d.close(); kabar('Tempat tersimpan di favorit Anda.'); muatFavorit(); } catch (x) { kabar(x.message); b.disabled = false; } };
  d.showModal(); $('s2').focus();
}
const semuaTempat = () => [...favorit.map(t => ({ ...t, k: t.o ? PERNAH : FAV })), ...(D?.tempat || []).map(t => ({ ...t, k: 'Tempat Umma' })), ...(G?.S || [])];
const barKota = () => `<div class="row" style="margin-top:12px"><span>Kota: <strong>${namaKota(D.profil.wilayah)}</strong></span>${tbl('gantikota', 0, 'Ganti kota', 'alt')}</div>`;
function formKota() {
  const d = $('gambar'), s = D.profil.peran === 'pengemudi'; d.innerHTML = `<h2>Ganti kota</h2><form id="fk"><label>Kota<select id="k1">${pilihanKota(D.profil.wilayah)}</select></label><p class="mute">${s ? 'Anda hanya menerima pesanan dari kota ini. Status Anda menjadi istirahat setelah pindah.' : 'Peta, tempat, dan pengemudi mengikuti kota ini.'}</p><button class="go">Simpan</button></form><button class="alt" id="k2" style="width:100%;margin-top:8px">Batal</button>`;
  $('k2').onclick = () => d.close(); $('fk').onsubmit = e => { e.preventDefault(); const k = $('k1').value; d.close(); if (k !== D.profil.wilayah) jalankan(() => rpc('pindah_wilayah', { p_wilayah: k })).then(ok => ok && kabar(`Sekarang Anda di Umma ${namaKota(k)}.`)); }; d.showModal();
}
const ongkos = m => D.setelan.dasar + Math.ceil(Math.max(0, m - D.setelan.dasar_meter) / 500) * D.setelan.tambah;
const jauh = () => pins[0] && pins[1] && Math.hypot(pins[0].x - pins[1].x, pins[0].y - pins[1].y) >= 60;
function layarPesan() {
  layar = 'pesan'; isi.className = '';
  isi.innerHTML = `<div id="fotosaya"></div><div id="nilai"></div>${petaHtml('pmap', '38vh', `Peta ${namaKota(kota)}, ketuk untuk memilih tempat`, 'penuh')}${barKota()}<div id="tutup" class="job on" hidden><strong>Umma sedang tutup</strong></div><form id="fp">
    <div class="pick" data-k="A"><input id="from" role="combobox" aria-expanded="false" aria-label="Jemput di" placeholder="Jemput di mana?" autocomplete="off"><div class="sug" id="sfrom" hidden></div></div>
    <button type="button" class="alt" id="disini">Jemput di lokasi saya sekarang</button>
    <div class="pick b" data-k="B"><input id="to" role="combobox" aria-expanded="false" aria-label="Tujuan" placeholder="Mau ke mana?" autocomplete="off"><div class="sug" id="sto" hidden></div></div>
    <div id="namatitik"></div><button type="button" class="alt" id="simpantempat">Simpan tempat ini ke favorit</button><div id="favorit"></div>
    <label>Patokan jemput<input id="note" maxlength="120" placeholder="Misalnya: depan kantin"></label>
    <div class="fare"><span>Ongkos<br><span class="mute" id="km">Bayar tunai</span></span><b class="rp" id="fare">–</b></div>
    <p class="mute" id="err" role="status"></p><button class="go" id="kirim">Pesan ojek</button></form><div id="riwayat"></div><div id="poin" style="margin-top:32px"></div>
    <p class="mute" style="margin-top:32px"><button class="alt" id="hapusakun">Hapus akun saya</button></p>`;
  segarPoin();
  fotoSaya(); nilaiKu = null; muatNilai();
  pm = mk($('pmap'), (x, y) => { document.activeElement?.blur?.(); ketukPeta(x, y); });
  ['from', 'to'].forEach(pasangCari);
  namaBaru = capTitik = ''; $('simpantempat').onclick = simpanTempat; gambarFavorit(); muatFavorit();
  $('disini').onclick = () => { if (!navigator.geolocation) return kabar('HP ini tidak mendukung lokasi.'); $('disini').disabled = true;
    navigator.geolocation.getCurrentPosition(l => { $('disini') && ($('disini').disabled = false); const p = keXY(l.coords.latitude, l.coords.longitude); if (!diWilayah(p)) return kabar(`Lokasi Anda di luar wilayah Umma ${namaKota(kota)}.`); if (l.coords.accuracy > 150) kabar('Lokasi kurang tepat. Periksa titiknya di peta.'); if (layar === 'pesan') pin(0, { n: label(p.x, p.y), ...p }); },
      () => { $('disini') && ($('disini').disabled = false); kabar('Lokasi tidak terbaca. Izinkan akses lokasi, atau ketuk di peta.'); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }); };
  $('fp').onsubmit = e => { e.preventDefault(); if (!harga() || !G) return; const [a, b] = pins, m = path(a, b).m, note = $('note').value, titik = [a, b].filter(p => p.manual);
    pasangPush(true); $('kirim').disabled = true; jalankan(() => rpc('pesan', { p_a: a.n.slice(0, 120), p_ax: a.x, p_ay: a.y, p_b: b.n.slice(0, 120), p_bx: b.x, p_by: b.y, p_patokan: note, p_meter: m })).then(ok => { if (ok) { pins = [null, null]; titik.forEach(p => rpc('usul_titik', { p_nama: p.nama || p.dekat, p_x: p.x, p_y: p.y }).catch(() => { })); } else if ($('kirim')) $('kirim').disabled = false; }); };
  $('hapusakun').onclick = async () => { if (await tanya('Hapus akun Anda? Foto Anda dihapus. Demi keamanan, nama, nomor, dan riwayat perjalanan tetap disimpan pengelola paling lama 2 tahun.') && await (async () => { let b = null; try { b = (await rpc('berkas_saya')).id; } catch { } await lepasPush(); const ok = await jalankan(() => rpc('hapus_akun')); if (ok && b) await sb.storage.from('berkas').remove(['foto', 'fotobaru', 'ktp', 'stnk', 'sim', 'ktm'].map(j => `${b}/${j}.jpg`)); return ok; })()) { await sb.auth.signOut({ scope: 'local' }); layarMasuk(); } };
  ['from', 'to'].forEach((id, i) => $(id).value = pins[i]?.n || ''); fld = pins[0] ? 1 : 0; harga(); lihat(true);
}
function pin(i, p) { pins[i] = p; $(['from', 'to'][i]).value = p ? p.n : ''; fld = i === 0 && !pins[1] ? 1 : i; harga(); lihat(true); }
function harga() {
  gambarTitik();
  ['from', 'to'].forEach((id, i) => $(id).parentNode.classList.toggle('on', i === fld)); const ok = jauh() && G, m = ok ? path(...pins).m : 0;
  $('fare').textContent = ok ? rp(ongkos(m)) : '–'; $('km').textContent = ok ? kmt(m) + ', bayar tunai' : 'Bayar tunai';
  $('err').textContent = !pins[0] ? 'Cari tempat jemput, atau ketuk di peta.' : !pins[1] ? 'Cari tujuan, atau ketuk di peta.' : ok ? '' : 'Jemput dan tujuan terlalu dekat.'; return ok;
}
function lihat(pas) { if (!G || !pm) return; const [a, b] = pins, L = jauh() ? path(a, b).L : null; pm.rs = L ? [{ L }] : []; pm.ps = AB(a, b); if (pas) { if (L) pm.fit(L); else if (a || b) { const p = a || b; pm.v = { x: p.x, y: p.y, k: Math.max(pm.v.k, .13) }; } } pm.draw(); }
// singkatan yang biasa dipakai penumpang di pesanan
const SINGKAT = { usk: /usk|unsyiah|syiah kuala|^fakultas |^gelanggang maha/, unsyiah: /usk|unsyiah|syiah kuala|^fakultas /, uin: /\buin\b|iain|ar-raniry|universitas islam negeri/, unri: /\bunri\b|universitas riau/, suska: /suska|sultan syarif kasim/, uir: /\buir\b|universitas islam riau/, umri: /\bumri\b|muhammadiyah riau/, unja: /\bunja\b|universitas (negeri )?jambi/, unbari: /batanghari/, jambi: /jambi/, jl: /jalan/, jln: /jalan/, lr: /lorong/, lrg: /lorong/, lrng: /lorong/, masjid: /m[ae]sjid/, mesjid: /m[ae]sjid/,
  fkip: /fkip|keguruan/, fmipa: /mipa/, fp: /\bfp\b|fakultas pertanian/, ft: /\bft\b|fakultas teknik/, fh: /\bfh\b|fakultas hukum/, fe: /fakultas ekonomi/, feb: /fakultas ekonomi/, fk: /\bfk\b|fakultas kedokteran$|fakultas kedokteran un/, perpus: /perpus/, pustaka: /pustaka/, puswil: /dinas perpustakaan/, tjg: /tanjung/, tj: /tanjung/, lamgugob: /lamgugo[bp]/, lamgugop: /lamgugo[bp]/, tungkob: /tungko[bp]/, tungkop: /tungko[bp]/, rs: /rumah sakit|^rs /, spbu: /spbu/ };
const cocokKata = (n, w) => n.includes(w) || !!SINGKAT[w]?.test(n);
function pasangCari(id, i) {
  const e = $(id), el = $('s' + id), tutup = () => { el.hidden = true; e.setAttribute('aria-expanded', false); }; let L = [];
  const cari = () => { const q = e.value.toLowerCase().split(/[\s.,/]+/).filter(Boolean), semua = semuaTempat();
    L = q.length ? semua.map(p => { const n = p.n.toLowerCase(); return [q.every(w => cocokKata(n, w)) ? (punyaku(p.k) ? -9 : p.k === 'Tempat Umma' ? -5 : 0) + (n.startsWith(q[0]) ? 0 : 1) + (p.k === 'Jalan' ? 2 : 0) + n.length / 200 : 99, p]; }).filter(x => x[0] < 99).sort((a, b) => a[0] - b[0]).slice(0, 8).map(x => x[1])
      : [...semua.filter(p => punyaku(p.k)).slice(0, 7), ...semua.filter(p => p.k === 'Tempat Umma'), ...KOTA[kota].awal.map(n => semua.find(p => p.n === n)).filter(Boolean)].slice(0, 12);
    el.hidden = false; e.setAttribute('aria-expanded', true); el.innerHTML = L.map((p, j) => `<button type="button" data-j="${j}">${esc(p.n)}<br><span class="mute">${esc(p.k)}</span></button>`).join('') || '<p class="mute" style="padding:12px 12px 0">Tidak ketemu.</p>'; if (q.length) el.innerHTML += belumAda().filter(n => q.every(w => cocokKata(n.toLowerCase(), w))).slice(0, 3).map(n => `<button type="button" data-tambah="${esc(n)}"><strong>${esc(n)}</strong><br><span class="mute">Belum ada titiknya. Tekan ini, lalu ketuk letaknya di peta</span></button>`).join('') + '<button type="button" data-tambah=" "><strong>Tempatnya tidak ada? Tambahkan</strong><br><span class="mute">Lalu ketuk letaknya di peta</span></button>'; };
  const tambah = n => { tutup(); e.blur(); mulaiTandai((n || e.value.trim()).slice(0, 80), i); };
  // nama favorit seperti "Rumah" tidak jelas bagi pengemudi, jadi patokan terdekat ikut ditulis
  const pilih = p => { namaBaru = ''; const l = punyaku(p.k) && G ? label(p.x, p.y) : ''; pin(i, { n: l && l !== p.n ? `${p.n} (${l})` : p.n, x: p.x, y: p.y }); tutup(); e.blur(); };
  e.onfocus = () => { fld = i; harga(); e.select(); cari(); }; e.oninput = () => { pins[i] = null; harga(); lihat(); cari(); }; e.onblur = () => setTimeout(() => { if (!el.contains(document.activeElement)) tutup(); }, 150);
  e.onkeydown = k => { if (k.key === 'Escape') tutup(); if (k.key === 'Enter') { k.preventDefault(); if (L[0] && !el.hidden) pilih(L[0]); } if (k.key === 'ArrowDown') { k.preventDefault(); el.querySelector('button')?.focus(); } };
  el.onmousedown = k => k.preventDefault(); el.onclick = k => { const t = k.target.closest('button'); if (t) t.dataset.tambah ? tambah(t.dataset.tambah.trim()) : pilih(L[+t.dataset.j]); };
  el.onkeydown = k => { const d = k.key === 'ArrowDown' ? 'nextElementSibling' : k.key === 'ArrowUp' ? 'previousElementSibling' : 0; if (d) { k.preventDefault(); (document.activeElement[d] || e).focus(); } };
}
const petaRute = (o, id) => { const c = document.querySelector(`#${id} canvas`); if (!c || !G) return; const m = mk($(id)), a = { x: o.ax, y: o.ay }, b = { x: o.bx, y: o.by_ }, L = path(a, b).L; m.rs = [{ L }]; m.ps = AB(a, b); m.fit(L); };
function layarJalan(o) {
  const cap = 'jalan' + o.id + o.status + !!o.bantuan + !!o.ditangani + !!G; if (layar === cap) return; layar = cap; isi.className = ''; baruSaja = o.id;
  const n = ['menunggu', 'dijemput', 'diantar'].indexOf(o.status), d = esc(o.nama);
  isi.innerHTML = `${petaHtml('rmap', '32vh', 'Rute perjalanan', 'penuh')}<h1>${n === 0 ? 'Mencari pengemudi' : n === 1 ? d + ' menuju ke Anda' : 'Diantar oleh ' + d}</h1>
    ${n ? `<div class="job on"><div class="row" style="flex-wrap:nowrap;justify-content:flex-start">${muka(o.nama, 'besar').replace('<span', '<span data-pasangan')}<span><strong>${d}</strong><br><span data-rating></span></span></div><div class="row"><span>Plat motor</span><b class="rp">${esc(o.plat)}</b></div><p class="mute">Cocokkan plat motornya sebelum naik.</p><a class="alt" style="background:#fff" href="${wa(o.hp)}" target="_blank" rel="noopener">WhatsApp ${d}</a></div>` : '<p>Pesanan Anda sudah terlihat oleh semua pengemudi yang siap.</p>'}
    <div class="job">${rute(o)}<div class="row"><span class="mute">Bayar tunai</span><b class="rp">${rp(o.ongkos)}</b></div></div>
    <ul class="steps">${['Pesanan terkirim', 'Pengemudi mengambil', 'Sudah dijemput', 'Sampai tujuan'].map((s, i) => `<li class="${i <= n ? 'ok' : i === n + 1 ? 'now' : ''}">${s}</li>`).join('')}</ul>
    <p>${n ? (o.bantuan && !o.ditangani ? '<strong class="late">Pengelola sudah diberi tahu.</strong>' : tbl('bantuan', o.id, 'Minta bantuan pengelola', 'sos')) : ''}</p>${n < 2 ? tbl('batalkan', o.id, 'Batalkan pesanan', 'alt') : ''}
    <p class="mute">Dalam bahaya? Telepon polisi di <a href="tel:110">110</a>.</p>`;
  petaRute(o, 'rmap'); if (n) mukaPasangan(o);
}
async function fotoSaya() {
  let b; try { b = await rpc('berkas_saya'); } catch { return; } const e = $('fotosaya'); if (!e) return; const ada = b.ada.includes('foto');
  e.innerHTML = `<div class="row profil">${muka(D.profil.nama, 'besar')}<span><strong>${esc(D.profil.nama)}</strong><br><label class="alt pilih">${ada ? 'Ganti foto' : 'Tambah foto'}<input type="file" accept="image/*" id="gfoto"></label></span></div>${ada ? '' : '<p class="mute">Tambahkan foto wajah, tampak minimal 80%. Hanya dilihat pengelola dan pengemudi yang sedang menjemput Anda.</p>'}`;
  if (ada) pasangMuka(e.querySelector('.muka'), b.id);
  $('gfoto').onchange = async v => { const f = v.target.files[0]; if (!f) return; kabar('Mengirim foto…'); try { await unggah({ foto: await kecilkan(f, 640) }, true); kabar('Foto tersimpan.'); } catch (x) { kabar(x.message); } fotoSaya(); };
}
async function fotoSopir() {
  let b; try { b = await rpc('berkas_saya'); } catch { return; } const e = $('fotosaya'); if (!e) return; const ada = b.ada.includes('foto'), tunggu = b.ada.includes('fotobaru'), kurang = b.beres ? [] : kurangApa(b.ada).filter(j => j !== 'foto');
  e.innerHTML = `<h2>Foto profil</h2><div class="row" style="justify-content:flex-start;flex-wrap:nowrap">${muka(D.profil.nama, 'besar')}<span><strong>${esc(D.profil.nama)}</strong><br><label class="alt pilih" style="margin-top:6px">${ada ? 'Ganti foto' : 'Tambah foto'}<input type="file" accept="image/*" id="gfoto"></label></span></div>${tunggu ? '<p><strong>Foto baru menunggu persetujuan pengelola.</strong> Sementara ini foto lama yang tampil.</p>' : `<p class="mute">Dilihat penumpang yang Anda jemput. Wajah harus tampak minimal 80%.${ada ? ' Foto baru dipakai setelah disetujui pengelola.' : ''}</p>`}${kurang.length && D.profil.siap ? `<p class="late">${kurang.map(namaKurang).join(', ')} belum dikirim. Tekan Istirahat, lalu kirim lewat formulir yang muncul.</p>` : ''}`;
  if (ada) pasangMuka(e.querySelector('.muka'), b.id);
  $('gfoto').onchange = async v => { const f = v.target.files[0]; if (!f) return; kabar('Mengirim foto…'); try { const g = await kecilkan(f, 640); if (ada) { await unggah({ fotobaru: g }, true); await rpc('ajukan_foto'); kabar('Foto terkirim. Tunggu persetujuan pengelola.'); } else { await unggah({ foto: g }, false); kabar('Foto tersimpan.'); } } catch (x) { kabar(x.message); } fotoSopir(); };
}
// untuk pengelola: 4 minggu terakhir dilipat per minggu, yang lebih lama per bulan
const hariWIB = t => Math.floor((new Date(t).getTime() + 7 * 3600e3) / 864e5), tglHari = (h, o) => new Date(h * 864e5).toLocaleDateString('id-ID', { timeZone: 'UTC', ...o });
function lipatRiwayat(L, kini) {
  const K = new Map(), senin = kini - (kini + 3) % 7;
  for (const o of L) { const h = hariWIB(o.dibuat); let k, n;
    if (h >= kini) [k, n] = ['hari', 'Hari ini'];
    else { const w = Math.ceil((senin - h) / 7), a = senin - 7 * Math.max(0, w), d = { day: 'numeric', month: 'short' };
      if (w <= 3) [k, n] = ['m' + Math.max(0, w), w <= 0 ? 'Minggu ini' : w === 1 ? 'Minggu lalu' : `${tglHari(a, d)} sampai ${tglHari(a + 6, d)}`];
      else n = k = tglHari(h, { month: 'long', year: 'numeric' }); }
    if (!K.has(k)) K.set(k, { k, n, L: [] }); K.get(k).L.push(o); }
  return [...K.values()];
}
const kartuJalan = o => `<div class="job"><div class="row"><span>${new Date(o.dibuat).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' })}, ${jam(o.dibuat)}</span><span class="tag">${NAMA[o.status]}</span></div><div>${esc(o.a_nama)}<br>ke ${esc(o.b_nama)}</div><div class="row"><span class="mute">${esc(o.nama || '')}</span><strong>${rp(o.ongkos)}</strong></div></div>`;
let riwayatAkhir = '';
async function riwayat() {
  const e = $('riwayat'), tanda = D.riwayat.map(o => o.id + o.status).join() + hariWIB(Date.now() + selisih); if (!e || (tanda === riwayatAkhir && e.innerHTML)) return; riwayatAkhir = tanda;
  let L; try { L = await rpc('riwayat_saya'); } catch { L = D.riwayat; } if (!e.isConnected) return;
  e.innerHTML = L.length ? `<h2>3 perjalanan terakhir</h2>${L.slice(0, 3).map(kartuJalan).join('')}<p class="mute">Riwayat lengkap disimpan pengelola Umma.</p>` : '';
}
// riwayat lengkap satu akun, hanya untuk pengelola
async function lihatRiwayat(id) {
  const q = daftarAkun.find(x => x.id === id), d = $('gambar'); let L; try { L = await rpc('riwayat_akun', { p_id: id }); } catch (e) { return kabar(e.message); }
  const grup = lipatRiwayat(L, hariWIB(Date.now() + selisih)), sel = L.filter(o => o.status === 'selesai');
  d.innerHTML = `<h2>Riwayat ${esc(q?.nama || '')}</h2><p>${sel.length} perjalanan selesai, ${L.length - sel.length} batal, total ${rp(sel.reduce((n, o) => n + o.ongkos, 0))}. <span class="mute">12 bulan terakhir.</span></p><div class="isiriwayat">${grup.map((g, i) => { const t = g.L.filter(o => o.status === 'selesai'), b = g.L.length - t.length;
    return `<details class="lipat" ${i ? '' : 'open'}><summary>${g.n}<br><span class="mute">${t.length} perjalanan, ${rp(t.reduce((n, o) => n + o.ongkos, 0))}${b ? `, ${b} batal` : ''}</span></summary>${g.L.map(kartuJalan).join('')}</details>`; }).join('') || '<p class="mute">Belum ada perjalanan.</p>'}</div><button class="go" id="tr">Tutup</button>`;
  $('tr').onclick = () => d.close(); d.showModal();
}

/* ---------- rating ---------- */
const bintang = r => r?.n ? `<span class="bintang">★ ${Number(r.rata).toLocaleString('id-ID')}</span> <span class="mute">(${r.n} penilaian)</span>` : '<span class="mute">Belum ada penilaian</span>';
let nilaiKu = null, nilaiUntuk = null;
async function muatNilai() { let n; try { n = await rpc('nilai_saya'); } catch { return; } if (JSON.stringify(n) === JSON.stringify(nilaiKu) && $('nilai')?.innerHTML) return; nilaiKu = n; gambarNilai(); }
function gambarNilai() { const e = $('nilai'), n = nilaiKu; if (!e || !n) return; const q = n.perlu;
  e.innerHTML = (q ? `<div class="job on"><strong>Bagaimana perjalanan dengan ${esc(q.nama)}?</strong><div class="pilihbintang">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-aksi="nilai" data-id="${q.id}:${i}" aria-label="${i} bintang">★</button>`).join('')}</div></div>` : '') + `<p>Rating Anda: ${bintang(n)}</p>`; }
function formNilai(id, b) {
  const q = nilaiKu?.perlu; if (!q || q.id !== id) return; const d = $('gambar'), lukis = () => d.querySelectorAll('.pilihbintang button').forEach((x, i) => x.classList.toggle('isi', i < b));
  d.innerHTML = `<h2>Nilai ${esc(q.nama)}</h2><form id="fr"><div class="pilihbintang">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-b="${i}" aria-label="${i} bintang">★</button>`).join('')}</div><label>Komentar (boleh kosong)<input id="r1" maxlength="200"></label><p class="mute">Komentar hanya dibaca pengelola. Yang dinilai hanya melihat rata-ratanya.</p><button class="go">Kirim penilaian</button><button type="button" class="alt" id="r2">Nanti</button></form>`;
  lukis(); d.querySelector('.pilihbintang').onclick = e => { const x = e.target.closest('button'); if (x) { b = +x.dataset.b; lukis(); } }; $('r2').onclick = () => d.close();
  $('fr').onsubmit = e => { e.preventDefault(); const a = { p_id: id, p_bintang: b, p_komentar: $('r1').value }; jalankan(() => rpc('beri_nilai', a)).then(ok => { if (ok) { d.close(); kabar('Terima kasih atas penilaiannya.'); muatNilai(); } }); }; d.showModal();
}
async function ratingPasangan(o) { try { const n = await rpc('nilai_pasangan', { p_id: o.id }); document.querySelectorAll('[data-rating]').forEach(e => { e.innerHTML = bintang(n); }); } catch { } }

/* ---------- lokasi pengemudi ---------- */
// dikirim hanya selama pengemudi siap atau membawa penumpang, dan selama Umma terbuka di layar
let pantauGPS = null, gps = '', kirimAkhir = 0, titikAkhir = null;
function jagaLokasi() {
  const perlu = D?.profil?.peran === 'pengemudi' && D.profil.status === 'aktif' && (D.profil.siap || !!D.aktif);
  if (!perlu) { if (pantauGPS !== null) navigator.geolocation.clearWatch(pantauGPS); pantauGPS = null; gps = ''; titikAkhir = null; return; }
  if (pantauGPS !== null || !navigator.geolocation) return;
  pantauGPS = navigator.geolocation.watchPosition(l => {
    const g = gps; gps = 'aktif'; if (g !== gps && D) gambar(); const n = Date.now(), t = keXY(l.coords.latitude, l.coords.longitude), geser = titikAkhir ? Math.hypot(t.x - titikAkhir.x, t.y - titikAkhir.y) : 1e9;
    if (n - kirimAkhir < 6000 || (geser < 15 && n - kirimAkhir < 45000)) return; kirimAkhir = n; titikAkhir = t;
    rpc('kirim_lokasi', { p_lat: l.coords.latitude, p_lon: l.coords.longitude, p_akurasi: Math.round(l.coords.accuracy) }).catch(() => { });
  }, e => { const g = gps; gps = e.code === 1 ? 'ditolak' : 'cari'; if (e.code === 1) { navigator.geolocation.clearWatch(pantauGPS); pantauGPS = -1; } if (g !== gps && D) gambar(); }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });
}
const ketGPS = () => gps === 'aktif' ? '<p class="mute">Lokasi Anda terlihat pengelola selama Anda siap atau mengantar.</p>' : gps === 'ditolak' ? '<p class="late">Lokasi diblokir. Buka setelan Chrome, pilih Setelan situs, Lokasi, izinkan app.ummamuda.my.id, lalu muat ulang Umma.</p>' : gps === 'cari' ? '<p class="late">Lokasi belum ketemu. Pastikan GPS HP menyala.</p>' : '';

/* ---------- saldo pengemudi ---------- */
let saldoKu = null, saldoUntuk = null;
const JENIS = { isi: 'Isi saldo', iuran: 'Iuran', koreksi: 'Koreksi' }, plus = n => (n > 0 ? '+' : '−') + rp(Math.abs(n));
async function muatSaldo() { let s; try { s = await rpc('saldo_saya'); if (s) s.transfer = await rpc('transfer_saya'); } catch { return; } if (JSON.stringify(s) !== JSON.stringify(saldoKu)) { saldoKu = s; if (D?.profil?.peran === 'pengemudi' && D.profil.status === 'aktif') layarPengemudi(); } }
// saldo yang ada dihitung sebagai masa aktif: tanggal potong berikutnya ditambah 7 hari untuk tiap iuran yang masih tertutup
const aktifSampai = (jatuh, saldo, iuran, hari) => new Date(jatuh).getTime() + Math.floor(saldo / iuran) * hari * 864e5;
function sisaWaktu(t) { const m = Math.floor((t - Date.now() - selisih) / 60000); if (m <= 0) return 'habis'; const h = Math.floor(m / 1440), j = Math.floor(m % 1440 / 60); return h ? `${h} hari${j ? ` ${j} jam` : ''}` : j ? `${j} jam ${m % 60} menit` : `${m} menit`; }
setInterval(() => document.querySelectorAll('[data-mundur]').forEach(e => { e.textContent = sisaWaktu(+e.dataset.mundur); }), 30000);
const blokirPengemudi = () => !!(saldoKu && (saldoKu.blokir || (saldoKu.aktif && saldoKu.tunggak)));
// rekening tujuan iuran, diisi pengelola di menu Saldo dengan bentuk "BSI 123… a.n. Nama"
function rekening(info) { const m = /\d[\d .-]{5,}\d/.exec(info || ''); return m ? { bank: info.slice(0, m.index).trim(), no: m[0].replace(/\D/g, ''), nama: info.slice(m.index + m[0].length).replace(/^[\s,]*(a\.?\s*n\.?|atas nama)?\s*/i, '').trim() } : null; }
const tblSalin = (nilai, teks) => `<button type="button" class="go salin" data-salin="${esc(nilai)}">${teks}</button>`;
function kotakRekening(info) { const k = rekening(info); if (!k) return `<p>${info ? esc(info) : 'Tanyakan nomor rekening ke pengelola Umma.'}</p>`;
  return `<div class="rek"><span>Transfer ke ${esc(k.bank || 'rekening')}</span><b>${esc(k.no)}</b><span>a.n. <strong>${esc(k.nama)}</strong></span>${tblSalin(k.no, 'Salin nomor rekening')}</div>`; }
document.addEventListener('click', async e => { const b = e.target.closest?.('[data-salin]'); if (!b) return; const n = b.dataset.salin; let ok = false;
  try { await navigator.clipboard.writeText(n); ok = true; } catch { const t = document.createElement('textarea'); t.value = n; t.readOnly = true; t.style.cssText = 'position:fixed;top:0;opacity:0'; b.after(t); t.select(); try { ok = document.execCommand('copy'); } catch { } t.remove(); }
  if (!ok) return kabar('Belum bisa disalin. Tekan lama nomornya, lalu pilih Salin.'); const lama = b.dataset.teks ??= b.textContent; b.textContent = 'Tersalin ✓'; clearTimeout(b.tunda); b.tunda = setTimeout(() => b.textContent = lama, 2500); });
function kotakSaldo() {
  const s = saldoKu; if (!s) return ''; if (s.blokir) { const t = new Date(s.blokir).getTime(); return `<div class="job tunggak"><div class="row"><span>Diblokir sampai<br><strong>${tglJam(t)}</strong></span><span class="mundur"><b data-mundur="${t}">${sisaWaktu(t)}</b><br>lagi</span></div></div>`; }
  if (!s.aktif) return ''; const sampai = aktifSampai(s.jatuh, s.saldo, s.iuran, s.hari), dekat = !s.tunggak && sampai - Date.now() - selisih < 2 * 864e5, t = s.transfer;
  return `<div class="job ${s.tunggak ? 'tunggak' : 'on'}">${s.tunggak ? '<strong>Masa aktif sudah habis.</strong>' : `<div class="row"><span>Akun aktif sampai<br><strong>${tglJam(sampai)}</strong></span><span class="mundur"><b data-mundur="${sampai}">${sisaWaktu(sampai)}</b><br>lagi</span></div>${dekat ? '<strong class="late">Segera perpanjang supaya akun tidak diblokir.</strong>' : ''}`}
    ${t?.status === 'menunggu' ? '<strong>Bukti transfer sedang diperiksa pengelola.</strong>' : `${t?.status === 'ditolak' && Date.now() + selisih - new Date(t.diputus) < 3 * 864e5 ? `<strong class="late">Bukti transfer ditolak. ${esc(t.alasan || 'Hubungi pengelola.')}</strong>` : ''}${tbl('lapor', 0, 'Perpanjang masa aktif', s.tunggak || dekat ? 'go' : 'alt')}`}</div>`;
}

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
$('panggil').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; tutupPanggilan(); if (b.dataset.keakun) tab = 'akun'; if (b.dataset.ketab) tab = b.dataset.ketab; if (b.dataset.aksi) AKSI[b.dataset.aksi](b.dataset.id); else if (D) gambar(); });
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
navigator.serviceWorker?.addEventListener('message', e => { if (e.data === 'segarkan' && D) { siaranAkhir = 0; segarkan(); } });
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
    if (a.status === 'menunggu' && o.status !== 'menunggu') panggil({ judul: 'Pengemudi ditemukan', html: `${muka(o.nama, 'raksasa').replace('<span', '<span data-pasangan')}<p class="pbesar">${esc(o.nama)} menuju ke Anda</p><p data-rating></p><p>Plat motor</p><p class="pplat">${esc(o.plat)}</p><p>Cocokkan plat motornya sebelum naik.</p>`, teks: `${o.nama} menuju ke Anda. Plat ${o.plat}.`, detik: 30 }), mukaPasangan(o);
    else if (a.status !== 'menunggu' && o.status === 'menunggu') panggil({ judul: 'Mencari pengemudi lain', html: '<p>Pengemudi tadi tidak jadi menjemput. Pesanan Anda masih berjalan.</p>', teks: 'Pengemudi tadi tidak jadi menjemput. Pesanan Anda masih berjalan.' });
    else if (a.status === 'dijemput' && o.status === 'diantar') { bunyi(); kabar('Perjalanan dimulai. Selamat jalan.'); }
  } else if (!o) {
    const r = D.riwayat.find(x => x.id === a.id); if (!r) return; baruSaja = null;
    if (r.status === 'selesai') panggil({ judul: 'Sudah sampai', html: `<p>Terima kasih sudah memakai Umma.</p><p>Bayar tunai</p><p class="pplat">${rp(r.ongkos)}</p>${D.setelan.poin_aktif && r.ongkos >= D.setelan.poin_tiap ? `<p>Anda dapat ${Math.floor(r.ongkos / D.setelan.poin_tiap)} poin.</p>` : ''}`, teks: `Bayar tunai ${rp(r.ongkos)}.`, detik: 5 });
    else panggil({ judul: 'Pesanan dibatalkan', html: `<p>${r.batal_oleh === 'pengelola' ? 'Pengelola Umma membatalkan pesanan ini.' : 'Pesanan ini sudah dibatalkan.'}</p>`, teks: 'Buka Umma untuk memesan lagi.', merah: true });
  }
}
// himbauan latihan, tampil sampai Umma mulai beroperasi 2 Januari 2027 supaya pesanan latihan tidak bercampur dengan yang asli
const ajakLatihan = () => Date.now() + selisih >= Date.parse('2027-01-02T00:00:00+07:00') ? '' : `<div class="job on"><h2 style="margin:0">Latihan dulu sebelum 2 Januari</h2><p style="margin:0">Coba terima dan selesaikan pesanan memakai HP lain sebagai penumpang.</p><ol style="margin:0;padding-left:22px">
  <li>Di HP lain, masuk dengan akun <strong>penumpang</strong>. Nomornya harus berbeda dari nomor Anda.</li><li>Di HP ini, tekan <strong>Saya siap</strong>.</li><li>Dari HP penumpang, buat satu pesanan.</li><li>Di HP ini, tekan <strong>Ambil</strong>, lalu <strong>Sudah dijemput</strong>, lalu <strong>Selesai</strong>.</li></ol>
  <p class="mute" style="margin:0">Cocokkan nama penumpangnya dan ambil hanya pesanan latihan Anda sendiri. Pesanan latihan tidak perlu dibayar.</p></div>`;
function layarPengemudi() {
  const p = D.profil, o = D.aktif, ada = new Set(D.tunggu.map(x => x.id));
  const baru = p.siap && !o ? D.tunggu.find(x => !kenal?.has(x.id)) : null;
  if (D !== saldoUntuk) { saldoUntuk = D; muatSaldo(); if (!o) muatNilai(); }
  if (panggilan?.id && (o || !p.siap || !ada.has(panggilan.id))) { const hilang = !o && p.siap; tutupPanggilan(); if (hilang) kabar('Pesanan tadi sudah tidak tersedia.'); }
  if (baru && !panggilan) panggil({ id: baru.id, judul: 'Pesanan baru', html: `<p class="pplat">${rp(baru.ongkos)}</p><p>Jemput</p><p class="pbesar">${esc(baru.a_nama)}</p><p>Antar ke</p><p class="pbesar">${esc(baru.b_nama)}</p><p>${esc(baru.nama)}, ${kmt(baru.meter)}</p>`, teks: `${baru.a_nama} ke ${baru.b_nama}, ${rp(baru.ongkos)}`, tombol: tbl('ambil', baru.id, 'Ambil', 'pambil'), tutup: 'Lewati', detik: 60 });
  kenal = p.siap ? new Set([...[...(kenal || [])].filter(x => ada.has(x)), ...(panggilan?.id ? [panggilan.id] : []), ...(o ? [o.id] : [])]) : null; isi.className = '';
  const cap = 'kemudi' + JSON.stringify([o, D.tunggu.map(x => [x.id, menit(x.dibuat)]), p.siap, p.wilayah, D.hari, !!G, audio?.state, push, saldoKu, gps]); if (layar === cap) return; layar = cap;
  if (o) {
    const naik = o.status === 'dijemput', t = naik ? [o.ax, o.ay] : [o.bx, o.by_];
    isi.innerHTML = `${petaHtml('rmap', '32vh', 'Rute pesanan', 'penuh')}<div class="row" style="flex-wrap:nowrap;justify-content:flex-start;margin-top:16px">${muka(o.nama, 'besar').replace('<span', '<span data-pasangan')}<span><h1 style="margin:0">${naik ? 'Jemput ' : 'Antar '}${esc(o.nama)}</h1><span data-rating></span></span></div><div class="job on">${rute(o)}${o.patokan ? `<p>Patokan: <strong>${esc(o.patokan)}</strong></p>` : ''}<div class="row"><span>Tunai</span><b class="rp">${rp(o.ongkos)}</b></div></div>${ketGPS()}
      <div class="dua"><a class="alt" href="https://www.google.com/maps/dir/?api=1&destination=${keLatLon(...t)}&travelmode=two-wheeler" target="_blank" rel="noopener">Buka Google Maps</a>${o.hp ? `<a class="alt" href="${wa(o.hp)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div>
      <p>${naik ? tbl('diantar', o.id, 'Sudah dijemput', 'go') : tbl('selesai', o.id, 'Selesai, ongkos diterima', 'go')}</p><div class="dua">${naik ? tbl('lepas', o.id, 'Lepas pesanan', 'alt') : ''}${o.bantuan && !o.ditangani ? '<strong class="late">Pengelola sudah diberi tahu.</strong>' : tbl('bantuan', o.id, 'Minta bantuan', 'sos')}</div>`;
    petaRute(o, 'rmap'); mukaPasangan(o); return;
  }
  isi.innerHTML = `<div class="row" style="margin-top:20px"><div><strong>${D.hari.n} perjalanan hari ini</strong><br><span class="mute">Ongkos ${rp(D.hari.rp)}</span></div>${blokirPengemudi() ? '' : tbl(p.siap ? 'istirahat' : 'siap', 0, p.siap ? 'Istirahat' : 'Saya siap', p.siap ? 'alt' : 'go').replace('class="go"', 'class="go" style="width:auto"')}</div>${blokirPengemudi() ? '' : ajakLatihan()}<div id="nilai"></div>`
    + (saldoKu?.blokir ? '<h1>Akun diblokir 1 bulan</h1><p>Rata-rata rating Anda bintang 1. Setelah masa blokir selesai, rating dihitung dari awal lagi. Hubungi pengelola Umma kalau ini keliru.</p><div id="kurang"></div>' : blokirPengemudi() ? '<h1>Akun diblokir</h1><p>Masa aktif sudah habis. Perpanjang di bagian bawah halaman ini.</p><div id="kurang"></div>' : !p.siap ? '<h1>Anda sedang istirahat</h1><p>Tekan <strong>Saya siap</strong> untuk melihat pesanan.</p><div id="kurang"></div>'
      : `<h1>${D.tunggu.length ? D.tunggu.length + ' pesanan menunggu' : 'Belum ada pesanan'}</h1>${ketPush('Notifikasi menyala. Pesanan tetap masuk walau Umma ditutup atau layar HP mati.')}${ketGPS()}<p>Pastikan volume HP penuh. Bunyi paling keras kalau Umma tetap terbuka.</p>${audio?.state === 'running' ? '' : '<p class="late">Suara belum menyala. Tekan Coba bunyi.</p>'}${tbl('coba', 0, 'Coba bunyi', 'alt')}` + D.tunggu.map(x => `<div class="job"><div class="row"><span>${esc(x.nama)}, ${menit(x.dibuat)} menit lalu</span><b class="rp">${rp(x.ongkos)}</b></div>${rute(x)}${tbl('ambil', x.id, 'Ambil', 'go')}</div>`).join('')) + `<div id="fotosaya"></div>${barKota()}<h2>Masa aktif</h2>${kotakSaldo() || '<p class="mute">Iuran sedang tidak berlaku.</p>'}`;
  gambarNilai(); fotoSopir();
  if (!p.siap) berkasKurang(p);
}

/* ---------- pengelola ---------- */
let daftarAkun = [];
const pilihKota = () => `<label style="max-width:320px">Kota di peta<select id="kkota">${pilihanKota(kota)}</select></label>`;
function layarKelola() {
  if (layar !== 'kelola' + tab) {
    layar = 'kelola' + tab; isi.className = 'lebar';
    isi.innerHTML = `<div class="tabs">${[['pesanan', 'Pesanan'], ['rekap', 'Rekap'], ['saldo', 'Saldo'], ['akun', 'Akun'], ['siaran', 'Siaran'], ['atur', 'Tarif dan tempat']].map(([k, n]) => `<button data-tab="${k}" aria-pressed="${k === tab}">${n}<span id="n${k}"></span></button>`).join('')}</div>` + {
      siaran: `<h2>Kirim siaran</h2><form id="fsi" style="max-width:520px"><label>Untuk<select id="si1"><option value="semua">Semua penumpang dan pengemudi</option><option value="penumpang">Penumpang saja</option><option value="pengemudi">Pengemudi saja</option></select></label><label>Judul<input id="si2" minlength="3" maxlength="60" placeholder="Misalnya: Promo awal tahun" required></label><label>Isi<textarea id="si3" minlength="3" maxlength="300" rows="4" placeholder="Pengumuman atau promo singkat" required></textarea><span class="mute" id="si5">0 dari 300 huruf</span></label><label>Tampil selama<select id="si4"><option value="1">1 hari</option><option value="3" selected>3 hari</option><option value="7">7 hari</option><option value="14">14 hari</option></select></label><p class="mute">Muncul di bagian atas aplikasi dan sebagai notifikasi di HP yang notifikasinya menyala.</p><button class="go">Kirim siaran</button></form><div id="lsiaran"></div>`,
      pesanan: `<div id="alarm"></div><div id="kusul"></div><div id="ketpush"></div><div class="figs" id="figs"></div>${pilihKota()}${petaHtml('amap', 'min(400px,50vh)', 'Peta pesanan dan pengemudi')}<p class="mute" id="kunci"></p><div id="lokasi"></div><div class="dua" style="margin-top:14px"><input id="q" type="search" aria-label="Cari pesanan" placeholder="Cari nama atau tempat"><select id="flt" aria-label="Saring status"><option value="">Semua hari ini</option><option value="menunggu">Menunggu</option><option value="jalan">Sedang jalan</option><option value="selesai">Selesai</option><option value="batal">Batal</option></select></div><div id="list"></div>`,
      akun: `<div id="lfoto"></div><div class="dua"><input id="qa" type="search" aria-label="Cari akun" placeholder="Cari nama, nomor, atau plat"><select id="fa" aria-label="Saring akun"><option value="menunggu">Menunggu persetujuan</option><option value="aktif">Aktif</option><option value="diblokir">Diblokir</option><option value="ditolak">Ditolak</option><option value="">Semua</option></select></div><p class="mute">Hubungi nomornya lewat WhatsApp dan pastikan orangnya sebelum menyetujui.</p><div id="lakun"></div>`,
      rekap: `<div id="ltukar"></div><label style="max-width:320px">Rentang waktu<select id="rw"><option value="hari">Hari ini</option><option value="minggu">7 hari terakhir</option><option value="bulan">Bulan ini</option><option value="lalu">Bulan lalu</option></select></label><div id="lrekap"></div>`,
      saldo: `<div style="max-width:520px">${tbl('topup', 0, 'Topup saldo manual', 'go')}</div><div id="ltransfer"></div><div id="lsaldo"></div><h2>Pengaturan iuran</h2><form id="fi" style="max-width:520px"><label class="cek"><input id="i1" type="checkbox"><span>Pengemudi wajib membayar iuran. Kalau saldo kurang saat jatuh tempo, akun diblokir otomatis.</span></label><div class="dua"><label>Bintang 5 (Rp)<input id="i2" type="number" min="1000" max="1000000" step="1000" required></label><label>Bintang 4 (Rp)<input id="i5" type="number" min="1000" max="1000000" step="1000" required></label></div><div class="dua"><label>Bintang 3 (Rp)<input id="i6" type="number" min="1000" max="1000000" step="1000" required></label><label>Bintang 2 (Rp)<input id="i7" type="number" min="1000" max="1000000" step="1000" required></label></div><p class="mute">Bintang 1 diblokir 1 bulan.</p><div class="dua"><label>Dibayar setiap (hari)<input id="i3" type="number" min="1" max="90" required></label><label>Rating berlaku setelah (penilaian)<input id="i8" type="number" min="1" max="100" required></label></div><p class="mute">Sebelum jumlah penilaiannya cukup, pengemudi membayar tarif bintang 5.</p><h2 style="margin:6px 0 0">Rekening tujuan iuran</h2><p class="mute" style="margin:0">Tampil di HP pengemudi dengan tombol Salin.</p><div class="dua"><label>Bank<input id="i4b" maxlength="40"></label><label>Nomor rekening<input id="i4" inputmode="numeric" maxlength="25" pattern="[0-9 .\\-]{7,25}" placeholder="Angka saja"></label></div><label>Atas nama<input id="i4n" maxlength="80"></label><button class="go">Simpan iuran</button></form>`,
      atur: `<div class="dua3"><section><h2>Tarif</h2><form id="ft"><label>Ongkos awal (Rp)<input id="t1" type="number" min="0" step="500" required></label><label>Berlaku sampai jarak (meter)<input id="t2" type="number" min="0" step="100" required></label><label>Tambahan tiap 500 meter (Rp)<input id="t3" type="number" min="0" step="100" required></label><label class="cek"><input id="t4" type="checkbox"><span>Umma buka, penumpang bisa memesan</span></label><p class="mute" id="ct"></p><button class="go">Simpan tarif</button></form>
        <h2>Poin penumpang</h2><form id="fpn"><label class="cek"><input id="p1" type="checkbox"><span>Beri poin untuk setiap perjalanan yang selesai</span></label><label>1 poin tiap kelipatan ongkos (Rp)<input id="p2" type="number" min="1000" step="500" required></label><p class="mute">Perubahan berlaku untuk perjalanan berikutnya. Poin lama tidak berubah.</p><button class="go">Simpan poin</button></form>
        <h2>Hadiah tukar poin</h2><div id="lhadiah"></div>${tbl('tambahhadiah', 0, 'Tambah hadiah', 'alt')}</section>
        <section><div id="lusul"></div><h2>Tempat Umma</h2><p class="mute">Ketuk peta, beri nama, lalu simpan. Tempat ini muncul paling atas saat penumpang mencari.</p>${pilihKota()}${petaHtml('tmap', '300px', 'Ketuk untuk menambah tempat')}<form id="fn" style="margin-top:12px"><label>Nama tempat<input id="nt" minlength="2" maxlength="80" placeholder="Misalnya: Gerbang UBBG" required></label><button class="go">Simpan tempat</button></form><div id="ltempat"></div></section></div>` }[tab];
    if ($('kkota')) $('kkota').onchange = e => { layar = ''; const k = e.target.value; e.target.blur(); pakaiKota(k); };
    if (tab === 'pesanan') { am = mk($('amap')); am.fit(KOTA[kota].lihat.map(([x, y]) => [x + KOTA[kota].off, y])); $('q').oninput = $('flt').onchange = daftarPesanan; }
    if (tab === 'saldo') { const s = D.setelan; $('i1').checked = s.iuran_aktif; $('i2').value = s.iuran; $('i3').value = s.iuran_hari; { const k = rekening(s.iuran_info); $('i4b').value = k?.bank || 'BSI'; $('i4').value = k?.no || ''; $('i4n').value = k?.nama || 'Umma Muda Indonesia'; } $('i5').value = s.iuran4; $('i6').value = s.iuran3; $('i7').value = s.iuran2; $('i8').value = s.nilai_min; $('fi').onsubmit = e => { e.preventDefault(); const a = { p_aktif: $('i1').checked, p_iuran: +$('i2').value, p_hari: +$('i3').value, p_info: $('i4').value.trim() ? `${$('i4b').value.trim()} ${$('i4').value.replace(/\D/g, '')} a.n. ${$('i4n').value.trim()}` : '' }, b = { p_4: +$('i5').value, p_3: +$('i6').value, p_2: +$('i7').value, p_min: +$('i8').value }; jalankan(async () => { await rpc('atur_bintang', b); await rpc('atur_iuran', a); }).then(ok => ok && kabar('Pengaturan iuran tersimpan.')); }; }
    if (tab === 'rekap') $('rw').onchange = muatRekap;
    if (tab === 'siaran') { let kunci = crypto.randomUUID(); $('si3').oninput = () => { $('si5').textContent = `${$('si3').value.length} dari 300 huruf`; };
      $('fsi').onsubmit = async e => { e.preventDefault(); const a = { p_sasaran: $('si1').value, p_judul: $('si2').value, p_isi: $('si3').value, p_hari: +$('si4').value, p_kunci: kunci }, n = jumlahSiaran ? (a.p_sasaran === 'pengemudi' ? 0 : jumlahSiaran.penumpang) + (a.p_sasaran === 'penumpang' ? 0 : jumlahSiaran.pengemudi) : null;
        if (!await tanya(`Kirim "${a.p_judul.trim()}" ke ${SASARAN[a.p_sasaran].toLowerCase()}${n === null ? '' : ` (${n} akun)`}?`)) return;
        if (await jalankan(() => rpc('kirim_siaran', a))) { kunci = crypto.randomUUID(); $('fsi').reset(); $('si5').textContent = '0 dari 300 huruf'; kabar('Siaran terkirim.'); muatSiaran(); } }; }
    if (tab === 'akun') { let t; $('qa').oninput = () => { clearTimeout(t); t = setTimeout(muatAkun, 300); }; $('fa').onchange = muatAkun; }
    if (tab === 'atur') {
      const s = D.setelan; $('t1').value = s.dasar; $('t2').value = s.dasar_meter; $('t3').value = s.tambah; $('t4').checked = s.buka;
      const c = () => { const h = m => +$('t1').value + Math.ceil(Math.max(0, m - $('t2').value) / 500) * $('t3').value; $('ct').textContent = `Contoh: 1 km ${rp(h(1000))}, 3 km ${rp(h(3000))}, 8 km ${rp(h(8000))}`; }; c(); $('ft').oninput = c;
      $('ft').onsubmit = e => { e.preventDefault(); const a = { p_dasar: +$('t1').value, p_dasar_meter: +$('t2').value, p_tambah: +$('t3').value, p_buka: $('t4').checked }; jalankan(() => rpc('atur_setelan', a)).then(ok => ok && kabar('Tarif tersimpan.')); };
      $('p1').checked = s.poin_aktif; $('p2').value = s.poin_tiap; $('fpn').onsubmit = e => { e.preventDefault(); const a = { p_aktif: $('p1').checked, p_tiap: +$('p2').value }; jalankan(() => rpc('atur_poin', a)).then(ok => ok && kabar('Pengaturan poin tersimpan.')); };
      tm = mk($('tmap'), (x, y) => { tm.titik = { x: Math.round(x), y: Math.round(y) }; gambarTempat(); if (!$('nt').value) $('nt').focus(); });
      $('fn').onsubmit = e => { e.preventDefault(); if (!tm.titik) return kabar('Ketuk dulu letaknya di peta.'); const a = { p_nama: $('nt').value, p_x: tm.titik.x, p_y: tm.titik.y }; jalankan(() => rpc('tambah_tempat', a)).then(ok => { if (ok) { tm.titik = null; $('nt').value = ''; gambarTempat(); kabar('Tempat tersimpan.'); } }); };
    }
  }
  cekDaftarUlang(); cekTransfer(); cekTukar(); cekFoto(); cekUsulan(); { const n = D.baru + daftarFoto.length; $('nakun').textContent = n ? ` (${n})` : ''; }
  if (tab === 'pesanan') {
    const P = D.pesanan, hitung = (...s) => P.filter(o => s.includes(o.status)).length, minta = P.filter(o => o.bantuan), kunci = new Set(minta.map(o => o.id));
    if (kenal && minta.some(o => !kenal.has(o.id))) { const b = minta.find(o => !kenal.has(o.id)); panggil({ judul: 'Ada yang minta bantuan', html: `<p class="pbesar">${esc(b.nama)}</p>${rute(b)}<p>Pengemudi ${esc(b.pengemudi || '-')}</p>`, teks: 'Buka halaman pengelola sekarang.', tutup: 'Lihat', merah: true, detik: 60 }); } kenal = kunci;
    $('ketpush').innerHTML = push === 'aktif' ? '' : ketPush(''); $('alarm').innerHTML = minta.map(o => `<div class="alarm"><span><strong>Minta bantuan: ${esc(o.nama)}</strong>${o.hp ? `, <a href="${wa(o.hp)}" target="_blank" rel="noopener">${esc(o.hp)}</a>` : ''}<br>Pengemudi ${esc(o.pengemudi || '-')}${o.pengemudi_hp ? `, <a href="${wa(o.pengemudi_hp)}" target="_blank" rel="noopener">${esc(o.pengemudi_hp)}</a>` : ''}</span>${tbl('tangani', o.id, 'Sudah ditangani', '')}</div>`).join('');
    $('figs').innerHTML = [[hitung('menunggu'), 'menunggu'], [hitung('dijemput', 'diantar'), 'sedang jalan'], [hitung('selesai'), 'selesai hari ini'], [hitung('batal'), 'dibatalkan hari ini'], [rp(P.filter(o => o.status === 'selesai').reduce((s, o) => s + o.ongkos, 0)), 'ongkos hari ini']].map(f => `<div><b>${f[0]}</b>${f[1]}</div>`).join('');
    gambarPeta(); muatLokasi();
    if (!$('list').contains(document.activeElement)) daftarPesanan();
  }
  if (tab === 'akun') muatAkun();
  if (tab === 'rekap') muatRekap();
  if (tab === 'siaran') muatSiaran();
  if (tab === 'saldo') muatSaldoSemua();
  if (tab === 'atur') { $('ltempat').innerHTML = D.tempat.filter(t => kotaDari(t.x) === kota).map(t => `<div class="row" style="border-bottom:1px solid var(--line);padding:6px 0"><span>${esc(t.n)}</span>${tbl('hapustempat', t.id, 'Hapus', 'alt')}</div>`).join(''); gambarTempat(); }
}
let sopir = [], lokasiAkhir = 0; const LAMA = 180000, keTitik = L => L.map(([a, b]) => { const p = keXY(a, b); return [p.x, p.y]; });
function gambarPeta() {
  if (!G || !am || layar !== 'kelolapesanan') return; const J = D.pesanan.filter(o => ['menunggu', 'dijemput', 'diantar'].includes(o.status) && kotaDari(o.ax) === kota), S = sopir.filter(d => d.wilayah === kota);
  am.rs = [...J.filter(o => o.status !== 'menunggu').map(o => ({ L: path({ x: o.ax, y: o.ay }, { x: o.bx, y: o.by_ }).L })), ...S.filter(d => d.jejak.length > 1).map(d => ({ L: keTitik(d.jejak), c: '#1d6b57' }))];
  am.ps = [...J.map(o => ({ x: o.ax, y: o.ay, t: o.nama[0].toUpperCase(), c: o.status === 'menunggu' ? '#f2b705' : '#a3195b', i: o.status === 'menunggu' ? '#2a0f1d' : '#fff' })), ...S.filter(d => d.lat != null).map(d => ({ ...keXY(d.lat, d.lon), t: d.nama[0].toUpperCase(), c: Date.now() + selisih - new Date(d.waktu) > LAMA ? '#7a7378' : '#1d6b57' }))]; am.draw();
}
async function muatLokasi() {
  if (Date.now() - lokasiAkhir < 4000) return; lokasiAkhir = Date.now(); try { sopir = await rpc('lokasi_pengemudi'); } catch { return; } const e = $('lokasi'); if (!e) return; gambarPeta();
  $('kunci').textContent = 'Penanda kuning: menunggu. Merah: sedang dijemput atau diantar. Hijau: lokasi pengemudi, abu-abu kalau sudah lebih dari 3 menit. Garis merah: rute rencana. Garis hijau: jalan yang sudah dilalui.';
  e.innerHTML = `<h2>Pengemudi yang sedang bekerja</h2>${sopir.map(d => { const m = d.waktu ? menit(d.waktu) : null; return `<div class="row sopir"><span><strong>${esc(d.nama)}</strong> <span class="mute">${esc(d.plat)}, ${namaKota(d.wilayah)}</span><br>${d.status ? NAMA[d.status] : 'Siap, belum membawa penumpang'}<br><span class="${m === null || m > 2 ? 'late' : 'mute'}">${m === null ? 'Lokasi belum diterima' : m < 1 ? 'Lokasi baru saja' : `Lokasi ${m} menit lalu`}</span></span><span class="row">${m === null ? '' : `${tbl('kepeta', d.id, 'Lihat di peta', 'alt')}<a class="alt" href="https://www.google.com/maps/search/?api=1&query=${+d.lat},${+d.lon}" target="_blank" rel="noopener">Google Maps</a>`}</span></div>`; }).join('') || '<p class="mute">Tidak ada pengemudi yang sedang siap.</p>'}`;
}
setInterval(() => { if (D && layar === 'kelolapesanan' && !document.hidden) muatLokasi(); }, 10000);
async function lihatRute(id) {
  const o = D.pesanan.find(x => x.id === +id); if (!o || !await pakaiKota(kotaDari(o.ax))) return; let L; try { L = await rpc('jejak_pesanan', { p_id: +id }); } catch (e) { return kabar(e.message); }
  const d = $('gambar'), a = { x: o.ax, y: o.ay }, b = { x: o.bx, y: o.by_ }, R = path(a, b).L, J = keTitik(L);
  d.innerHTML = `<h2>${esc(o.pengemudi || 'Tanpa pengemudi')}, ${jam(o.dibuat)}</h2><p>${esc(o.a_nama)} ke ${esc(o.b_nama)}</p>${petaHtml('jmap', '46vh', 'Rute perjalanan')}<p class="mute">Merah: rute rencana. ${J.length > 1 ? 'Hijau: jalan yang dilalui pengemudi.' : 'Jejak pengemudi tidak tercatat, biasanya karena Umma tidak terbuka di HP-nya atau GPS mati.'}</p><button class="go">Tutup</button>`;
  d.querySelector('.go').onclick = () => d.close(); d.showModal(); const m = mk($('jmap')); m.rs = [{ L: R }, ...(J.length > 1 ? [{ L: J, c: '#1d6b57' }] : [])]; m.ps = AB(a, b); m.fit([...R, ...J]);
}
// siaran: pengumuman singkat dari pengelola
const SASARAN = { semua: 'Semua', penumpang: 'Penumpang', pengemudi: 'Pengemudi' }; let jumlahSiaran = null;
async function muatSiaran() { let r; try { r = await rpc('daftar_siaran'); } catch (e) { return kabar(e.message); } jumlahSiaran = r; const e = $('lsiaran'); if (!e) return;
  e.innerHTML = `<h2>Siaran terakhir</h2>${r.siaran.map(x => `<div class="job ${x.tayang ? 'on' : ''}"><div class="row"><strong>${esc(x.judul)}</strong><span class="tag">${SASARAN[x.sasaran]}</span></div><p style="margin:0;white-space:pre-line">${esc(x.isi)}</p><span class="mute">Dikirim ${tgl(x.dibuat)} ${jam(x.dibuat)}. ${x.tayang ? `Tampil sampai ${tgl(x.sampai)} ${jam(x.sampai)}` : 'Sudah tidak tampil'}</span>${x.tayang ? tbl('hentikansiaran', x.id, 'Hentikan', 'alt') : ''}</div>`).join('') || '<p class="mute">Belum ada siaran.</p>'}`; }
const ingat = { baca: k => { try { return localStorage.getItem(k); } catch { return null; } }, tulis: (k, v) => { try { localStorage.setItem(k, v); } catch { } } }, ditutup = new Set((ingat.baca('siaranTutup') || '').split(',').filter(Boolean)); let siaranKu = [], siaranAkhir = 0;
async function cekSiaran() { if (Date.now() - siaranAkhir < 45000) return gambarSiaran(); siaranAkhir = Date.now(); try { siaranKu = await rpc('siaran_saya') || []; } catch { return; } gambarSiaran(); }
function gambarSiaran() { const e = $('siaran'), L = D?.profil && D.profil.peran !== 'pengelola' ? siaranKu.filter(x => !ditutup.has(String(x.id))).slice(0, 3) : []; e.hidden = !L.length; const h = L.map(x => `<div><strong>${esc(x.judul)}</strong><p>${esc(x.isi)}</p><button type="button" class="alt" data-tutupsiaran="${x.id}">Tutup</button></div>`).join(''); if (e.dataset.h !== h) { e.dataset.h = h; e.innerHTML = h; } }
$('siaran').onclick = e => { const b = e.target.closest('[data-tutupsiaran]'); if (!b) return; ditutup.add(b.dataset.tutupsiaran); ingat.tulis('siaranTutup', [...ditutup].slice(-50).join()); gambarSiaran(); };
let daftarUsulan = [];
// penumpang lain yang mengetuk titik berdekatan memperkuat bahwa letaknya benar
function sepakat(t) { const L = daftarUsulan.filter(x => x.id !== t.id && x.oleh !== t.oleh && Math.hypot(x.x - t.x, x.y - t.y) <= 60), n = new Set(L.map(x => x.oleh)).size, nama = [...new Set(L.map(x => x.n))].filter(x => x !== t.n).slice(0, 3);
  return n ? `<strong>${n} penumpang lain memakai titik yang sama.${nama.length ? ' Disebut juga: ' + esc(nama.join(', ')) + '.' : ''}</strong>` : '<span class="mute">Baru dipakai 1 penumpang.</span>'; }
async function cekUsulan() {
  try { daftarUsulan = await rpc('daftar_usulan'); } catch { return; } if ($('natur')) $('natur').textContent = daftarUsulan.length ? ` (${daftarUsulan.length})` : ''; { const k = $('kusul'); if (k) k.innerHTML = daftarUsulan.length ? `<div class="job on"><div class="row"><strong>${daftarUsulan.length} titik baru dari penumpang perlu diperiksa</strong><button type="button" class="go" style="width:auto" data-ketempat="1">Periksa</button></div></div>` : ''; if (k) k.onclick = v => { if (v.target.closest('[data-ketempat]')) document.querySelector('[data-tab=atur]').click(); }; }
  const e = $('lusul'); if (!e || e.contains(document.activeElement)) return;
  e.innerHTML = daftarUsulan.length ? `<h2>Titik baru dari penumpang</h2><p class="mute">Titik ini diketuk penumpang saat memesan. Buka Google Maps untuk mencocokkan nama dan letaknya, perbaiki namanya kalau perlu, lalu simpan. <strong>Untuk semua</strong>: bisa dicari semua penumpang, cocok untuk kos, warung, dan kampus. <strong>Penumpang ini saja</strong>: cocok untuk rumah. Titiknya tetap tersimpan dan tetap terlihat pengemudi yang menjemputnya.</p>${daftarUsulan.map(t => `<div class="job on"><label>Nama tempat<input id="u${t.id}" maxlength="80" value="${esc(t.n)}"></label><span class="mute">Dari ${esc(t.oleh)}${G && kotaDari(t.x) === kota ? '. Di peta sekarang: ' + esc(label(t.x, t.y)) : '. Kota: ' + namaKota(kotaDari(t.x))}</span>${sepakat(t)}<div class="dua">${tbl('lihatusul', t.id, 'Peta Umma', 'alt')}<a class="alt" href="https://www.google.com/maps/search/?api=1&query=${keLatLon(t.x, t.y)}" target="_blank" rel="noopener">Google Maps</a></div><div class="dua">${tbl('usultidak', t.id, 'Penumpang ini saja', 'alt')}${tbl('usulya', t.id, 'Untuk semua', 'go')}</div></div>`).join('')}` : ''; gambarTempat();
}
function gambarTempat() { if (!tm) return; tm.ps = [...daftarUsulan.filter(t => kotaDari(t.x) === kota).map(t => ({ x: t.x, y: t.y, t: '?', c: '#f2b705', i: '#2a0f1d' })), ...D.tempat.filter(t => kotaDari(t.x) === kota).map(t => ({ x: t.x, y: t.y, t: t.n[0].toUpperCase(), c: '#a3195b' })), ...(tm.titik ? [{ ...tm.titik, t: '+', c: '#1d6b57' }] : [])]; tm.draw(); }
function daftarPesanan() {
  const q = $('q').value.trim().toLowerCase(), f = $('flt').value;
  $('list').innerHTML = D.pesanan.filter(o => (!f || (f === 'jalan' ? ['dijemput', 'diantar'].includes(o.status) : o.status === f)) && (!q || [o.nama, o.a_nama, o.b_nama, o.pengemudi].join(' ').toLowerCase().includes(q))).map(o => {
    const tunggu = o.status === 'menunggu', lama = tunggu && menit(o.dibuat) >= 5, ajak = encodeURIComponent(`Ada penumpang menunggu di Umma: ${o.a_nama} ke ${o.b_nama}, ${rp(o.ongkos)}. Ambil di aplikasi: ${location.origin}${location.pathname}`);
    return `<div class="ord"><span>${jam(o.dibuat)}</span><div><strong>${esc(o.nama)}</strong>, ${rp(o.ongkos)}, ${kmt(o.meter)}<br><span class="mute">${esc(o.a_nama)} ke ${esc(o.b_nama)}<br>${namaKota(kotaDari(o.ax))}</span>${o.hp ? `<br><a href="${wa(o.hp)}" target="_blank" rel="noopener">${esc(o.hp)}</a>` : ''}</div><div><span class="tag ${o.status}">${NAMA[o.status]}</span>${lama ? `<br><span class="late">Sudah ${menit(o.dibuat)} menit</span>` : ''}${o.pengemudi ? `<br>${esc(o.pengemudi)}` : ''}</div><div style="display:grid;gap:6px">${tunggu ? `<select data-tunjuk="${o.id}" aria-label="Tunjuk pengemudi untuk ${esc(o.nama)}"><option value="">${siapDi(o).length ? 'Tunjuk pengemudi' : 'Tidak ada yang siap'}</option>${siapDi(o).map(d => `<option value="${esc(d.id)}">${esc(d.nama)}</option>`).join('')}</select>${lama ? `<a class="alt" href="https://wa.me/?text=${ajak}" target="_blank" rel="noopener">Kirim ke grup WA</a>` : ''}` : ''}${o.pengemudi ? tbl('rute', o.id, 'Lihat rute', 'alt') : ''}${['menunggu', 'dijemput', 'diantar'].includes(o.status) ? tbl('batalkelola', o.id, 'Batalkan', 'alt') : ''}</div></div>`; }).join('') || '<p class="tengah">Tidak ada pesanan.</p>';
}
const siapDi = o => D.pengemudi.filter(d => d.wilayah === kotaDari(o.ax));
const tglWIB = (g = 0) => new Date(Date.now() + selisih + 7 * 3600e3 + g * 864e5).toISOString().slice(0, 10);
const tabel = (kepala, baris, kosong) => baris.length ? `<div class="gulung"><table><thead><tr>${kepala.map((x, i) => `<th${i ? ' class="n"' : ''}>${x}</th>`).join('')}</tr></thead><tbody>${baris.map(x => `<tr>${x.map((y, i) => `<td${i ? ' class="n"' : ''}>${y}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<p class="mute">${kosong}</p>`;
let daftarSaldo = [];
async function muatSaldoSemua() {
  try { const r = await rpc('saldo_daftar'), e = $('lsaldo'); if (!e) return; daftarSaldo = r.pengemudi; const b = r.pengemudi.filter(d => d.tunggak).length;
    e.innerHTML = `<div class="figs tiga">${[[b, 'diblokir karena saldo'], [rp(r.masuk), 'uang masuk bulan ini'], [rp(r.iuran), 'iuran terpotong bulan ini']].map(f => `<div><b>${f[0]}</b>${f[1]}</div>`).join('')}</div>
      <h2>Saldo pengemudi</h2>${r.pengemudi.map(d => `<div class="job ${d.tunggak || d.blokir ? 'tunggak' : ''}"><div class="row"><span><strong>${esc(d.nama)}</strong><br><span class="mute">${esc(d.plat)}</span><br><span class="bintang">${'★'.repeat(d.bintang)}</span> <span class="mute">${rp(d.iuran)} tiap ${D.setelan.iuran_hari} hari</span></span><b class="rp">${rp(d.saldo)}</b></div><div class="row"><span>${d.blokir ? `<strong>Diblokir karena rating</strong><br>sampai ${tglJam(d.blokir)}` : d.tunggak ? '<strong>Diblokir, saldo kurang</strong>' : d.jatuh ? `Aktif sampai <strong>${tglJam(aktifSampai(d.jatuh, d.saldo, d.iuran, D.setelan.iuran_hari))}</strong><br><span class="mute">${sisaWaktu(aktifSampai(d.jatuh, d.saldo, d.iuran, D.setelan.iuran_hari))} lagi</span>` + (d.saldo < d.iuran ? `<br><span class="late">Kurang ${rp(d.iuran - d.saldo)}</span>` : '') : ''}</span><span class="row">${d.blokir ? tbl('bukablokir', d.id, 'Buka blokir', 'alt') : ''}${tbl('isisaldo', d.id, 'Isi saldo', 'go').replace('class="go"', 'class="go" style="width:auto"')}</span></div></div>`).join('') || '<p class="mute">Belum ada pengemudi aktif.</p>'}
      <h2>Catatan terakhir</h2>${tabel(['Pengemudi', 'Jumlah', 'Sisa'], r.kas.map(k => [`<strong>${esc(k.nama)}</strong><br><span class="mute">${JENIS[k.jenis]}, ${tgl(k.waktu)} ${jam(k.waktu)}${k.catatan ? ', ' + esc(k.catatan) : ''}</span>`, plus(k.jumlah), rp(k.sisa)]), 'Belum ada catatan.')}`;
  } catch (e) { kabar(e.message); }
}
function formLapor() {
  const s = saldoKu, d = $('gambar'); if (!s) return; const M = [1, 2, 4], lama = n => s.hari === 7 ? `${n} minggu` : `${n * s.hari} hari`;
  d.innerHTML = `<h2>Perpanjang masa aktif</h2><form id="fl2"><label>Lama perpanjangan<select id="t6">${M.map(n => `<option value="${n}">${lama(n)}</option>`).join('')}</select></label><div class="fare"><span>Jumlah transfer</span><b class="rp" id="t5"></b></div><div id="t8"></div>${kotakRekening(s.info)}<label>Upload bukti transfer<input id="t7" type="file" accept="image/*" required><span class="mute">Foto atau tangkapan layar. Jumlah dan tanggalnya harus terbaca.</span></label><button class="go">Kirim bukti</button><button type="button" class="alt" id="t9">Tutup</button></form>
    <details class="lipat"><summary>Iuran menurut rating</summary>${s.tarif.map((x, i) => `<div class="row"><span>${'★'.repeat(5 - i)}${s.bintang === 5 - i ? ' <strong>(Anda)</strong>' : ''}</span><strong>${rp(x)}</strong></div>`).join('')}<div class="row"><span>★</span><strong>Diblokir 1 bulan</strong></div></details>
    ${s.kas.length ? `<details class="lipat"><summary>Saldo dan riwayat pembayaran</summary><div class="row"><span>Sisa saldo</span><strong>${rp(s.saldo)}</strong></div>${s.kas.map(k => `<div class="row"><span>${JENIS[k.jenis]}<br><span class="mute">${tgl(k.waktu)}</span></span><strong>${plus(k.jumlah)}</strong></div>`).join('')}</details>` : ''}`;
  const hitung = () => { const n = $('t6').value * s.iuran; $('t5').textContent = rp(n); $('t8').innerHTML = `<button type="button" class="alt" style="width:100%" data-salin="${n}">Salin jumlah</button>`; }; $('t6').onchange = hitung; hitung(); $('t9').onclick = () => d.close();
  $('fl2').onsubmit = async e => { e.preventDefault(); const b = $('fl2').querySelector('.go'), n = 'bukti-' + crypto.randomUUID(), jumlah = $('t6').value * s.iuran; b.disabled = true; b.textContent = 'Mengirim…';
    try { await unggah({ [n]: await kecilkan($('t7').files[0], 1600) }, false); if (await jalankan(() => rpc('lapor_transfer', { p_jumlah: jumlah, p_bukti: n }))) { d.close(); kabar('Bukti terkirim. Tunggu pengelola memeriksanya.'); return; } } catch (x) { kabar(x.message); } b.disabled = false; b.textContent = 'Kirim bukti'; }; d.showModal();
}
// saldo baru bertambah setelah pengelola mencentang bahwa dananya sudah masuk
function formTransfer(id) {
  const t = daftarTransfer.find(x => x.id === +id), d = $('gambar'); if (!t) return;
  d.innerHTML = `<h2>${esc(t.nama)}, ${rp(t.jumlah)}</h2><form id="ft2"><p>${t.catatan ? esc(t.catatan) + '<br>' : ''}<span class="mute">Dikirim ${tgl(t.waktu)} ${jam(t.waktu)}</span></p><div id="cbukti" class="bukti">${t.bukti ? 'Membuka bukti…' : 'Tanpa bukti transfer.'}</div><p>Buka mutasi rekening Umma dulu. Cocokkan dengan bukti ini, karena gambar bukti bisa dipalsukan.</p><label class="cek"><input type="checkbox" id="c1"><span><strong>Dana ${rp(t.jumlah)} sudah masuk ke rekening.</strong>${t.tunggak ? ' Akun pengemudi aktif lagi kalau saldonya cukup.' : ''}</span></label><button class="go" id="c2" disabled>Terima dan tambah saldo</button><label>Kalau dana tidak ada, tulis alasannya<input id="c3" maxlength="120" placeholder="Misalnya: dana belum masuk"></label><button type="button" class="alt" id="c4">Tolak laporan</button><button type="button" class="alt" id="c5">Tutup</button></form>`;
  $('c1').onchange = () => { $('c2').disabled = !$('c1').checked; }; $('c5').onclick = () => d.close();
  const putus = (masuk, teks) => jalankan(() => rpc('putus_transfer', { p_id: t.id, p_masuk: masuk, p_alasan: masuk ? '' : $('c3').value })).then(ok => { if (ok) { d.close(); kabar(teks); } });
  $('ft2').onsubmit = e => { e.preventDefault(); if ($('c1').checked) putus(true, `Saldo ${t.nama} bertambah ${rp(t.jumlah)}.`); }; $('c4').onclick = () => putus(false, 'Laporan ditolak. Pengemudi diberi tahu.'); d.showModal();
  if (t.bukti) ambilGambar(`${t.pengemudi}/${t.bukti}.jpg`).then(u => { const e = $('cbukti'); if (e) e.innerHTML = u ? `<a href="${u}" target="_blank" rel="noopener"><img src="${u}" alt="Bukti transfer"></a>` : 'Bukti belum bisa dibuka. Tutup lalu coba lagi.'; });
}
let daftarTransfer = []; const sudahTransfer = new Set();
async function cekTransfer() { try { daftarTransfer = await rpc('daftar_transfer'); } catch { return; } if ($('nsaldo')) $('nsaldo').textContent = daftarTransfer.length ? ` (${daftarTransfer.length})` : ''; const e = $('ltransfer'); if (e) e.innerHTML = daftarTransfer.length ? `<h2>Transfer yang perlu diperiksa</h2>${daftarTransfer.map(t => `<div class="job on"><div class="row"><span><strong>${esc(t.nama)}</strong>${t.tunggak ? ' <span class="late">diblokir</span>' : ''}<br><span class="mute">Dikirim ${tgl(t.waktu)} ${jam(t.waktu)}</span></span><b class="rp">${rp(t.jumlah)}</b></div>${tbl('periksatransfer', t.id, 'Periksa', 'go')}</div>`).join('')}` : '';
  const x = daftarTransfer.find(t => !sudahTransfer.has(t.id)); if (x && !panggilan && !$('gambar').open) { daftarTransfer.forEach(t => sudahTransfer.add(t.id)); panggil({ judul: 'Ada bukti transfer', html: `<p class="pbesar">${esc(x.nama)}</p><p class="pplat">${rp(x.jumlah)}</p><p>Cek dulu apakah dananya sudah masuk ke rekening.</p>`, teks: `${x.nama} mengirim bukti transfer ${rp(x.jumlah)}.`, tombol: '<button type="button" data-ketab="saldo">Periksa di menu Saldo</button>', tutup: 'Nanti', detik: 6 }); } }
// topup manual: pengelola mencari pengemudinya dulu, lalu mencatat uang yang sudah diterima
function formTopup() {
  const d = $('gambar'), kunci = crypto.randomUUID(); if (!daftarSaldo.length) return kabar('Belum ada pengemudi aktif, atau daftarnya masih dimuat.');
  d.innerHTML = `<h2>Topup saldo manual</h2><form id="ftp"><label>Cari pengemudi<input id="tp1" type="search" placeholder="Nama atau plat"></label><label>Pengemudi<select id="tp2" required></select></label><div class="fare"><span>Saldo sekarang</span><b class="rp" id="tp3">–</b></div>
    <label>Jumlah (Rp)<input id="tp4" type="number" inputmode="numeric" min="1000" max="2000000" step="1000" required></label><label>Diterima lewat<select id="tp5"><option>Tunai</option><option>Transfer bank</option><option>Lainnya</option></select></label><label>Catatan (boleh kosong)<input id="tp6" maxlength="90" placeholder="Misalnya: diterima di posko"></label>
    <label class="cek"><input id="tp7" type="checkbox" required><span>Uangnya sudah saya terima.</span></label><button class="go">Tambah saldo</button><button type="button" class="alt" id="tp8">Batal</button></form>`;
  const pilihan = () => daftarSaldo.find(x => x.id === $('tp2').value), tampil = () => { const q = pilihan(); $('tp3').textContent = q ? rp(q.saldo) : '–'; if (q) $('tp4').value = q.iuran; };
  const saring = () => { const c = $('tp1').value.trim().toLowerCase(); $('tp2').innerHTML = '<option value="">Pilih pengemudi</option>' + daftarSaldo.filter(x => `${x.nama} ${x.plat}`.toLowerCase().includes(c)).map(x => `<option value="${esc(x.id)}">${esc(x.nama)}, ${esc(x.plat)}</option>`).join(''); if (c && $('tp2').options.length === 2) $('tp2').selectedIndex = 1; tampil(); };
  $('tp1').oninput = saring; $('tp1').onkeydown = e => { if (e.key === 'Enter') e.preventDefault(); }; $('tp2').onchange = tampil; saring(); $('tp8').onclick = () => d.close();
  $('ftp').onsubmit = async e => { e.preventDefault(); const q = pilihan(), n = +$('tp4').value, c = $('tp6').value.trim(); if (!q) return kabar('Pilih pengemudinya dulu.');
    const a = { p_id: q.id, p_jumlah: n, p_catatan: `Topup manual, ${$('tp5').value}${c ? ', ' + c : ''}`, p_kunci: kunci }; if (!await tanya(`Tambah ${rp(n)} ke saldo ${q.nama}, ${q.plat}?`)) return;
    const b = $('ftp').querySelector('.go'); b.disabled = true; if (await jalankan(() => rpc('isi_saldo', a))) { d.close(); kabar(`Saldo ${q.nama} bertambah ${rp(n)}.`); } else b.disabled = false; };
  d.showModal();
}
function formSaldo(id) {
  const q = daftarSaldo.find(x => x.id === id); if (!q) return; const d = $('gambar'), kunci = crypto.randomUUID();
  d.innerHTML = `<h2>Isi saldo ${esc(q.nama)}</h2><form id="fs"><p class="mute">Catat hanya uang yang sudah Anda terima. Saldo sekarang ${rp(q.saldo)}.</p><label>Jumlah (Rp)<input id="s1" type="number" step="1000" min="-2000000" max="2000000" value="${q.iuran}" required></label><label>Catatan<input id="s2" maxlength="120" placeholder="Misalnya: tunai di posko"></label><p class="mute">Salah catat? Isi angka minus, misalnya -20000.</p><button class="go">Simpan</button><button type="button" class="alt" id="s3">Batal</button></form>`;
  $('s3').onclick = () => d.close(); $('fs').onsubmit = e => { e.preventDefault(); const a = { p_id: id, p_jumlah: +$('s1').value, p_catatan: $('s2').value, p_kunci: kunci }; jalankan(() => rpc('isi_saldo', a)).then(ok => { if (ok) { d.close(); kabar(`Saldo ${q.nama} tercatat.`); } }); }; d.showModal();
}
/* ---------- tukar poin ---------- */
const AMBIL = { alamat: 'Jl. Tgk. Adee No. 4, Doy, Ulee Kareng, Banda Aceh', peta: 'https://maps.app.goo.gl/DEUCS7xTc8w2zy6w5', wa: '6281284701000' };
const luar = (u, t, c = '') => `<a href="${u}" target="_blank" rel="noopener" class="${c}">${t}</a>`;
const caraAmbil = k => `${kota === 'banda' ? '' : '<p class="late">Hadiah baru bisa diambil di Banda Aceh. Poin Anda tetap tersimpan.</p>'}<p><strong>Tempat mengambil hadiah</strong><br>${AMBIL.alamat}<br>Tunjukkan kode dari halaman ini.</p><div class="dua">${luar(AMBIL.peta, 'Buka peta', 'alt')}${luar(`https://wa.me/${AMBIL.wa}?text=${encodeURIComponent('Halo, saya mau mengambil hadiah poin Umma.' + (k ? ' Kode: ' + k : ''))}`, 'Tanya stok', 'alt')}</div><p class="mute">Tanya stok dulu lewat WhatsApp sebelum datang.</p>`;
async function formTukar() {
  let t; try { t = await rpc('tukar_saya'); } catch (e) { return kabar(e.message); } const d = $('gambar'), nanti = t.klaim.filter(k => k.status === 'menunggu'), lama = t.klaim.filter(k => k.status !== 'menunggu');
  d.innerHTML = `<h2>Tukar poin</h2><div class="fare"><span>Poin yang bisa dipakai</span><b class="rp">${t.poin}</b></div>${nanti.map(k => `<div class="job on"><div class="row"><span>${esc(k.hadiah)}<br><span class="mute">${k.poin} poin, ${tgl(k.dibuat)}</span></span><b class="rp">${esc(k.kode)}</b></div></div>`).join('')}${nanti.length ? caraAmbil(nanti[0].kode) : ''}
    <h2>Pilih hadiah</h2>${t.hadiah.map(h => `<div class="row" style="padding:10px 0;border-bottom:1px solid var(--line)"><span><strong>${esc(h.nama)}</strong><br><span class="mute">${h.poin} poin${t.poin < h.poin ? `, kurang ${h.poin - t.poin}` : ''}</span></span><button type="button" class="go" style="width:auto" data-hadiah="${h.id}" ${t.poin < h.poin ? 'disabled' : ''}>Tukar</button></div>`).join('') || '<p class="mute">Belum ada hadiah.</p>'}<p class="mute">Selama persediaan ada. Poin tidak bisa diuangkan.</p>${nanti.length ? '' : caraAmbil('')}
    ${lama.length ? `<details class="lipat"><summary>Riwayat penukaran</summary>${lama.map(k => `<div class="row"><span>${esc(k.hadiah)}<br><span class="mute">${esc(k.kode)}, ${tgl(k.diputus)}</span></span><span>${k.status === 'batal' ? 'Batal, poin kembali' : 'Sudah diambil'}</span></div>`).join('')}</details>` : ''}<button type="button" class="alt" id="tk9" style="width:100%;margin-top:12px">Tutup</button>`;
  $('tk9').onclick = () => d.close();
  d.querySelectorAll('[data-hadiah]').forEach(b => b.onclick = async () => { const h = t.hadiah.find(x => x.id === +b.dataset.hadiah); if (!await tanya(`Tukar ${h.poin} poin dengan ${h.nama}? Poin langsung dipotong.`)) return; b.disabled = true; let k; if (await jalankan(async () => { k = await rpc('tukar_poin', { p_hadiah: h.id }); })) kabar(`Berhasil. Kode Anda ${k}.`); segarPoin(); formTukar(); });
  if (!d.open) d.showModal();
}
function segarPoin() {
  if (D.setelan.poin_aktif) rpc('poin_saya').then(n => { $('siapa').textContent = `${D.profil.nama}, ${n} poin`; if ($('poin')) $('poin').innerHTML = `<div class="fare" style="margin-bottom:12px"><span>Poin Anda<br><span class="mute">1 poin tiap kelipatan ${rp(D.setelan.poin_tiap)} dari ongkos</span></span><b class="rp">${n}</b></div>${tbl('tukar', 0, 'Tukar poin dengan hadiah', 'alt').replace('class="alt"', 'class="alt" style="width:100%;margin-bottom:12px"')}`; }).catch(() => { });
}
let daftarTukar = null;
async function cekTukar() {
  try { daftarTukar = await rpc('daftar_tukar'); } catch { return; } const n = daftarTukar.klaim.length; if ($('nrekap')) $('nrekap').textContent = n ? ` (${n})` : '';
  const e = $('ltukar'); if (e) e.innerHTML = `${n ? `<h2>Hadiah yang belum diambil</h2><p class="mute">Cocokkan kodenya, serahkan barangnya, lalu tekan Sudah diberikan. Satu kode hanya berlaku sekali.</p>${daftarTukar.klaim.map(k => `<div class="job on"><div class="row"><span><strong>${esc(k.hadiah)}</strong><br>${esc(k.nama)}<br><span class="mute">${k.poin} poin, ${tgl(k.dibuat)}</span></span><b class="rp">${esc(k.kode)}</b></div><div class="dua">${tbl('beritukar', k.id, 'Sudah diberikan', 'go')}${tbl('bataltukar', k.id, 'Batalkan', 'alt')}</div></div>`).join('')}` : ''}${daftarTukar.riwayat.length ? `<details class="lipat"><summary>Riwayat tukar poin</summary>${daftarTukar.riwayat.map(k => `<div class="row"><span>${esc(k.hadiah)}<br><span class="mute">${esc(k.nama)}, ${esc(k.kode)}, ${tgl(k.diputus)}</span></span><span>${k.status === 'batal' ? 'Dibatalkan' : 'Diberikan'}</span></div>`).join('')}</details>` : ''}`;
  gambarHadiah();
}
function gambarHadiah() { const e = $('lhadiah'); if (!e || !daftarTukar) return; e.innerHTML = daftarTukar.hadiah.map(h => `<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line)"><span>${esc(h.nama)}${h.aktif ? '' : ' <span class="late">disembunyikan</span>'}<br><span class="mute">${h.poin} poin</span></span>${tbl('ubahhadiah', h.id, 'Ubah', 'alt')}</div>`).join(''); }
function formHadiah(id) {
  const h = daftarTukar?.hadiah.find(x => x.id === +id), d = $('gambar');
  d.innerHTML = `<h2>${h ? 'Ubah hadiah' : 'Tambah hadiah'}</h2><form id="fh"><label>Nama produk<input id="h1" minlength="2" maxlength="60" required></label><label>Harga jual (Rp), untuk menghitung poin<input id="h2" type="number" min="250" step="any" placeholder="Boleh dikosongkan"></label><label>Poin<input id="h3" type="number" min="1" max="100000" required></label><p class="mute">1 poin bernilai Rp250.</p><label class="cek"><input id="h4" type="checkbox"><span>Tampilkan ke penumpang. Matikan kalau stok habis.</span></label><button class="go">Simpan</button><button type="button" class="alt" id="h5">Batal</button></form>`;
  $('h1').value = h?.nama || ''; $('h3').value = h?.poin || ''; $('h4').checked = h ? h.aktif : true; $('h2').oninput = () => { if (+$('h2').value) $('h3').value = Math.ceil($('h2').value / 250); }; $('h5').onclick = () => d.close();
  $('fh').onsubmit = e => { e.preventDefault(); const a = { p_id: h ? h.id : null, p_nama: $('h1').value, p_poin: +$('h3').value, p_aktif: $('h4').checked }; jalankan(() => rpc('atur_hadiah', a)).then(ok => { if (ok) { d.close(); kabar('Hadiah tersimpan.'); } }); }; d.showModal();
}
// masa aktif saldo satu pengemudi untuk tabel rekap
const cariSaldo = (L, d) => L.find(x => d.id && x.id === d.id) || L.find(x => d.hp && x.hp === d.hp) || L.find(x => x.nama === d.nama && x.plat === d.plat);
function masaAktif(q) {
  if (!D.setelan.iuran_aktif) return '<span class="mute">Iuran dimatikan</span>'; if (!q) return '–';
  if (q.blokir) return `<strong class="late">Diblokir, rating</strong><br><span class="mute">sampai ${tgl(q.blokir)}</span>`; if (q.tunggak) return '<strong class="late">Habis, diblokir</strong>'; if (!q.jatuh) return '–';
  const t = aktifSampai(q.jatuh, q.saldo, q.iuran, D.setelan.iuran_hari), dekat = t - Date.now() - selisih < 2 * 864e5; return `<strong class="${dekat ? 'late' : ''}">${tgl(t)}</strong><br><span class="${dekat ? 'late' : 'mute'}">${sisaWaktu(t)}${t > Date.now() + selisih ? ' lagi' : ''}</span>`;
}
// penilaian dikelompokkan: pengemudi dan penumpang, lalu per bintang
function penilaian(L) {
  if (!L.length) return '<p class="mute">Belum ada penilaian.</p>'; const bin = n => '★'.repeat(n) + '☆'.repeat(5 - n);
  return [['pengemudi', 'Untuk pengemudi'], ['penumpang', 'Untuk penumpang'], [null, 'Untuk akun yang sudah dihapus']].map(([p, judul]) => {
    const a = L.filter(x => (['pengemudi', 'penumpang'].includes(x.peran_untuk) ? x.peran_untuk : null) === p); if (!a.length) return p ? `<h3>${judul}</h3><p class="mute">Belum ada penilaian.</p>` : '';
    const rata = a.reduce((t, x) => t + x.bintang, 0) / a.length;
    return `<h3>${judul}</h3><p class="mute">${a.length} penilaian terbaru, rata-rata ★ ${rata.toLocaleString('id-ID', { maximumFractionDigits: 1 })}</p>${[5, 4, 3, 2, 1].map(n => { const b = a.filter(x => x.bintang === n), kepala = `<span class="${n < 3 && b.length ? 'late' : ''}">${bin(n)}</span><span>${b.length || '–'}</span>`;
      return b.length ? `<details class="bin" ${n < 3 ? 'open' : ''}><summary>${kepala}</summary>${b.map(x => `<div class="sopir"><strong>${esc(x.untuk)}</strong><br>${x.komentar ? esc(x.komentar) + '<br>' : ''}<span class="mute">Dari ${esc(x.dari)}, ${tgl(x.waktu)}</span></div>`).join('')}</details>` : `<div class="bin kosong"><div>${kepala}</div></div>`; }).join('')}`;
  }).join('');
}
async function muatRekap() {
  const k = $('rw').value, h = tglWIB(), [t, b] = h.split('-').map(Number), iso = (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
  const [dari, sampai] = k === 'hari' ? [h, h] : k === 'minggu' ? [tglWIB(-6), h] : k === 'bulan' ? [iso(t, b - 1, 1), h] : [iso(t, b - 2, 1), iso(t, b - 1, 0)];
  try { const [r, k2, sd] = await Promise.all([rpc('rekap', { p_dari: dari, p_sampai: sampai }), rpc('ringkas'), rpc('saldo_daftar').catch(() => null), cekTukar()]), e = $('lrekap'); if (!e || $('rw').value !== k) return; const j = r.jumlah;
    e.innerHTML = `<div class="figs tiga">${[[j.selesai, 'selesai'], [j.batal, 'dibatalkan'], [rp(j.ongkos), 'total ongkos']].map(f => `<div><b>${f[0]}</b>${f[1]}</div>`).join('')}</div>${j.batal ? `<p class="mute">Dibatalkan penumpang ${j.batal_penumpang}, dibatalkan pengelola ${j.batal_pengelola}.</p>` : ''}
      <h2>Pendapatan pengemudi</h2>${tabel(['Pengemudi', 'Masa aktif', 'Selesai', 'Batal', 'Rating', 'Pendapatan'], r.pengemudi.map(d => [`<strong>${esc(d.nama)}</strong><br><span class="mute">${esc(d.plat)}</span>`, masaAktif(cariSaldo(sd?.pengemudi || [], d)), d.n, d.batal, k2.nilai[d.hp] ? '★ ' + Number(k2.nilai[d.hp].rata).toLocaleString('id-ID') : '–', `<strong>${rp(d.rp)}</strong>`]), 'Belum ada pengemudi aktif.')}<p class="mute">Pendapatan adalah ongkos tunai yang diterima pengemudi, belum dipotong apa pun. Masa aktif menurut saldo sekarang, tidak mengikuti rentang waktu.</p>
      <h2>Poin penumpang</h2>${D.setelan.poin_aktif ? '' : '<p class="late">Poin sedang dimatikan.</p>'}<p class="mute">Semua poin sejak awal, tidak mengikuti rentang waktu. 1 poin tiap kelipatan ${rp(D.setelan.poin_tiap)}. Atur di Tarif dan tempat.</p>${tabel(['Penumpang', 'Perjalanan', 'Rating', 'Terkumpul', 'Sisa'], r.poin.map(c => [`<strong>${esc(c.nama)}</strong><br><span class="mute">${esc(c.hp)}</span>`, c.n, k2.nilai[c.hp] ? '★ ' + Number(k2.nilai[c.hp].rata).toLocaleString('id-ID') : '–', c.poin, `<strong>${c.poin - (daftarTukar?.terpakai[c.hp] || 0)}</strong>`]), 'Belum ada penumpang aktif.')}
      <h2>Penilaian</h2>${penilaian(k2.komentar)}`;
  } catch (e) { kabar(e.message); }
}
const tglJam = t => tgl(t) + ', ' + jam(t); const PERAN = { penumpang: 'penumpang', pengemudi: 'pengemudi' }, tgl = t => new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' });
const dataLama = l => !l ? '' : `<div class="lama ${l.status === 'diblokir' ? 'bahaya' : ''}"><strong>${l.status === 'diblokir' ? 'Pernah diblokir, lalu menghapus akun' : 'Nomor ini pernah menghapus akun'}</strong> (${l.kali} kali, terakhir ${tgl(l.dihapus)})<br>Data lama: ${esc(l.nama)}, ${PERAN[l.peran] || ''}${l.plat ? ', ' + esc(l.plat) : ''}. Terdaftar ${tgl(l.terdaftar)}, status terakhir ${(NAMA[l.status] || l.status).toLowerCase()}.<br>${l.selesai} perjalanan selesai, ${l.batal} batal, ${l.poin} poin.${l.dipulihkan ? ' Riwayatnya sudah dikembalikan.' : ' Riwayat dan poinnya kembali kalau akun ini disetujui.'}</div>`;
// memanggil pengelola kalau ada nomor lama yang mendaftar lagi
const sudahKabar = new Set(); let baruTerakhir = -1;
async function cekDaftarUlang() { if (D.baru === baruTerakhir) return; baruTerakhir = D.baru; if (!D.baru) return; try { const a = (await rpc('daftar_ulang')).filter(x => !sudahKabar.has(x.id)); if (!a.length || panggilan) { if (a.length) baruTerakhir = -1; return; } a.forEach(x => sudahKabar.add(x.id)); const x = a[0];
  panggil({ judul: 'Nomor lama mendaftar lagi', html: `<p class="pbesar">${esc(x.nama)}</p><p>${esc(x.hp)}</p>${dataLama(x.lama)}${a.length > 1 ? `<p>Dan ${a.length - 1} nomor lain.</p>` : ''}`, teks: `${x.lama.nama} pernah terdaftar dan mendaftar lagi sebagai ${x.nama}.`, tombol: '<button type="button" data-keakun="1">Periksa di menu Akun</button>', tutup: 'Nanti', merah: x.lama.status === 'diblokir', detik: 10 }); } catch { baruTerakhir = -1; } }
let daftarFoto = [];
async function cekFoto() {
  try { daftarFoto = await rpc('daftar_foto'); } catch { return; } const n = D.baru + daftarFoto.length; if ($('nakun')) $('nakun').textContent = n ? ` (${n})` : ''; const e = $('lfoto'); if (!e) return;
  e.innerHTML = daftarFoto.length ? `<h2>Foto baru yang perlu diperiksa</h2>${daftarFoto.map(f => `<div class="job on"><strong>${esc(f.nama)}, ${esc(f.plat)}</strong><div class="row" style="justify-content:flex-start"><span class="tengah2">${muka(f.nama, 'raksasa').replace('<span', `<span data-muka="${f.id}"`)}<br>Foto lama</span><span class="tengah2">${muka(f.nama, 'raksasa').replace('<span', `<span data-mukabaru="${f.id}"`)}<br>Foto baru</span></div><p class="mute">Pastikan orangnya sama dan wajahnya jelas.</p><div class="dua">${tbl('fotoya', f.id, 'Pakai foto baru', 'go')}${tbl('fototidak', f.id, 'Tolak', 'alt')}</div></div>`).join('')}` : '';
  e.querySelectorAll('[data-muka]').forEach(x => pasangMuka(x, x.dataset.muka)); e.querySelectorAll('[data-mukabaru]').forEach(x => { simpanan.delete(`${x.dataset.mukabaru}/fotobaru.jpg`); pasangMuka(x, x.dataset.mukabaru, 'fotobaru'); });
}
async function putusFoto(id, pakai) {
  const b = sb.storage.from('berkas');
  if (pakai) { const { data, error } = await b.download(`${id}/fotobaru.jpg`); if (error || !data) throw new Error('Foto belum bisa dibuka. Coba lagi.'); const u = await b.upload(`${id}/foto.jpg`, data, { contentType: 'image/jpeg', upsert: true, cacheControl: '0' }); if (u.error) throw new Error('Foto belum terpasang. Coba lagi.'); simpanan.delete(`${id}/foto.jpg`); }
  const h = await b.remove([`${id}/fotobaru.jpg`]); if (h.error) throw new Error('Foto belum selesai diproses. Coba lagi.'); await rpc('selesai_foto', { p_id: id });
}
async function muatAkun() {
  try { const [a, k2] = await Promise.all([rpc('akun', { p_status: $('fa').value, p_cari: $('qa').value.trim() }), rpc('ringkas')]); if (!$('lakun')) return; daftarAkun = a;
    $('lakun').innerHTML = a.map(p => `<div class="ord akun"><div>${muka(p.nama, 'besar').replace('<span', `<span data-muka="${esc(p.berkas.includes('foto') ? p.id : '')}"`)}</div><div style="grid-column:auto"><strong>${esc(p.nama)}</strong><br><a href="${wa(p.hp)}" target="_blank" rel="noopener">${esc(p.hp)}</a></div><div style="grid-column:auto">${p.peran === 'pengemudi' ? 'Pengemudi, ' + esc(p.plat) : p.peran === 'pengelola' ? 'Pengelola' : `Penumpang, ${k2.poin[p.hp] || 0} poin`}${p.peran === 'pengelola' ? '' : ', ' + namaKota(p.wilayah)}<br>${p.peran !== 'pengelola' && p.status !== 'menunggu' ? bintang(k2.nilai[p.hp]) + '<br>' : ''}<span class="tag ${p.status === 'aktif' ? 'aktif' : ''}">${NAMA[p.status]}</span>${p.peran === 'pengemudi' && !p.diperiksa && kurangApa(p.berkas).length ? `<br><span class="late">Belum ada ${kurangApa(p.berkas).map(namaKurang).join(', ')}</span>` : ''}${p.peran === 'penumpang' && p.status === 'menunggu' && !p.berkas.includes('foto') ? '<br><span class="late">Belum ada foto wajah</span>' : ''}${p.peran === 'pengemudi' && p.berkas.includes('ktm') && !p.berkas.includes('sim') ? '<br><span class="late">Belum punya SIM C, memakai KTM</span>' : ''}</div><div style="grid-column:auto;display:flex;flex-wrap:wrap;gap:6px">${['ktp', 'stnk', 'sim', 'ktm'].filter(j => p.berkas.includes(j)).map(j => tbl('lihat' + j, p.id, 'Lihat ' + j.toUpperCase(), 'alt')).join('')}${p.peran === 'pengemudi' && p.status === 'aktif' && !p.diperiksa && !kurangApa(p.berkas).length ? tbl('periksa', p.id, 'Berkas sudah saya periksa', 'go') : ''}${p.status !== 'menunggu' && p.diperiksa && ['ktp', 'stnk', 'sim', 'ktm'].some(j => p.berkas.includes(j)) ? tbl('hapusberkas', p.id, 'Hapus berkas', 'alt') : ''}${p.peran === 'pengelola' || p.status === 'menunggu' ? '' : tbl('riwayat', p.id, 'Riwayat', 'alt')}${p.peran === 'pengelola' ? '' : (p.status !== 'aktif' ? tbl('setujui', p.id, 'Setujui', 'go') : tbl('blokir', p.id, 'Blokir', 'alt') + tbl('sandi', p.id, 'Ganti sandi', 'alt')) + (p.status === 'menunggu' ? tbl('tolak', p.id, 'Tolak', 'alt') : '')}</div>${dataLama(p.lama)}</div>`).join('') || '<p class="tengah">Tidak ada akun di sini.</p>'; $('lakun').querySelectorAll('[data-muka]').forEach(e => pasangMuka(e, e.dataset.muka));
  } catch (e) { kabar(e.message); }
}

/* ---------- tombol ---------- */
const acak = () => { const h = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint32Array(10)); return [...r].map(n => h[n % h.length]).join(''); };
async function bukaBerkas(id, j) { const u = await ambilGambar(`${id}/${j}.jpg`); if (u) lihatGambar(u, `${j.toUpperCase()} ${daftarAkun.find(x => x.id === id)?.nama || ''}`); else kabar('Gambar belum bisa dibuka. Coba lagi.'); }
async function buangBerkas(id) { const n = ['ktp', 'stnk', 'sim', 'ktm'].map(j => `${id}/${j}.jpg`), { error } = await sb.storage.from('berkas').remove(n); if (error) throw new Error('Gambar belum terhapus. Coba lagi.'); n.forEach(x => simpanan.delete(x)); }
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
  setujui: async id => { const p = daftarAkun.find(x => x.id === id), k = p?.berkas || []; if (p?.status === 'menunggu' && !k.includes('foto')) return kabar('Belum bisa disetujui. Foto wajah belum dikirim. Pendaftar bisa mengirimnya dengan membuka Umma lagi.'); if (p?.peran === 'pengemudi' && k.includes('ktm') && !k.includes('sim') && !await tanya('Pengemudi ini belum punya SIM C, baru mengirim KTM. Tanpa SIM C ia belum boleh membawa motor di jalan umum. Tetap setujui?')) return; jalankan(() => rpc('atur_akun', { p_id: id, p_status: 'aktif' })); },
  tolak: async id => await tanya('Tolak pendaftaran ini? Semua gambar kartunya ikut dihapus.') && jalankan(async () => { await rpc('atur_akun', { p_id: id, p_status: 'ditolak' }); await buangBerkas(id); }),
  lihatktp: id => bukaBerkas(id, 'ktp'), lihatstnk: id => bukaBerkas(id, 'stnk'), lihatsim: id => bukaBerkas(id, 'sim'), lihatktm: id => bukaBerkas(id, 'ktm'),
  fotoya: id => jalankan(() => putusFoto(id, true)).then(ok => ok && kabar('Foto baru sudah dipakai.')), fototidak: async id => await tanya('Tolak foto baru ini? Foto lama tetap dipakai.') && jalankan(() => putusFoto(id, false)),
  riwayat: id => lihatRiwayat(id), bukablokir: async id => await tanya('Buka blokir pengemudi ini sekarang?') && jalankan(() => rpc('buka_blokir', { p_id: id })),
  tukar: () => formTukar(), ubahhadiah: id => formHadiah(id), tambahhadiah: () => formHadiah(0),
  beritukar: async id => { const k = daftarTukar.klaim.find(x => x.id === +id); if (k && await tanya(`${k.hadiah} dengan kode ${k.kode} sudah diterima ${k.nama}?`)) jalankan(() => rpc('putus_tukar', { p_id: k.id, p_beri: true })).then(ok => ok && kabar('Tercatat sudah diberikan.')); },
  bataltukar: async id => { const k = daftarTukar.klaim.find(x => x.id === +id); if (k && await tanya(`Batalkan kode ${k.kode}? ${k.poin} poin kembali ke ${k.nama}.`)) jalankan(() => rpc('putus_tukar', { p_id: k.id, p_beri: false })).then(ok => ok && kabar('Dibatalkan. Poin sudah kembali.')); },
  topup: () => formTopup(), isisaldo: id => formSaldo(id), lapor: () => formLapor(), periksatransfer: id => formTransfer(id), nilai: x => { const [i, b] = x.split(':').map(Number); formNilai(i, b); }, rute: id => lihatRute(id),
  gantikota: () => formKota(),
  kepeta: async id => { const d = sopir.find(x => x.id === id); if (!d || !await pakaiKota(d.wilayah) || !am) return; const p = keXY(d.lat, d.lon); am.v = { x: p.x, y: p.y, k: .3 }; am.draw(); $('amap').scrollIntoView({ block: 'center' }); if (!diWilayah(p)) kabar('Pengemudi ini di luar wilayah peta Umma. Pakai tombol Google Maps.'); },
  periksa: async id => await tanya('KTP, STNK, SIM C atau KTM, dan wajahnya sudah cocok?') && jalankan(() => rpc('atur_akun', { p_id: id, p_status: 'aktif' })),
  hapusberkas: async id => await tanya('Hapus gambar KTP, STNK, dan SIM atau KTM ini selamanya? Pengemudinya tetap aktif.') && jalankan(() => buangBerkas(id)),
  blokir: async id => await tanya('Blokir akun ini?') && jalankan(() => rpc('atur_akun', { p_id: id, p_status: 'diblokir' })),
  sandi: async id => { const p = daftarAkun.find(x => x.id === id); if (!await tanya(`Buat kata sandi baru untuk ${p?.nama}?`)) return; const s = acak(); if (await jalankan(() => rpc('sandi_baru', { p_id: id, p_sandi: s }))) { $('tanya').querySelector('p').textContent = `Kata sandi baru ${p?.nama}: ${s}. Catat dan kirim langsung ke orangnya.`; $('tanya').onclose = null; $('tanya').showModal(); } },
  buangtempat: async id => await tanya('Hapus tempat ini dari favorit Anda?') && jalankan(() => rpc('buang_tempat', { p_id: +id })).then(ok => ok && muatFavorit()),
  lihatusul: async id => { const t = daftarUsulan.find(x => x.id === +id); if (!t || !await pakaiKota(kotaDari(t.x)) || !tm) return; tm.v = { x: t.x, y: t.y, k: .45 }; tm.draw(); $('tmap').scrollIntoView({ block: 'center' }); },
  usulya: id => { document.activeElement?.blur?.(); return jalankan(() => rpc('putus_usulan', { p_id: +id, p_terima: true, p_nama: $('u' + id).value })).then(ok => ok && kabar('Tempat masuk peta Umma.')); },
  usultidak: id => { document.activeElement?.blur?.(); return jalankan(() => rpc('putus_usulan', { p_id: +id, p_terima: false, p_nama: '' })).then(ok => ok && kabar('Tersimpan untuk penumpang itu saja.')); },
  hentikansiaran: async id => await tanya('Hentikan siaran ini? Siaran hilang dari semua HP.') && jalankan(() => rpc('hentikan_siaran', { p_id: +id })).then(ok => ok && muatSiaran()),
  hapustempat: async id => await tanya('Hapus tempat ini?') && jalankan(() => rpc('hapus_tempat', { p_id: +id })),
};
isi.addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; return gambar(); } const b = e.target.closest('[data-aksi]'); if (b) AKSI[b.dataset.aksi](b.dataset.id); });
isi.addEventListener('change', e => { const id = e.target.dataset.tunjuk, v = e.target.value; if (id && v) { e.target.blur(); jalankan(() => rpc('kelola', { p_id: +id, p_aksi: 'tunjuk', p_pengemudi: v })); } });
$('keluar').onclick = async () => { if (!await tanya('Keluar dari Umma?')) return; if (D?.profil?.siap) try { await rpc('atur_siap', { p_siap: false }); } catch { } await lepasPush(); await sb.auth.signOut({ scope: 'local' }); D = null; siaranKu = []; siaranAkhir = 0; gambarSiaran(); saldoKu = null; kenal = null; dulu = undefined; tutupPanggilan(); jagaLayar(); jagaLokasi(); pins = [null, null]; layarMasuk(); };

/* ---------- menggambar dan menyegarkan ---------- */
function gambar() {
  const p = D.profil; $('keluar').hidden = false; if (!(p?.peran === 'penumpang' && $('siapa').textContent.startsWith(p.nama + ', '))) $('siapa').textContent = p?.nama || '';
  if (!p) { if (layar !== 'lengkapi') layarLengkapi(); return; }
  aturPeranIkon(p.peran);
  if (p.status !== 'aktif') return layarTunggu(p);
  if (p.peran !== 'pengelola' && kota !== (p.wilayah || 'banda')) pakaiKota(p.wilayah || 'banda');
  pantau(); jagaLayar(); jagaLokasi(); if (p.peran !== 'pengelola') cekSiaran();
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

/* ---------- ikon di layar depan ---------- */
// peramban hanya mengizinkan pemasangan setelah orangnya menekan tombol, jadi ditawarkan saat pertama dibuka
let tawaran = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); tawaran = e; tawarPasang(); }); addEventListener('appinstalled', () => { ingat.tulis('pasang', 'sudah'); $('pasang').hidden = true; kabar('Ikon Umma sudah ada di layar depan HP.'); });
const dalamAplikasi = /FBAN|FBAV|Instagram|TikTok|musical_ly|Line\/|; wv\)/i.test(navigator.userAgent), android = /Android/i.test(navigator.userAgent);
function tawarPasang() {
  const e = $('pasang'), c = ingat.baca('pasang'); if (dariIkon || !(iPhone || android) || !e.hidden || (!tawaran && (c === 'sudah')) || (+c && Date.now() - c < 3 * 864e5) || layar === 'daftar' || layar === 'lengkapi' || panggilan || document.querySelector('dialog[open]')) return;
  // ikon mengikuti manifest saat halaman dibuka, jadi halaman dibuka ulang sekali kalau perannya baru diketahui
  if (!dalamAplikasi && peranIkon && ikonSopir() !== ikonAwal) { let sudah = null; try { sudah = sessionStorage.getItem('ikonUlang'); sessionStorage.setItem('ikonUlang', '1'); } catch { sudah = '1'; } if (!sudah && !sibuk) return location.replace(ikonSopir() ? './?pengemudi' : './'); }
  const tanyaPeran = !dalamAplikasi && !peranIkon && D?.profil?.peran !== 'pengelola';
  const isiPasang = tanyaPeran ? '<p>Anda memakai Umma sebagai apa?</p><div class="dua"><button type="button" class="go" data-ikon="penumpang">Penumpang</button><button type="button" class="go" data-ikon="pengemudi">Pengemudi</button></div>' : dalamAplikasi ? (android ? `<p>Halaman ini terbuka di dalam aplikasi lain. Buka di Chrome dulu supaya ikonnya bisa dipasang.</p><a class="go" href="intent://${location.host}/#Intent;scheme=https;package=com.android.chrome;end">Buka di Chrome</a>` : '<p>Halaman ini terbuka di dalam aplikasi lain. Tekan tombol menu, lalu pilih <strong>Buka di Safari</strong> dulu.</p>')
    : tawaran ? '<p>Umma jadi bisa dibuka dari ikon, seperti aplikasi biasa. Gratis dan hampir tidak memakan memori.</p><button type="button" class="go" id="ps1">Pasang di layar depan</button>'
      : iPhone ? '<ol><li>Tekan tombol <strong>Bagikan</strong> (kotak dengan panah ke atas).</li><li>Pilih <strong>Tambahkan ke Layar Utama</strong>.</li><li>Tekan <strong>Tambah</strong>, lalu buka Umma dari ikonnya dan masuk di sana.</li></ol>'
        : '<ol><li>Tekan menu <strong>⋮</strong> di pojok kanan atas.</li><li>Pilih <strong>Tambahkan ke layar utama</strong> atau <strong>Instal aplikasi</strong>.</li></ol>';
  e.innerHTML = `<div><img src="${berkasIkon(192)}" alt=""><strong>Pasang Umma di layar depan HP</strong></div>${isiPasang}<button type="button" class="alt" id="ps2">Nanti saja</button>`; e.hidden = false;
  e.querySelectorAll('[data-ikon]').forEach(b => b.onclick = () => { aturPeranIkon(b.dataset.ikon); e.hidden = true; tawarPasang(); });
  $('ps2').onclick = () => { ingat.tulis('pasang', Date.now()); e.hidden = true; };
  if ($('ps1')) $('ps1').onclick = async () => { const t = tawaran; tawaran = null; e.hidden = true; try { await t.prompt(); const h = await t.userChoice; ingat.tulis('pasang', h.outcome === 'accepted' ? 'sudah' : Date.now()); } catch { } };
}
setTimeout(tawarPasang, 4000);

(async () => {
  if (!K?.url || !K?.kunci) { isi.innerHTML = '<h1>Belum tersambung</h1><p>Isi alamat dan kunci Supabase di berkas <strong>konfig.js</strong>.</p>'; return; }
  sb = window.supabase.createClient(K.url, K.kunci);
  // versi baru dipasang sendiri: halaman dimuat ulang begitu tidak ada formulir, jendela, atau panggilan yang sedang terbuka
  if ('serviceWorker' in navigator) {
    const sw = navigator.serviceWorker; let lama = !!sw.controller, perlu = false;
    const muat = () => { if (perlu && layar !== 'daftar' && layar !== 'lengkapi' && !panggilan && !sibuk && !document.querySelector('dialog[open]') && !document.activeElement?.matches?.('input,select') && ![...document.querySelectorAll('input[type=file]')].some(x => x.files.length)) { perlu = false; location.reload(); } };
    sw.addEventListener('controllerchange', () => { if (lama) { perlu = true; muat(); } lama = true; }); setInterval(muat, 3000);
    sw.register('sw.js', { updateViaCache: 'none' }).then(g => { const cek = () => g.update().catch(() => { }); document.addEventListener('visibilitychange', () => { if (!document.hidden) cek(); }); setInterval(cek, 15 * 60000); }).catch(() => { });
  }
  pakaiKota(ingat.baca('kota') || 'banda');
  await mulai();
})();
}
