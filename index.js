const net = require('net');
const http = require('http');
const crypto = require('crypto');

// --- TURANBOXPVP RCON AYARLARI ---
const RCON_IP = "51.89.6.19";
const RCON_PORT = 10231;
const RCON_PASS = "TuranBoxRcon9921";
const SERVER_DOMAIN = "turan.mcsh.gg";
const PORT = process.env.PORT || 8192;

// Guvenli Oturum ve Kullanici Veritabani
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

// Canli Oyuncu Sayisi ve Aktif Isimler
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

function renderHTML(kullanici = null, bildirim = null, aktifSekme = 'ana') {
    const uData = kullanici ? kullanicilar.get(kullanici.toLowerCase()) : null;

    return `<!DOCTYPE html>
<html lang="tr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>TuranBoxPvP | Resmi Portal & Güvenli Market</title>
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
        
        .ambient {
            position: fixed; width: 750px; height: 750px; border-radius: 50%;
            background: radial-gradient(circle, rgba(245, 158, 11, 0.16) 0%, transparent 70%);
            top: -250px; left: 50%; transform: translateX(-50%); z-index: -2;
            animation: breathe 6s infinite alternate ease-in-out;
        }
        @keyframes breathe { 0% { transform: translateX(-50%) scale(0.9); opacity: 0.6; } 100% { transform: translateX(-50%) scale(1.15); opacity: 1; } }
        @keyframes popIn { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes floatHero { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-10px); } }

        /* UST MENU */
        nav {
            display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 15px;
            padding: 16px 6%; background: rgba(5, 8, 17, 0.92);
            backdrop-filter: blur(15px); border-bottom: 1px solid var(--border);
            position: sticky; top: 0; z-index: 100;
        }
        .brand { font-size: 26px; font-weight: 900; letter-spacing: 1.5px; color: #fff; text-decoration: none; }
        .brand span { color: var(--gold); text-shadow: 0 0 20px var(--gold-glow); }
        
        .nav-tabs { display: flex; gap: 8px; background: rgba(255,255,255,0.04); padding: 6px; border-radius: 14px; border: 1px solid var(--border); }
        .nav-tab {
            background: transparent; border: none; color: #94a3b8; padding: 10px 18px;
            border-radius: 10px; font-weight: 800; font-size: 14px; cursor: pointer; transition: 0.3s;
        }
        .nav-tab:hover { color: #fff; background: rgba(255,255,255,0.05); }
        .nav-tab.active { background: var(--gold); color: #000; box-shadow: 0 0 15px var(--gold-glow); }

        .online-pill {
            display: flex; align-items: center; gap: 8px;
            background: rgba(16, 185, 129, 0.12); border: 1px solid rgba(16, 185, 129, 0.35);
            padding: 8px 16px; border-radius: 50px; font-size: 13px; font-weight: 800; color: #34d399;
        }
        .pulse-dot { width: 9px; height: 9px; background: #10b981; border-radius: 50%; animation: ping 1.5s infinite; }
        @keyframes ping { 0% { transform: scale(1); opacity: 1; } 70% { transform: scale(1.6); opacity: 0; } 100% { opacity: 0; } }

        .container { max-width: 1150px; margin: 30px auto 80px; padding: 0 20px; }
        .section { display: none; animation: popIn 0.45s ease-out; }
        .section.active { display: block; }

        /* HERO */
        .hero { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 30px; padding: 30px 0; }
        .hero-left { flex: 1; min-width: 300px; }
        .badge { display: inline-block; background: rgba(245, 158, 11, 0.15); color: var(--gold-light); border: 1px solid rgba(245, 158, 11, 0.4); padding: 6px 14px; border-radius: 50px; font-size: 12px; font-weight: 800; margin-bottom: 15px; }
        .hero-left h1 { font-size: 50px; font-weight: 900; line-height: 1.08; margin-bottom: 15px; }
        .hero-left h1 span { background: linear-gradient(90deg, #f59e0b, #fde047, #f59e0b); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
        .hero-left p { color: #94a3b8; font-size: 17px; line-height: 1.6; margin-bottom: 25px; }
        .ip-btn {
            display: inline-flex; align-items: center; gap: 15px;
            background: linear-gradient(135deg, rgba(245, 158, 11, 0.2), rgba(15, 23, 42, 0.95));
            border: 1.5px solid var(--gold); padding: 14px 26px; border-radius: 16px;
            cursor: pointer; transition: 0.3s; box-shadow: 0 10px 30px rgba(245, 158, 11, 0.2);
        }
        .ip-btn:hover { transform: scale(1.03); box-shadow: 0 15px 40px rgba(245, 158, 11, 0.4); }
        .ip-btn strong { font-size: 20px; color: var(--gold-light); letter-spacing: 1px; }
        .ip-btn span { background: var(--gold); color: #000; padding: 5px 12px; border-radius: 8px; font-size: 12px; font-weight: 900; }
        .hero-right { flex: 0.6; min-width: 240px; text-align: center; animation: floatHero 4s infinite ease-in-out; }
        .hero-right img { max-height: 260px; filter: drop-shadow(0 20px 30px rgba(245, 158, 11, 0.3)); }

        /* KARTLAR & MARKET */
        .grid-3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 22px; margin-top: 20px; }
        .card {
            background: var(--panel); backdrop-filter: blur(16px); border: 1px solid var(--border);
            border-radius: 20px; padding: 28px; box-shadow: 0 20px 40px rgba(0,0,0,0.45);
            transition: 0.3s; position: relative; overflow: hidden;
        }
        .card:hover { transform: translateY(-5px); border-color: rgba(245, 158, 11, 0.4); }
        .card h3 { font-size: 21px; margin-bottom: 8px; color: #fff; }
        .card p { color: #94a3b8; font-size: 14px; line-height: 1.5; margin-bottom: 18px; }
        .price-tag { display: inline-block; background: rgba(245, 158, 11, 0.15); color: var(--gold-light); border: 1px solid rgba(245, 158, 11, 0.3); padding: 6px 12px; border-radius: 8px; font-weight: 800; font-size: 13px; margin-bottom: 16px; }

        .btn {
            width: 100%; padding: 14px; border: none; border-radius: 12px;
            background: linear-gradient(90deg, #f59e0b, #d97706); color: #000;
            font-size: 14px; font-weight: 900; cursor: pointer; transition: 0.3s; text-transform: uppercase;
        }
        .btn:hover { transform: translateY(-2px); box-shadow: 0 10px 20px rgba(245, 158, 11, 0.35); }
        .btn-blue { background: linear-gradient(90deg, #3b82f6, #1d4ed8); color: #fff; }
        .btn-red { background: rgba(239, 68, 68, 0.15); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.4); margin-top: 10px; }

        input {
            width: 100%; padding: 14px 16px; margin-bottom: 14px; border-radius: 12px;
            border: 1px solid rgba(255,255,255,0.12); background: rgba(5, 8, 17, 0.9);
            color: #fff; font-size: 15px;
        }
        input:focus { outline: none; border-color: var(--gold); }

        .toast {
            max-width: 700px; margin: 0 auto 20px; padding: 16px 22px; border-radius: 14px;
            text-align: center; font-weight: 700; font-size: 15px; animation: popIn 0.4s ease;
            background: rgba(16, 185, 129, 0.15); border: 1px solid #10b981; color: #34d399;
        }
        .toast.err { background: rgba(239, 68, 68, 0.15); border-color: #ef4444; color: #f87171; }
        .lock-box { text-align: center; padding: 45px 20px; background: var(--panel); border-radius: 22px; border: 1px solid rgba(245, 158, 11, 0.3); }
        .player-chip { display: inline-block; background: rgba(255,255,255,0.06); padding: 5px 12px; border-radius: 8px; font-size: 13px; margin: 4px; border: 1px solid var(--border); }
    </style>
</head>
<body>
    <canvas id="particles"></canvas>
    <div class="ambient"></div>

    <nav>
        <a href="/" class="brand">TURAN<span>BOXPVP</span></a>
        <div class="nav-tabs">
            <button class="nav-tab ${aktifSekme === 'ana' ? 'active' : ''}" onclick="acSekme('ana', this)">🏠 Ana Sayfa</button>
            <button class="nav-tab ${aktifSekme === 'market' ? 'active' : ''}" onclick="acSekme('market', this)">🛒 Site Market</button>
            <button class="nav-tab ${aktifSekme === 'vote' ? 'active' : ''}" onclick="acSekme('vote', this)">🎁 Günlük Oy</button>
            <button class="nav-tab ${aktifSekme === 'hesap' ? 'active' : ''}" onclick="acSekme('hesap', this)">
                ${kullanici ? `👤 ${kullanici}` : '🔐 Giriş / Kayıt'}
            </button>
        </div>
        <div class="online-pill">
            <div class="pulse-dot"></div>
            <span>AKTİF: ${canliOyuncuSayisi} / 20</span>
        </div>
    </nav>

    <div class="container">
        ${bildirim ? `<div class="toast ${bildirim.tip === 'hata' ? 'err' : ''}">${bildirim.mesaj}</div>` : ''}

        <!-- SEKME 1: ANA SAYFA -->
        <div id="sec-ana" class="section ${aktifSekme === 'ana' ? 'active' : ''}">
            <div class="hero">
                <div class="hero-left">
                    <div class="badge">⚡ %100 EMEK & P2W KARŞITI BOXPVP</div>
                    <h1>KAZ, SAVAŞ VE<br><span>ZİRVEYE HÜKMET!</span></h1>
                    <p>Envanterindeki paralarla siteden VIP ve özel kazmalar al, günlük oyunu verip Vote Kasası aç ve saatlik KOTH savaşlarında rakiplerini ez!</p>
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
                    <h3>🛡️ Hesap Güvenliği</h3>
                    <p>Başkalarının senin adını yazıp ödül veya eşya çekmesini önlemek için tüm işlemler sadece giriş yaptığın hesaba özeldir.</p>
                </div>
                <div class="card">
                    <h3>💎 Envanter Marketi</h3>
                    <p>Oyunda kazandığın Seviye 1, 2 ve 3 paralar envanterindeyken siteden tek tıkla 7 Günlük VIP veya Ejderha Kazması alabilirsin.</p>
                </div>
                <div class="card">
                    <h3>🟢 Çevrimiçi Oyuncular (${canliOyuncuSayisi})</h3>
                    <p>${aktifOyuncuListesi.length > 0 ? aktifOyuncuListesi.map(p => `<span class="player-chip">🟢 ${p}</span>`).join('') : 'Şu an sunucuda oyuncu bekleniyor...'}</p>
                </div>
            </div>
        </div>

        <!-- SEKME 2: SITE MARKET (SADECE GIRIS YAPAN KENDI HESABINA ALABILIR) -->
        <div id="sec-market" class="section ${aktifSekme === 'market' ? 'active' : ''}">
            ${!kullanici ? `
                <div class="lock-box">
                    <h2 style="color:var(--gold-light); font-size:28px; margin-bottom:10px;">🔒 Güvenlik Koruması Aktif</h2>
                    <p style="color:#94a3b8; max-width:500px; margin:0 auto 22px;">Başka oyuncuların senin hesabın üzerinden işlem yapmasını engellemek için önce <b>Giriş / Kayıt</b> sekmesinden kendi hesabına giriş yapmalısın.</p>
                    <button class="btn" style="max-width:260px;" onclick="acSekme('hesap', document.querySelectorAll('.nav-tab')[3])">GİRİŞ YAP / HESAP EŞLEŞTİR</button>
                </div>
            ` : `
                <div style="text-align:center; margin-bottom:25px;">
                    <h2 style="font-size:32px; color:var(--gold-light);">🛒 Envanter Kontrollü Site Market</h2>
                    <p style="color:#94a3b8;">Aktif Hesap: <b style="color:#fff;">${kullanici}</b> — Satın almak için oyunda aktif olmalı ve gerekli para envanterinde bulunmalıdır.</p>
                </div>

                <div class="grid-3">
                    <div class="card">
                        <h3>👑 7 Günlük VIP (Emek)</h3>
                        <p>Özel VIP tagı, VIP kiti ve ayrıcalıklar doğrudan hesabına tanımlanır.</p>
                        <div class="price-tag">💰 30 Stek (1920) Seviye 1 Para</div>
                        <form method="POST" action="/satinal">
                            <input type="hidden" name="urun" value="vip_s1">
                            <button type="submit" class="btn">ENVANTERDEN SATIN AL</button>
                        </form>
                    </div>

                    <div class="card">
                        <h3>👑 7 Günlük VIP (Elit)</h3>
                        <p>Yüksek kademe paralarını biriktiren oyuncular için hızlı VIP paketi.</p>
                        <div class="price-tag">💰 30 Adet Seviye 3 Para</div>
                        <form method="POST" action="/satinal">
                            <input type="hidden" name="urun" value="vip_s3">
                            <button type="submit" class="btn">ENVANTERDEN SATIN AL</button>
                        </form>
                    </div>

                    <div class="card">
                        <h3>⛏️ Turan Kazması</h3>
                        <p>Verimlilik 6, Kırılmazlık 4, Servet 4 büyülü özel maden kazması.</p>
                        <div class="price-tag">💰 15 Adet Seviye 2 Para</div>
                        <form method="POST" action="/satinal">
                            <input type="hidden" name="urun" value="kazma_turan">
                            <button type="submit" class="btn">ENVANTERDEN SATIN AL</button>
                        </form>
                    </div>

                    <div class="card">
                        <h3>🔥 Ejderha Kazması</h3>
                        <p>Verimlilik 8, Kırılmazlık 5, Servet 5 büyülü sunucunun en güçlü kazması.</p>
                        <div class="price-tag">💰 10 Adet Seviye 3 Para</div>
                        <form method="POST" action="/satinal">
                            <input type="hidden" name="urun" value="kazma_ejder">
                            <button type="submit" class="btn">ENVANTERDEN SATIN AL</button>
                        </form>
                    </div>

                    <div class="card">
                        <h3>🗝️ Turan Kasa Anahtarı</h3>
                        <p>Spawn'daki Turan Kasasını açarak nadir eşyalar ve Seviye 2 para kazan.</p>
                        <div class="price-tag">💰 64 Adet Seviye 1 Para</div>
                        <form method="POST" action="/satinal">
                            <input type="hidden" name="urun" value="anahtar_turan">
                            <button type="submit" class="btn">ENVANTERDEN SATIN AL</button>
                        </form>
                    </div>
                </div>
            `}
        </div>

        <!-- SEKME 3: GUNLUK OY (SADECE GIRIS YAPAN KENDI HESABINA ALABILIR) -->
        <div id="sec-vote" class="section ${aktifSekme === 'vote' ? 'active' : ''}">
            ${!kullanici ? `
                <div class="lock-box">
                    <h2 style="color:var(--gold-light); font-size:28px; margin-bottom:10px;">🔒 Oy Vermek İçin Giriş Yap</h2>
                    <p style="color:#94a3b8; max-width:500px; margin:0 auto 22px;">Kimsenin başkasının adına oy kullanıp hak yememesi için sadece giriş yaptığın hesaba ödül gönderilir.</p>
                    <button class="btn" style="max-width:260px;" onclick="acSekme('hesap', document.querySelectorAll('.nav-tab')[3])">GİRİŞ YAP</button>
                </div>
            ` : `
                <div class="card" style="max-width:540px; margin:0 auto; text-align:center;">
                    <h2>🎁 Günlük Vote Ödülü</h2>
                    <p>Giriş Yapılan Hesap: <b style="color:var(--gold-light);">${kullanici}</b><br>Butona bastığında <b>1x Vote Kasa Anahtarı + 10x Seviye 1 Para</b> anında envanterine gelir!</p>
                    <form method="POST" action="/oyver">
                        <button type="submit" class="btn">OY VER VE ÖDÜLÜ HESABIMA GÖNDER</button>
                    </form>
                </div>
            `}
        </div>

        <!-- SEKME 4: GIRIS / KAYIT / SIFRE DEGISTIRME -->
        <div id="sec-hesap" class="section ${aktifSekme === 'hesap' ? 'active' : ''}">
            <div class="card" style="max-width:520px; margin:0 auto;">
                ${!kullanici ? `
                    <h2 style="text-align:center; margin-bottom:8px;">🔐 Oyuncu Hesap Doğrulama</h2>
                    <p style="text-align:center; font-size:13px; color:#fbbf24; background:rgba(245,158,11,0.1); padding:10px; border-radius:10px; border:1px solid rgba(245,158,11,0.3);">
                        💡 <b>İlk kez mi giriyorsun?</b> Oyunda <b>/sitekayit &lt;şifren&gt;</b> yazarak hesabını eşleştir veya aşağıdan <b>Kayıt Ol / Eşleştir</b> sekmesini kullan!
                    </p>

                    <div style="display:flex; gap:10px; margin-bottom:18px;">
                        <button type="button" id="btnTabGiris" class="btn" onclick="formDegis('giris')">Giriş Yap</button>
                        <button type="button" id="btnTabKayit" class="btn btn-blue" style="opacity:0.6;" onclick="formDegis('kayit')">Kayıt Ol / Eşleştir</button>
                    </div>

                    <form id="fGiris" method="POST" action="/giris">
                        <input type="text" name="nick" placeholder="Minecraft Kullanıcı Adın" required>
                        <input type="password" name="sifre" placeholder="Şifren" required>
                        <button type="submit" class="btn">GÜVENLİ GİRİŞ YAP</button>
                    </form>

                    <form id="fKayit" method="POST" action="/kayit" style="display:none;">
                        <input type="text" name="nick" placeholder="Minecraft Kullanıcı Adın" required>
                        <input type="email" name="email" placeholder="E-Posta Adresin (İsteğe Bağlı)">
                        <input type="password" name="sifre" placeholder="Şifre Belirle (Oyunda da geçerli olur)" required minlength="5">
                        <button type="submit" class="btn btn-blue">HESABI OLUŞTUR VE EŞLEŞTİR</button>
                    </form>
                ` : `
                    <div style="display:flex; align-items:center; gap:15px; margin-bottom:20px; background:rgba(0,0,0,0.4); padding:15px; border-radius:14px;">
                        <img src="https://mc-heads.net/avatar/${kullanici}/80" style="width:60px; height:60px; border-radius:12px; border:2px solid var(--gold);">
                        <div>
                            <h3 style="color:var(--gold-light); margin:0;">${kullanici}</h3>
                            <span style="font-size:13px; color:#94a3b8;">E-Posta: <b style="color:#fff;">${uData?.email || 'Eklenmemiş'}</b></span>
                        </div>
                    </div>

                    <form method="POST" action="/guncelle">
                        <label style="font-size:12px; color:#94a3b8; font-weight:700; display:block; margin-bottom:5px;">E-POSTA EKLE / GÜNCELLE</label>
                        <input type="email" name="email" placeholder="ornek@gmail.com" value="${uData?.email || ''}">
                        <label style="font-size:12px; color:#94a3b8; font-weight:700; display:block; margin-bottom:5px;">YENİ ŞİFRE (OYUNDAKİ AUTHME ŞİFREN DE DEĞİŞİR)</label>
                        <input type="password" name="yenisifre" placeholder="Değiştirmek istemiyorsan boş bırak" minlength="5">
                        <button type="submit" class="btn btn-blue">BİLGİLERİ GÜNCELLE</button>
                    </form>
                    <form method="POST" action="/cikis">
                        <button type="submit" class="btn btn-red">GÜVENLİ ÇIKIŞ YAP</button>
                    </form>
                `}
            </div>
        </div>
    </div>

    <script>
        function acSekme(id, btn) {
            document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
            document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
            document.getElementById('sec-' + id).classList.add('active');
            if (btn) btn.classList.add('active');
        }
        function formDegis(tur) {
            document.getElementById('fGiris').style.display = tur === 'giris' ? 'block' : 'none';
            document.getElementById('fKayit').style.display = tur === 'kayit' ? 'block' : 'none';
            document.getElementById('btnTabGiris').style.opacity = tur === 'giris' ? '1' : '0.6';
            document.getElementById('btnTabKayit').style.opacity = tur === 'kayit' ? '1' : '0.6';
        }
        function copyIP() {
            navigator.clipboard.writeText("${SERVER_DOMAIN}");
            const lbl = document.getElementById("copyLbl");
            lbl.innerText = "KOPYALANDI! ✔";
            lbl.style.background = "#10b981"; lbl.style.color = "#fff";
            setTimeout(() => { lbl.innerText = "IP KOPYALA"; lbl.style.background = "#f59e0b"; lbl.style.color = "#000"; }, 2000);
        }

        // Altin Parcacik Animasyonu
        const canvas = document.getElementById('particles');
        const ctx = canvas.getContext('2d');
        canvas.width = window.innerWidth; canvas.height = window.innerHeight;
        let pts = Array.from({length: 45}, () => ({
            x: Math.random() * canvas.width, y: Math.random() * canvas.height,
            r: Math.random() * 2.2 + 0.5, dx: (Math.random() - 0.5) * 0.4, dy: -Math.random() * 0.6 - 0.2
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
    const match = cookie.match(/turan_token=([a-zA-Z0-9]+)/);
    return match ? oturumlar.get(match[1]) : null;
}

const server = http.createServer(async (req, res) => {
    const aktifKullanici = getCookieUser(req);

    if (req.method === 'POST') {
        const data = await parseBody(req);

        // 1. GIRIS YAPMA (Hem site hafizasini hem oyun ici Skript/AuthMe sifresini kontrol eder)
        if (req.url === '/giris') {
            const nick = (data.nick || '').trim();
            const sifre = (data.sifre || '').trim();
            if (!/^[a-zA-Z0-9_]{3,16}$/.test(nick)) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(null, { tip: 'hata', mesaj: 'Geçersiz kullanıcı adı!' }, 'hesap'));
            }
            const key = nick.toLowerCase();
            const u = kullanicilar.get(key);
            let dogrulandi = false;

            if (u && u.sifre === sifre) {
                dogrulandi = true;
            } else {
                const rconRes = await sendRconCommand(`sitekontrol ${nick} ${sifre}`);
                if (rconRes.includes("SITE_OK") || rconRes.toLowerCase().includes("valid") || rconRes.toLowerCase().includes("correct")) {
                    dogrulandi = true;
                    kullanicilar.set(key, { ...(u || {}), nick, sifre });
                }
            }

            if (!dogrulandi) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(null, { tip: 'hata', mesaj: 'Şifre hatalı! İlk kez giriyorsan oyunda /sitekayit <şifre> yaz veya Kayıt Ol sekmesini kullan.' }, 'hesap'));
            }

            const token = crypto.randomBytes(16).toString('hex');
            oturumlar.set(token, nick);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': `turan_token=${token}; Path=/; HttpOnly` });
            return res.end(renderHTML(nick, { tip: 'basari', mesaj: `Hoş geldin ${nick}! Hesabın doğrulandı.` }, 'ana'));
        }

        // 2. KAYIT OLMA / ESLESTIRME
        if (req.url === '/kayit') {
            const nick = (data.nick || '').trim();
            const sifre = (data.sifre || '').trim();
            if (!/^[a-zA-Z0-9_]{3,16}$/.test(nick) || sifre.length < 5) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(null, { tip: 'hata', mesaj: 'Kullanıcı adı geçersiz veya şifre 5 karakterden kısa!' }, 'hesap'));
            }
            const key = nick.toLowerCase();
            if (kullanicilar.has(key) && kullanicilar.get(key).sifre) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(null, { tip: 'hata', mesaj: 'Bu hesap zaten kayıtlı! Giriş Yap sekmesini kullan.' }, 'hesap'));
            }
            kullanicilar.set(key, { nick, sifre, email: (data.email || '').trim() });
            await sendRconCommand(`sitesifredegis ${nick} ${sifre}`);

            const token = crypto.randomBytes(16).toString('hex');
            oturumlar.set(token, nick);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': `turan_token=${token}; Path=/; HttpOnly` });
            return res.end(renderHTML(nick, { tip: 'basari', mesaj: 'Hesabın oluşturuldu ve oyundaki şifrenle eşleştirildi!' }, 'ana'));
        }

        // 3. E-POSTA VE SIFRE GUNCELLEME (Sadece kendi oturumu icin)
        if (req.url === '/guncelle' && aktifKullanici) {
            const key = aktifKullanici.toLowerCase();
            const u = kullanicilar.get(key) || { nick: aktifKullanici };
            if (data.email !== undefined) u.email = data.email.trim();
            if (data.yenisifre && data.yenisifre.length >= 5) {
                u.sifre = data.yenisifre.trim();
                await sendRconCommand(`sitesifredegis ${aktifKullanici} ${u.sifre}`);
            }
            kullanicilar.set(key, u);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            return res.end(renderHTML(aktifKullanici, { tip: 'basari', mesaj: 'E-posta ve oyun içi şifren başarıyla güncellendi!' }, 'hesap'));
        }

        // 4. KORUMALI OY VERME (Sadece giris yapan kendi hesabina alabilir, isim yazma kutusu kaldirildi!)
        if (req.url === '/oyver') {
            if (!aktifKullanici) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(null, { tip: 'hata', mesaj: 'Oy vermek için önce kendi hesabına giriş yapmalısın!' }, 'hesap'));
            }
            const key = aktifKullanici.toLowerCase();
            const u = kullanicilar.get(key) || { nick: aktifKullanici };
            if (u.sonOy && (Date.now() - u.sonOy) < BEKLEME_SURESI) {
                const saat = Math.ceil((BEKLEME_SURESI - (Date.now() - u.sonOy)) / 3600000);
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(aktifKullanici, { tip: 'hata', mesaj: `Zaten oy verdin! Tekrar almak için ${saat} saat beklemelisin.` }, 'vote'));
            }
            u.sonOy = Date.now();
            kullanicilar.set(key, u);
            await sendRconCommand(`oyverdi ${aktifKullanici}`);
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            return res.end(renderHTML(aktifKullanici, { tip: 'basari', mesaj: `Tebrikler ${aktifKullanici}! 1x Vote Anahtarı + 10x Seviye 1 Para envanterine gönderildi!` }, 'vote'));
        }

        // 5. KORUMALI SITE MARKET SATIN ALMA (Sadece giris yapan kendi hesabinin envanterinden ceker)
        if (req.url === '/satinal') {
            if (!aktifKullanici) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(null, { tip: 'hata', mesaj: 'Marketten ürün almak için önce giriş yapmalısın!' }, 'hesap'));
            }
            const urun = (data.urun || '').trim();
            const sonuc = await sendRconCommand(`sitemarket ${aktifKullanici} ${urun}`);

            if (sonuc.includes("BASARILI")) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(aktifKullanici, { tip: 'basari', mesaj: 'Satın alma başarılı! Para envanterinden alındı ve ürün hesabına tanımlandı.' }, 'market'));
            } else if (sonuc.includes("OFFLINE")) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(aktifKullanici, { tip: 'hata', mesaj: 'Satın almak için şu an Minecraft sunucusunda aktif (online) olmalısın!' }, 'market'));
            } else {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
                return res.end(renderHTML(aktifKullanici, { tip: 'hata', mesaj: 'Envanterinde yeterli miktarda Turan Parası bulunmuyor!' }, 'market'));
            }
        }

        // 6. CIKIS YAPMA
        if (req.url === '/cikis') {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': 'turan_token=; Path=/; Max-Age=0' });
            return res.end(renderHTML(null, { tip: 'basari', mesaj: 'Hesabından güvenli çıkış yapıldı.' }, 'ana'));
        }
    }

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(renderHTML(aktifKullanici));
});

server.listen(PORT, () => console.log(`TuranBoxPvP Guvenli Portal Aktif! Port: ${PORT}`));
