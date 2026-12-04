# Nivo — Käyttökokemus-, UI-, renderöinti- ja ominaisuusbacklog (26.11.2026)

Kirjattu käyttäjän käytännön mallinnus- ja animaatiotyön pohjalta.

## 1. Heti korjatut kohdat (`feat/fast-animation-pipeline`)

- [x] **1. Piilotus poistaa aktiivisen valinnan:** Kappaleen, ryhmän tai valinnan piilotus (`H` tai silmä-ikoni) tyhjentää piilotetut kohteet valinnasta ilman erillistä `Esc`-painallusta.
- [x] **2. Ryhmävalinnan selkeä korostusväri:** Ryhmävalinta korostaa ryhmän osat selkeällä violetilla/indigolla (`#7c5cff` / `#4f2cc9`) sekä 3D-näkymässä että mallilistassa.
- [x] **3a. Sisäkkäiset ryhmät pysyvät kiinni:** Uudessa/tallentamattomassa projektissa ryhmät alkavat suljettuina, tila säilyy näkymien vaihdossa ja listassa on 1-klikkauksen **Sulje/Avaa kaikki** -painike.
- [x] **3b. Mallilistan hyppiminen korjattu:** Vieritys ei enää hyppää kansion nuolta suljettaessa/avatessa.
- [x] **3c. Luonnollinen `Ctrl`- ja `Shift`-monivalinta myös ryhmille:** `Ctrl/⌘ + napsautus` lisää/poistaa kokonaisia ryhmiä; `Shift + napsautus` valitsee yhtenäisen rivivälin osien ja ryhmien yli.

---

## 2. Seuraavat mallinnus- ja kameraparannukset

- [ ] **Mallilistan haku & suodatus:** Hakukenttä listan yläosaan (_nimellä_, _vain piilotetut_, _vain valot_, _vain lukitut_).
- [x] **Peilaus (Mirror X / Y / Z):** Yhden klikkauksen peilaus kappaleille ja ryhmille (ovien ja kalusteiden kätisyys), myös peilatut kopiot `Ctrl+K`-komentohaussa.
- [x] **Kamerareitin parannukset (`cameraAnimation.ts`):**
  - [x] **Katkeava siirtymä (`cut`):** Suora leikkaus scenestä toiseen ilman kameraliikettä välistä.
  - [x] **Tasainen etenemisnopeus:** Kaaripituusparametrisointi + 1-klikkauksen `Tasaa siirtymäajat vakiovauhtiin`, jotta kameran vauhti pysyy tasaisena koko reitillä.
  - [ ] **Seinätörmäysvaroitus:** Varoitus jos Catmull–Rom-kaarre leikkaa geometrian läpi.
- [ ] **Olemassa olevien ominaisuuksien parempi löydettävyys (UI-selkeytys, Kohta 4):**
  - **Eristä valinta (Isolate)** löytyy nyt nimellä `Eristä valinta` valinnan kontekstitoiminnoista / yläpalkista → tuotava selvemmin myös mallilistan otsikkoon ja pikanäppäimeksi.
  - **Materiaalipipetti** (`P`-työkalussa) → nopeampi suora pikanäppäin/painike.
  - **Komponentti- ja tuotekirjasto** (`ProductCatalog` + `ProjectLibrary`) → selkeämpi kytkentä suoraan mallinnustyötilaan ja omien kalusteiden tallennukseen.
  - **2D-pohjakuvan kalibroitu taustatuonti** (`WorkspaceViews`) → jo toiminnassa, pidetään selkeästi saatavilla.
  - **UI-bloatin karsinta:** Kontekstuaalinen oikea ominaisuuspaneeli + työkalujen selkeämpi ryhmittely työtiloihin (`Mallinnus`, `Kalusteet`, `Materiaalit & Valot`, `Esitys & Animaatio`), harvinaiset erikoistyökalut siistiin alavalikkoon / `Ctrl+K`-komentohakuun.

---

## 3. GPU-renderöinnin (Cycles RTX) laadun ja nopeuden lisäparannukset

### Nopeutus (tavoite: 44 min → ~10–20 min samalla tai paremmalla laadulla)

1. [x] **Architectural Glass -ohitus (`Is Shadow Ray`):** Auringon- ja sisävalo kulkee lasin läpi ilman raskasta kaustista kohinaa, mutta kamera ja heijastukset näkevät aidon taittuvan lasin. Sisätiloissa valtava parannus sekä puhtauteen että nopeuteen.
2. [x] **Fast GI -kimmokkeet (valinnainen):** Ensimmäiset 2 kimmoketta täysin fysikaalisesti, syvemmät nurkkakimmokkeet nopealla approksimaatiolla (~1,5× nopeampi).
3. [x] **Suorakulmaiset ja pyöreät LED-listat Cycles `AREA`/`DISK`-valoiksi:** Korvaa monikolmioisten LED-profiilien emissio-näytteistys puhtailla analyyttisillä AREA-valoilla (meshin emissio rajataan kameran & heijastusten säteille).
4. [x] **GLB-välimuisti GPU-sillassa (`sceneHash`):** Jos geometria/materiaalit eivät muuttuneet, testruudut ja peräkkäiset ajot ohittavat 50 Mt GLB-pakkauksen ja -siirron (~12 s säästö joka testruudulla).
5. [x] **OptiX Tensor-ydin -kohinanpoisto valinnaisena OIDN:n (`ACCURATE` / `FAST`) rinnalle:** ~0,04 s/ruutu vs. ~1 s/ruutu.

### Kuvanlaatu (asiakasvaikutelma)

1. [x] **AgX `Medium High Contrast` -väriprofiili:** Rikkaampi kontrasti ja luonnollisemmat puunsävyt Blender 5.0:ssa.
2. [x] **Kevyt Compositor Bloom / Glare LED-valaisimille + Nivo `look` (`soft`/`dream`/`mist`):** Luonnollinen pehmeä hehku valonlähteiden ympärille (valinnainen, oletuksena päällä).
3. [x] **Kameran ja liikkuvien osien Motion Blur (liike-epäterävyys):** Tekee 24 fps -liikkeestä elokuvamaisen sulavan (valinnainen, automaattisesti pois päältä pysähdyksissä ja `cut`-leikkauksissa).
4. [x] **Valinnainen syväterävyys (Depth of Field):** Hienovarainen tarkennus kohteeseen (`camera.target`, f/4).
5. [x] **Proseduraalinen Micro-Bevel (`ShaderNodeBevel` 1 mm):** Pehmeät reunavalot CAD-reunoille ilman geometrian muokkausta.
6. [x] **Fysikaalinen Nishita-taivas + 2-pisteperspektiivi (`shift_y`) + häviöttömät normal-kartat:** Luonnollinen päivänvalo, suorat pystylinjat ja puhtaat heijastukset ilman normal-karttojen JPEG-artefakteja.
7. [x] **RTX-silta still-kuviin (`RenderStage`, 4K + eräajo tallennetuille kuvakulmille) + token-suojattu LAN/mobiiliyhteys (`npm run render:gpu:lan`).**
8. [ ] **Yleinen jakelupaketti muille käyttäjille:** `tools/render-bridge/` paketoituna myöhemmin yhden klikkauksen `.exe` / `.dmg` -apuohjelmaksi.
