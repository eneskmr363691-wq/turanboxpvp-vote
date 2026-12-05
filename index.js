const net = require('net');
const http = require('http');
const crypto = require('crypto');

// --- TURANBOXPVP SUNUCU AYARLARI ---
const RCON_IP = "51.89.6.19";
const RCON_PORT = 10231;
const RCON_PASS = "TuranBoxRcon9921";
const SERVER_DOMAIN = "turan.mcsh.gg";
const PORT = process.env.PORT || 8192;

// Kalici olmayan ama Render uyku moduna girmedigi surece aktif kalan bellek
const kullanicilar = new Map();
const oturumlar = new Map();
const BEKLEME_SURESI = 24 * 60 * 60 * 1000;

function sendRconCommand(command) {
    return new Promise((resolve) => {
        const client = new net.Socket();
        client.setTimeout(4000);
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
        client.on('error', () => resolve(""));
        client.on('timeout', () => { client.destroy(); resolve(""); });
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
setInterval(guncelleSunucuDurumu, 20000);
guncelleSunucuDurumu();

function renderHTML(kullanici = null, bildirim = null) {
    const uData = kullanici ? kullanicilar.get(kullanici.toLowerCase()) : null;

    return `<!DOCTYPE html>
<html lang="tr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>TuranBoxPvP | Resmi Portal & Oy Merkezi</title>
    <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;800;900&display=swap" rel="stylesheet">
    <style>
        :root {
            --gold: #f59e0b;
            --gold-light: #fbbf24;
            --gold-glow: rgba(245, 158, 11, 0.5);
            --dark: #050811;
            --panel: rgba(13, 19, 36, 0.82);
            --border: rgba(255, 255, 255, 0.09);
        }
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Outfit', sans-serif; }
        body {
            background: var(--dark);
            color: #fff;
            min-height: 100vh;
            overflow-x: hidden;
            position: relative;
        }
        #particles { position: fixed; top: 0; left: 0; width: 100%; height: 100%; z-index: -1; pointer-events: none; }
        
        .ambient-1 {
            position: fixed; width: 750px; height: 750px; border-radius: 50%;
            background: radial-gradient(circle, rgba(245, 158, 11, 0.18) 0%, transparent 70%);
            top: -250px; left: 50%; transform: translateX(-50%); z-index: -2;
            animation: breathe 6s infinite alternate ease-in-out;
        }
        @keyframes breathe { 0% { transform: translateX(-50%) scale(0.9); opacity: 0.6; } 100% { transform: translateX(-50%) scale(1.15); opacity: 1; } }
        @keyframes floatHero { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-10px); } }
        @keyframes popIn { from { opacity: 0; transform: scale(0.94) translateY(20px); } to { opacity: 1; transform: scale(1) translateY(0); } }

        nav {
            display: flex; justify-content: space-between; align-items: center;
            padding: 18px 8%; background: rgba(5, 8, 17, 0.88);
            backdrop-filter: blur(15px); border-bottom: 1px solid var(--border);
            position: sticky; top: 0; z-index: 100;
        }
        .brand { display: flex; align-items: center; gap: 12px; text-decoration: none; color: #fff; font-size: 26px; font-weight: 900; letter-spacing: 1.5px; }
        .brand span { color: var(--gold); text-shadow: 0 0 20px var(--gold-glow); }
        
        .nav-right { display: flex; align-items: center; gap: 15px; }
        .online-pill {
            display: flex; align-items: center; gap: 10px;
            background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.3);
            padding: 8px 16px; border-radius: 50px; font-size: 13px; font-weight: 800; color: #34d399;
        }
        .pulse-dot { width: 9px; height: 9px; background: #10b981; border-radius: 50%; box-shadow: 0 0 12px #10b981; animation: ping 1.5s infinite; }
        @keyframes ping { 0% { transform: scale(1); opacity: 1; } 70% { transform: scale(1.6); opacity: 0; } 100% { opacity: 0; } }

        .auth-trigger {
            background: linear-gradient(135deg, #f59e0b, #d97706); color: #000;
            border: none; padding: 10px 20px; border-radius: 10px; font-weight: 800;
            font-size: 14px; cursor: pointer; transition: 0.3s; display: flex; align-items: center; gap: 8px; text-decoration: none;
        }
        .auth-trigger:hover { transform: translateY(-2px); box-shadow: 0 0 20px var(--gold-glow); }

        .hero {
            max-width: 1150px; margin: 40px auto 20px; padding: 30px 20px;
            display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 30px;
            animation: popIn 0.7s ease-out;
        }
        .hero-left { flex: 1; min-width: 300px; }
        .tag-line {
            display: inline-block; background: rgba(245, 158, 11, 0.15); color: var(--gold-light);
            border: 1px solid rgba(245, 158, 11, 0.4); padding: 6px 14px; border-radius: 50px;
            font-size: 12px; font-weight: 800; letter-spacing: 1px; margin-bottom: 16px;
        }
        .hero-left h1 { font-size: 52px; font-weight: 900; line-height: 1.08; margin-bottom: 16px; }
        .hero-left h1 span { background: linear-gradient(90deg, #f59e0b, #fde047, #f59e0b); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
        .hero-left p { color: #94a3b8; font-size: 17px; line-height: 1.6; margin-bottom: 28px; max-width: 540px; }

        .ip-btn {
            display: inline-flex; align-items: center; gap: 16px;
            background: linear-gradient(135deg, rgba(245, 158, 11, 0.2), rgba(15, 23, 42, 0.95));
            border: 1.5px solid var(--gold); padding: 15px 28px; border-radius: 16px;
            cursor: pointer; transition: 0.3s; box-shadow: 0 10px 30px rgba(245, 158, 11, 0.2);
        }
        .ip-btn:hover { transform: scale(1.03); box-shadow: 0 15px 40px rgba(245, 158, 11, 0.4); }
        .ip-btn strong { font-size: 21px; color: var(--gold-light); letter-spacing: 1px; }
        .ip-btn span { background: var(--gold); color: #000; padding: 5px 12px; border-radius: 8px; font-size: 12px; font-weight: 900; }

        .hero-right { flex: 0.7; min-width: 260px; text-align: center; animation: floatHero 4s infinite ease-in-out; }
        .hero-right img { max-height: 270px; filter: drop-shadow(0 20px 30px rgba(245, 158, 11, 0.3)); }

        .toast {
            max-width: 700px; margin: 0 auto 25px; padding: 16px 24px; border-radius: 14px;
            text-align: center; font-weight: 700; font-size: 15px; animation: popIn 0.4s ease;
            background: rgba(16, 185, 129, 0.15); border: 1px solid #10b981; color: #34d399;
            box-shadow: 0 10px 25px rgba(16, 185, 129, 0.15);
        }
        .toast.err { background: rgba(239, 68, 68, 0.15); border-color: #ef4444; color: #f87171; box-shadow: 0 10px 25px rgba(239, 68, 68, 0.15); }

        .grid { max-width: 1150px; margin: 10px auto 80px; padding: 0 20px; display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 25px; }
        .card {
            background: var(--panel); backdrop-filter: blur(18px);
            border: 1px solid var(--border); border-radius: 22px; padding: 32px;
            box-shadow: 0 25px 50px rgba(0,0,0,0.5); transition: 0.3s; position: relative; overflow: hidden;
        }
        .card::before {
            content: ''; position: absolute; top: 0; left: 0; width: 100%; height: 3px;
            background: linear-gradient(90deg, transparent, var(--gold), transparent);
        }
        .card:hover { transform: translateY(-5px); border-color: rgba(245, 158, 11, 0.35); }
        .card h2 { font-size: 23px; margin-bottom: 8px; color: #fff; }
        .card p.desc { color: #94a3b8; font-size: 14px; margin-bottom: 22px; line-height: 1.5; }

        input {
            width: 100%; padding: 15px 18px; margin-bottom: 14px; border-radius: 12px;
            border: 1px solid rgba(255,255,255,0.1); background: rgba(5, 8, 17, 0.9);
            color: #fff; font-size: 15px; transition: 0.3s;
        }
        input:focus { outline: none; border-color: var(--gold); box-shadow: 0 0 18px rgba(245, 158, 11, 0.25); }

        .btn-main {
            width: 100%; padding: 15px; border: none; border-radius: 12px;
            background: linear-gradient(90deg, #f59e0b, #d97706); color: #000;
            font-size: 15px; font-weight: 900; cursor: pointer; transition: 0.3s;
            text-transform: uppercase; letter-spacing: 0.8px;
        }
        .btn-main:hover { transform: translateY(-2px); box-shadow: 0 12px 25px rgba(245, 158, 11, 0.4); }
        .btn-sec { background: linear-gradient(90deg, #3b82f6, #1d4ed8); color: #fff; }
        .btn-out { background: rgba(239, 68, 68, 0.15); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.4); margin-top: 10px; }

        .tab-row { display: flex; gap: 10px; margin-bottom: 20px; background: rgba(0,0,0,0.4); padding: 6px; border-radius: 12px; }
        .t-btn { flex: 1; padding: 10px; border: none; background: transparent; color: #94a3b8; border-radius: 8px; cursor: pointer; font-weight: 700; transition: 0.3s; }
        .t-btn.active { background: var(--gold); color: #000; }

        .profile-head { display: flex; align-items: center; gap: 16px; background: rgba(0,0,0,0.4); padding: 16px; border-radius: 16px; margin-bottom: 20px; border: 1px solid var(--border); }
        .profile-head img { width: 60px; height: 60px; border-radius: 12px; border: 2px solid var(--gold); }
        .player-chip { display: inline-block; background: rgba(255,255,255,0.06); padding: 5px 12px; border-radius: 8px; font-size: 13px; margin: 4px; border: 1px solid var(--border); }
        .info-box { background: rgba(59, 130, 246, 0.1); border: 1px solid rgba(59, 130, 246, 0.3); padding: 12px; border-radius: 10px; font-size: 13px; color: #93c5fd; margin-bottom: 15px; line-height: 1.4; }
    </style>
</head>
<body>
    <canvas id="particles"></canvas>
    <div class="ambient-1"></div>

    <nav>
        <a href="/" class="brand">TURAN<span>BOXPVP</span></a>
        <div class="nav-right">
            <div class="online-pill">
                <div class="pulse-dot"></div>
                <span>AKTİF: ${canliOyuncuSayisi} / 20</span>
            </div>
            ${kullanici ? `
                <a href="#portal" class="auth-trigger">
                    <img src="https://mc-heads.net/avatar/${kullanici}/24" style="border-radius:4px;">
                    <span>${kullanici}</span>
                </a>
            ` : `
                <a href="#portal" class="auth-trigger">GİRİŞ / KAYIT</a>
            `}
        </div>
    </nav>

    <div class="hero">
        <div class="hero-left">
            <div class="tag-line">⚡ 1.19 - 1.21 EMEK BOXPVP SUNUCUSU</div>
            <h1>SINIRLARI ZORLA,<br><span>ARENAYA HÜKMET!</span></h1>
            <p>P2W olmayan adaletli ekonomi, 3 Kademeli Özel Para Sistemi, Vote & Turan Kasaları ve otomatik KOTH savaşları seni bekliyor.</p>
            <div class="ip-btn" onclick="copyServerIP()">
                <strong>${SERVER_DOMAIN}</strong>
                <span id="copyLabel">IP KOPYALA</span>
            </div>
        </div>
        <div class="hero-right">
            <img src="https://mc-heads.net/body/${kullanici || 'enes3636'}/right" alt="Karakter">
        </div>
    </div>

    ${bildirim ? `<div class="toast ${bildirim.tip === 'hata' ? 'err' : ''}">${bildirim.mesaj}</div>` : ''}

    <div class="grid" id="portal">
        <div class="card">
            <h2>🗝️ Günlük Vote & Kasa Ödülü</h2>
            <p class="desc">Her 24 saatte bir ücretsiz oyunu kullan, anında <b>1x Vote Kasa Anahtarı + 10x Seviye 1 Para</b> envanterine gelsin!</p>
            <form method="POST" action="/oyver">
                <input type="text" name="oyuncu" placeholder="Minecraft Kullanıcı Adın" value="${kullanici || ''}" required maxlength="16">
                <button type="submit" class="btn-main">OY VER VE VOTE ANAHTARI AL</button>
            </form>
            <div style="margin-top: 22px; border-top: 1px solid var(--border); padding-top: 16px;">
                <span style="font-size: 12px; color: #94a3b8; font-weight: 700; display: block; margin-bottom: 8px;">ŞU AN SUNUCUDA OLANLAR (${canliOyuncuSayisi}):</span>
                ${aktifOyuncuListesi.length > 0 ? aktifOyuncuListesi.map(p => `<span class="player-chip">🟢 ${p}</span>`).join('') : '<span style="font-size:13px; color:#64748b;">Şu an sunucuda oyuncu bekleniyor...</span>'}
            </div>
        </div>

        <div class="card">
            ${!kullanici ? `
                <h2>🔐 Oyuncu Portalı (AuthMe)</h2>
                <div class="info-box">
                    <b>Oyunda zaten kayıtlı mısın?</b><br>
                    Oyundaki şifrenle doğrudan <b>Giriş Yap</b> veya yeni şifre belirlemek için <b>Kayıt Ol / Eşleştir</b> sekmesini kullan!
                </div>
                <div class="tab-row">
                    <button type="button" class="t-btn active" onclick="switchTab('login', this)">Giriş Yap</button>
                    <button type="button" class="t-btn" onclick="switchTab('register', this)">Hesap Eşleştir / Kayıt</button>
                </div>

                <form id="loginForm" method="POST" action="/giris">
                    <input type="text" name="nick" placeholder="Minecraft Kullanıcı Adın" required>
                    <input type="password" name="sifre" placeholder="Oyundaki AuthMe Şifren" required>
                    <button type="submit" class="btn-main btn-sec">GİRİŞ YAP</button>
                </form>

                <form id="registerForm" method="POST" action="/kayit" style="display:none;">
                    <input type="text" name="nick" placeholder="Minecraft Kullanıcı Adın" required>
                    <input type="email" name="email" placeholder="E-Posta Adresin (İsteğe Bağlı)">
                    <input type="password" name="sifre" placeholder="Yeni Şifre (Oyunda da geçerli olur)" required minlength="5">
                    <button type="submit" class="btn-main">KAYIT OL VE ŞİFREYİ EŞİTLE</button>
                </form>
            ` : `
                <div class="profile-head">
                    <img src="https://mc-heads.net/avatar/${kullanici}/100" alt="Avatar">
                    <div>
                        <h3 style="color:var(--gold-light); font-size:21px;">${kullanici}</h3>
                        <p style="font-size:13px; color:#94a3b8;">E-Posta: <b style="color:#fff;">${uData?.email || 'Henüz eklenmedi'}</b></p>
                    </div>
                </div>

                <form method="POST" action="/guncelle">
                    <label style="font-size:12px; color:#94a3b8; font-weight:700; display:block; margin-bottom:6px;">E-POSTA ADRESİ EKLE / DEĞİŞTİR</label>
                    <input type="email" name="email" placeholder="ornek@gmail.com" value="${uData?.email || ''}">
                    
                    <label style="font-size:12px; color:#94a3b8; font-weight:700; display:block; margin-bottom:6px;">YENİ ŞİFRE (OYUNDAKİ AUTHME ŞİFREN DE DEĞİŞİR)</label>
                    <input type="password" name="yenisifre" placeholder="Değiştirmek istemiyorsan boş bırak" minlength="5">
                    
                    <button type="submit" class="btn-main btn-sec">DEĞİŞİKLİKLERİ KAYDET</button>
                </form>
                <form method="POST" action="/cikis">
                    <button type="submit" class="btn-main btn-out">HESAPTAN ÇIKIŞ YAP</button>
                </form>
            `}
        </div>
    </div>

    <script>
        function copyServerIP() {
            navigator.clipboard.writeText("${SERVER_DOMAIN}");
            const lbl = document.getElementById("copyLabel");
            lbl.innerText = "KOPYALANDI! ✔";
            lbl.style.background = "#10b981";
            lbl.style.color = "#fff";
            setTimeout(() => {
                lbl.innerText = "IP KOPYALA";
                lbl.style.background = "#f59e0b";
                lbl.style.color = "#000";
            }, 2200);
        }

        function switchTab(tab, el) {
            document.querySelectorAll('.t-btn').forEach(b => b.classList.remove('active'));
            el.classList.add('active');
            document.getElementById('loginForm').style.display = tab === 'login' ? 'block' : 'none';
            document.getElementById('registerForm').style.display = tab === 'register' ? 'block' : 'none';
        }

        const canvas = document.getElementById('particles');
        const ctx = canvas.getContext('2d');
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
        let particles = [];
        for (let i = 0; i < 45; i++) {
            particles.push({
                x: Math.random() * canvas.width,
                y: Math.random() * canvas.height,
                r: Math.random() * 2.2 + 0.5,
                dx: (Math.random() - 0.5) * 0.4,
                dy: -Math.random() * 0.6 - 0.2
            });
        }
        function animateParticles() {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = "rgba(245, 158, 11, 0.45)";
            particles.forEach(p => {
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fill();
                p.x += p.dx; p.y += p.dy;
                if (p.y < 0) p.y = canvas.height;
                if (p.x < 0 || p.x > canvas.width) p.dx *= -1;
            });
            requestAnimationFrame(animateParticles);
        }
        animateParticles();
        window.addEventListener('resize', () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; });
    </script>
</body>
</html>`;
}

function parseBody(req) {
    return new Promise((resolve) => {
        let body = '';
        req.on('data', chunk => { body += chunk.toString(); });
        req.on('end', () => {
            const params = new URLSearchParams(body);
            resolve(Object.fromEntries(params));
        });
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

        // 1. OY VERME (Vote Kasa Anahtari + 10x Para 1 verir)
        if (req.url === '/oyver') {
            const oyuncu = (data.oyuncu || '').trim();
            if (!/^[a-zA-Z0-9_]{3,16}$/.test(oyuncu)) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(aktifKullanici, { tip: 'hata', mesaj: 'Geçersiz Minecraft kullanıcı adı!' }));
            }
            const key = oyuncu.toLowerCase();
            const u = kullanicilar.get(key) || {};
            if (u.sonOy && (Date.now() - u.sonOy) < BEKLEME_SURESI) {
                const saat = Math.ceil((BEKLEME_SURESI - (Date.now() - u.sonOy)) / 3600000);
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(aktifKullanici, { tip: 'hata', mesaj: `Zaten oy verdin! Tekrar almak için ${saat} saat beklemelisin.` }));
            }
            u.sonOy = Date.now();
            kullanicilar.set(key, u);
            await sendRconCommand(`oyverdi ${oyuncu}`);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            return res.end(renderHTML(aktifKullanici, { tip: 'basari', mesaj: `Teşekkürler ${oyuncu}! 1x Vote Kasa Anahtarı ve 10x Seviye 1 Para envanterine gönderildi!` }));
        }

        // 2. KAYIT OLMA / HESAP ESLESTIRME
        if (req.url === '/kayit') {
            const nick = (data.nick || '').trim();
            const key = nick.toLowerCase();
            const mevcut = kullanicilar.get(key) || {};
            kullanicilar.set(key, { ...mevcut, nick, sifre: data.sifre, email: data.email || '' });
            await sendRconCommand(`sitesifre ${nick} ${data.sifre}`);

            const token = crypto.randomBytes(16).toString('hex');
            oturumlar.set(token, nick);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': `turan_token=${token}; Path=/; HttpOnly` });
            return res.end(renderHTML(nick, { tip: 'basari', mesaj: 'Hesabın oluşturuldu ve oyundaki AuthMe şifrenle eşleştirildi!' }));
        }

        // 3. GIRIS YAPMA (Oyunda zaten kayitli olanlari da dogrudan iceri alir ve senkronize eder!)
        if (req.url === '/giris') {
            const nick = (data.nick || '').trim();
            const sifre = (data.sifre || '').trim();
            const key = nick.toLowerCase();
            let u = kullanicilar.get(key);

            if (!u || !u.sifre) {
                // Eger oyuncu oyunda AuthMe ile kayitli ama siteye ilk kez giriyorsa, RCON ile AuthMe sifresini dogrula veya senkronize et
                const rconYanit = await sendRconCommand(`authme checkpassword ${nick} ${sifre}`);
                if (rconYanit.toLowerCase().includes("bad") || rconYanit.toLowerCase().includes("wrong") || rconYanit.toLowerCase().includes("not registered")) {
                    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                    return res.end(renderHTML(null, { tip: 'hata', mesaj: 'AuthMe şifren yanlış veya oyunda kayıtlı değilsin! Yeni hesap için "Hesap Eşleştir / Kayıt" sekmesini kullan.' }));
                }
                u = { nick, sifre: sifre, email: '' };
                kullanicilar.set(key, u);
            } else if (u.sifre !== sifre) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(null, { tip: 'hata', mesaj: 'Girdiğin şifre hatalı!' }));
            }

            const token = crypto.randomBytes(16).toString('hex');
            oturumlar.set(token, u.nick || nick);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': `turan_token=${token}; Path=/; HttpOnly` });
            return res.end(renderHTML(u.nick || nick, { tip: 'basari', mesaj: `Hoş geldin ${nick}! Hesabın doğrulandı.` }));
        }

        // 4. E-POSTA VE AUTHME SIFRE GUNCELLEME
        if (req.url === '/guncelle' && aktifKullanici) {
            const key = aktifKullanici.toLowerCase();
            const u = kullanicilar.get(key);
            if (data.email !== undefined) u.email = data.email.trim();
            if (data.yenisifre && data.yenisifre.length >= 5) {
                u.sifre = data.yenisifre;
                await sendRconCommand(`sitesifre ${aktifKullanici} ${data.yenisifre}`);
            }
            kullanicilar.set(key, u);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            return res.end(renderHTML(aktifKullanici, { tip: 'basari', mesaj: 'E-posta ve oyun içi AuthMe şifren başarıyla güncellendi!' }));
        }

        // 5. CIKIS
        if (req.url === '/cikis') {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': 'turan_token=; Path=/; Max-Age=0' });
            return res.end(renderHTML(null, { tip: 'basari', mesaj: 'Başarıyla çıkış yapıldı.' }));
        }
    }

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(renderHTML(aktifKullanici));
});

server.listen(PORT, () => console.log(`TuranBoxPvP Ultra OP Site Aktif! Port: ${PORT}`));
