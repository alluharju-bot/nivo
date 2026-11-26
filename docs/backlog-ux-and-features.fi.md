# Nivo — Käyttökokemus-, UI- ja ominaisuusbacklog (26.11.2026)

Kirjattu käyttäjän käytännön mallinnus- ja animaatiotyön pohjalta.

## 1. Heti korjatut kohdat (`feat/fast-animation-pipeline`)

- [x] **1. Piilotus poistaa aktiivisen valinnan:** Kun kappale, ryhmä tai valinta piilotetaan (`H` tai mallilistan silmä-ikoni), piilotetut osat ja ryhmävalinta poistuvat aktiivisesta valinnasta automaattisesti ilman erillistä `Esc`-painallusta.
- [x] **2. Ryhmävalinnan selkeä korostusväri:** Ryhmän valinta ja uuden ryhmän luonti korostavat ryhmään kuuluvat kappaleet selkeällä **violetilla/indigolla** (`#7c5cff` / `#4f2cc9`) erotuksena vihreästä yksittäisvalinnasta — sekä 3D-näkymässä että mallilistassa.
- [x] **3a. Sisäkkäiset ryhmät eivät aukea automaattisesti:** Uudessa tai tallentamattomassa projektissa ryhmät alkavat oletuksena **suljettuina**, ja käyttäjän avaus-/sulkemistila säilyy näkymänvaihtojen yli. Lisätty myös 1-klikkauksen **Sulje/Avaa kaikki ryhmät** -painike listan otsikkoon.
- [x] **3b. Mallilistan hyppiminen ryhmiä suljettaessa/avatessa:** `VirtualTreeRows` ja `ObjectTree` vierittävät nyt aktiiviseen kohteeseen vain, kun valittu kohde aidosti vaihtuu — eivät enää kansion nuolta napsautettaessa.
- [x] **3c. Luonnollinen `Ctrl`- ja `Shift`-monivalinta myös ryhmille:**
  - `Ctrl/⌘ + napsautus` ryhmään lisää tai poistaa koko ryhmän osat valinnasta (useiden ryhmien samanaikainen valinta toimii suoraan siirrossa, piilotuksessa jne.).
  - `Shift + napsautus` valitsee yhtenäisen rivivälin sekä yksittäisten osien että ryhmärivien yli.

---

## 2. UI:n selkeytys ja bloattien karsinta (Kohta 4 — suunniteltava kokonaisuutena)

Nykyisessä käyttöliittymässä on kertynyt runsaasti työkaluja ja paneeleja nopean kehityksen myötä (`src/App.tsx` ~12 000 riviä, yli 70 UI-komponenttia). Suositeltu selkeytyssuunnitelma vaiheittain:

1. **Kontekstuaalinen oikea ominaisuuspaneeli:** Näytä kerralla vain valitun kohteen kannalta olennaiset osiot (esim. kappale vs. ryhmä vs. kamera vs. valo), ja siirrä harvemmin tarvittavat hienosäädöt (optiikka, kulutuskerrokset, UV-koordinaatit) siisteihin suljettaviin aliosioihin.
2. **Työkalupalkin looginen ryhmittely työtiloihin:**
   - **Mallinnus:** Perusmuodot (Suorakulmio, Ympyrä, Kynä), Muokkaus (Pursotus, Siirto, Kierto, Skaalaus, Viiste/Pyöristys), Leikkaus/Boolean, Mitat.
   - **Sisustus & Kalusteet:** Kalusterakentaja, Komponentit, Asettelu/Jako.
   - **Pintamateriaalit & Valot:** Materiaalit, Väri, Kerrokset, Valaisimet.
   - **Esitys & Animaatio:** Kamerakierros, Renderöinti (selain / paikallinen GPU), Piirustukset/Tekniset arkit, Määrälaskenta.
3. **Yhdenmukainen pikavalikko ja komentohaku (`Ctrl+K`):** Keskitetään harvinaiset erikoistyökalut (esim. murtaminen/räjähdys, kokeelliset verkkomuokkaukset, LOD-paketti) työkalurivin sijaan selkeään alavalikkoon tai komentohakuun.
4. **Mallilistan parannukset (jatko):**
   - Hakukenttä ja suodattimet mallilistan yläosaan (_Hae nimellä_, _Vain piilotetut_, _Vain valot_, _Vain lukitut_).
   - **Isoloi valinta** (`Shift+I` tai silmävalikko: piilota kaikki muut paitsi valittu osa/ryhmä ja palaa yhdellä klikkauksella).

---

## 3. Puuttuvat "ilmeiset" (obvious) perusominaisuudet (Kohta 5)

Kokonaisuuden läpikäynnin perusteella suurimmat arkipäivän mallinnusta ja asiakastyötä nopeuttavat puuttuvat ominaisuudet:

### Mallinnus & tuottavuus

1. **Mallilistan haku ja suodatus** (400+ osan huoneessa tietyn oven, listan tai valon löytäminen nimellä/materiaalilla/tilalla).
2. **Isoloi valinta (Isolate / Solo mode):** Piilota kaikki muu paitsi valittu ryhmä/osa muokkauksen ajaksi ja palauta yhdellä napilla.
3. **Peilaus (Mirror / Flip X, Y, Z)** yhdellä klikkauksella (erityisesti kätisyyden vaihto oville, kaapeille ja huonekaluille).
4. **Lineaarinen ja pyöreä taulukkokopiointi (Array / Pattern)** live-esikatselulla (esim. 12 rimaa 40 mm jaolla tai 6 katto-spottia tasavälein — osittain `RepeatAction`/`DistributionDialog` kattaa tätä, mutta yhdistetty parametrinen taulukko puuttuu).
5. **Materiaalipipetti (Eyedropper):** Poimi valmis materiaali + pintakäsittely + tekstuurin skaala yhdestä kappaleesta ja maalaa se muihin yhdellä klikkauksella.
6. **Oma komponentti- ja kalustekirjasto (Reusable Asset Library):** Tallenna itse mallinnettu tuoli, ovi, vedin tai valaisin omaan kirjastoon ja pudota se suoraan toiseen projektiin.
7. **2D-pohjakuvan (PDF / kuva) kalibroitu tuonti taustakuvaksi:** Mittakaavaan asetettava pohjapiirros (esim. "tämä seinä on 4 200 mm"), jonka päälle huoneen seinät ja aukot voi piirtää suoraan.

### Animaatio & renderöinti

8. **Kamerareitin tasainen nopeus (kaaripituusparametrisointi)** ja **seinätörmäysvaroitus** (ettei Catmull–Rom-kaarre leikkaa seinän läpi).
9. **Paikallisen GPU-kiihdyttimen paketointi yhden klikkauksen asennukseksi** (myöhemmin muille käyttäjille Windows `.exe` / macOS `.dmg`).
10. **Automaattinen varmuuskopiointi / projektiversiot paikallisesti** (helppo paluu esim. "ennen kalustemuutosta" -tilaan ilman pilveä).
