const net = require('net');
const http = require('http');
const crypto = require('crypto');

// --- TURANBOXPVP SUNUCU AYARLARI ---
const RCON_IP = "51.89.6.19";
const RCON_PORT = 10231;
const RCON_PASS = "TuranBoxRcon9921";
const SERVER_DOMAIN = "turan.mcsh.gg";
const PORT = process.env.PORT || 8192;

// Guvenli Oturum ve Hafiza Veritabani
const kullanicilar = new Map(); // lowercase_nick -> { nick, sifre, email, sonOy }
const oturumlar = new Map();    // token -> exact_nick
const BEKLEME_SURESI = 24 * 60 * 60 * 1000;

// RCON Komut Gonderici (Yanit Okumali)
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

// Canli Oyuncu Sayisi ve Isimleri Cekme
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

// Sekmeli & Ultra OP HTML Arayuzu
function renderHTML(aktifSekme = 'ana', kullanici = null, bildirim = null) {
    const uData = kullanici ? kullanicilar.get(kullanici.toLowerCase()) : null;

    return `<!DOCTYPE html>
<html lang="tr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>TuranBoxPvP | Resmi Portal & Envanter Marketi</title>
    <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;800;900&display=swap" rel="stylesheet">
    <style>
        :root {
            --gold: #f59e0b;
            --gold-light: #fbbf24;
            --gold-glow: rgba(245, 158, 11, 0.45);
            --dark: #050811;
            --panel: rgba(13, 19, 36, 0.85);
            --border: rgba(255, 255, 255, 0.09);
        }
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Outfit', sans-serif; }
        body { background: var(--dark); color: #fff; min-height: 100vh; overflow-x: hidden; position: relative; }
        #particles { position: fixed; top: 0; left: 0; width: 100%; height: 100%; z-index: -1; pointer-events: none; }
        .ambient {
            position: fixed; width: 700px; height: 700px; border-radius: 50%;
            background: radial-gradient(circle, rgba(245, 158, 11, 0.16) 0%, transparent 70%);
            top: -250px; left: 50%; transform: translateX(-50%); z-index: -2;
            animation: breathe 6s infinite alternate ease-in-out;
        }
        @keyframes breathe { 0% { transform: translateX(-50%) scale(0.9); opacity: 0.6; } 100% { transform: translateX(-50%) scale(1.15); opacity: 1; } }
        @keyframes popIn { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes floatHero { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-10px); } }

        nav {
            display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 15px;
            padding: 16px 6%; background: rgba(5, 8, 17, 0.9);
            backdrop-filter: blur(15px); border-bottom: 1px solid var(--border);
            position: sticky; top: 0; z-index: 100;
        }
        .brand { font-size: 25px; font-weight: 900; letter-spacing: 1.5px; color: #fff; text-decoration: none; }
        .brand span { color: var(--gold); text-shadow: 0 0 20px var(--gold-glow); }

        .nav-tabs { display: flex; gap: 8px; flex-wrap: wrap; }
        .nav-tab {
            text-decoration: none; color: #94a3b8; padding: 10px 18px; border-radius: 12px;
            font-weight: 700; font-size: 14px; transition: 0.25s; border: 1px solid transparent;
            display: flex; align-items: center; gap: 7px;
        }
        .nav-tab:hover { color: #fff; background: rgba(255,255,255,0.05); }
        .nav-tab.active { background: var(--gold); color: #000; box-shadow: 0 0 20px var(--gold-glow); }

        .online-pill {
            display: flex; align-items: center; gap: 8px;
            background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.35);
            padding: 8px 15px; border-radius: 50px; font-size: 13px; font-weight: 800; color: #34d399;
        }
        .pulse-dot { width: 8px; height: 8px; background: #10b981; border-radius: 50%; animation: ping 1.5s infinite; }
        @keyframes ping { 0% { transform: scale(1); opacity: 1; } 70% { transform: scale(1.7); opacity: 0; } 100% { opacity: 0; } }

        .container { max-width: 1120px; margin: 35px auto 80px; padding: 0 20px; animation: popIn 0.5s ease-out; }
        .toast {
            max-width: 720px; margin: 0 auto 25px; padding: 16px 24px; border-radius: 14px;
            text-align: center; font-weight: 700; font-size: 15px; animation: popIn 0.3s ease;
            background: rgba(16, 185, 129, 0.15); border: 1px solid #10b981; color: #34d399;
        }
        .toast.err { background: rgba(239, 68, 68, 0.15); border-color: #ef4444; color: #f87171; }

        .hero { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 30px; padding: 20px 0; }
        .hero-left { flex: 1; min-width: 300px; }
        .tag-line { display: inline-block; background: rgba(245, 158, 11, 0.15); color: var(--gold-light); border: 1px solid rgba(245, 158, 11, 0.4); padding: 6px 14px; border-radius: 50px; font-size: 12px; font-weight: 800; margin-bottom: 16px; }
        .hero-left h1 { font-size: 48px; font-weight: 900; line-height: 1.1; margin-bottom: 16px; }
        .hero-left h1 span { background: linear-gradient(90deg, #f59e0b, #fde047, #f59e0b); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
        .hero-left p { color: #94a3b8; font-size: 17px; line-height: 1.6; margin-bottom: 26px; }
        .ip-btn {
            display: inline-flex; align-items: center; gap: 15px;
            background: linear-gradient(135deg, rgba(245, 158, 11, 0.2), rgba(15, 23, 42, 0.95));
            border: 1.5px solid var(--gold); padding: 14px 26px; border-radius: 14px; cursor: pointer; transition: 0.3s;
        }
        .ip-btn:hover { transform: scale(1.03); box-shadow: 0 10px 30px rgba(245, 158, 11, 0.35); }
        .ip-btn strong { font-size: 20px; color: var(--gold-light); }
        .ip-btn span { background: var(--gold); color: #000; padding: 5px 12px; border-radius: 8px; font-size: 12px; font-weight: 900; }
        .hero-right { flex: 0.6; min-width: 240px; text-align: center; animation: floatHero 4s infinite ease-in-out; }
        .hero-right img { max-height: 250px; filter: drop-shadow(0 20px 30px rgba(245, 158, 11, 0.3)); }

        .market-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 22px; margin-top: 20px; }
        .item-card {
            background: var(--panel); border: 1px solid var(--border); border-radius: 20px; padding: 26px;
            text-align: center; transition: 0.3s; position: relative; overflow: hidden;
        }
        .item-card::before { content: ''; position: absolute; top: 0; left: 0; width: 100%; height: 3px; background: linear-gradient(90deg, transparent, var(--gold), transparent); }
        .item-card:hover { transform: translateY(-6px); border-color: var(--gold); box-shadow: 0 15px 35px rgba(245, 158, 11, 0.2); }
        .item-icon { font-size: 42px; margin-bottom: 12px; }
        .item-card h3 { font-size: 20px; color: #fff; margin-bottom: 8px; }
        .item-card p { font-size: 13px; color: #94a3b8; margin-bottom: 18px; min-height: 38px; }
        .price-tag { display: inline-block; background: rgba(245, 158, 11, 0.15); color: var(--gold-light); border: 1px solid rgba(245, 158, 11, 0.35); padding: 6px 14px; border-radius: 10px; font-weight: 800; font-size: 13px; margin-bottom: 16px; }

        .box-card { max-width: 520px; margin: 0 auto; background: var(--panel); border: 1px solid var(--border); border-radius: 22px; padding: 34px; box-shadow: 0 25px 50px rgba(0,0,0,0.5); }
        input {
            width: 100%; padding: 15px 18px; margin-bottom: 14px; border-radius: 12px;
            border: 1px solid rgba(255,255,255,0.1); background: rgba(5, 8, 17, 0.9);
            color: #fff; font-size: 15px; transition: 0.3s;
        }
        input:focus { outline: none; border-color: var(--gold); box-shadow: 0 0 15px rgba(245, 158, 11, 0.25); }
        .btn-main {
            width: 100%; padding: 14px; border: none; border-radius: 12px;
            background: linear-gradient(90deg, #f59e0b, #d97706); color: #000;
            font-size: 14px; font-weight: 900; cursor: pointer; transition: 0.3s; text-transform: uppercase;
        }
        .btn-main:hover { transform: translateY(-2px); box-shadow: 0 10px 25px rgba(245, 158, 11, 0.35); }
        .btn-blue { background: linear-gradient(90deg, #3b82f6, #1d4ed8); color: #fff; }
        .btn-red { background: rgba(239, 68, 68, 0.15); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.4); margin-top: 10px; }

        .tab-row { display: flex; gap: 10px; margin-bottom: 20px; background: rgba(0,0,0,0.4); padding: 6px; border-radius: 12px; }
        .t-btn { flex: 1; padding: 10px; border: none; background: transparent; color: #94a3b8; border-radius: 8px; cursor: pointer; font-weight: 700; }
        .t-btn.active { background: var(--gold); color: #000; }
        .lock-box { text-align: center; padding: 50px 20px; background: var(--panel); border: 1px dashed rgba(245, 158, 11, 0.4); border-radius: 22px; max-width: 550px; margin: 20px auto; }
        .player-chip { display: inline-block; background: rgba(255,255,255,0.06); padding: 5px 12px; border-radius: 8px; font-size: 13px; margin: 4px; border: 1px solid var(--border); }
    </style>
</head>
<body>
    <canvas id="particles"></canvas>
    <div class="ambient"></div>

    <nav>
        <a href="/" class="brand">TURAN<span>BOXPVP</span></a>
        <div class="nav-tabs">
            <a href="/" class="nav-tab ${aktifSekme === 'ana' ? 'active' : ''}">🏠 Ana Sayfa</a>
            <a href="/market" class="nav-tab ${aktifSekme === 'market' ? 'active' : ''}">🛒 Site Market</a>
            <a href="/oy" class="nav-tab ${aktifSekme === 'oy' ? 'active' : ''}">🎁 Günlük Oy</a>
            <a href="/giris" class="nav-tab ${aktifSekme === 'giris' ? 'active' : ''}">
                ${kullanici ? `<img src="https://mc-heads.net/avatar/${kullanici}/20" style="border-radius:4px;"> ${kullanici}` : '🔐 Giriş / Kayıt'}
            </a>
        </div>
        <div class="online-pill">
            <div class="pulse-dot"></div>
            <span>AKTİF: ${canliOyuncuSayisi} / 20</span>
        </div>
    </nav>

    <div class="container">
        ${bildirim ? `<div class="toast ${bildirim.tip === 'hata' ? 'err' : ''}">${bildirim.mesaj}</div>` : ''}

        ${aktifSekme === 'ana' ? `
            <div class="hero">
                <div class="hero-left">
                    <div class="tag-line">⚡ 1.19 - 1.21 P2W OLMAYAN BOXPVP</div>
                    <h1>KAZ, SAVAŞ VE<br><span>ZİRVEYE HÜKMET!</span></h1>
                    <p>Envanterindeki Seviye Paraları ile siteden anında VIP ve özel kazmalar al, günlük oyunu kullanıp Vote Kasası aç!</p>
                    <div class="ip-btn" onclick="copyIP()">
                        <strong>${SERVER_DOMAIN}</strong>
                        <span id="copyLabel">IP KOPYALA</span>
                    </div>
                    <div style="margin-top: 25px;">
                        <span style="font-size: 12px; color: #94a3b8; font-weight: 800; display: block; margin-bottom: 8px;">ŞU AN OYUNDA OLANLAR (${canliOyuncuSayisi}):</span>
                        ${aktifOyuncuListesi.length > 0 ? aktifOyuncuListesi.map(p => `<span class="player-chip">🟢 ${p}</span>`).join('') : '<span style="font-size:13px; color:#64748b;">Sunucu aktif, oyuncular bekleniyor...</span>'}
                    </div>
                </div>
                <div class="hero-right">
                    <img src="https://mc-heads.net/body/${kullanici || 'enes3636'}/right" alt="Karakter">
                </div>
            </div>
        ` : ''}

        ${aktifSekme === 'market' ? `
            ${!kullanici ? `
                <div class="lock-box">
                    <div style="font-size: 48px; margin-bottom: 12px;">🔒</div>
                    <h2 style="margin-bottom: 10px;">Site Market Kilitli</h2>
                    <p style="color: #94a3b8; margin-bottom: 22px;">Başka oyuncuların hesabını korumak için sadece kendi hesabına giriş yaparak envanterindeki paralarla alışveriş yapabilirsin.</p>
                    <a href="/giris" class="btn-main" style="display:inline-block; width:auto; padding: 14px 30px; text-decoration:none;">HESABINA GİRİŞ YAP</a>
                </div>
            ` : `
                <div style="text-align:center; margin-bottom: 25px;">
                    <h1 style="font-size: 34px; font-weight: 900;">🛒 ENVANTER KONTROLLÜ SİTE MARKET</h1>
                    <p style="color: #94a3b8;">Giriş Yapılan Hesap: <b style="color:#fbbf24;">${kullanici}</b> — Satın alırken oyunda aktif olmalısın!</p>
                </div>
                <div class="market-grid">
                    <div class="item-card">
                        <div class="item-icon">👑</div>
                        <h3>VIP Üyelik (7 Gün)</h3>
                        <p>Özel VIP tagı, VIP kiti ve VIP kasası erişimi sağlar.</p>
                        <div class="price-tag">💰 30 Stek Seviye 1 Para</div>
                        <form method="POST" action="/satinal">
                            <input type="hidden" name="urun" value="vip_s1">
                            <button type="submit" class="btn-main">ENVANTERDEN AL</button>
                        </form>
                    </div>

                    <div class="item-card">
                        <div class="item-icon">💎</div>
                        <h3>VIP Üyelik (Seviye 3)</h3>
                        <p>Yüksek seviye parası biriktirenler için hızlı VIP alımı.</p>
                        <div class="price-tag">💰 30 Adet Seviye 3 Para</div>
                        <form method="POST" action="/satinal">
                            <input type="hidden" name="urun" value="vip_s3">
                            <button type="submit" class="btn-main">ENVANTERDEN AL</button>
                        </form>
                    </div>

                    <div class="item-card">
                        <div class="item-icon">⛏️</div>
                        <h3>Turan Kazması</h3>
                        <p>Verimlilik 6, Servet 4 ve Kırılmazlık 5 özel maden kazması.</p>
                        <div class="price-tag">💰 10 Stek Seviye 1 Para</div>
                        <form method="POST" action="/satinal">
                            <input type="hidden" name="urun" value="kazma_turan">
                            <button type="submit" class="btn-main">ENVANTERDEN AL</button>
                        </form>
                    </div>

                    <div class="item-card">
                        <div class="item-icon">🐉</div>
                        <h3>Ejderha Kazması</h3>
                        <p>Verimlilik 8, Servet 5 ve Tamir büyülü efsanevi kazma.</p>
                        <div class="price-tag">💰 15 Adet Seviye 2 Para</div>
                        <form method="POST" action="/satinal">
                            <input type="hidden" name="urun" value="kazma_ejder">
                            <button type="submit" class="btn-main">ENVANTERDEN AL</button>
                        </form>
                    </div>

                    <div class="item-card">
                        <div class="item-icon">🗝️</div>
                        <h3>Turan Kasa Anahtarı</h3>
                        <p>Spawn'daki Turan Kasasından nadir eşyalar çıkar.</p>
                        <div class="price-tag">💰 5 Stek Seviye 1 Para</div>
                        <form method="POST" action="/satinal">
                            <input type="hidden" name="urun" value="anahtar_turan">
                            <button type="submit" class="btn-main">ENVANTERDEN AL</button>
                        </form>
                    </div>

                    <div class="item-card">
                        <div class="item-icon">🌟</div>
                        <h3>VIP Kasa Anahtarı</h3>
                        <p>En nadir setleri ve eşyaları barındıran VIP Kasa anahtarı.</p>
                        <div class="price-tag">💰 10 Adet Seviye 3 Para</div>
                        <form method="POST" action="/satinal">
                            <input type="hidden" name="urun" value="anahtar_vip">
                            <button type="submit" class="btn-main">ENVANTERDEN AL</button>
                        </form>
                    </div>
                </div>
            `}
        ` : ''}

        ${aktifSekme === 'oy' ? `
            ${!kullanici ? `
                <div class="lock-box">
                    <div style="font-size: 48px; margin-bottom: 12px;">🎁</div>
                    <h2 style="margin-bottom: 10px;">Oy Ödülü İçin Giriş Yap</h2>
                    <p style="color: #94a3b8; margin-bottom: 22px;">Güvenlik nedeniyle sadece giriş yaptığın kendi hesabına günlük Vote Kasa Anahtarı gönderebilirsin.</p>
                    <a href="/giris" class="btn-main" style="display:inline-block; width:auto; padding: 14px 30px; text-decoration:none;">HESABINA GİRİŞ YAP</a>
                </div>
            ` : `
                <div class="box-card" style="text-align:center;">
                    <div style="font-size: 52px; margin-bottom: 10px;">🗝️</div>
                    <h2 style="font-size: 26px; margin-bottom: 8px;">Günlük Vote Kasa Ödülü</h2>
                    <p style="color: #94a3b8; font-size: 14px; margin-bottom: 22px;">Aktif Hesap: <b style="color:#fbbf24;">${kullanici}</b><br>Her 24 saatte bir ücretsiz oyunu kullanarak <b>1x Vote Kasa Anahtarı + 10x Seviye 1 Para</b> kazan!</p>
                    <form method="POST" action="/oyver">
                        <button type="submit" class="btn-main">OY VER VE ÖDÜLÜ HESABIMA GÖNDER</button>
                    </form>
                </div>
            `}
        ` : ''}

        ${aktifSekme === 'giris' ? `
            <div class="box-card">
                ${!kullanici ? `
                    <h2 style="text-align:center; margin-bottom: 6px;">🔐 Oyuncu Hesap Doğrulama</h2>
                    <p style="text-align:center; color:#94a3b8; font-size:13px; margin-bottom: 20px;">💡 <b>İlk kez mi giriyorsun?</b> Oyunda <b>/sitekayit &lt;şifren&gt;</b> yazarak hesabını eşleştir veya aşağıdan Kayıt Ol sekmesini kullan!</p>
                    <div class="tab-row">
                        <button type="button" class="t-btn active" onclick="switchTab('login', this)">Giriş Yap</button>
                        <button type="button" class="t-btn" onclick="switchTab('register', this)">Kayıt Ol / Eşleştir</button>
                    </div>

                    <form id="loginForm" method="POST" action="/giris">
                        <input type="text" name="nick" placeholder="Minecraft Kullanıcı Adın" required>
                        <input type="password" name="sifre" placeholder="Şifren" required>
                        <button type="submit" class="btn-main">GÜVENLİ GİRİŞ YAP</button>
                    </form>

                    <form id="registerForm" method="POST" action="/kayit" style="display:none;">
                        <input type="text" name="nick" placeholder="Minecraft Kullanıcı Adın" required>
                        <input type="email" name="email" placeholder="E-Posta Adresin (İsteğe Bağlı)">
                        <input type="password" name="sifre" placeholder="Şifre Belirle (Oyunda da geçerli olur)" required minlength="5">
                        <button type="submit" class="btn-main btn-blue">HESABI OLUŞTUR VE EŞLEŞTİR</button>
                    </form>
                ` : `
                    <div style="display:flex; align-items:center; gap:15px; margin-bottom:20px; background:rgba(0,0,0,0.35); padding:15px; border-radius:14px;">
                        <img src="https://mc-heads.net/avatar/${kullanici}/80" style="width:60px; height:60px; border-radius:12px; border:2px solid var(--gold);">
                        <div>
                            <h3 style="color:var(--gold-light); font-size:21px;">${kullanici}</h3>
                            <p style="font-size:13px; color:#94a3b8;">E-Posta: <b style="color:#fff;">${uData?.email || 'Eklenmemiş'}</b></p>
                        </div>
                    </div>
                    <form method="POST" action="/guncelle">
                        <label style="font-size:12px; color:#94a3b8; font-weight:700; display:block; margin-bottom:5px;">E-POSTA EKLE / GÜNCELLE</label>
                        <input type="email" name="email" placeholder="ornek@gmail.com" value="${uData?.email || ''}">
                        <label style="font-size:12px; color:#94a3b8; font-weight:700; display:block; margin-bottom:5px;">YENİ ŞİFRE (OYUNDAKİ AUTHME ŞİFREN DE DEĞİŞİR)</label>
                        <input type="password" name="yenisifre" placeholder="Değiştirmek istemiyorsan boş bırak" minlength="5">
                        <button type="submit" class="btn-main btn-blue">BİLGİLERİ GÜNCELLE</button>
                    </form>
                    <form method="POST" action="/cikis">
                        <button type="submit" class="btn-main btn-red">GÜVENLİ ÇIKIŞ YAP</button>
                    </form>
                `}
            </div>
        ` : ''}
    </div>

    <script>
        function copyIP() {
            navigator.clipboard.writeText("${SERVER_DOMAIN}");
            const lbl = document.getElementById("copyLabel");
            lbl.innerText = "KOPYALANDI! ✔";
            lbl.style.background = "#10b981";
            lbl.style.color = "#fff";
            setTimeout(() => { lbl.innerText = "IP KOPYALA"; lbl.style.background = "#f59e0b"; lbl.style.color = "#000"; }, 2000);
        }
        function switchTab(tab, el) {
            document.querySelectorAll('.t-btn').forEach(b => b.classList.remove('active'));
            el.classList.add('active');
            document.getElementById('loginForm').style.display = tab === 'login' ? 'block' : 'none';
            document.getElementById('registerForm').style.display = tab === 'register' ? 'block' : 'none';
        }
        const canvas = document.getElementById('particles');
        const ctx = canvas.getContext('2d');
        canvas.width = window.innerWidth; canvas.height = window.innerHeight;
        let particles = Array.from({length: 40}, () => ({
            x: Math.random() * canvas.width, y: Math.random() * canvas.height,
            r: Math.random() * 2.2 + 0.5, dx: (Math.random() - 0.5) * 0.4, dy: -Math.random() * 0.6 - 0.2
        }));
        function animate() {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = "rgba(245, 158, 11, 0.45)";
            particles.forEach(p => {
                ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
                p.x += p.dx; p.y += p.dy;
                if (p.y < 0) p.y = canvas.height;
                if (p.x < 0 || p.x > canvas.width) p.dx *= -1;
            });
            requestAnimationFrame(animate);
        }
        animate();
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

        // 1. GIRIS YAPMA (Hem Site Hafizasi Hem Sunucu /sitekayit Kontrolu)
        if (req.url === '/giris') {
            const nick = (data.nick || '').trim();
            const sifre = (data.sifre || '').trim();
            const key = nick.toLowerCase();

            // Once sunucudan /sitekayit ile kayitli sifreyi kontrol et
            const rconCevap = await sendRconCommand(`sitesifrekontrol ${nick} ${sifre}`);
            const yerelKayit = kullanicilar.get(key);

            if (rconCevap.includes("DOGRU") || (yerelKayit && yerelKayit.sifre === sifre)) {
                const mevcut = yerelKayit || { nick, email: '' };
                mevcut.sifre = sifre;
                mevcut.nick = nick;
                kullanicilar.set(key, mevcut);

                const token = crypto.randomBytes(16).toString('hex');
                oturumlar.set(token, nick);
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': `turan_token=${token}; Path=/; HttpOnly` });
                return res.end(renderHTML('market', nick, { tip: 'basari', mesaj: `Hoş geldin ${nick}! Hesabın doğrulandı.` }));
            } else {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML('giris', null, { tip: 'hata', mesaj: 'Şifre hatalı! İlk kez giriyorsan oyunda /sitekayit <şifre> yaz veya Kayıt Ol sekmesini kullan.' }));
            }
        }

        // 2. KAYIT OLMA / ESLESTIRME
        if (req.url === '/kayit') {
            const nick = (data.nick || '').trim();
            const sifre = (data.sifre || '').trim();
            const key = nick.toLowerCase();

            if (!/^[a-zA-Z0-9_]{3,16}$/.test(nick) || sifre.length < 5) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML('giris', null, { tip: 'hata', mesaj: 'Geçerli bir kullanıcı adı ve en az 5 haneli şifre gir!' }));
            }
            const mevcut = kullanicilar.get(key) || {};
            kullanicilar.set(key, { ...mevcut, nick, sifre, email: (data.email || '').trim() });
            await sendRconCommand(`sitesifre ${nick} ${sifre}`);

            const token = crypto.randomBytes(16).toString('hex');
            oturumlar.set(token, nick);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': `turan_token=${token}; Path=/; HttpOnly` });
            return res.end(renderHTML('market', nick, { tip: 'basari', mesaj: 'Hesabın oluşturuldu ve oyun içi AuthMe şifrenle eşleştirildi!' }));
        }

        // 3. E-POSTA VE SIFRE GUNCELLEME
        if (req.url === '/guncelle' && aktifKullanici) {
            const u = kullanicilar.get(aktifKullanici.toLowerCase()) || { nick: aktifKullanici };
            if (data.email !== undefined) u.email = data.email.trim();
            if (data.yenisifre && data.yenisifre.length >= 5) {
                u.sifre = data.yenisifre.trim();
                await sendRconCommand(`sitesifre ${aktifKullanici} ${u.sifre}`);
            }
            kullanicilar.set(aktifKullanici.toLowerCase(), u);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            return res.end(renderHTML('giris', aktifKullanici, { tip: 'basari', mesaj: 'Bilgilerin ve oyun içi AuthMe şifren başarıyla güncellendi!' }));
        }

        // 4. CIKIS YAPMA
        if (req.url === '/cikis') {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': 'turan_token=; Path=/; Max-Age=0' });
            return res.end(renderHTML('ana', null, { tip: 'basari', mesaj: 'Hesabından güvenli çıkış yapıldı.' }));
        }

        // 5. OY VERME (Sadece Giris Yapan Kendi Hesabina)
        if (req.url === '/oyver') {
            if (!aktifKullanici) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML('giris', null, { tip: 'hata', mesaj: 'Önce hesabına giriş yapmalısın!' }));
            }
            const key = aktifKullanici.toLowerCase();
            const u = kullanicilar.get(key) || { nick: aktifKullanici };
            if (u.sonOy && (Date.now() - u.sonOy) < BEKLEME_SURESI) {
                const saat = Math.ceil((BEKLEME_SURESI - (Date.now() - u.sonOy)) / 3600000);
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML('oy', aktifKullanici, { tip: 'hata', mesaj: `Zaten oy verdin! Tekrar almak için ${saat} saat beklemelisin.` }));
            }
            u.sonOy = Date.now();
            kullanicilar.set(key, u);
            await sendRconCommand(`oyverdi ${aktifKullanici}`);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            return res.end(renderHTML('oy', aktifKullanici, { tip: 'basari', mesaj: `Teşekkürler ${aktifKullanici}! 1x Vote Kasa Anahtarı + 10x Seviye 1 Para envanterine gönderildi!` }));
        }

        // 6. ENVANTER KONTROLLU SITE MARKET SATIN ALMA (Sadece Kendi Hesabina)
        if (req.url === '/satinal') {
            if (!aktifKullanici) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML('giris', null, { tip: 'hata', mesaj: 'Marketten alışveriş yapmak için giriş yapmalısın!' }));
            }
            const urun = (data.urun || '').trim();
            const yanit = await sendRconCommand(`sitemarket ${aktifKullanici} ${urun}`);

            if (yanit.includes("BASARILI")) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML('market', aktifKullanici, { tip: 'basari', mesaj: 'Satın alma başarılı! Envanterinden para düşüldü ve ürünün teslim edildi!' }));
            } else if (yanit.includes("YETERSIZ")) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML('market', aktifKullanici, { tip: 'hata', mesaj: 'Envanterinde yeterli Seviye Parası bulunamadı!' }));
            } else if (yanit.includes("CEVRIMDISI")) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML('market', aktifKullanici, { tip: 'hata', mesaj: 'Envanter kontrolü için şu an oyunda aktif olmalısın!' }));
            } else {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML('market', aktifKullanici, { tip: 'hata', mesaj: 'Sunucuya ulaşılamadı veya geçersiz ürün!' }));
            }
        }
    }

    // Sayfa Yonlendirmeleri
    let sekme = 'ana';
    if (req.url === '/market') sekme = 'market';
    else if (req.url === '/oy') sekme = 'oy';
    else if (req.url === '/giris') sekme = 'giris';

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(renderHTML(sekme, aktifKullanici));
});

server.listen(PORT, () => console.log(`TuranBoxPvP Tam Portal Aktif! Port: ${PORT}`));
