const net = require('net');
const http = require('http');
const crypto = require('crypto');

// --- TURANBOXPVP RCON AYARLARI ---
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

// Canli Oyuncu Sayisi ve Listesi
let canliOyuncuSayisi = 0;
let aktifOyuncular = [];
async function guncelleDurum() {
    const res = await sendRconCommand("list");
    const match = res.match(/There are (\d+)/);
    if (match) canliOyuncuSayisi = parseInt(match[1]);
    const parts = res.split(':');
    if (parts[1]) {
        aktifOyuncular = parts[1].split(',').map(s => s.trim()).filter(Boolean);
    }
}
setInterval(guncelleDurum, 20000);
guncelleDurum();

// SEKMELI, ANIMASYONLU VE KULLANICI KORUMALI WEB ARAYUZU
function renderHTML(kullanici = null, bildirim = null, aktifSekme = "anasayfa") {
    const uData = kullanici ? kullanicilar.get(kullanici.toLowerCase()) : null;

    return `<!DOCTYPE html>
<html lang="tr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>TuranBoxPvP | Resmi Portal & Market</title>
    <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;800;900&display=swap" rel="stylesheet">
    <style>
        :root {
            --gold: #f59e0b;
            --gold-light: #fbbf24;
            --gold-glow: rgba(245, 158, 11, 0.45);
            --dark: #050811;
            --panel: rgba(13, 19, 36, 0.85);
            --border: rgba(255, 255, 255, 0.08);
        }
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Outfit', sans-serif; }
        body { background: var(--dark); color: #fff; min-height: 100vh; overflow-x: hidden; position: relative; }
        #particles { position: fixed; top: 0; left: 0; width: 100%; height: 100%; z-index: -1; pointer-events: none; }
        .glow-top {
            position: fixed; width: 750px; height: 750px; border-radius: 50%;
            background: radial-gradient(circle, rgba(245, 158, 11, 0.16) 0%, transparent 70%);
            top: -280px; left: 50%; transform: translateX(-50%); z-index: -2;
            animation: pulseBg 6s infinite alternate ease-in-out;
        }
        @keyframes pulseBg { 0% { transform: translateX(-50%) scale(0.9); opacity: 0.5; } 100% { transform: translateX(-50%) scale(1.15); opacity: 1; } }
        @keyframes fadeUp { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes floatSkin { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-12px); } }

        /* UST NAVBAR & SEKMELER */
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
            color: #94a3b8; font-weight: 800; font-size: 14px; cursor: pointer; transition: 0.25s;
        }
        .nav-tab:hover { color: #fff; background: rgba(255,255,255,0.06); }
        .nav-tab.active { background: linear-gradient(135deg, #f59e0b, #d97706); color: #000; box-shadow: 0 4px 15px var(--gold-glow); }

        .status-pill {
            display: flex; align-items: center; gap: 10px;
            background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.35);
            padding: 8px 16px; border-radius: 50px; font-size: 13px; font-weight: 800; color: #34d399;
        }
        .dot { width: 9px; height: 9px; background: #10b981; border-radius: 50%; box-shadow: 0 0 10px #10b981; animation: ping 1.5s infinite; }
        @keyframes ping { 0% { transform: scale(1); opacity: 1; } 70% { transform: scale(1.7); opacity: 0; } 100% { opacity: 0; } }

        /* BILDIRIM */
        .toast {
            max-width: 750px; margin: 25px auto 0; padding: 16px 24px; border-radius: 14px;
            text-align: center; font-weight: 700; font-size: 15px; animation: fadeUp 0.4s ease;
            background: rgba(16, 185, 129, 0.15); border: 1px solid #10b981; color: #34d399;
        }
        .toast.err { background: rgba(239, 68, 68, 0.15); border-color: #ef4444; color: #f87171; }

        /* SEKME ICERIKLERI */
        .tab-section { display: none; max-width: 1150px; margin: 35px auto 80px; padding: 0 20px; animation: fadeUp 0.5s ease; }
        .tab-section.active { display: block; }

        /* ANA SAYFA HERO */
        .hero-box { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 40px; padding: 30px 0; }
        .hero-info { flex: 1; min-width: 300px; }
        .badge { display: inline-block; background: rgba(245, 158, 11, 0.15); color: var(--gold-light); border: 1px solid rgba(245, 158, 11, 0.4); padding: 6px 14px; border-radius: 50px; font-size: 12px; font-weight: 800; margin-bottom: 16px; }
        .hero-info h1 { font-size: 52px; font-weight: 900; line-height: 1.08; margin-bottom: 16px; }
        .hero-info h1 span { background: linear-gradient(90deg, #f59e0b, #fde047, #f59e0b); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
        .hero-info p { color: #94a3b8; font-size: 17px; line-height: 1.6; margin-bottom: 28px; max-width: 540px; }
        .ip-btn {
            display: inline-flex; align-items: center; gap: 16px;
            background: linear-gradient(135deg, rgba(245, 158, 11, 0.2), rgba(15, 23, 42, 0.95));
            border: 1.5px solid var(--gold); padding: 15px 28px; border-radius: 16px; cursor: pointer; transition: 0.3s;
        }
        .ip-btn:hover { transform: scale(1.03); box-shadow: 0 10px 30px var(--gold-glow); }
        .ip-btn strong { font-size: 21px; color: var(--gold-light); letter-spacing: 1px; }
        .ip-btn span { background: var(--gold); color: #000; padding: 5px 12px; border-radius: 8px; font-size: 12px; font-weight: 900; }
        .hero-skin { flex: 0.6; min-width: 240px; text-align: center; animation: floatSkin 4s infinite ease-in-out; }
        .hero-skin img { max-height: 280px; filter: drop-shadow(0 20px 30px rgba(245, 158, 11, 0.35)); }

        /* MARKET KARTLARI */
        .market-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 22px; margin-top: 25px; }
        .item-card {
            background: var(--panel); border: 1px solid var(--border); border-radius: 20px; padding: 26px;
            text-align: center; transition: 0.3s; position: relative; overflow: hidden;
        }
        .item-card:hover { transform: translateY(-6px); border-color: var(--gold); box-shadow: 0 15px 35px rgba(245, 158, 11, 0.2); }
        .item-icon { font-size: 46px; margin-bottom: 12px; display: block; }
        .item-title { font-size: 20px; font-weight: 900; color: #fff; margin-bottom: 6px; }
        .item-desc { font-size: 13px; color: #94a3b8; margin-bottom: 16px; min-height: 36px; }
        .price-tag { display: inline-block; background: rgba(245, 158, 11, 0.15); color: var(--gold-light); border: 1px solid rgba(245, 158, 11, 0.35); padding: 6px 14px; border-radius: 10px; font-size: 13px; font-weight: 800; margin-bottom: 18px; }

        /* KART VE FORM */
        .card { background: var(--panel); backdrop-filter: blur(18px); border: 1px solid var(--border); border-radius: 22px; padding: 34px; max-width: 520px; margin: 0 auto; box-shadow: 0 25px 50px rgba(0,0,0,0.5); }
        input { width: 100%; padding: 15px 18px; margin-bottom: 14px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.1); background: rgba(5, 8, 17, 0.9); color: #fff; font-size: 15px; }
        input:focus { outline: none; border-color: var(--gold); }
        .btn { width: 100%; padding: 14px; border: none; border-radius: 12px; background: linear-gradient(90deg, #f59e0b, #d97706); color: #000; font-size: 14px; font-weight: 900; cursor: pointer; transition: 0.3s; text-transform: uppercase; letter-spacing: 0.5px; }
        .btn:hover { transform: translateY(-2px); box-shadow: 0 10px 25px var(--gold-glow); }
        .btn-blue { background: linear-gradient(90deg, #3b82f6, #1d4ed8); color: #fff; }
        .btn-red { background: rgba(239, 68, 68, 0.15); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.4); margin-top: 10px; }

        .lock-box { text-align: center; padding: 50px 20px; background: var(--panel); border-radius: 22px; border: 1px solid rgba(239, 68, 68, 0.3); max-width: 550px; margin: 20px auto; }
        .sub-tabs { display: flex; gap: 10px; margin-bottom: 20px; background: rgba(0,0,0,0.4); padding: 6px; border-radius: 12px; }
        .s-btn { flex: 1; padding: 10px; border: none; background: transparent; color: #94a3b8; border-radius: 8px; cursor: pointer; font-weight: 700; }
        .s-btn.active { background: var(--gold); color: #000; }
    </style>
</head>
<body>
    <canvas id="particles"></canvas>
    <div class="glow-top"></div>

    <nav>
        <a href="#" onclick="openTab('anasayfa')" class="brand">TURAN<span>BOXPVP</span></a>
        <div class="nav-tabs">
            <button class="nav-tab ${aktifSekme === 'anasayfa' ? 'active' : ''}" id="btn-anasayfa" onclick="openTab('anasayfa')">🏠 Ana Sayfa</button>
            <button class="nav-tab ${aktifSekme === 'market' ? 'active' : ''}" id="btn-market" onclick="openTab('market')">🛒 Site Market</button>
            <button class="nav-tab ${aktifSekme === 'oy' ? 'active' : ''}" id="btn-oy" onclick="openTab('oy')">🎁 Günlük Oy</button>
            <button class="nav-tab ${aktifSekme === 'hesap' ? 'active' : ''}" id="btn-hesap" onclick="openTab('hesap')">${kullanici ? `👤 ${kullanici}` : '🔐 Giriş / Kayıt'}</button>
        </div>
        <div class="status-pill">
            <div class="dot"></div>
            <span>AKTİF: ${canliOyuncuSayisi} / 20</span>
        </div>
    </nav>

    ${bildirim ? `<div class="toast ${bildirim.tip === 'hata' ? 'err' : ''}">${bildirim.mesaj}</div>` : ''}

    <!-- 1. SEKME: ANA SAYFA -->
    <div id="sec-anasayfa" class="tab-section ${aktifSekme === 'anasayfa' ? 'active' : ''}">
        <div class="hero-box">
            <div class="hero-info">
                <div class="badge">⚡ 1.19 - 1.21 P2W OLMAYAN EMEK BOXPVP</div>
                <h1>KAZ, SAVAŞ VE<br><span>ZİRVEYE HÜKMET!</span></h1>
                <p>Oyun içinde kazandığın <b>Seviye 1, 2 ve 3 Paralar</b> ile sitedeki marketten VIP, özel kazmalar ve kasa anahtarları alabilirsin. Parası olan değil, bileği güçlü olan kazanır!</p>
                <div class="ip-btn" onclick="copyIP()">
                    <strong>${SERVER_DOMAIN}</strong>
                    <span id="copyTxt">IP KOPYALA</span>
                </div>
            </div>
            <div class="hero-skin">
                <img src="https://mc-heads.net/body/${kullanici || 'enes3636'}/right" alt="Karakter">
            </div>
        </div>
    </div>

    <!-- 2. SEKME: ENVANTER KONTROLLU SITE MARKET (SADECE GIRIS YAPAN KENDI HESABINA ALIR) -->
    <div id="sec-market" class="tab-section ${aktifSekme === 'market' ? 'active' : ''}">
        ${!kullanici ? `
            <div class="lock-box">
                <div style="font-size:48px; margin-bottom:12px;">🔒</div>
                <h2 style="margin-bottom:10px;">Market Kilitli!</h2>
                <p style="color:#94a3b8; margin-bottom:22px;">Güvenlik nedeniyle sadece kendi hesabına giriş yapan oyuncular envanterindeki parayla alışveriş yapabilir. Başkasının adını yazma kapalıdır.</p>
                <button class="btn" style="max-width:240px;" onclick="openTab('hesap')">GİRİŞ YAP / KAYIT OL</button>
            </div>
        ` : `
            <div style="text-align:center; margin-bottom:10px;">
                <h2 style="font-size:32px; font-weight:900;">🛒 ENVANTER MARKETİ (<span style="color:var(--gold-light);">${kullanici}</span>)</h2>
                <p style="color:#94a3b8;">Satın al butonuna bastığında <b>oyunda aktif olman</b> ve envanterinde yeterli paranın bulunması gerekir.</p>
            </div>
            <div class="market-grid">
                <div class="item-card">
                    <span class="item-icon">👑</span>
                    <div class="item-title">7 Günlük VIP (Seviye 1)</div>
                    <div class="item-desc">Özel VIP kiti, renkli sohbet ve VIP kasası erişimi sağlar.</div>
                    <div class="price-tag">30 Stek Seviye 1 Para (1920 Adet)</div>
                    <form method="POST" action="/satin-al">
                        <input type="hidden" name="urun" value="vip_s1">
                        <button type="submit" class="btn">ENVANTERDEN SATIN AL</button>
                    </form>
                </div>

                <div class="item-card">
                    <span class="item-icon">💎</span>
                    <div class="item-title">7 Günlük VIP (Seviye 3)</div>
                    <div class="item-desc">Yüksek seviye paralarla hızlı VIP üyelik aktifleştirir.</div>
                    <div class="price-tag">30 Adet Seviye 3 Para</div>
                    <form method="POST" action="/satin-al">
                        <input type="hidden" name="urun" value="vip_s3">
                        <button type="submit" class="btn">ENVANTERDEN SATIN AL</button>
                    </form>
                </div>

                <div class="item-card">
                    <span class="item-icon">⛏️</span>
                    <div class="item-title">Turan Kazması</div>
                    <div class="item-desc">Verimlilik 6, Kırılmazlık 4, Servet 4 özel elmas kazma.</div>
                    <div class="price-tag">15 Stek Seviye 1 Para (960 Adet)</div>
                    <form method="POST" action="/satin-al">
                        <input type="hidden" name="urun" value="kazma_turan">
                        <button type="submit" class="btn">ENVANTERDEN SATIN AL</button>
                    </form>
                </div>

                <div class="item-card">
                    <span class="item-icon">🔥</span>
                    <div class="item-title">Ejderha Kazması</div>
                    <div class="item-desc">Verimlilik 8, Kırılmazlık 6, Servet 6 efsanevi netherite kazma.</div>
                    <div class="price-tag">20 Adet Seviye 2 Para</div>
                    <form method="POST" action="/satin-al">
                        <input type="hidden" name="urun" value="kazma_ejder">
                        <button type="submit" class="btn">ENVANTERDEN SATIN AL</button>
                    </form>
                </div>

                <div class="item-card">
                    <span class="item-icon">🗝️</span>
                    <div class="item-title">1x Turan Kasa Anahtarı</div>
                    <div class="item-desc">Spawndaki Turan Kasasından nadir eşyalar ve kazma çıkar!</div>
                    <div class="price-tag">5 Stek Seviye 1 Para (320 Adet)</div>
                    <form method="POST" action="/satin-al">
                        <input type="hidden" name="urun" value="anahtar_turan">
                        <button type="submit" class="btn">ENVANTERDEN SATIN AL</button>
                    </form>
                </div>

                <div class="item-card">
                    <span class="item-icon">🌟</span>
                    <div class="item-title">1x VIP Kasa Anahtarı</div>
                    <div class="item-desc">Spawndaki VIP Kasasından VIP Kılıcı ve 7 Günlük VIP çıkar!</div>
                    <div class="price-tag">15 Adet Seviye 3 Para</div>
                    <form method="POST" action="/satin-al">
                        <input type="hidden" name="urun" value="anahtar_vip">
                        <button type="submit" class="btn">ENVANTERDEN SATIN AL</button>
                    </form>
                </div>
            </div>
        `}
    </div>

    <!-- 3. SEKME: GUNLUK OY (SADECE GIRIS YAPAN HESAP OY VEREBILIR) -->
    <div id="sec-oy" class="tab-section ${aktifSekme === 'oy' ? 'active' : ''}">
        ${!kullanici ? `
            <div class="lock-box">
                <div style="font-size:48px; margin-bottom:12px;">🎁</div>
                <h2 style="margin-bottom:10px;">Oy Vermek İçin Giriş Yap!</h2>
                <p style="color:#94a3b8; margin-bottom:22px;">Her hesap 24 saatte sadece 1 kez kendi adına oy verip <b>1x Vote Kasa Anahtarı + 10x Seviye 1 Para</b> alabilir.</p>
                <button class="btn" style="max-width:240px;" onclick="openTab('hesap')">GİRİŞ YAP / KAYIT OL</button>
            </div>
        ` : `
            <div class="card" style="text-align:center;">
                <div style="font-size:50px; margin-bottom:10px;">🗝️</div>
                <h2>Günlük Oy Ödülü</h2>
                <p style="color:#94a3b8; margin:12px 0 24px;">Merhaba <b>${kullanici}</b>! Aşağıdaki butona basarak günlük oyunu kullan ve envanterine anında <b>1x Vote Kasa Anahtarı + 10x Seviye 1 Para</b> kazan!</p>
                <form method="POST" action="/oyver">
                    <button type="submit" class="btn">OY VER VE ÖDÜLÜ HESABIMA GÖNDER</button>
                </form>
            </div>
        `}
    </div>

    <!-- 4. SEKME: GIRIS / KAYIT & PROFIL -->
    <div id="sec-hesap" class="tab-section ${aktifSekme === 'hesap' ? 'active' : ''}">
        <div class="card">
            ${!kullanici ? `
                <h2 style="text-align:center; margin-bottom:6px;">🔐 Oyuncu Portalı</h2>
                <p style="text-align:center; color:#94a3b8; font-size:14px; margin-bottom:20px;">Oyunda <b>/sitekayit &lt;şifre&gt;</b> yazdıysan Giriş Yap, ilk kez geliyorsan Kayıt Ol!</p>
                <div class="sub-tabs">
                    <button type="button" class="s-btn active" onclick="switchAuth('login', this)">Giriş Yap</button>
                    <button type="button" class="s-btn" onclick="switchAuth('register', this)">Kayıt Ol</button>
                </div>

                <form id="f-login" method="POST" action="/giris">
                    <input type="text" name="nick" placeholder="Minecraft Kullanıcı Adın" required>
                    <input type="password" name="sifre" placeholder="Şifren" required>
                    <button type="submit" class="btn btn-blue">HESABA GİRİŞ YAP</button>
                </form>

                <form id="f-register" method="POST" action="/kayit" style="display:none;">
                    <input type="text" name="nick" placeholder="Minecraft Kullanıcı Adın" required>
                    <input type="email" name="email" placeholder="E-Posta Adresin (İsteğe Bağlı)">
                    <input type="password" name="sifre" placeholder="Şifre Belirle (En az 5 karakter)" required minlength="5">
                    <button type="submit" class="btn">KAYIT OL VE AUTHME İLE EŞLEŞTİR</button>
                </form>
            ` : `
                <div style="display:flex; align-items:center; gap:16px; background:rgba(0,0,0,0.4); padding:16px; border-radius:16px; margin-bottom:20px;">
                    <img src="https://mc-heads.net/avatar/${kullanici}/80" style="width:60px; height:60px; border-radius:12px; border:2px solid var(--gold);">
                    <div>
                        <h3 style="color:var(--gold-light); font-size:20px;">${kullanici}</h3>
                        <p style="font-size:13px; color:#94a3b8;">E-Posta: <b style="color:#fff;">${uData?.email || 'Eklenmemiş'}</b></p>
                    </div>
                </div>
                <form method="POST" action="/guncelle">
                    <label style="font-size:12px; color:#94a3b8; font-weight:700; display:block; margin-bottom:6px;">E-POSTA ADRESİ EKLE / GÜNCELLE</label>
                    <input type="email" name="email" placeholder="ornek@gmail.com" value="${uData?.email || ''}">
                    <label style="font-size:12px; color:#94a3b8; font-weight:700; display:block; margin-bottom:6px;">YENİ ŞİFRE (OYUNDAKİ AUTHME ŞİFREN DE DEĞİŞİR)</label>
                    <input type="password" name="yenisifre" placeholder="Değiştirmek istemiyorsan boş bırak" minlength="5">
                    <button type="submit" class="btn btn-blue">BİLGİLERİ GÜNCELLE</button>
                </form>
                <form method="POST" action="/cikis">
                    <button type="submit" class="btn btn-red">GÜVENLİ ÇIKIŞ YAP</button>
                </form>
            `}
        </div>
    </div>

    <script>
        function openTab(tabName) {
            document.querySelectorAll('.tab-section').forEach(s => s.classList.remove('active'));
            document.querySelectorAll('.nav-tab').forEach(b => b.classList.remove('active'));
            document.getElementById('sec-' + tabName).classList.add('active');
            document.getElementById('btn-' + tabName).classList.add('active');
        }
        function switchAuth(type, btn) {
            document.querySelectorAll('.s-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById('f-login').style.display = type === 'login' ? 'block' : 'none';
            document.getElementById('f-register').style.display = type === 'register' ? 'block' : 'none';
        }
        function copyIP() {
            navigator.clipboard.writeText("${SERVER_DOMAIN}");
            const el = document.getElementById("copyTxt");
            el.innerText = "KOPYALANDI! ✔";
            el.style.background = "#10b981";
            el.style.color = "#fff";
            setTimeout(() => { el.innerText = "IP KOPYALA"; el.style.background = "#f59e0b"; el.style.color = "#000"; }, 2000);
        }

        // Altin Parcacik Animasyonu
        const canvas = document.getElementById('particles');
        const ctx = canvas.getContext('2d');
        canvas.width = window.innerWidth; canvas.height = window.innerHeight;
        let pts = Array.from({length: 45}, () => ({
            x: Math.random() * canvas.width, y: Math.random() * canvas.height,
            r: Math.random() * 2.2 + 0.6, dx: (Math.random() - 0.5) * 0.4, dy: -Math.random() * 0.6 - 0.2
        }));
        function anim() {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = "rgba(245, 158, 11, 0.45)";
            pts.forEach(p => {
                ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
                p.x += p.dx; p.y += p.dy;
                if (p.y < 0) p.y = canvas.height;
                if (p.x < 0 || p.x > canvas.width) p.dx *= -1;
            });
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
    const match = cookie.match(/turan_session=([a-zA-Z0-9]+)/);
    return match ? oturumlar.get(match[1]) : null;
}

const server = http.createServer(async (req, res) => {
    const aktifKullanici = getCookieUser(req);

    if (req.method === 'POST') {
        const data = await parseBody(req);

        // 1. GIRIS YAPMA (Hem site hafizasini hem oyun ici /sitekayit sifresini kontrol eder)
        if (req.url === '/giris') {
            const nick = (data.nick || '').trim();
            const sifre = (data.sifre || '').trim();
            const key = nick.toLowerCase();
            let u = kullanicilar.get(key);

            if (u && u.sifre === sifre) {
                const token = crypto.randomBytes(16).toString('hex');
                oturumlar.set(token, u.nick);
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': `turan_session=${token}; Path=/; HttpOnly` });
                return res.end(renderHTML(u.nick, { tip: 'basari', mesaj: `Hoş geldin ${u.nick}!` }, 'anasayfa'));
            }

            // Eger hafizada yoksa oyundaki /sitekayit sifresini RCON ile sor
            const kontrol = await sendRconCommand(`sitekontrol ${nick} ${sifre}`);
            if (kontrol.includes("OK_GIRIS")) {
                u = { nick, sifre, email: '', sonOy: 0 };
                kullanicilar.set(key, u);
                const token = crypto.randomBytes(16).toString('hex');
                oturumlar.set(token, nick);
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': `turan_session=${token}; Path=/; HttpOnly` });
                return res.end(renderHTML(nick, { tip: 'basari', mesaj: `Oyun hesabınla giriş yaptın, hoş geldin ${nick}!` }, 'anasayfa'));
            }

            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            return res.end(renderHTML(null, { tip: 'hata', mesaj: 'Kullanıcı adı veya şifre hatalı! (Oyunda /sitekayit <şifre> yazabilir veya Kayıt Ol sekmesini kullanabilirsin).' }, 'hesap'));
        }

        // 2. KAYIT OLMA (AuthMe + Site Sifresini Eslestirir)
        if (req.url === '/kayit') {
            const nick = (data.nick || '').trim();
            const sifre = (data.sifre || '').trim();
            if (!/^[a-zA-Z0-9_]{3,16}$/.test(nick) || sifre.length < 5) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(null, { tip: 'hata', mesaj: 'Geçersiz kullanıcı adı veya çok kısa şifre (en az 5 karakter)!' }, 'hesap'));
            }
            const key = nick.toLowerCase();
            if (kullanicilar.has(key)) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(null, { tip: 'hata', mesaj: 'Bu hesap zaten kayıtlı! Giriş Yap sekmesini kullan.' }, 'hesap'));
            }
            kullanicilar.set(key, { nick, sifre, email: (data.email || '').trim(), sonOy: 0 });
            await sendRconCommand(`sitesifre ${nick} ${sifre}`);

            const token = crypto.randomBytes(16).toString('hex');
            oturumlar.set(token, nick);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': `turan_session=${token}; Path=/; HttpOnly` });
            return res.end(renderHTML(nick, { tip: 'basari', mesaj: 'Hesabın oluşturuldu ve oyundaki AuthMe şifrenle eşleştirildi!' }, 'anasayfa'));
        }

        // 3. E-POSTA VE SIFRE GUNCELLEME (Sadece kendi oturumu)
        if (req.url === '/guncelle' && aktifKullanici) {
            const key = aktifKullanici.toLowerCase();
            const u = kullanicilar.get(key);
            if (data.email !== undefined) u.email = data.email.trim();
            if (data.yenisifre && data.yenisifre.trim().length >= 5) {
                u.sifre = data.yenisifre.trim();
                await sendRconCommand(`sitesifre ${aktifKullanici} ${u.sifre}`);
            }
            kullanicilar.set(key, u);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            return res.end(renderHTML(aktifKullanici, { tip: 'basari', mesaj: 'Bilgilerin ve oyun içi AuthMe şifren güncellendi!' }, 'hesap'));
        }

        // 4. GUNLUK OY VERME (Sadece giris yapan kendi hesabina alir)
        if (req.url === '/oyver' && aktifKullanici) {
            const key = aktifKullanici.toLowerCase();
            const u = kullanicilar.get(key);
            if (u.sonOy && (Date.now() - u.sonOy) < BEKLEME_SURESI) {
                const saat = Math.ceil((BEKLEME_SURESI - (Date.now() - u.sonOy)) / 3600000);
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(aktifKullanici, { tip: 'hata', mesaj: `Zaten oy verdin! Tekrar oy vermek için ${saat} saat beklemelisin.` }, 'oy'));
            }
            u.sonOy = Date.now();
            kullanicilar.set(key, u);
            await sendRconCommand(`oyverdi ${aktifKullanici}`);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            return res.end(renderHTML(aktifKullanici, { tip: 'basari', mesaj: `Teşekkürler ${aktifKullanici}! 1x Vote Kasa Anahtarı ve 10x Seviye 1 Para envanterine gönderildi!` }, 'oy'));
        }

        // 5. ENVANTER KONTROLLU SITE MARKET (Sadece kendi hesabinin envanterini kullanir)
        if (req.url === '/satin-al' && aktifKullanici) {
            const urun = (data.urun || '').trim();
            const sonuc = await sendRconCommand(`sitemarket ${aktifKullanici} ${urun}`);
            
            if (sonuc.includes("BASARILI")) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(aktifKullanici, { tip: 'basari', mesaj: 'Satın alma başarılı! Paralar envanterinden alındı ve ödülün teslim edildi!' }, 'market'));
            } else if (sonuc.includes("OFFLINE")) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(aktifKullanici, { tip: 'hata', mesaj: 'Satın almak için şu an Minecraft sunucusunda aktif (çevrimiçi) olmalısın!' }, 'market'));
            } else {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(aktifKullanici, { tip: 'hata', mesaj: 'Envanterinde bu ürün için yeterli Seviye Parası bulunmuyor!' }, 'market'));
            }
        }

        // 6. CIKIS YAPMA
        if (req.url === '/cikis') {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': 'turan_session=; Path=/; Max-Age=0' });
            return res.end(renderHTML(null, { tip: 'basari', mesaj: 'Hesabından güvenli çıkış yapıldı.' }, 'anasayfa'));
        }
    }

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(renderHTML(aktifKullanici, null, 'anasayfa'));
});

server.listen(PORT, () => console.log(`TuranBoxPvP Ultra OP Site Aktif! Port: ${PORT}`));
