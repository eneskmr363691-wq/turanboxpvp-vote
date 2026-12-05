const net = require('net');
const http = require('http');
const crypto = require('crypto');

// ==========================================
// TURANBOXPVP SUNUCU & RCON AYARLARI
// ==========================================
const RCON_IP = "51.89.6.19";
const RCON_PORT = 10231;
const RCON_PASS = "TuranBoxRcon9921";
const SERVER_DOMAIN = "turan.mcsh.gg";
const PORT = process.env.PORT || 8192;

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

// ==========================================
// SEKMELI, ANIMASYONLU, ENVANTER MARKETLI WEB ARAYUZU
// ==========================================
function renderHTML(kullanici = null, bildirim = null, aktifSekme = "ana") {
    const uData = kullanici ? kullanicilar.get(kullanici.toLowerCase()) : null;

    return `<!DOCTYPE html>
<html lang="tr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>TuranBoxPvP | Resmi Web Portal & Envanter Marketi</title>
    <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;800;900&display=swap" rel="stylesheet">
    <style>
        :root {
            --gold: #f59e0b;
            --gold-light: #fbbf24;
            --gold-glow: rgba(245, 158, 11, 0.5);
            --dark: #050811;
            --panel: rgba(13, 19, 36, 0.85);
            --border: rgba(255, 255, 255, 0.08);
        }
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Outfit', sans-serif; }
        body { background: var(--dark); color: #fff; min-height: 100vh; overflow-x: hidden; position: relative; }
        #particles { position: fixed; top: 0; left: 0; width: 100%; height: 100%; z-index: -1; pointer-events: none; }
        .ambient {
            position: fixed; width: 750px; height: 750px; border-radius: 50%;
            background: radial-gradient(circle, rgba(245, 158, 11, 0.16) 0%, transparent 70%);
            top: -280px; left: 50%; transform: translateX(-50%); z-index: -2;
            animation: breathe 6s infinite alternate ease-in-out;
        }
        @keyframes breathe { 0% { transform: translateX(-50%) scale(0.9); opacity: 0.5; } 100% { transform: translateX(-50%) scale(1.15); opacity: 1; } }
        @keyframes popIn { from { opacity: 0; transform: translateY(18px) scale(0.97); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes floatHero { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-10px); } }

        /* NAVBAR & SEKMELER */
        nav {
            display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 15px;
            padding: 16px 7%; background: rgba(5, 8, 17, 0.9);
            backdrop-filter: blur(16px); border-bottom: 1px solid var(--border);
            position: sticky; top: 0; z-index: 100;
        }
        .brand { font-size: 26px; font-weight: 900; letter-spacing: 1.5px; color: #fff; text-decoration: none; }
        .brand span { color: var(--gold); text-shadow: 0 0 20px var(--gold-glow); }

        .nav-tabs { display: flex; gap: 8px; background: rgba(255,255,255,0.04); padding: 6px; border-radius: 14px; border: 1px solid var(--border); }
        .nav-tab {
            padding: 10px 18px; border-radius: 10px; border: none; background: transparent;
            color: #94a3b8; font-weight: 800; font-size: 14px; cursor: pointer; transition: 0.3s;
            display: flex; align-items: center; gap: 6px;
        }
        .nav-tab:hover { color: #fff; background: rgba(255,255,255,0.05); }
        .nav-tab.active { background: linear-gradient(135deg, #f59e0b, #d97706); color: #000; box-shadow: 0 4px 15px var(--gold-glow); }

        .nav-right { display: flex; align-items: center; gap: 12px; }
        .online-pill {
            display: flex; align-items: center; gap: 8px;
            background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.3);
            padding: 8px 14px; border-radius: 50px; font-size: 13px; font-weight: 800; color: #34d399;
        }
        .pulse-dot { width: 8px; height: 8px; background: #10b981; border-radius: 50%; animation: ping 1.5s infinite; }
        @keyframes ping { 0% { transform: scale(1); opacity: 1; } 70% { transform: scale(1.7); opacity: 0; } 100% { opacity: 0; } }

        /* BILDIRIM */
        .toast {
            max-width: 750px; margin: 20px auto 0; padding: 16px 24px; border-radius: 14px;
            text-align: center; font-weight: 700; font-size: 15px; animation: popIn 0.4s ease;
            background: rgba(16, 185, 129, 0.15); border: 1px solid #10b981; color: #34d399;
        }
        .toast.err { background: rgba(239, 68, 68, 0.15); border-color: #ef4444; color: #f87171; }

        /* SEKME ICERIKLERI */
        .tab-section { display: none; max-width: 1180px; margin: 30px auto 80px; padding: 0 20px; animation: popIn 0.5s ease-out; }
        .tab-section.active { display: block; }

        /* HERO */
        .hero-box {
            display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 30px;
            background: var(--panel); border: 1px solid var(--border); border-radius: 26px; padding: 45px;
            box-shadow: 0 25px 60px rgba(0,0,0,0.5); position: relative; overflow: hidden;
        }
        .hero-box::before { content: ''; position: absolute; top: 0; left: 0; width: 100%; height: 3px; background: linear-gradient(90deg, transparent, var(--gold), transparent); }
        .hero-left { flex: 1; min-width: 300px; }
        .badge { display: inline-block; background: rgba(245,158,11,0.15); color: var(--gold-light); border: 1px solid rgba(245,158,11,0.4); padding: 6px 14px; border-radius: 50px; font-size: 12px; font-weight: 800; margin-bottom: 15px; }
        .hero-left h1 { font-size: 48px; font-weight: 900; line-height: 1.1; margin-bottom: 15px; }
        .hero-left h1 span { background: linear-gradient(90deg, #f59e0b, #fde047, #f59e0b); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
        .hero-left p { color: #94a3b8; font-size: 16px; line-height: 1.6; margin-bottom: 25px; max-width: 520px; }
        .ip-btn {
            display: inline-flex; align-items: center; gap: 15px; background: rgba(245,158,11,0.15);
            border: 1.5px solid var(--gold); padding: 14px 26px; border-radius: 14px; cursor: pointer; transition: 0.3s;
        }
        .ip-btn:hover { transform: scale(1.03); box-shadow: 0 0 30px var(--gold-glow); }
        .ip-btn strong { font-size: 20px; color: var(--gold-light); letter-spacing: 1px; }
        .ip-btn span { background: var(--gold); color: #000; padding: 5px 12px; border-radius: 8px; font-size: 12px; font-weight: 900; }
        .hero-right { flex: 0.6; min-width: 240px; text-align: center; animation: floatHero 4s infinite ease-in-out; }
        .hero-right img { max-height: 250px; filter: drop-shadow(0 20px 30px rgba(245,158,11,0.35)); }

        /* GRID & KARTLAR */
        .grid-3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(310px, 1fr)); gap: 22px; margin-top: 25px; }
        .card {
            background: var(--panel); border: 1px solid var(--border); border-radius: 22px; padding: 28px;
            box-shadow: 0 20px 40px rgba(0,0,0,0.45); transition: 0.3s; position: relative; overflow: hidden;
        }
        .card:hover { transform: translateY(-5px); border-color: rgba(245,158,11,0.4); }
        .card h3 { font-size: 21px; margin-bottom: 8px; }
        .card p { color: #94a3b8; font-size: 14px; line-height: 1.5; margin-bottom: 18px; }

        .price-tag {
            display: inline-block; background: rgba(245,158,11,0.15); color: var(--gold-light);
            border: 1px solid rgba(245,158,11,0.3); padding: 6px 14px; border-radius: 10px;
            font-size: 13px; font-weight: 800; margin-bottom: 16px;
        }

        input {
            width: 100%; padding: 14px 16px; margin-bottom: 12px; border-radius: 12px;
            border: 1px solid rgba(255,255,255,0.1); background: rgba(5, 8, 17, 0.9);
            color: #fff; font-size: 15px; transition: 0.3s;
        }
        input:focus { outline: none; border-color: var(--gold); box-shadow: 0 0 15px rgba(245,158,11,0.25); }

        .btn {
            width: 100%; padding: 14px; border: none; border-radius: 12px;
            background: linear-gradient(90deg, #f59e0b, #d97706); color: #000;
            font-size: 14px; font-weight: 900; cursor: pointer; transition: 0.3s; text-transform: uppercase;
        }
        .btn:hover { transform: translateY(-2px); box-shadow: 0 10px 25px var(--gold-glow); }
        .btn-blue { background: linear-gradient(90deg, #3b82f6, #1d4ed8); color: #fff; }
        .btn-purple { background: linear-gradient(90deg, #a855f7, #7e22ce); color: #fff; }
        .btn-red { background: rgba(239,68,68,0.15); color: #f87171; border: 1px solid rgba(239,68,68,0.4); margin-top: 10px; }

        .sub-tabs { display: flex; gap: 10px; margin-bottom: 20px; }
        .sub-tab { padding: 10px 20px; border-radius: 12px; border: 1px solid var(--border); background: rgba(255,255,255,0.04); color: #94a3b8; font-weight: 800; cursor: pointer; }
        .sub-tab.active { background: var(--gold); color: #000; border-color: var(--gold); }
    </style>
</head>
<body>
    <canvas id="particles"></canvas>
    <div class="ambient"></div>

    <nav>
        <a href="/" class="brand">TURAN<span>BOXPVP</span></a>
        
        <div class="nav-tabs">
            <button class="nav-tab ${aktifSekme === 'ana' ? 'active' : ''}" onclick="acSekme('ana', this)">🏠 Ana Sayfa</button>
            <button class="nav-tab ${aktifSekme === 'market' ? 'active' : ''}" onclick="acSekme('market', this)">🛒 Site Market (Envanter)</button>
            <button class="nav-tab ${aktifSekme === 'vote' ? 'active' : ''}" onclick="acSekme('vote', this)">🎁 Günlük Oy</button>
            <button class="nav-tab ${aktifSekme === 'hesap' ? 'active' : ''}" onclick="acSekme('hesap', this)">🔐 ${kullanici ? kullanici : 'Giriş / Kayıt'}</button>
        </div>

        <div class="nav-right">
            <div class="online-pill">
                <div class="pulse-dot"></div>
                <span>AKTİF: ${canliOyuncuSayisi} / 20</span>
            </div>
        </div>
    </nav>

    ${bildirim ? `<div class="toast ${bildirim.tip === 'hata' ? 'err' : ''}">${bildirim.mesaj}</div>` : ''}

    <!-- ========================================== -->
    <!-- 1. SEKME: ANA SAYFA                        -->
    <!-- ========================================== -->
    <div id="sec-ana" class="tab-section ${aktifSekme === 'ana' ? 'active' : ''}">
        <div class="hero-box">
            <div class="hero-left">
                <div class="badge">⚡ 1.19 - 1.21 P2W OLMAYAN EMEK BOXPVP</div>
                <h1>KAZ, SAVAŞ VE<br><span>ARENAYA HÜKMET!</span></h1>
                <p>Oyun içinde kazandığın paralarla siteden VIP, özel kazmalar ve kasa anahtarları alabilir; günlük oy vererek ücretsiz ödüller kazanabilirsin!</p>
                <div class="ip-btn" onclick="copyIP()">
                    <strong>${SERVER_DOMAIN}</strong>
                    <span id="copyLbl">IP KOPYALA</span>
                </div>
            </div>
            <div class="hero-right">
                <img src="https://mc-heads.net/body/${kullanici || 'enes3636'}/right" alt="Karakter">
            </div>
        </div>

        <div class="grid-3">
            <div class="card">
                <h3>💰 3 Kademeli Para Sistemi</h3>
                <p>Madenlerden ve KOTH savaşlarından <b>Seviye 1, Seviye 2 ve Seviye 3 Para</b> kazan, sitedeki marketten harca!</p>
                <button class="btn" onclick="acSekme('market', document.querySelectorAll('.nav-tab')[1])">MARKETE GİT</button>
            </div>
            <div class="card">
                <h3>🔑 Vote, Turan & VIP Kasalar</h3>
                <p>Her gün ücretsiz oy vererek <b>Vote Kasa Anahtarı</b> kazan veya oyun parasıyla efsane kasaları aç!</p>
                <button class="btn btn-blue" onclick="acSekme('vote', document.querySelectorAll('.nav-tab')[2])">ÜCRETSİZ OY VER</button>
            </div>
            <div class="card">
                <h3>🔐 Tam AuthMe Koruması</h3>
                <p>Oyun içi şifrenle siteye giriş yap, e-posta ekle ve şifreni tek tıkla oyunla senkronize değiştir.</p>
                <button class="btn btn-purple" onclick="acSekme('hesap', document.querySelectorAll('.nav-tab')[3])">HESAP PORTALI</button>
            </div>
        </div>
    </div>

    <!-- ========================================== -->
    <!-- 2. SEKME: SITE MARKET (ENVANTER KONTROLLU) -->
    <!-- ========================================== -->
    <div id="sec-market" class="tab-section ${aktifSekme === 'market' ? 'active' : ''}">
        <div style="text-align:center; margin-bottom: 25px;">
            <h1 style="font-size: 36px; font-weight: 900;">🛒 ENVANTER TABANLI <span style="color:var(--gold)">SİTE MARKETİ</span></h1>
            <p style="color:#94a3b8; margin-top:6px;">Oyunda aktif olmalısın! Satın al butonuna bastığında sistem <b>oyundaki envanterini kontrol eder</b>, yeterli paran varsa eşyayı silip ödülünü anında verir.</p>
        </div>

        <div class="grid-3">
            <!-- VIP PAKETI -->
            <div class="card" style="border-color: rgba(245,158,11,0.4);">
                <div class="price-tag">💰 Ücret: 30 Stek (1920) Seviye 1 Para</div>
                <h3>👑 7 Günlük VIP Üyelik</h3>
                <p>Envanterinde <b>30 Stek Seviye 1 Para</b> varsa anında 7 günlük VIP yetkisi ve özel kiti hesabına tanımlanır!</p>
                <form method="POST" action="/market-al">
                    <input type="hidden" name="urun" value="vip_s1">
                    <input type="text" name="oyuncu" placeholder="Oyun İçi Kullanıcı Adın" value="${kullanici || ''}" required>
                    <button type="submit" class="btn">ENVANTERDEN AL (30 STEK)</button>
                </form>
            </div>

            <!-- VIP PAKETI (SEVIYE 3 PARA ILE) -->
            <div class="card" style="border-color: rgba(168,85,247,0.4);">
                <div class="price-tag" style="color:#d8b4fe; border-color:rgba(168,85,247,0.4);">💎 Ücret: 30 Adet Seviye 3 Para</div>
                <h3>👑 7 Günlük VIP (Hızlı Takas)</h3>
                <p>Envanterinde <b>30 Adet Seviye 3 Para</b> varsa tek tıkla 7 günlük VIP yetkisi kazan!</p>
                <form method="POST" action="/market-al">
                    <input type="hidden" name="urun" value="vip_s3">
                    <input type="text" name="oyuncu" placeholder="Oyun İçi Kullanıcı Adın" value="${kullanici || ''}" required>
                    <button type="submit" class="btn btn-purple">ENVANTERDEN AL (30 S3 PARA)</button>
                </form>
            </div>

            <!-- TURAN KAZMA -->
            <div class="card">
                <div class="price-tag">💰 Ücret: 5 Stek (320) Seviye 1 Para</div>
                <h3>⛏️ Turan Kazması (Verimlilik 6)</h3>
                <p>Madenleri ışık hızında kazmak için Verimlilik 6, Kırılmazlık 4 ve Servet 3 büyülü özel kazma!</p>
                <form method="POST" action="/market-al">
                    <input type="hidden" name="urun" value="kazma_turan">
                    <input type="text" name="oyuncu" placeholder="Oyun İçi Kullanıcı Adın" value="${kullanici || ''}" required>
                    <button type="submit" class="btn">ENVANTERDEN AL (5 STEK)</button>
                </form>
            </div>

            <!-- EJDERHA KAZMA -->
            <div class="card">
                <div class="price-tag" style="color:#93c5fd; border-color:rgba(59,130,246,0.4);">💠 Ücret: 2 Stek (128) Seviye 2 Para</div>
                <h3>🔥 Ejderha Kazması (Verimlilik 8)</h3>
                <p>Verimlilik 8, Kırılmazlık 5, Servet 4 ve Tamir büyülerine sahip en üst seviye kazma!</p>
                <form method="POST" action="/market-al">
                    <input type="hidden" name="urun" value="kazma_ejderha">
                    <input type="text" name="oyuncu" placeholder="Oyun İçi Kullanıcı Adın" value="${kullanici || ''}" required>
                    <button type="submit" class="btn btn-blue">ENVANTERDEN AL (2 STEK S2)</button>
                </form>
            </div>

            <!-- TURAN KASA ANAHTARI -->
            <div class="card">
                <div class="price-tag">💰 Ücret: 64 Adet Seviye 1 Para</div>
                <h3>🗝️ 1x Turan Kasa Anahtarı</h3>
                <p>Spawn'daki Turan Kasasını açarak güçlü elmas/netherite setler ve paralar kazan!</p>
                <form method="POST" action="/market-al">
                    <input type="hidden" name="urun" value="anahtar_turan">
                    <input type="text" name="oyuncu" placeholder="Oyun İçi Kullanıcı Adın" value="${kullanici || ''}" required>
                    <button type="submit" class="btn">ENVANTERDEN AL (64 S1 PARA)</button>
                </form>
            </div>

            <!-- VIP KASA ANAHTARI -->
            <div class="card">
                <div class="price-tag" style="color:#d8b4fe; border-color:rgba(168,85,247,0.4);">💎 Ücret: 10 Adet Seviye 3 Para</div>
                <h3>🔮 1x VIP Kasa Anahtarı</h3>
                <p>Sunucunun en değerli kasası! İçinden VIP Kağıdı, Ejderha Kazması ve P5 setler çıkar!</p>
                <form method="POST" action="/market-al">
                    <input type="hidden" name="urun" value="anahtar_vip">
                    <input type="text" name="oyuncu" placeholder="Oyun İçi Kullanıcı Adın" value="${kullanici || ''}" required>
                    <button type="submit" class="btn btn-purple">ENVANTERDEN AL (10 S3 PARA)</button>
                </form>
            </div>
        </div>
    </div>

    <!-- ========================================== -->
    <!-- 3. SEKME: GUNLUK OY & ODUL                 -->
    <!-- ========================================== -->
    <div id="sec-vote" class="tab-section ${aktifSekme === 'vote' ? 'active' : ''}">
        <div class="card" style="max-width: 550px; margin: 0 auto; text-align:center;">
            <h2>🎁 Günlük Ücretsiz Oy Ödülü</h2>
            <p>Her 24 saatte bir ücretsiz oyunu kullan; anında <b>1x Vote Kasa Anahtarı</b> ve <b>10x Seviye 1 Para</b> envanterine gelsin!</p>
            <form method="POST" action="/oyver">
                <input type="text" name="oyuncu" placeholder="Minecraft Kullanıcı Adın" value="${kullanici || ''}" required maxlength="16" style="text-align:center;">
                <button type="submit" class="btn">OY VER VE ÖDÜLÜ KAP</button>
            </form>
        </div>
    </div>

    <!-- ========================================== -->
    <!-- 4. SEKME: OYUNCU PORTALI (AUTHME)          -->
    <!-- ========================================== -->
    <div id="sec-hesap" class="tab-section ${aktifSekme === 'hesap' ? 'active' : ''}">
        <div class="card" style="max-width: 520px; margin: 0 auto;">
            ${!kullanici ? `
                <h2>🔐 AuthMe Oyuncu Portalı</h2>
                <p>Oyunda zaten kayıtlıysan doğrudan oyun şifrenle <b>Giriş Yap</b>, hiç kayıt olmadıysan <b>Kayıt Ol</b> sekmesini kullan.</p>
                <div class="sub-tabs">
                    <button type="button" class="sub-tab active" onclick="switchAuth('login', this)">Giriş Yap</button>
                    <button type="button" class="sub-tab" onclick="switchAuth('register', this)">Yeni Kayıt</button>
                </div>

                <form id="f-login" method="POST" action="/giris">
                    <input type="text" name="nick" placeholder="Oyun İçi Kullanıcı Adın" required>
                    <input type="password" name="sifre" placeholder="Oyundaki AuthMe Şifren" required>
                    <button type="submit" class="btn btn-blue">GİRİŞ YAP</button>
                </form>

                <form id="f-reg" method="POST" action="/kayit" style="display:none;">
                    <input type="text" name="nick" placeholder="Oyun İçi Kullanıcı Adın" required>
                    <input type="email" name="email" placeholder="E-Posta Adresin (İsteğe Bağlı)">
                    <input type="password" name="sifre" placeholder="Şifre Belirle (Oyunda da geçerli olur)" required minlength="5">
                    <button type="submit" class="btn">KAYIT OL VE OYUNLA EŞLEŞTİR</button>
                </form>
            ` : `
                <div style="display:flex; align-items:center; gap:15px; margin-bottom:20px; background:rgba(0,0,0,0.35); padding:15px; border-radius:14px;">
                    <img src="https://mc-heads.net/avatar/${kullanici}/100" style="width:60px; height:60px; border-radius:12px; border:2px solid var(--gold);">
                    <div>
                        <h3 style="color:var(--gold-light);">${kullanici}</h3>
                        <span style="font-size:13px; color:#94a3b8;">E-Posta: <b>${uData?.email || 'Eklenmemiş'}</b></span>
                    </div>
                </div>
                <form method="POST" action="/guncelle">
                    <label style="font-size:12px; color:#94a3b8; font-weight:700; display:block; margin-bottom:6px;">E-POSTA EKLE / GÜNCELLE</label>
                    <input type="email" name="email" placeholder="ornek@gmail.com" value="${uData?.email || ''}">
                    <label style="font-size:12px; color:#94a3b8; font-weight:700; display:block; margin-bottom:6px;">YENİ ŞİFRE (OYUNDAKİ AUTHME ŞİFREN DE DEĞİŞİR)</label>
                    <input type="password" name="yenisifre" placeholder="Yeni şifren (Değiştirmek istemiyorsan boş bırak)" minlength="5">
                    <button type="submit" class="btn btn-blue">BİLGİLERİ GÜNCELLE</button>
                </form>
                <form method="POST" action="/cikis">
                    <button type="submit" class="btn btn-red">ÇIKIŞ YAP</button>
                </form>
            `}
        </div>
    </div>

    <script>
        function acSekme(id, btn) {
            document.querySelectorAll('.tab-section').forEach(s => s.classList.remove('active'));
            document.querySelectorAll('.nav-tab').forEach(b => b.classList.remove('active'));
            document.getElementById('sec-' + id).classList.add('active');
            if (btn) btn.classList.add('active');
        }
        function switchAuth(t, btn) {
            document.querySelectorAll('.sub-tab').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById('f-login').style.display = t === 'login' ? 'block' : 'none';
            document.getElementById('f-reg').style.display = t === 'register' ? 'block' : 'none';
        }
        function copyIP() {
            navigator.clipboard.writeText("${SERVER_DOMAIN}");
            const l = document.getElementById("copyLbl");
            l.innerText = "KOPYALANDI! ✔"; l.style.background = "#10b981"; l.style.color = "#fff";
            setTimeout(() => { l.innerText = "IP KOPYALA"; l.style.background = "#f59e0b"; l.style.color = "#000"; }, 2000);
        }
        // Altin Parcacik Animasyonu
        const canvas = document.getElementById('particles');
        const ctx = canvas.getContext('2d');
        canvas.width = window.innerWidth; canvas.height = window.innerHeight;
        let pts = Array.from({length: 45}, () => ({ x: Math.random()*canvas.width, y: Math.random()*canvas.height, r: Math.random()*2+0.6, dx: (Math.random()-0.5)*0.4, dy: -Math.random()*0.6-0.2 }));
        function anim() {
            ctx.clearRect(0,0,canvas.width,canvas.height);
            ctx.fillStyle = "rgba(245,158,11,0.45)";
            pts.forEach(p => { ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,Math.PI*2); ctx.fill(); p.x+=p.dx; p.y+=p.dy; if(p.y<0) p.y=canvas.height; if(p.x<0||p.x>canvas.width) p.dx*=-1; });
            requestAnimationFrame(anim);
        }
        anim();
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

        // 1. SITE MARKET (ENVANTER KONTROLLU SATIN ALMA)
        if (req.url === '/market-al') {
            const oyuncu = (data.oyuncu || '').trim();
            const urun = (data.urun || '').trim();
            if (!/^[a-zA-Z0-9_]{3,16}$/.test(oyuncu)) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(aktifKullanici, { tip: 'hata', mesaj: 'Geçersiz kullanıcı adı!' }, 'market'));
            }
            // Sunucudaki Skript komutunu calistirir ve sonucu okur
            const sonuc = await sendRconCommand(`sitemarket ${oyuncu} ${urun}`);
            if (sonuc.includes("BASARILI")) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(aktifKullanici, { tip: 'basari', mesaj: `Tebrikler ${oyuncu}! Envanterindeki para alındı ve ürünün anında teslim edildi!` }, 'market'));
            } else if (sonuc.includes("YETERSIZ")) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(aktifKullanici, { tip: 'hata', mesaj: `Envanterinde yeterli para yok! Oyundaki envanterini kontrol et.` }, 'market'));
            } else {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(aktifKullanici, { tip: 'hata', mesaj: `İşlem başarısız! Satın alırken oyunda aktif (çevrimiçi) olmalısın.` }, 'market'));
            }
        }

        // 2. OY VERME
        if (req.url === '/oyver') {
            const oyuncu = (data.oyuncu || '').trim();
            if (!/^[a-zA-Z0-9_]{3,16}$/.test(oyuncu)) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(aktifKullanici, { tip: 'hata', mesaj: 'Geçersiz kullanıcı adı!' }, 'vote'));
            }
            const key = oyuncu.toLowerCase();
            const u = kullanicilar.get(key) || {};
            if (u.sonOy && (Date.now() - u.sonOy) < BEKLEME_SURESI) {
                const saat = Math.ceil((BEKLEME_SURESI - (Date.now() - u.sonOy)) / 3600000);
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(aktifKullanici, { tip: 'hata', mesaj: `Zaten oy verdin! Tekrar almak için ${saat} saat beklemelisin.` }, 'vote'));
            }
            u.sonOy = Date.now();
            kullanicilar.set(key, u);
            await sendRconCommand(`oyverdi ${oyuncu}`);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            return res.end(renderHTML(aktifKullanici, { tip: 'basari', mesaj: `Harika ${oyuncu}! 1x Vote Kasa Anahtarı + 10x Seviye 1 Para gönderildi!` }, 'vote'));
        }

        // 3. KAYIT OLMA
        if (req.url === '/kayit') {
            const nick = (data.nick || '').trim();
            const key = nick.toLowerCase();
            const mevcut = kullanicilar.get(key) || {};
            kullanicilar.set(key, { ...mevcut, nick, sifre: data.sifre, email: data.email || '' });
            await sendRconCommand(`sitesifre ${nick} ${data.sifre}`);
            const token = crypto.randomBytes(16).toString('hex');
            oturumlar.set(token, nick);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': `turan_token=${token}; Path=/; HttpOnly` });
            return res.end(renderHTML(nick, { tip: 'basari', mesaj: 'Hesabın oluşturuldu ve oyundaki AuthMe şifrenle eşleştirildi!' }, 'hesap'));
        }

        // 4. GIRIS YAPMA (AUTHME DOGRULAMALI - ZATEN KAYITLI OLANLAR ICIN)
        if (req.url === '/giris') {
            const nick = (data.nick || '').trim();
            const key = nick.toLowerCase();
            const u = kullanicilar.get(key);

            // Once site hafizasini kontrol et, yoksa sunucudaki AuthMe'ye sor!
            let girisBasarili = false;
            if (u && u.sifre === data.sifre) {
                girisBasarili = true;
            } else {
                const authResp = await sendRconCommand(`authme checkpassword ${nick} ${data.sifre}`);
                if (authResp.toLowerCase().includes("valid") || authResp.toLowerCase().includes("correct") || authResp.toLowerCase().includes("true")) {
                    girisBasarili = true;
                    kullanicilar.set(key, { ...(u || {}), nick, sifre: data.sifre, email: u?.email || '' });
                }
            }

            if (!girisBasarili) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(null, { tip: 'hata', mesaj: 'Kullanıcı adı veya AuthMe şifresi hatalı!' }, 'hesap'));
            }
            const token = crypto.randomBytes(16).toString('hex');
            oturumlar.set(token, nick);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': `turan_token=${token}; Path=/; HttpOnly` });
            return res.end(renderHTML(nick, { tip: 'basari', mesaj: `Hoş geldin ${nick}! AuthMe hesabınla giriş yapıldı.` }, 'hesap'));
        }

        // 5. E-POSTA VE SIFRE GUNCELLEME
        if (req.url === '/guncelle' && aktifKullanici) {
            const key = aktifKullanici.toLowerCase();
            const u = kullanicilar.get(key) || { nick: aktifKullanici };
            if (data.email !== undefined) u.email = data.email.trim();
            if (data.yenisifre && data.yenisifre.length >= 5) {
                u.sifre = data.yenisifre;
                await sendRconCommand(`sitesifre ${aktifKullanici} ${data.yenisifre}`);
            }
            kullanicilar.set(key, u);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            return res.end(renderHTML(aktifKullanici, { tip: 'basari', mesaj: 'Bilgilerin ve oyundaki AuthMe şifren güncellendi!' }, 'hesap'));
        }

        // 6. CIKIS
        if (req.url === '/cikis') {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': 'turan_token=; Path=/; Max-Age=0' });
            return res.end(renderHTML(null, { tip: 'basari', mesaj: 'Çıkış yapıldı.' }, 'ana'));
        }
    }

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(renderHTML(aktifKullanici, null, 'ana'));
});

server.listen(PORT, () => console.log(`TuranBoxPvP Sekmeli Web Portal Aktif! Port: ${PORT}`));
