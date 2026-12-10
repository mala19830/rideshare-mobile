# RideShare — Java 14

## Çfarë ndërtova

Plotësova provën ekzistuese të Javës 12 që të nisë me një udhëtim pa kërkesë, ta dërgojë kërkesën si udhëtar dhe ta pranojë si shofer pronar. Ripërdora provat për mungesën e vendeve dhe autorizimin. Përditësova README-n dhe konfigurimin e autentikimit në projektin ekzistues Vercel `rideshare-mobile`. Production kishte `DATABASE_URL`, ndërsa log-et raportonin mungesë të sekretit të NextAuth. U konfiguruan `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `GITHUB_ID` dhe `GITHUB_SECRET` për mjedisin Production.

## Provat që bëra

### Prova 1: Testet dhe ndërtimi përfundojnë me sukses.

- **Hapat.** Nga `aplikacioni/` ekzekutova `npm test`, `npm run lint`, `npm run build` dhe `npx --no-install tsc --noEmit`. Me serverin lokal dhe Neon, nisa `scripts/test-java12.mjs` në Edge me profile fiktive.
- **Pritshmëria.** Build-i dhe kontrollet kalojnë. Dërgimi krijon kërkesën në pritje. Pranimi e ul kapacitetin një herë. Një pranim me zero vende ose pa leje refuzohet.
- **Vëzhgimi.** Kaluan 57/57 teste Vitest në 10 skedarë. Lint, build dhe TypeScript përfunduan me kod daljeje 0. Në provën reale lokale, kërkesa `44` kaloi nga `pending` në `accepted` dhe vendet nga 2 në 1. Pronari mori `409` pas shterimit të vendeve. Tentativat pa sesion dhe pa rol pronari morën `401` dhe `403`, me gjendje të pandryshuar në Neon.
- **Rezultati.** PASS.

### Prova 2: Demoja publike hapet dhe rrjedha kryesore funksionon.

- **Hapat.** Hapa [demon publike HTTPS](https://rideshare-mobile-sage.vercel.app), listën, detajet dhe panelin. Ekzekutova provat e kërkesave në Edge me profile dhe sesione NextAuth fiktive, pastaj krahasova gjendjen direkt në Neon. Kontrollova navigimin në viewport 320, 375 dhe 390 px.
- **Pritshmëria.** Faqet hapen pa tejkalim horizontal. Udhëtari mund të kërkojë një vend dhe pronari mund ta pranojë. Vendet dhe njoftimi përditësohen. Të paautorizuarit dhe kërkesat për udhëtim plot refuzohen pa ndryshim në databazë.
- **Vëzhgimi.** Lista, detajet dhe rrugët e NextAuth kthyen `200`. Butoni i hyrjes nisi OAuth te GitHub me callback-un e domenit HTTPS. Navigimi mobile ruajti lartësinë 44 px të lidhjeve dhe gjerësinë e viewport-it. Konfirmimi manual «Biblioteka» dhe vendndodhja e emuluar funksionuan. Service worker ktheu `200` nga cache-i kur prova ndërpreu kërkesën e rrjetit për listën. Me profil fiktiv u verifikuan ruajtja e preferimit pas rifreskimit dhe hapja e njoftimit, me numëruesin 1 → 0 dhe `read_at` të ruajtur në Neon.

| Rasti në domenin publik | HTTP dhe gjendja e vëzhguar në Neon |
| --- | --- |
| Dërgimi dhe pranimi | Kërkesa `50` u dërgua me `200`. Mbetën 2 vende dhe statusi u bë `pending`. Pranimi ktheu `200`, statusi u bë `accepted` dhe të dy ekranet shfaqën 1 vend. Përsëritja la 1 vend dhe një njoftim. |
| Mungesa e vendeve | Me çiftet `46/47` dhe `49/48`, PostgreSQL vëzhgoi dy pranime në pritje njëkohësisht. Në secilin rend pati një `200`, një `409` dhe 0 vende. Një tentativë e re për kërkesën në pritje dha `409` dhe la gjendjen identike. Prova e kufizimit të vendit negativ dha `23514`. |
| Veprimi pa leje | Kërkesa `45` dha `401` pa sesion dhe `403` me sesionin e udhëtarit ose të një shoferi tjetër. Neon konfirmoi 2 vende, statusin `pending` dhe 0 njoftime pas çdo tentative. |

Të dhënat fiktive të provave u pastruan. **Rezultati.** PASS për rrjedhën kryesore me sesione fiktive. Hyrja interaktive në GitHub me kthim te demoja mbetet NOT VERIFIED.

### Prova 3: README shpjegon nisjen lokale pa publikuar sekrete.

- **Hapat.** Përditësova README-n me teknologjitë, instalimin, variablat e mjedisit, komandat e nisjes dhe testimit, kufizimet dhe adresën e demonstrimit. Provova `npm ci` në një dosje të izoluar me `package.json` dhe lockfile-in e projektit. Kontrollova që konfigurimi lokal përjashtohet nga Git.
- **Pritshmëria.** Varësitë instalohen nga lockfile-i dhe projekti dokumenton emrat e variablave pa botuar kredenciale.
- **Vëzhgimi.** Instalimi i pastër përfundoi me sukses. Serveri lokal dha përgjigje reale gjatë provës 1. `.env.local`, `node_modules`, `.next` dhe `.vercel` janë të përjashtuara nga Git. README përdor modelin ekzistues `.env.example`.
- **Rezultati.** PASS.

## Ku gjendet puna

- [README.md](README.md) dokumenton nisjen lokale dhe demonstrimin.
- [aplikacioni/scripts/test-java12.mjs](aplikacioni/scripts/test-java12.mjs) ekzekuton testet e integrimit përmes API-së reale. [aplikacioni/package.json](aplikacioni/package.json) përmban komandat `dev`, `test` dhe `build`.
- Kodi i projektit gjendet në degën `main` të [mala19830/rideshare-mobile](https://github.com/mala19830/rideshare-mobile). Paketa Next.js që përdoret për build gjendet në `aplikacioni/`.
- Provat publike u kryen në [demon e dokumentuar në Vercel](https://rideshare-mobile-sage.vercel.app).

## Çfarë mbetet për përmirësim

Hyrja interaktive dhe regjistrimi i `https://rideshare-mobile-sage.vercel.app/api/auth/callback/github` te GitHub OAuth App mbeten për verifikim. Raporti i Javës 5 dokumenton callback-un lokal. Qasja e automatizuar në Chrome për kontrollin e konfigurimit u refuzua. Provat publike mbuluan nisjen e OAuth dhe autentikimin server-side me profile fiktive. Prova në telefon fizik dhe demonstrimi me kolegun mbeten për kryerje.

## Ndihma nga AI (Artificial Intelligence – inteligjencë artificiale)

Codex plotësoi testin, përditësoi dokumentimin, konfiguroi variablat private në Vercel dhe ekzekutoi provat. Rezultatet u kontrolluan me daljet e komandave, përgjigjet HTTP, Edge dhe leximet e gjendjes në Neon.
