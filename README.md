# 🎄 Vánoční střílečka – Skřítci vs. Krampusové

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/netro2009/vanocni-strelba)

**Zveřejnění zdarma:** klikni na tlačítko výše, přihlas se na Render přes GitHub a potvrď **Apply**. Za 2–3 minuty dostaneš adresu `https://….onrender.com`, kterou pošleš kamarádům.

Týmová multiplayerová 3D akce v prohlížeči. Hraje se na třech zimních mapách: ve vesnici, v Santově dílně a u zamrzlého jezera. Funguje na počítači i na telefonu a tabletu.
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
- **Krampusové** vyhrají kolo, když vyřadí všechny skřítky nebo když uhelná bomba vybuchne (40 s po položení). Výbuch bomby vypadá jako atomový hřib: oslnivý záblesk, rázová vlna po zemi, ohnivá koule stoupá do výšky přes 30 m a mění se v uhelně černý klobouk na sloupu kouře, kamera se otřese a krajinou se valí dunění.
- **Skřítci** vyhrají kolo, když vyřadí všechny Krampusy (dokud bomba neleží), zneškodní bombu (6 s držet **E**) nebo vyprší čas.
- Dokud nejsou obsazené oba týmy, běží **rozcvička**: hráči se oživují po 3 s a mají 16 000 $.
- Peníze: start 800 $, výhra kola 2 400 $ (2 600 $ za výbuch nebo zneškodnění bomby), prohra 1 400 $ (+500 za každou další prohru v řadě, max. 2 400 $), odměna za zabití podle zbraně.
- Kdo kolo přežije, nechá si zbraně. Kdo padne, začíná znovu s pistolí.
- **Nálet sobího spřežení:** za **4 zabití v řadě** bez vlastní smrti získáš nálet. Zamiř a stiskni **T** (na mobilu ✈️). Za 3 s (soupeři mezitím vidí na zemi červené kruhy a slyší sirénu) přeletí saně se soby a v řadě přes zamířené místo shodí 7 dárkových bomb. Nálet nezraní tebe ani spoluhráče, střechy před ním chrání. Zabití náletem se do další série nepočítají.

## NPC boti
Když hraješ sám nebo je vás lichý počet, doplní hru počítačoví protivníci a spoluhráči (jméno začíná 🤖, ve skóre mají místo pingu „BOT“). Nastavení najdeš ve hře v **Menu (Esc) → 🤖 NPC boti**. Platí pro celý server a změnit ho může kdokoli, kdo hraje.

- **Počet NPC (0–10):** boti se přidávají vždy do menšího týmu.
- **Dorovnávat týmy** (výchozí zapnuto): když je v jednom týmu víc lidí, NPC doplní ten druhý. Hraješ-li sám, dostaneš jednoho soupeře. Když se do slabšího týmu připojí člověk, jeden bot odejde.
- **Obtížnost:**

| Obtížnost | Jak hrají |
|---|---|
| Lehká | pomalé reakce (~1 s), velká chyba míření, střílí i v běhu |
| Střední | vyrovnaný soupeř, při střelbě zastaví, krátké dávky |
| Těžká | rychlé reakce, přesná muška, kontroluje zpětný ráz, úkroky stranou |
| Expert | bleskové reakce, často míří na hlavu, vidí daleko |

Boti hrají podle stejných pravidel jako lidé: nakupují zbraně a vestu, Krampusové nesou a pokládají bombu, skřítci brání stromy a bombu zneškodňují, chodí po schodech, střechách i interiérech. Slyší střelbu, otočí se na toho, kdo je zasáhl, kouř jim zakrývá výhled a prskavka je oslní. Za sérii zabití umí i nálet. Nově přidaní boti nastoupí od dalšího kola, v rozcvičce hned.

Výchozí nastavení serveru jde změnit proměnnými prostředí: `BOTS=4` (počet), `BOTS_FILL=0` (vypne dorovnávání), `BOT_DIFF=hard` (`easy`, `normal`, `hard`, `expert`).

## Mapy
Hráči si mapu vybírají hlasováním (klávesa **N** nebo *Menu → Mapa*). Jakmile pro mapu hlasuje **většina** hráčů (boti nehlasují), změní se: v rozcvičce po 5s odpočtu, během zápasu **po skončení aktuálního kola**. Menu ukazuje počty hlasů a kolik jich je potřeba, ve hře se zobrazí „Další mapa: …“. Opětovným klepnutím na mapu svůj hlas zrušíš. Když mapa většinu ztratí, změna se zruší.

| Mapa | Velikost | Popis |
|---|---|---|
| Zasněžená vesnice | 128 × 128 m | staré město se zamrzlým kanálem a mosty, brána s tunelem a patrem, hostinec s plochou střechou (schody a poklop), radnice se síní a venkovním schodištěm na střechu, pekárna se střešní terasou, kostel s hřbitovem (A), pivovar s pavlačí (B) |
| Santova dílna | 116 × 116 m | výrobní hala s ochozy a lávkou, sklad s bludištěm regálů, průduch v předklonu, balírna s galerií (A), hangár s kanceláří v patře (B), kotelna se schodištěm na střechu, vrátnice a dispečink na rampě s vyhlídkou na střeše; boj na krátkou vzdálenost |
| Zamrzlé jezero | 124 × 124 m | jezero v kotlině s rybářskými boudami a loděnicí, zamrzlý vodopád, zřícená strážní věž, vysoké návěje dělící pláň na cesty, skalní hřbet s jeskyní, průchozí roubenky, hájovna a bouda u vleku se střechou, patrová chata s vyhlídkovou střechou (A), lodenice s molem (B) |
| Betlémské městečko | 112 × 112 m | noční pouštní městečko pod betlémskou hvězdou: městská brána, hlavní ulice, náměstí se studnou, klenuté uličky, krytý bazar; tesařova a hrnčířova dílna, dům tkalce a hostinec se střechami; dvůr s betlémskou stájí (A), tržiště se stánky (B) |

Okny se dá střílet (kulky jimi proletí), ale prolézt jimi nejde.

### Znělky map
Každá mapa má vlastní původní hudbu, která hraje potichu na pozadí (skládá se za běhu, nic se nestahuje). Při změně mapy se skladby prolnou. Když leží bomba, přidá se napínavý rytmus, a při konci kola nebo výbuchu bomby se hudba na chvíli ztiší. Hlasitost hudby se nastavuje zvlášť v *Esc → Hudba* (úplně doleva = vypnuto).

| Mapa | Znělka | Nálada |
|---|---|---|
| Zasněžená vesnice | Rolničky nad náměstím | veselé zvonky, rolničky a pizzicato, 112 BPM |
| Santova dílna | Ozubená kolečka | hrací strojek, tleskání, tikot a kovadlina, 128 BPM |
| Zamrzlé jezero | Led pod hvězdami | celesta, ledové plochy a vítr, klidných 76 BPM |
| Betlémské městečko | Hvězda nad Betlémem | loutna, darbuka a činelky nad bordunem, 96 BPM |

Na ledu to klouže: rozjezd i brzdění trvají déle.

## Zbraně
| Zbraň | Cena | Popis |
|---|---|---|
| Cukrová hůlka | zdarma | levé tlačítko = rychlý úder, pravé = silný úder; do zad ×2,5 |
| Rolničková pistole | zdarma | základní pistole |
| Sobí magnum | 700 $ | silná pistole, zásah do hlavy zabíjí |
| Skřítkův samopal | 1 250 $ | rychlý automat, odměna 600 $ |
| Perníková brokovnice | 1 100 $ | 9 broků, smrtící na blízko |
| Ledová puška | 2 700 $ | přesný automat |
| Polární odstřelovačka | 4 750 $ | pravé tlačítko = zaměřovač (po výstřelu se sám vrátí) |
| Ozdobný granát | 300 $ | výbuch s dosahem 8 m, zdi chrání |
| Sněhová clona | 300 $ | kouřová stěna na 16 s, přes kterou není vidět |
| Prskavka | 200 $ | oslepí každého, kdo se na ni dívá (max. 2) |
| Svetr se sobem (vesta) | 650 $ | pohltí polovinu poškození |

Zbraně mají zpětný ráz (dávka stoupá nahoru a pak se vlní do stran) a na dálku slábnou.

**Granáty:** drž levé tlačítko a uvidíš, kam granát doletí. Puštěním hodíš daleko, pravým tlačítkem krátce pod sebe. Granáty se odrážejí od zdí a na ledu kloužou. Hod přebírá tvoji rychlost, takže se dá hodit i za běhu nebo z výskoku.

## Šatna: skiny a wrapy
V šatně (klávesa **L** nebo tlačítko v menu) si vybereš vzhled. Ostatní hráči ho uvidí. Na hratelnost nemá vliv.
- **Skřítci:** Klasický skřítek, Perníček, Mrazík, Sobík, Malý Santa, **Louskáček** (gardový kabátec, vysoká čáka, lakovaná dřevěná tvář)
- **Krampusové:** Klasický, Uhelný, Ledový, Zlatý, Žhavý, **Kostěj** (kostěný hrudní koš, ledově modré oči, lucerna s modrým plamenem)
- **Wrapy zbraní:** Tovární, Cukrová hůlka, Zlatá ozdoba, Perník s polevou, Ledový krystal, Polární záře, Dárkový papír, Uhel a žár, Svetr se soby, Sněhová kamufláž, Hvězdná noc

## Ovládání (počítač)
Všechny klávesy jdou změnit v *Esc → Klávesy*. **H** ve hře ukáže nebo skryje nápovědu kláves.

| Klávesa | Akce |
|---|---|
| WASD | pohyb |
| Mezerník | skok |
| C | podřep (přesnější střelba). Jde přepnout na zapínání stiskem. Ctrl záměrně ne: Ctrl + W v prohlížeči zavírá kartu. |
| Shift (držet) | sprint: rychlejší běh dopředu (8,4 m/s místo 6). Spotřebovává výdrž (asi 4,5 s) a během sprintu nejde střílet. |
| X (držet) | tichá chůze (nejsou slyšet kroky) |
| Levé tlačítko | střelba / rychlý úder / dlouhý hod granátem |
| Pravé tlačítko (držet) | míření přes mířidla u všech střelných zbraní (přiblížení, menší rozptyl a zpětný ráz, pomalejší chůze), u odstřelovačky optika, u hůlky silný úder, u granátu krátký hod. V nastavení lze přepnout na míření přepínáním. |
| R | přebít |
| 1 / 2 / 3, Q, kolečko | výběr zbraně |
| 4 nebo G | granáty (opakovaným stiskem další druh) |
| T | nálet (když ho máš za sérii zabití) |
| F | trik s nožem (náhodně: točení přes hřbet ruky, vyhození a chycení, vrtule, motýlek, prohlídka), u ostatních zbraní prohlídka zbraně |
| B | obchod (čísla 1–9 nakoupí) |
| E (držet) | položit / zneškodnit bombu |
| Tab | tabulka skóre |
| Y | chat |
| M | změna týmu |
| N | hlasování o mapě |
| L | šatna |
| Esc | menu a nastavení: citlivost, FOV, grafika, hlasitost zvuků a hudby, klávesy |

Nůž (cukrová hůlka) má vlastní animace: při vytažení se protočí, rychlé údery střídají sek zprava a zleva a silný úder je nápřah a bodnutí. Trik se přeruší výstřelem, mířením, přebíjením, sprintem i přepnutím zbraně.

## Telefon a tablet
Hra se sama přepne na dotykové ovládání (vynutit jde adresou `?touch=1`). Hraje se na šířku.
- Levý palec: pohyb (joystick se objeví tam, kam položíš prst; malé vychýlení = tichá chůze, úplně dopředu = sprint)
- Tah pravou polovinou obrazovky: rozhlížení
- 🔥 střelba (při držení jde i mířit), ⤒ skok, ⤓ podřep, ↻ přebít, 🔀 další zbraň, 💣 granáty
- 🎯 mířit (zapnout/vypnout) / silný úder / přepnout krátký a daleký hod, ✋ bomba, 🛒 obchod, 📋 skóre, 💬 chat, ☰ menu
- ✨ trik s nožem (ukáže se, když držíš nůž), ✈️ nálet
- **Vlastní rozložení tlačítek:** ☰ Menu → 📱 Upravit rozložení tlačítek. Tlačítka přetáhneš prstem, kam chceš, posuvníkem změníš jejich velikost a ↺ Výchozí vrátí původní rozložení. Nastavení se uloží v zařízení.

Na slabších telefonech nastav v menu kvalitu grafiky na *Nízká* (na dotykových zařízeních je výchozí).

## Technické poznámky
- Server (`server.js`) rozhoduje o zásazích, penězích, kolech, granátech i bombě. Zásahy počítá s kompenzací zpoždění, takže střelba sedí i s pingem.
- Fyzika (pohyb, schody, granáty) je ve sdíleném kódu v `shared/`, takže náhled hodu v prohlížeči přesně odpovídá tomu, co spočítá server.
- Grafika běží na Three.js: PBR materiály, měkké stíny, tone mapping a na vysoké kvalitě i záře (bloom).
- Postavy jsou skutečné lidské modely s kostrou a animacemi (chůze, běh, sprint, podřep, smrt), na které hra za běhu „ušije“ kostýmy skřítků a krampusů. Pušky, samopal a brokovnici drží obouruč, pistoli, nůž a granáty jen v pravé ruce. Zbraň míří tam, kam se hráč dívá.
- Ruce v pohledu z první osoby jsou napojené na ramena u těla a za zbraní je vede IK: lokty se při sekání, bodnutí i přebíjení ohýbají a volná levá ruka se spustí dolů.
- Zvuky zbraní se syntetizují za běhu (WebAudio): třesk, tlaková vlna, mechanika závěru, nábojnice, ozvěna podle vzdálenosti a zpoždění podle rychlosti zvuku. Žádné zvukové soubory se nestahují.
- Hudba (`public/js/music.js`) je syntetizovaná WebAudio: plánovač s předstihem, 32taktová forma A–B–A–C, vlastní dozvuk a samostatná hlasitost.
- Mapy jsou v `shared/maps/`. Novou mapu přidáš souborem a zápisem v `shared/map.js`.
- Max. 20 hráčů na server (lidé + boti; boti uvolní místo, když se připojí člověk).
- Boti (`lib/bots.js`) běží jen na serveru. Po načtení mapy si postaví navigační síť po půlmetrech ve všech patrech (`lib/nav.js`) a cesty hledají přes předpočítaná pole vzdáleností a A*. Jeden tick s 10 boty trvá pod 1 ms.
- Postavy a animace: Quaternius (quaternius.com), licence CC0 – viz `public/assets/characters/LICENSE.txt`.
- Testy: `npm test` (průchodnost map, připojení, nákup, zásah do hlavy, kola, granáty, kouř, prskavka, hlasování o mapě, bomba, nálet, NPC boti – dorovnávání týmů, nastavení a simulované zápasy na všech mapách).
