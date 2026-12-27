# Handschrift

Eine Web-App, die getippten Text in **deine eigene Handschrift** verwandelt: als PDF, als Bild oder als
GoodNotes-Datei mit echten Stiftstrichen. Formeln, Brüche, Wurzeln und kleine Graphen gehen auch.

**Zur App:** https://hoikurama.github.io/handschrift-app/

## So richtest du deine Schrift ein

Am besten mit iPad und Apple Pencil. In Safari „Teilen“ → „Zum Home-Bildschirm“, dann läuft die App auch ohne Internet.

1. App öffnen und **Schnellstart** antippen: jeden Kleinbuchstaben einmal schreiben, 2 bis 3 Minuten.
2. Text eintippen, Aussehen wählen, als PDF oder Bild teilen.
3. Wird es dir nicht echt genug, schreib unter „Schrift“ weitere Zeichen. Die App zeigt, welche am meisten bringen.

Ehrlich gesagt: Weniger Proben heißt weniger echt. Was du nicht geschrieben hast, leitet die App aus deinen Zeichen ab
oder nimmt es aus einer Ersatzschrift.

### Der andere Weg: Probenbögen in GoodNotes

Du brauchst ein iPad mit Stift und GoodNotes.

1. Auf der Startseite „Probenbögen in GoodNotes ausfüllen“ antippen (später: „Schrift“ → „Probenbögen aus GoodNotes“).
2. Lade die Probenbögen herunter und öffne sie in GoodNotes. Schreib so groß, wie du immer schreibst: Die App
   erkennt große Schrift selbst und gleicht sie beim Lesen aus.
   - **Buchstaben** (Pflicht)
   - **Paare** (damit die Schrift verbunden aussieht)
   - **Mathe** (freiwillig; ohne ihn nimmt die App einfache Ersatz-Zeichen für Formeln)
3. Schreib mit dem Kugelschreiber von GoodNotes hinter jede blaue Beschriftung, was oben auf der Seite steht:
   einzelne Zeichen 5-mal, Paare und Wörter 3-mal nebeneinander. Alle Bögen dürfen im selben Heft liegen.
   Schreib wie immer, nicht schöner als sonst. Insgesamt etwa eine Dreiviertelstunde.
4. In GoodNotes: „Teilen“ → „Exportieren“ → Format **GoodNotes** → „In Dateien sichern“.
   (Nicht als PDF, nur im GoodNotes-Format stecken deine Striche.)
5. In der App die Dateien hochladen, die erkannten Proben kurz ansehen (falsche antippen) und „Schrift bauen“.
   Passt die Schrift selbst mit Ausgleich nicht in die Zeilen, bietet die App Bögen mit größeren Kästchen an
   (1,5- oder 2-fach, mehr Seiten). Ein Satz aus Teil C darf über beide Zeilen darunter gehen.

## Gut zu wissen

- **Deine Schrift bleibt bei dir.** Sie wird nur in deinem Browser gespeichert, nirgends hochgeladen.
  Mit „Sicherung speichern“ (unter „Schrift“) kannst du sie auf ein anderes Gerät mitnehmen. Mach das ab und zu:
  Browser räumen ihren Speicher manchmal auf.
- **Neu anfangen:** Unter „Schrift“ → „Deine Schriften“ kannst du eine neue Schrift anfangen, zwischen mehreren
  wechseln und alte löschen. Beim Anfangen einer neuen bleibt die alte in der Liste.
- Für GoodNotes wird eine ZIP-Datei gespeichert. In der Dateien-App antippen, dann die `.goodnotes`-Datei darin öffnen.
- Die Knöpfe „Claude“ (Text schreiben lassen, Arbeitsblätter ausfüllen) gibt es nur, wenn die App
  als Claude-Artefakt geöffnet wird. Auf dieser Website fehlen sie. Den Prompt für ChatGPT & Co.
  findest du unter „Aussehen“ → „Spickzettel und Prompt für andere KIs“.
- Schreib Hausaufgaben nicht einfach ab, die App ist zum Abschreiben eigener Notizen gedacht.

## Was hier im Ordner liegt

| Datei | Inhalt |
|---|---|
| `index.html` | die App |
| `lebendig.js` | macht den Text natürlich: Varianten, Abstände, Druck |
| `ersatz.js`, `ersatzschrift.json` | ergänzt fehlende Zeichen; Ersatzschrift unter der SIL Open Font License, siehe `ersatzschrift-LIZENZ.txt` |
| `schreiben.js` | Schreibfläche für den Apple Pencil |
| `ausgabe.js` | baut das PDF |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | Home-Bildschirm und Betrieb ohne Internet |
| `lernen.js` | liest die ausgefüllten Probenbögen und baut daraus die Schrift |
| `grund.json` | leere Karo- und Linienhefte als Vorlage, Kürzel, Prompt. Keine Handschrift |
| `bogen/` | die leeren Probenbögen als PDF, normal und mit 1,5- und 2-fach großen Kästchen |
