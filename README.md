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
