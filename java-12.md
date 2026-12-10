# RideShare — Java 12 · Validimi dhe siguria mobile

## Çfarë ndërtova

Forcova pranimin ekzistues të Javës 10. Rruga `POST /api/udhetimet/[id]/gjendja` pranon ID pozitive dhjetore brenda kufirit të PostgreSQL `BIGINT`. Identiteti merret nga sesioni NextAuth në server. PostgreSQL verifikon pronarin e udhëtimit dhe rolin e ruajtur `shofer`. Fshehja e butonit vetëm kontrollon ndërfaqen. Provat më poshtë e thërrasin drejtpërdrejt serverin.

Serveri kthen `200` pas suksesit, `400` për input të pavlefshëm, `401` pa sesion, `403` për mungesë autorizimi, `404` për kërkesë që mungon në udhëtimin e shoferit të autorizuar dhe `409` për mungesë vendesh ose konflikt të statusit.

## Përgatitja

Përdora serverin lokal me Neon dhe profile fiktive të ndara për Dritonin, Artën, Lirën dhe një shofer tjetër. Testi krijoi sesione të përkohshme NextAuth për këto profile. Udhëtimet e provave kishin prefiksin `J12-5d909671-91f3-4f67-8517-5ccf216defd1`. Skripti krijoi dhe pastroi udhëtimet, kërkesat, profilet dhe njoftimet fiktive.

## Provat që bëra

### Rasti 1 · Pranimi i vlefshëm

- **Hapat.** Në udhëtimin me prapashtesën `-valid`, me 2 vende dhe kërkesën `33` në pritje, hapa dy sesione Edge. Dritoni klikoi «Prano kërkesën». Më pas përsërita POST-in me ID-në `33`.
- **Pritshmëria.** Pranimi ul vendet nga 2 në 1. Përsëritja lë 1 vend dhe një njoftim.
- **Vëzhgimi.** Gjatë POST-it butoni ishte i çaktivizuar dhe shfaqte «Duke ruajtur…». Pas `200`, Neon tregoi `33 = accepted`, 1 vend dhe 1 njoftim. Shoferi pa «Kërkesa 33: U pranua». Arta pa «U pranua · Vendi u konfirmua» nga rileximi automatik. Të dy ekranet shfaqën 1 vend. Përsëritja ktheu `200` dhe Neon tregoi të njëjtin status, 1 vend dhe 1 njoftim.

### Rasti 2 · Serveri refuzon veprimin e palejuar

- **Hapat.** Për udhëtimin `-denied` me 2 vende dhe kërkesën `34` në pritje, thirra të njëjtën rrugë POST me sesionet fiktive dhe pa sesion. Me sesionin e Artës dërgova edhe vlerat e falsifikuara `role`, `ownerId`, `userId`, `vende` dhe `seats`.
- **Pritshmëria.** Çdo tentativë refuzohet dhe lë kërkesën në pritje, 2 vende dhe zero njoftime.
- **Vëzhgimi.** Leximi direkt nga Neon pas secilës tentativë konfirmoi `34 = pending`, 2 vende dhe 0 njoftime.

| Thirrja | HTTP | Mesazhi i serverit |
| --- | --- | --- |
| ID `K-42` dhe ID jashtë kufirit `BIGINT` | `400` për secilën | ID e kërkesës është e pavlefshme. |
| JSON i dëmtuar | `400` | Veprim i pavlefshëm. |
| Pa sesion | `401` | Hyr me GitHub. |
| Udhëtari, shoferi tjetër dhe udhëtari me fusha të manipuluara | `403` për secilën | Vetëm shoferi pronar mund ta pranojë kërkesën. |
| ID e munguar me sesionin e pronarit | `404` | Kërkesa nuk gjendet në këtë udhëtim. |
| E njëjta ID e munguar me sesionin e udhëtarit | `403` | Vetëm shoferi pronar mund ta pranojë kërkesën. |

PostgreSQL ktheu `23514` për tentativën që vendet të bëheshin negative. Në një provë shtesë, ekzekutova pranimin dhe pastaj shkaktova gabimin `22012` në të njëjtin transaksion. Rollback-u ruajti 2 vende, kërkesën `34` në pritje dhe zero njoftime.

### Rasti 3 · Vendi i fundit, vetëm një fitues

- **Hapat.** Krijova dy udhëtime të izoluara me nga 1 vend dhe 2 kërkesa në pritje. Për secilin udhëtim nisa të dy POST-et me sesionin e Dritonit para se të prisja përgjigjet me `Promise.allSettled`. Testi mbajti përkohësisht të bllokuar vetëm rreshtin fiktiv të udhëtimit. `pg_stat_activity` dhe `pg_blocking_pids` treguan njëkohësisht të dy thirrjet reale të pranimit duke pritur në PostgreSQL. Pastaj lirova bllokimin.
- **Pritshmëria.** Një `200`, një `409`, një kërkesë e pranuar, një kërkesë ende në pritje dhe 0 vende në të dy rendet.
- **Vëzhgimi.** Leximi direkt nga Neon dha rezultatet më poshtë. Në secilin udhëtim kishte saktësisht 1 njoftim. Në Edge, të dy udhëtarët panë 0 vende pas polling-ut. Fituesi pa konfirmimin dhe udhëtari tjetër pa «Në pritje». Një POST i ri për secilën kërkesë ende në pritje ktheu `409` dhe gjendja mbeti identike.

| Udhëtimi | Rendi i nisjes | Dy procese PostgreSQL në pritje | Përgjigjet sipas rendit të nisjes | Gjendja përfundimtare në Neon |
| --- | --- | --- | --- | --- |
| `-race-a` | `35`, `36` | `716`, `1296` | `200`, `409` | `35 accepted`, `36 pending`, 1 → 0 vende |
| `-race-b` | `38`, `37` | `716`, `1298` | `409`, `200` | `37 accepted`, `38 pending`, 1 → 0 vende |

## Ku gjendet puna

- [Rruga e gjendjes](aplikacioni/src/app/api/udhetimet/%5Bid%5D/gjendja/route.ts) validon inputin, lexon sesionin me konfigurimin e [NextAuth](aplikacioni/src/lib/auth.ts) dhe përkthen rezultatin e [thirrjes së parametrizuar](aplikacioni/src/lib/kerkesat.ts) në status HTTP.
- [Migrimi i aplikuar në Neon](aplikacioni/schema-java12.sql) ruan funksionin `prano_kerkesen`. Funksioni bllokon rreshtin e udhëtimit, mban të qëndrueshëm rolin e shoferit dhe bllokon kërkesën para shkrimit. Kontrollon që kërkesa është `pending` dhe `vende > 0`. Përditësimi i kërkesës dhe ai i vendeve duhet të prekin nga një rresht. Një gabim anulon të gjithë operacionin. Njoftimi ruhet në të njëjtin transaksion dhe kufizimi unik i Javës 11 parandalon kopjet. Kufizimi ekzistues `udhetimet_vende_check` mbulon vlerat negative.
- [Ekrani i sinkronizimit](aplikacioni/src/components/Sinkronizimi.tsx) ruan ndërfaqen dhe polling-un pesësekondësh. Butoni mbetet i çaktivizuar deri pas shkrimit dhe rileximit të gjendjes. Mesazhi i suksesit shfaqet pas konfirmimit me HTTP.
- [Testet e rrugës](aplikacioni/src/app/api/udhetimet/%5Bid%5D/gjendja/route.test.ts) dhe [provat reale](aplikacioni/scripts/test-java12.mjs) janë në repository. Nga `aplikacioni/`, me migrimin e aplikuar dhe serverin lokal aktiv, provat ekzekutohen me `node --env-file=.env.local scripts/test-java12.mjs`. Për të përfshirë ekranet Edge vendos `RIDESHARE_PLAYWRIGHT_MODULE` si shtegun drejt `index.mjs` të një instalimi ekzistues të Playwright.
- `npm test` kaloi 57/57 teste në 10 skedarë. Kaluan edhe `npm run lint`, `npx --no-install tsc --noEmit` dhe `npm run build`.

## Prova me kolegun

Parashikimi për rendin `38 → 37` ishte një sukses dhe një konflikt. Në përsëritjen e automatizuar, `38` mori `409` dhe `37` mori `200`. Fituesin e përcaktoi marrja e bllokimit të udhëtimit në `prano_kerkesen`. Demonstrimi me një koleg mbetet për dorëzim.

## Kufizimi dhe përmirësimi

Provat përdorën sesione NextAuth të përkohshme për profile fiktive. Hyrja interaktive përmes GitHub mbetet për provë manuale. Laptopi verifikoi HTTP `200` në `http://localhost:3000` dhe `http://10.54.7.18:3000` përmes IPv4-së së Wi-Fi-t. Hapja në telefon fizik mbetet për verifikim.

## Ndihma nga AI (Artificial Intelligence – inteligjencë artificiale)

Codex inspektoi implementimin, ndryshoi validimin, përgatiti migrimin dhe ekzekutoi provat me serverin lokal, Neon dhe Edge. Vëzhgimet e raportit u morën nga përgjigjet HTTP, kontrollet e ekraneve dhe leximet direkte nga PostgreSQL.

## Pas dorëzimit të parë

Feedback-u i GitHub-it ende nuk është marrë. Pas dorëzimit manual shtohen linku i Issue-t, commit-i i kontrolluar dhe përmirësimet. Kontrolli `2/2` i botit vlerëson strukturën e raportit dhe `package.json`. Siguria, databaza dhe konkurrenca verifikohen me provat e projektit.
