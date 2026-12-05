const net = require('net');
const http = require('http');

// --- TURANBOXPVP RCON AYARLARI ---
const RCON_IP = "51.89.6.19";
const RCON_PORT = 10231;
const RCON_PASS = "TuranBoxRcon9921";

const PORT = process.env.PORT || 8192;

function sendRconCommand(command) {
    const client = new net.Socket();
    client.connect(RCON_PORT, RCON_IP, () => {
        const loginBuf = createPacket(1, 3, RCON_PASS);
        client.write(loginBuf);
    });

    client.on('data', (data) => {
        const type = data.readInt32LE(8);
        if (type === 2) {
            const cmdBuf = createPacket(2, 2, command);
            client.write(cmdBuf);
            console.log(`[BASARILI] Sunucuya gonderildi: /${command}`);
            setTimeout(() => client.destroy(), 500);
        }
    });

    client.on('error', (err) => {
        console.log(`[HATA] RCON baglanti hatasi: ${err.message}`);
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

const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const oyuncu = url.searchParams.get('oyuncu');
    
    if (oyuncu) {
        sendRconCommand(`oyverdi ${oyuncu}`);
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end(`Basarili: ${oyuncu} adli oyuncuya odul gonderildi!`);
    } else {
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('TuranBoxPvP 7/24 Vote Sistemi Aktif!');
    }
});

server.listen(PORT, () => {
    console.log(`TuranBoxPvP 7/24 Sistem Calisiyor! Port: ${PORT}`);
});
