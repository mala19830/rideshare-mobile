# RideShare — Java 13

## Çfarë ndërtova

Në listë dhe në detajet e udhëtimit, lidhjet «Hyr / Paneli im», «Kthehu te lista» dhe «Lista për lexim pa internet» kishin zonë prekjeje me lartësi 21 px. Shtova një rregull CSS që i jep lidhjeve të navigimit lartësi minimale 44 px dhe e qendërzon tekstin vertikalisht. Ndryshimi përdor të njëjtën lartësi minimale si butonat ekzistues.

## Provat që bëra

### Prova 1: Butonat dhe fushat përdoren në telefon pa zmadhim.

- **Hapat.** Në Edge me prekje të emuluar hapa listën dhe detajet e udhëtimit fiktiv `1` në 320, 375 dhe 390 px. Hapa detajet nga karta, shkrova «Biblioteka», preka «Konfirmo në telefon» dhe hapa ekranin e kërkesës. Në 390 px preka edhe skajin e sipërm, 2 px brenda zonës së zgjeruar, të tri lidhjeve të navigimit.
- **Pritshmëria.** Lidhjet të hapen me prekje, fusha të marrë fokus pa zmadhim dhe faqja të mos ketë lëvizje horizontale.
- **Vëzhgimi.** Në të tri gjerësitë, fusha mori fokus dhe vlera «Biblioteka» u konfirmua me shkallë zmadhimi `1`. Teksti i fushës ishte 16 px dhe butonat e fusha kishin lartësi të paktën 44 px. Gjerësia e përmbajtjes përputhej me viewport-in. Të tri prekjet në skaj hapën faqet përkatëse.
- **Rezultati.** PASS në emulim. Telefoni fizik mbetet NOT VERIFIED.

Para dhe pas korrigjimit verifikova edhe rrugën e Javës 12 me kërkesën tashmë të pranuar `18` në udhëtimin fiktiv `J11-1795709448314-1`. Leximi me sesionet e shoferit dhe të udhëtarit ktheu `200`. Pa sesion, me ID të gabuar dhe me sesionin e udhëtarit, pranimi ktheu përkatësisht `401`, `400` dhe `403`. Përsëritja nga pronari ktheu `200`. Leximi direkt në Neon tregoi `accepted`, 1 vend dhe 1 njoftim para dhe pas. Pas korrigjimit të dy ekranet e autentikuara shfaqën gjithashtu pranimin dhe 1 vend.

### Prova 2: Fokusi i tastierës është i dukshëm.

- **Hapat.** Në listë dhe detaje në 390 px navigova me `Tab` dhe `Shift+Tab`. Hapa detajet me `Enter`. Plotësova fushën dhe konfirmova dy vlera të ndryshme me `Enter` dhe `Space` në butonin e formularit.
- **Pritshmëria.** Fokusi të jetë i dukshëm në të dy drejtimet dhe aktivizimi nga tastiera të japë të njëjtin rezultat si prekja.
- **Vëzhgimi.** Të 16 hapat e fokusit, para dhe pas ndryshimit, treguan kontur të dukshëm 3 px. `Enter` hapi detajet. Butoni përditësoi konfirmimin si me `Enter` ashtu edhe me `Space`. E verifikova vizualisht fokusin te lidhja e panelit dhe te fusha në pamjet e Edge.
- **Rezultati.** PASS.

### Prova 3: Raporti krahason matjen para dhe pas ndryshimit.

- **Hapat.** Matjet i bëra në production me `npm run build` dhe `npm run start -- -H 127.0.0.1 -p 3013`, para ndryshimit dhe pas tij. Përdora Edge 158.0.4370.45 në `http://localhost:3013/` dhe `http://localhost:3013/udhetimi/1`, me viewport 320×844, 375×844 dhe 390×844, DPR 3 dhe prekje të emuluar. Për secilën faqe dhe gjerësi bëra tri ngarkime me kontekst të ri, service worker të bllokuar, pa kufizim artificial të CPU-së apo rrjetit. Lexova metrikat me API-të e performancës së shfletuesit 1,5 s pas ngarkimit dhe krahasova medianat.
- **Pritshmëria.** Lartësia e zonës së prekjes të arrijë 44 px. Lista dhe detajet të vazhdojnë të përshtaten brenda ekranit.
- **Vëzhgimi.** Përmbajtja e matur përputhej para dhe pas në çdo konfigurim. Lidhjet në listë, në detaje dhe për lexim pa internet kaluan nga 21 në 44 px. Nuk u mat tejkalim horizontal. CLS mbeti 0 në dritaren e matur. Tabela jep vlerat reale para → pas.
- **Rezultati.** PASS.

| Gjerësia | Faqja | Lartësia e lidhjes (px) | LCP (ms) | TTFB (ms) | CLS |
| --- | --- | ---: | ---: | ---: | ---: |
| 320 px | Lista | 21 → 44 | 648 → 488 | 439,9 → 258,0 | 0 → 0 |
| 320 px | Detajet | 21 → 44 | 1 356 → 672 | 1 111,2 → 452,2 | 0 → 0 |
| 375 px | Lista | 21 → 44 | 1 400 → 292 | 1 182,3 → 75,2 | 0 → 0 |
| 375 px | Detajet | 21 → 44 | 1 448 → 192 | 1 214,4 → 55,6 | 0 → 0 |
| 390 px | Lista | 21 → 44 | 1 416 → 280 | 1 239,0 → 63,9 | 0 → 0 |
| 390 px | Detajet | 21 → 44 | 1 432 → 284 | 1 219,3 → 61,6 | 0 → 0 |

Në 390 px, tri matjet e LCP-së në listë ishin `1492, 1416, 1408 ms` para dhe `188, 280, 304 ms` pas. Në detaje ishin `1456, 1432, 1304 ms` para dhe `284, 284, 304 ms` pas. TTFB ndryshoi mes ekzekutimeve në rrjetin real me Neon. Ndikimi i CSS-së vërtetohet nga lartësia dhe prekja e lidhjeve. Kontributi i CSS-së në ndryshimin e LCP-së nuk u izolua.

## Ku gjendet puna

- Rregulli CSS gjendet te [aplikacioni/src/app/globals.css](aplikacioni/src/app/globals.css). Faqet e provuara ishin lista `/` dhe detajet `/udhetimi/1`.
- Matjet individuale `before.json` dhe `after.json`, si dhe pamjet `before-list.png`, `after-list.png`, `before-focus.png` dhe `after-focus.png`, u ruajtën në `%TEMP%/rideshare-week13/`.
- Kaluan `npm test` me 57/57 teste, `npx --no-install tsc --noEmit`, `npm run lint` dhe `npm run build`.

## Çfarë mbetet për përmirësim

Hapja dhe prekja në telefon fizik dhe demonstrimi me kolegun mbeten për verifikim manual. Nga laptopi, lista dhe detajet kthyen HTTP `200` si në `http://localhost:3000` ashtu edhe në `http://10.54.7.18:3000` përmes IPv4-së së Wi-Fi-t.

## Ndihma nga AI (Artificial Intelligence – inteligjencë artificiale)

Codex inspektoi ndërfaqen, bëri matjet fillestare, shtoi rregullin CSS dhe përsëriti provat. Rezultatet u kontrolluan nga matjet e Edge, pamjet, përgjigjet e serverit dhe leximet e të dhënave fiktive në Neon.
