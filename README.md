# Johannes Frisch – Portfolio

Meine persönliche Website: Wirtschaftsinformatik-Student an der Hochschule Coburg, Werkstudent im Marketing, Schwerpunkt Google Ads und Automatisierung mit Python und KI.

Die Seite ist reines HTML, CSS und JavaScript, ohne Framework und ohne Build-Schritt.

## Was drin steckt

- **Bilder aus Zeichen und Punkten:** eine eigene ASCII- und Dots-Engine auf Canvas (`js/ascii.js`). Porträt, Logo und Projektbilder lösen sich in Zeichen auf, dazu animierte Szenen: Gipfel, Google-Ads-Daten in 3D, ein Blumenstrauß und ein Spielabend in der Taverne mit den Helden aus meinem Würfelspiel Flunkerdrache.
- **Sechs Designs zum Umschalten:** Zeichen, Magazin, Karte, Druck (Riso-Raster), Klartext und Retro (PC-Desktop um 1995). Die Wahl wird im Browser gespeichert.
- **Zweisprachig:** Deutsch und Englisch.
- **Datenschutzfreundlich:** keine Cookies, kein Tracking, alle Schriften und Skripte liegen lokal.

## Projekte auf der Seite

- **Pinterest-Pipeline:** Python, Gemini API und Google Sheets erzeugen Pins für fünf Länder
- **KI-Objektvermessung:** Hochschulprojekt mit Google und BMW (Gemini, Firestore, Wissensdatenbank)
- **TalentMatch:** Konzept und Prototyp, gepitcht bei Siemens
- **GipfelPfad:** eigene Wander-App auf Basis von OpenStreetMap
- **Flunkerdrache:** eigenes Bluff-Würfelspiel

## Lokal ansehen

```
python -m http.server 8000
```

Dann `http://localhost:8000` im Browser öffnen.

## Kontakt

[LinkedIn](https://www.linkedin.com/in/johannes-frisch/)

---

Hinweis: Das frühere Design „Pipeline“ (GSAP, ScrollTrigger, Lenis) ist stillgelegt. Die Dateien liegen noch in `css/flow.css`, `js/flow*.js` und `vendor/`. Wie man es wieder einschaltet, steht als Kommentar im `<head>` von `index.html`.
