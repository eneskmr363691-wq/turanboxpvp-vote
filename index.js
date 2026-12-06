const net = require('net');
const http = require('http');
const crypto = require('crypto');

// --- TURANBOXPVP SUNUCU AYARLARI ---
const RCON_IP = "51.89.6.19";
const RCON_PORT = 10231;
const RCON_PASS = "TuranBoxRcon9921";
const SERVER_DOMAIN = "turan.mcsh.gg";
const PORT = process.env.PORT || 8192;

const kullanicilar = new Map(); 
const oturumlar = new Map();    
const BEKLEME_SURESI = 24 * 60 * 60 * 1000;

// RCON Komut Gonderici
function sendRconCommand(command) {
    return new Promise((resolve) => {
        const client = new net.Socket();
        client.setTimeout(5000);
        client.connect(RCON_PORT, RCON_IP, () => {
            client.write(createPacket(1, 3, RCON_PASS));
        });
        client.on('data', (data) => {
            const type = data.readInt32LE(8);
            if (type === 2) {
                client.write(createPacket(2, 2, command));
            } else if (type === 0) {
                const resp = data.toString('utf8', 12, data.length - 2);
                client.destroy();
                resolve(resp);
            }
        });
        client.on('error', () => resolve("ERROR"));
        client.on('timeout', () => { client.destroy(); resolve("TIMEOUT"); });
    });
}

function createPacket(id, type, body) {
    const bodyBuf = Buffer.from(body, 'utf8');
    const len = 4 + 4 + bodyBuf.length + 2;
    const buf = Buffer.alloc(4 + len);
    buf.writeInt32LE(len, 0);
    buf.writeInt32LE(id, 4);
    buf.writeInt32LE(type, 8);
    bodyBuf.copy(buf, 12);
    buf.writeInt16LE(0, 12 + bodyBuf.length);
    return buf;
}

// Canli Oyuncu Verisi
let canliOyuncuSayisi = 0;
let aktifOyuncuListesi = [];
async function guncelleSunucuDurumu() {
    const res = await sendRconCommand("list");
    const match = res.match(/There are (\d+)/);
    if (match) canliOyuncuSayisi = parseInt(match[1]);
    const parts = res.split(':');
    if (parts[1]) {
        aktifOyuncuListesi = parts[1].split(',').map(s => s.trim()).filter(Boolean);
    }
}
setInterval(guncelleSunucuDurumu, 15000);
guncelleSunucuDurumu();

// --- ULTRA PRO HTML ARAYUZU ---
function renderHTML(aktifSekme = 'ana', kullanici = null, bildirim = null) {
    const uData = kullanici ? kullanicilar.get(kullanici.toLowerCase()) : null;

    return `<!DOCTYPE html>
<html lang="tr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>TuranBoxPvP | Resmi Portal & Envanter Marketi</title>
    <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;600;800;900&display=swap" rel="stylesheet">
    <style>
        :root {
            --gold: #f59e0b;
            --gold-hover: #d97706;
            --dark: #050811;
            --panel: rgba(15, 23, 42, 0.7);
            --border: rgba(245, 158, 11, 0.25);
            --text-muted: #94a3b8;
        }
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Outfit', sans-serif; }
        body { background: var(--dark); color: #fff; min-height: 100vh; overflow-x: hidden; background-image: radial-gradient(circle at 50% -20%, #1e1b4b 0%, transparent 50%); }
        
        /* Navbar */
        nav {
            display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 15px;
            padding: 15px 5%; background: rgba(5, 8, 17, 0.8);
            backdrop-filter: blur(12px); border-bottom: 1px solid var(--border);
            position: sticky; top: 0; z-index: 100;
        }
        .brand { font-size: 26px; font-weight: 900; letter-spacing: 2px; text-decoration: none; color: #fff; }
        .brand span { color: var(--gold); text-shadow: 0 0 15px rgba(245, 158, 11, 0.6); }

        .nav-tabs { display: flex; gap: 10px; flex-wrap: wrap; }
        .nav-tab {
            text-decoration: none; color: var(--text-muted); padding: 8px 18px; border-radius: 10px;
            font-weight: 600; font-size: 14px; transition: 0.3s; border: 1px solid transparent;
        }
        .nav-tab:hover { color: #fff; background: rgba(255,255,255,0.05); }
        .nav-tab.active { background: rgba(245, 158, 11, 0.1); color: var(--gold); border-color: var(--border); }

        .online-pill {
            display: flex; align-items: center; gap: 8px;
            background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.3);
            padding: 6px 14px; border-radius: 50px; font-size: 12px; font-weight: 800; color: #34d399;
        }
        .pulse-dot { width: 8px; height: 8px; background: #10b981; border-radius: 50%; animation: ping 1.5s infinite; }
        @keyframes ping { 0% { transform: scale(1); opacity: 1; } 70% { transform: scale(1.6); opacity: 0; } 100% { opacity: 0; } }

        /* Container */
        .container { max-width: 1100px; margin: 40px auto; padding: 0 20px; animation: fadeIn 0.4s ease-out; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(15px); } to { opacity: 1; transform: translateY(0); } }

        .toast {
            padding: 16px 20px; border-radius: 12px; text-align: center; font-weight: 600; font-size: 14px;
            margin-bottom: 25px; background: rgba(16, 185, 129, 0.15); border: 1px solid #10b981; color: #34d399;
        }
        .toast.err { background: rgba(239, 68, 68, 0.15); border-color: #ef4444; color: #f87171; }

        /* Hero Section */
        .hero { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 40px; padding: 40px 0; }
        .hero-left { flex: 1; min-width: 300px; }
        .tag-line { display: inline-block; background: rgba(245, 158, 11, 0.1); color: var(--gold); border: 1px solid var(--border); padding: 6px 14px; border-radius: 50px; font-size: 12px; font-weight: 800; margin-bottom: 20px; letter-spacing: 1px; }
        .hero-left h1 { font-size: 52px; font-weight: 900; line-height: 1.1; margin-bottom: 20px; letter-spacing: -1px; }
        .hero-left h1 span { background: linear-gradient(90deg, #f59e0b, #fcd34d); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
        .hero-left p { color: var(--text-muted); font-size: 16px; line-height: 1.6; margin-bottom: 30px; max-width: 480px; }
        
        .ip-btn {
            display: inline-flex; align-items: center; justify-content: space-between; gap: 20px;
            background: rgba(245, 158, 11, 0.1); border: 1px dashed var(--gold); padding: 15px 25px; border-radius: 14px; cursor: pointer; transition: 0.3s;
        }
        .ip-btn:hover { background: rgba(245, 158, 11, 0.2); transform: translateY(-2px); }
        .ip-btn strong { font-size: 22px; color: var(--gold); letter-spacing: 1px; }
        .ip-btn span { background: var(--gold); color: #000; padding: 6px 14px; border-radius: 8px; font-size: 12px; font-weight: 800; }

        .player-list { margin-top: 30px; }
        .player-chip { display: inline-block; background: rgba(255,255,255,0.05); padding: 6px 12px; border-radius: 8px; font-size: 12px; margin: 4px; border: 1px solid rgba(255,255,255,0.1); color: #cbd5e1; }

        .hero-right { flex: 0.5; text-align: center; animation: float 4s infinite ease-in-out; }
        @keyframes float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-15px); } }
        .hero-right img { max-height: 300px; filter: drop-shadow(0 20px 40px rgba(245, 158, 11, 0.2)); }

        /* Cards & Market */
        .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 20px; }
        .card {
            background: var(--panel); border: 1px solid var(--border); border-radius: 16px; padding: 25px;
            transition: 0.3s; position: relative; backdrop-filter: blur(10px); text-align: center;
        }
        .card:hover { transform: translateY(-5px); border-color: var(--gold); box-shadow: 0 15px 30px rgba(0,0,0,0.4); }
        .card-icon { font-size: 40px; margin-bottom: 15px; }
        .card h3 { font-size: 18px; margin-bottom: 10px; color: #fff; }
        .card p { font-size: 13px; color: var(--text-muted); margin-bottom: 20px; line-height: 1.5; }
        .price { display: inline-block; background: rgba(245, 158, 11, 0.1); color: var(--gold); border: 1px solid var(--border); padding: 8px 16px; border-radius: 10px; font-weight: 800; font-size: 13px; margin-bottom: 15px; }

        /* Forms */
        .form-box { max-width: 450px; margin: 0 auto; background: var(--panel); border: 1px solid var(--border); padding: 35px; border-radius: 20px; backdrop-filter: blur(10px); }
        input {
            width: 100%; padding: 14px 16px; margin-bottom: 15px; border-radius: 10px;
            border: 1px solid rgba(255,255,255,0.1); background: rgba(0,0,0,0.5); color: #fff; font-size: 14px; outline: none; transition: 0.3s;
        }
        input:focus { border-color: var(--gold); box-shadow: 0 0 10px rgba(245, 158, 11, 0.2); }
        .btn {
            width: 100%; padding: 14px; border: none; border-radius: 10px; background: var(--gold); color: #000;
            font-size: 14px; font-weight: 800; cursor: pointer; transition: 0.3s; text-transform: uppercase;
        }
        .btn:hover { background: var(--gold-hover); transform: translateY(-2px); }
        .btn-blue { background: #3b82f6; color: #fff; }
        .btn-red { background: rgba(239, 68, 68, 0.1); color: #ef4444; border: 1px solid #ef4444; margin-top: 10px; }
        
        .tab-row { display: flex; gap: 10px; margin-bottom: 20px; }
        .t-btn { flex: 1; padding: 10px; background: rgba(0,0,0,0.5); color: var(--text-muted); border: 1px solid rgba(255,255,255,0.05); border-radius: 8px; cursor: pointer; font-weight: 700; }
        .t-btn.active { background: var(--gold); color: #000; border-color: var(--gold); }
        
        .lock { text-align: center; padding: 40px; background: var(--panel); border: 1px dashed var(--border); border-radius: 20px; max-width: 500px; margin: 0 auto; }
    </style>
</head>
<body>
    <nav>
        <a href="/" class="brand">TURAN<span>BOXPVP</span></a>
        <div class="nav-tabs">
            <a href="/" class="nav-tab ${aktifSekme === 'ana' ? 'active' : ''}">🏠 Ana Sayfa</a>
            <a href="/market" class="nav-tab ${aktifSekme === 'market' ? 'active' : ''}">🛒 Market</a>
            <a href="/oy" class="nav-tab ${aktifSekme === 'oy' ? 'active' : ''}">🎁 Günlük Ödül</a>
            <a href="/giris" class="nav-tab ${aktifSekme === 'giris' ? 'active' : ''}">
                ${kullanici ? `<img src="https://mc-heads.net/avatar/${kullanici}/18" style="border-radius:4px; vertical-align:middle; margin-right:5px;"> ${kullanici}` : '🔐 Giriş / Kayıt'}
            </a>
        </div>
        <div class="online-pill">
            <div class="pulse-dot"></div>
            <span>AKTİF: ${canliOyuncuSayisi} / 100</span>
        </div>
    </nav>

    <div class="container">
        ${bildirim ? `<div class="toast ${bildirim.tip === 'hata' ? 'err' : ''}">${bildirim.mesaj}</div>` : ''}

        <!-- ANA SAYFA -->
        ${aktifSekme === 'ana' ? `
            <div class="hero">
                <div class="hero-left">
                    <div class="tag-line">⚡ P2W OLMAYAN EFSANE BOXPvP</div>
                    <h1>KAZ, SAVAŞ VE<br><span>ZİRVEYE HÜKMET!</span></h1>
                    <p>Envanterindeki Seviye Paraları ile siteden anında VIP ve özel kazmalar al, günlük ödülünü kullanıp Vote Kasası aç!</p>
                    <div class="ip-btn" onclick="copyIP()">
                        <strong>${SERVER_DOMAIN}</strong>
                        <span id="copyLabel">KOPYALA</span>
                    </div>
                    <div class="player-list">
                        <span style="font-size: 12px; color: var(--text-muted); font-weight: 800; display: block; margin-bottom: 8px;">ŞU AN OYUNDA OLANLAR (${canliOyuncuSayisi}):</span>
                        ${aktifOyuncuListesi.length > 0 ? aktifOyuncuListesi.map(p => `<span class="player-chip">🟢 ${p}</span>`).join('') : '<span style="font-size:13px; color:#64748b;">Sunucu aktif, oyuncular bekleniyor...</span>'}
                    </div>
                </div>
                <div class="hero-right">
                    <img src="https://mc-heads.net/body/${kullanici || 'Steve'}/right" alt="Karakter">
                </div>
            </div>
        ` : ''}

        <!-- MARKET -->
        ${aktifSekme === 'market' ? `
            ${!kullanici ? `
                <div class="lock">
                    <div style="font-size: 48px; margin-bottom: 15px;">🔒</div>
                    <h2 style="margin-bottom: 10px;">Site Market Kilitli</h2>
                    <p style="color: var(--text-muted); margin-bottom: 25px;">Başka oyuncuların hesabını korumak için sadece kendi hesabına giriş yaparak envanterindeki paralarla alışveriş yapabilirsin.</p>
                    <a href="/giris" class="btn" style="display:inline-block; width:auto; padding: 14px 30px; text-decoration:none;">HESABINA GİRİŞ YAP</a>
                </div>
            ` : `
                <div style="text-align:center; margin-bottom: 30px;">
                    <h1 style="font-size: 32px; font-weight: 900;">🛒 ENVANTER KONTROLLÜ MARKET</h1>
                    <p style="color: var(--text-muted);">Giriş Yapılan Hesap: <b style="color:var(--gold);">${kullanici}</b> — Satın alırken oyunda aktif olmalısın!</p>
                </div>
                <div class="grid">
                    <div class="card">
                        <div class="card-icon">👑</div>
                        <h3>VIP Üyelik (7 Gün)</h3>
                        <p>Özel VIP tagı, VIP kiti ve VIP kasası erişimi sağlar.</p>
                        <div class="price">💰 30 Stek Seviye 1 Para</div>
                        <form method="POST" action="/satinal"><input type="hidden" name="urun" value="vip_s1"><button type="submit" class="btn">ENVANTERDEN AL</button></form>
                    </div>
                    <div class="card">
                        <div class="card-icon">💎</div>
                        <h3>VIP Üyelik (Seviye 3)</h3>
                        <p>Yüksek seviye parası biriktirenler için hızlı VIP alımı.</p>
                        <div class="price">💰 30 Adet Seviye 3 Para</div>
                        <form method="POST" action="/satinal"><input type="hidden" name="urun" value="vip_s3"><button type="submit" class="btn">ENVANTERDEN AL</button></form>
                    </div>
                    <div class="card">
                        <div class="card-icon">⛏️</div>
                        <h3>Turan Kazması</h3>
                        <p>Verimlilik 6, Servet 4 ve Kırılmazlık 5 özel maden kazması.</p>
                        <div class="price">💰 10 Stek Seviye 1 Para</div>
                        <form method="POST" action="/satinal"><input type="hidden" name="urun" value="kazma_turan"><button type="submit" class="btn">ENVANTERDEN AL</button></form>
                    </div>
                    <div class="card">
                        <div class="card-icon">🐉</div>
                        <h3>Ejderha Kazması</h3>
                        <p>Verimlilik 8, Servet 5 ve Tamir büyülü efsanevi kazma.</p>
                        <div class="price">💰 15 Adet Seviye 2 Para</div>
                        <form method="POST" action="/satinal"><input type="hidden" name="urun" value="kazma_ejder"><button type="submit" class="btn">ENVANTERDEN AL</button></form>
                    </div>
                    <div class="card">
                        <div class="card-icon">🗝️</div>
                        <h3>Turan Kasa Anahtarı</h3>
                        <p>Spawn'daki Turan Kasasından nadir eşyalar çıkar.</p>
                        <div class="price">💰 5 Stek Seviye 1 Para</div>
                        <form method="POST" action="/satinal"><input type="hidden" name="urun" value="anahtar_turan"><button type="submit" class="btn">ENVANTERDEN AL</button></form>
                    </div>
                    <div class="card">
                        <div class="card-icon">🌟</div>
                        <h3>VIP Kasa Anahtarı</h3>
                        <p>En nadir setleri ve eşyaları barındıran VIP Kasa anahtarı.</p>
                        <div class="price">💰 10 Adet Seviye 3 Para</div>
                        <form method="POST" action="/satinal"><input type="hidden" name="urun" value="anahtar_vip"><button type="submit" class="btn">ENVANTERDEN AL</button></form>
                    </div>
                </div>
            `}
        ` : ''}

        <!-- GÜNLÜK ÖDÜL -->
        ${aktifSekme === 'oy' ? `
            ${!kullanici ? `
                <div class="lock">
                    <div style="font-size: 48px; margin-bottom: 15px;">🎁</div>
                    <h2 style="margin-bottom: 10px;">Ödül İçin Giriş Yap</h2>
                    <p style="color: var(--text-muted); margin-bottom: 25px;">Güvenlik nedeniyle sadece giriş yaptığın kendi hesabına günlük Vote Kasa Anahtarı gönderebilirsin.</p>
                    <a href="/giris" class="btn" style="display:inline-block; width:auto; padding: 14px 30px; text-decoration:none;">HESABINA GİRİŞ YAP</a>
                </div>
            ` : `
                <div class="form-box" style="text-align:center;">
                    <div style="font-size: 52px; margin-bottom: 10px;">🗝️</div>
                    <h2 style="font-size: 24px; margin-bottom: 10px;">Günlük Vote Kasa Ödülü</h2>
                    <p style="color: var(--text-muted); font-size: 14px; margin-bottom: 25px;">Aktif Hesap: <b style="color:var(--gold);">${kullanici}</b><br>Her 24 saatte bir ücretsiz ödülünü alarak <b>1x Vote Kasa Anahtarı + 10x Seviye 1 Para</b> kazan!</p>
                    <form method="POST" action="/oyver"><button type="submit" class="btn">ÖDÜLÜ HESABIMA GÖNDER</button></form>
                </div>
            `}
        ` : ''}

        <!-- GİRİŞ / KAYIT -->
        ${aktifSekme === 'giris' ? `
            <div class="form-box">
                ${!kullanici ? `
                    <h2 style="text-align:center; margin-bottom: 20px;">🔐 Oyuncu Hesap Doğrulama</h2>
                    <div class="tab-row">
                        <button type="button" class="t-btn active" onclick="switchTab('login', this)">Giriş Yap</button>
                        <button type="button" class="t-btn" onclick="switchTab('register', this)">Kayıt Ol</button>
                    </div>
                    <form id="loginForm" method="POST" action="/giris">
                        <input type="text" name="nick" placeholder="Minecraft Kullanıcı Adın" required>
                        <input type="password" name="sifre" placeholder="Şifren" required>
                        <button type="submit" class="btn">GÜVENLİ GİRİŞ YAP</button>
                    </form>
                    <form id="registerForm" method="POST" action="/kayit" style="display:none;">
                        <input type="text" name="nick" placeholder="Minecraft Kullanıcı Adın" required>
                        <input type="email" name="email" placeholder="E-Posta Adresin (İsteğe Bağlı)">
                        <input type="password" name="sifre" placeholder="Şifre Belirle (En az 5 karakter)" required minlength="5">
                        <button type="submit" class="btn btn-blue">HESABI OLUŞTUR</button>
                    </form>
                ` : `
                    <div style="display:flex; align-items:center; gap:15px; margin-bottom:25px; background:rgba(0,0,0,0.4); padding:15px; border-radius:12px; border:1px solid var(--border);">
                        <img src="https://mc-heads.net/avatar/${kullanici}/64" style="width:50px; height:50px; border-radius:10px;">
                        <div>
                            <h3 style="color:var(--gold); font-size:20px;">${kullanici}</h3>
                            <p style="font-size:13px; color:var(--text-muted);">E-Posta: <b style="color:#fff;">${uData?.email || 'Eklenmemiş'}</b></p>
                        </div>
                    </div>
                    <form method="POST" action="/guncelle">
                        <input type="email" name="email" placeholder="E-Posta Güncelle" value="${uData?.email || ''}">
                        <input type="password" name="yenisifre" placeholder="Yeni Şifre (Değiştirmeyeceksen boş bırak)" minlength="5">
                        <button type="submit" class="btn btn-blue">BİLGİLERİ GÜNCELLE</button>
                    </form>
                    <form method="POST" action="/cikis">
                        <button type="submit" class="btn btn-red">GÜVENLİ ÇIKIŞ YAP</button>
                    </form>
                `}
            </div>
        ` : ''}
    </div>

    <script>
        function copyIP() {
            navigator.clipboard.writeText("${SERVER_DOMAIN}");
            const lbl = document.getElementById("copyLabel");
            lbl.innerText = "KOPYALANDI ✔";
            lbl.style.background = "#10b981";
            setTimeout(() => { lbl.innerText = "KOPYALA"; lbl.style.background = "var(--gold)"; }, 2000);
        }
        function switchTab(tab, el) {
            document.querySelectorAll('.t-btn').forEach(b => b.classList.remove('active'));
            el.classList.add('active');
            document.getElementById('loginForm').style.display = tab === 'login' ? 'block' : 'none';
            document.getElementById('registerForm').style.display = tab === 'register' ? 'block' : 'none';
        }
    </script>
</body>
</html>`;
}

function parseBody(req) {
    return new Promise((resolve) => {
        let body = '';
        req.on('data', chunk => { body += chunk.toString(); });
        req.on('end', () => resolve(Object.fromEntries(new URLSearchParams(body))));
    });
}

function getCookieUser(req) {
    const cookie = req.headers.cookie || '';
    const match = cookie.match(/turan_token=([a-zA-Z0-9]+)/);
    return match ? oturumlar.get(match[1]) : null;
}

const server = http.createServer(async (req, res) => {
    const aktifKullanici = getCookieUser(req);

    if (req.method === 'POST') {
        const data = await parseBody(req);

        if (req.url === '/giris') {
            const nick = (data.nick || '').trim();
            const sifre = (data.sifre || '').trim();
            const key = nick.toLowerCase();
            const yerelKayit = kullanicilar.get(key);

            if (yerelKayit && yerelKayit.sifre === sifre) {
                const token = crypto.randomBytes(16).toString('hex');
                oturumlar.set(token, nick);
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': `turan_token=${token}; Path=/; HttpOnly` });
                return res.end(renderHTML('market', nick, { tip: 'basari', mesaj: `Hoş geldin ${nick}! Hesabın doğrulandı.` }));
            } else {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML('giris', null, { tip: 'hata', mesaj: 'Şifre veya kullanıcı adı hatalı! Kayıt olmayı dene.' }));
            }
        }

        if (req.url === '/kayit') {
            const nick = (data.nick || '').trim();
            const sifre = (data.sifre || '').trim();
            const key = nick.toLowerCase();

            if (!/^[a-zA-Z0-9_]{3,16}$/.test(nick) || sifre.length < 5) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML('giris', null, { tip: 'hata', mesaj: 'Geçerli bir kullanıcı adı ve en az 5 haneli şifre gir!' }));
            }
            kullanicilar.set(key, { nick, sifre, email: (data.email || '').trim() });
            
            // AuthMe yerine kendi Skript veritabanımıza kaydediyoruz
            await sendRconCommand(`sitesifre ${nick} ${sifre}`);

            const token = crypto.randomBytes(16).toString('hex');
            oturumlar.set(token, nick);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': `turan_token=${token}; Path=/; HttpOnly` });
            return res.end(renderHTML('market', nick, { tip: 'basari', mesaj: 'Hesabın başarıyla oluşturuldu!' }));
        }

        if (req.url === '/guncelle' && aktifKullanici) {
            const u = kullanicilar.get(aktifKullanici.toLowerCase()) || { nick: aktifKullanici };
            if (data.email !== undefined) u.email = data.email.trim();
            if (data.yenisifre && data.yenisifre.length >= 5) {
                u.sifre = data.yenisifre.trim();
                await sendRconCommand(`sitesifre ${aktifKullanici} ${u.sifre}`);
            }
            kullanicilar.set(aktifKullanici.toLowerCase(), u);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            return res.end(renderHTML('giris', aktifKullanici, { tip: 'basari', mesaj: 'Bilgilerin başarıyla güncellendi!' }));
        }

        if (req.url === '/cikis') {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': 'turan_token=; Path=/; Max-Age=0' });
            return res.end(renderHTML('ana', null, { tip: 'basari', mesaj: 'Hesabından güvenli çıkış yapıldı.' }));
        }

        if (req.url === '/oyver') {
            if (!aktifKullanici) return res.end(renderHTML('giris', null, { tip: 'hata', mesaj: 'Önce hesabına giriş yapmalısın!' }));
            const key = aktifKullanici.toLowerCase();
            const u = kullanicilar.get(key) || { nick: aktifKullanici };
            if (u.sonOy && (Date.now() - u.sonOy) < BEKLEME_SURESI) {
                const saat = Math.ceil((BEKLEME_SURESI - (Date.now() - u.sonOy)) / 3600000);
                return res.end(renderHTML('oy', aktifKullanici, { tip: 'hata', mesaj: `Zaten oy verdin! Tekrar almak için ${saat} saat beklemelisin.` }));
            }
            u.sonOy = Date.now();
            kullanicilar.set(key, u);
            await sendRconCommand(`oyverdi ${aktifKullanici}`);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            return res.end(renderHTML('oy', aktifKullanici, { tip: 'basari', mesaj: `Teşekkürler ${aktifKullanici}! Ödülün envanterine gönderildi!` }));
        }

        if (req.url === '/satinal') {
            if (!aktifKullanici) return res.end(renderHTML('giris', null, { tip: 'hata', mesaj: 'Alışveriş için giriş yapmalısın!' }));
            const urun = (data.urun || '').trim();
            const yanit = await sendRconCommand(`sitemarket ${aktifKullanici} ${urun}`);

            if (yanit.includes("BASARILI")) {
                return res.end(renderHTML('market', aktifKullanici, { tip: 'basari', mesaj: 'Satın alma başarılı! Envanterinden para düşüldü ve ürünün teslim edildi!' }));
            } else if (yanit.includes("YETERSIZ")) {
                return res.end(renderHTML('market', aktifKullanici, { tip: 'hata', mesaj: 'Envanterinde yeterli Seviye Parası bulunamadı!' }));
            } else if (yanit.includes("CEVRIMDISI")) {
                return res.end(renderHTML('market', aktifKullanici, { tip: 'hata', mesaj: 'Envanter kontrolü için şu an oyunda aktif olmalısın!' }));
            } else {
                return res.end(renderHTML('market', aktifKullanici, { tip: 'hata', mesaj: 'Sunucuya ulaşılamadı veya geçersiz ürün!' }));
            }
        }
    }

    let sekme = 'ana';
    if (req.url === '/market') sekme = 'market';
    else if (req.url === '/oy') sekme = 'oy';
    else if (req.url === '/giris') sekme = 'giris';

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(renderHTML(sekme, aktifKullanici));
});

server.listen(PORT, () => console.log(`TuranBoxPvP Tam Portal Aktif! Port: ${PORT}`));
