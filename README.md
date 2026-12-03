# Dino-Lernwelt

Lern-App (PWA) für die 1. Klasse Volksschule – gedacht für ein Android-Tablet mit Stift.

- **Buchstaben** und **Ziffern** in der Haus-Lineatur: nachspuren → abschreiben → auswendig
- **Lernwörter** für die Ansage: nachspuren → abschreiben → nach Gehör schreiben
- **Silben** hören und finden, **Wörter-Detektiv** (Selbstlaute markieren, Silbenbögen ziehen), **Lesen** (Wort → Bild)
- **Mathe**: Zählen, Plus und Minus mit handgeschriebener Antwort
- Motivation: Sterne, Tagesziel mit Wochen-Smileys, Sticker-Album

Kein Build-Schritt, keine Abhängigkeiten, keine Server-Daten: Alles wird nur lokal am Gerät gespeichert.

## Am Tablet installieren

1. Seite in Chrome öffnen: `https://mibischo.github.io/Lernapp/`
2. Menü ⋮ → **App installieren** (bzw. „Zum Startbildschirm hinzufügen")
3. Danach läuft die App im Vollbild und auch ohne Internet.

## KI-Stimme (Microsoft Azure) und Stimm-Paket

Im Eltern-Bereich „Stimme“ → „KI-Stimme von Microsoft (Azure)“. Mit Schlüssel und Region einer Azure-Ressource „Speech“
(Tarif F0 ist gratis) erzeugt die App alle Silben, Wörter und Ansagen per SSML; Silben, silbenweises Sprechen und Selbstlaute
werden als Lautschrift (`<phoneme alphabet="ipa">`) geschickt und klingen dadurch genau. Alles wird als MP3 in der IndexedDB
gespeichert und kann als `.dinostimme`-Paket exportiert und auf einem anderen Gerät ohne Schlüssel und offline importiert werden.
Der Schlüssel bleibt nur auf dem Gerät (nicht im Paket, nicht in der Sicherung).

## Natürliche Stimme (offline)

Im Eltern-Bereich unter „Stift & Ton“ lässt sich eine natürliche Stimme einschalten ([Piper](https://github.com/rhasspy/piper),
läuft komplett im Browser, auch offline). Beim ersten Einschalten werden die Engine (`vendor/`, ca. 34 MB) und das Stimm-Modell
von Hugging Face (ca. 20–63 MB) geladen und im Cache `lernwelt-stimme` abgelegt, der bei App-Updates erhalten bleibt.
Danach werden Silben und Wörter im Hintergrund vorgesprochen und in der IndexedDB `lernwelt-stimme` gespeichert.

- Ganze Wörter und Sätze übersetzt eSpeak in Lautschrift (wie beim Training der Stimme).
- Silben, das Sprechen in Silben („Ba – na – ne“) und einzelne Selbstlaute (auch „ä“, „ö“, „ü“) erzeugt `js/laut.js`
  direkt als Lautschrift. So klingt „mu“ wie im Wort und „ä“ wie der Laut, nicht wie der Buchstabenname.
- Solange die Stimme aus ist oder noch lädt, spricht die Stimme vom Tablet. Eigene Aufnahmen haben immer Vorrang.

## Eltern-Bereich

Auf der Startseite das Zahnrad ⚙️ 1,5 Sekunden gedrückt halten. Dort lassen sich neue Buchstaben freischalten,
Lernwörter-Listen (Ansagen) anlegen, Tagesziel, Zahlenraum und die Strenge der Schrift-Prüfung einstellen.

## Lokal testen

```
python -m http.server 8765
```

und `http://localhost:8765` öffnen.

## Neue Version veröffentlichen

Nach Änderungen in `sw.js` die Zeile `const CACHE = 'lernwelt-v1'` hochzählen und pushen.
Die App holt sich die neue Version beim nächsten Start mit Internet.
