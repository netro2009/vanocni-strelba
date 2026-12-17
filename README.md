# 🎄 Vánoční střílečka – Skřítci vs. Krampusové

Týmová multiplayerová 3D akce v prohlížeči. Hraje se v zasněžené vesnici se světýlky, stromečky a sněhuláky.
Krampusové se snaží položit **uhelnou bombu** pod vánoční strom A nebo B a skřítci ji brání.

## Spuštění (stačí jeden počítač jako server)

Potřebuješ [Node.js](https://nodejs.org) 18 nebo novější.

```bash
npm install
```

```bash
npm start
```

Pak otevři v prohlížeči **http://localhost:3000**.

### Hraní s kamarády ve stejné síti (Wi-Fi / LAN)
1. Zjisti IP adresu počítače, na kterém běží server (Windows: `ipconfig`, Mac/Linux: `ip addr` nebo v nastavení sítě), např. `192.168.1.25`.
2. Kamarádi otevřou `http://192.168.1.25:3000`.
3. Když se nepřipojí, povol Node.js ve firewallu.

### Hraní přes internet
**Varianta A – Render.com (zdarma, server běží v cloudu):**
1. Nahraj tuhle složku do repozitáře na GitHubu.
2. Na [render.com](https://render.com) zvol *New → Blueprint* a vyber repozitář (použije se přiložený `render.yaml`).
3. Pošli kamarádům adresu, kterou ti Render přidělí (např. `https://vanocni-strelba.onrender.com`).
   Bezplatný server po 15 minutách nečinnosti usne a první načtení pak trvá asi minutu.

**Varianta B – tunel z tvého počítače:** spusť `npm start` a k tomu třeba
`npx cloudflared tunnel --url http://localhost:3000` (nebo ngrok). Kamarádům pošli vypsanou adresu `https://…`.

## Pravidla
- Zápas vyhraje tým, který první získá **8 kol**.
- Kolo začíná **6 s nákupního času** (nehýbeš se, stiskni **B**). Nakupovat můžeš ještě 25 s po startu, pokud stojíš u svého spawnu.
- **Krampusové** vyhrají kolo, když vyřadí všechny skřítky nebo když uhelná bomba vybuchne (40 s po položení).
- **Skřítci** vyhrají kolo, když vyřadí všechny Krampusy (dokud bomba neleží), zneškodní bombu (6 s držet **E**) nebo vyprší čas.
- Dokud nejsou obsazené oba týmy, běží **rozcvička**: hráči se oživují po 3 s a mají 16 000 $.
- Peníze: start 800 $, výhra 3 250–3 500 $, prohra 1 400 $ (+500 za každou další prohru v řadě, max. 3 400 $), odměna za zabití podle zbraně.
- Kdo kolo přežije, nechá si zbraně. Kdo padne, začíná znovu s pistolí.

## Zbraně
| Zbraň | Cena | Popis |
|---|---|---|
| Cukrová hůlka | zdarma | nůž na blízko, odměna 1 500 $ |
| Rolničková pistole | zdarma | základní pistole |
| Sobí magnum | 700 $ | silná pistole, zásah do hlavy zabíjí |
| Skřítkův samopal | 1 250 $ | rychlý automat, odměna 600 $ |
| Perníková brokovnice | 1 100 $ | 9 broků, smrtící na blízko |
| Ledová puška | 2 700 $ | přesný automat |
| Polární odstřelovačka | 4 750 $ | pravé tlačítko = zaměřovač |
| Ozdobný granát | 300 $ | výbušná vánoční koule |
| Svetr se sobem (vesta) | 650 $ | pohltí polovinu poškození |

## Ovládání
| Klávesa | Akce |
|---|---|
| WASD | pohyb |
| Mezerník | skok |
| Ctrl / C | podřep (přesnější střelba) |
| Shift | tichá chůze |
| Levé tlačítko | střelba / hod granátem |
| Pravé tlačítko | zaměřovač odstřelovačky |
| R | přebít |
| 1 / 2 / 3 / 4, Q, kolečko | výběr zbraně |
| B | obchod |
| E (držet) | položit / zneškodnit bombu |
| Tab | tabulka skóre |
| Y | chat |
| M | změna týmu |
| Esc | pauza (citlivost myši, hlasitost) |

## Technické poznámky
- Server (`server.js`) rozhoduje o zásazích, penězích, kolech i bombě. Zásahy počítá s kompenzací zpoždění, takže střelba sedí i s pingem.
- Grafika běží na Three.js, zvuky (včetně melodie *Jingle Bells* na začátku kola) se generují za běhu. Žádné externí soubory se nestahují.
- Max. 20 hráčů na server. Hra je pro počítač s myší a klávesnicí, na mobilu ovládání nefunguje.
- Testy: `npm test` (simuluje hráče: připojení, nákup, zásah do hlavy, kola, granát, bombu).
