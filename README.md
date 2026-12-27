# Handschrift

Eine Web-App, die getippten Text in **deine eigene Handschrift** verwandelt und als GoodNotes-Datei speichert.
Formeln, Brüche, Wurzeln und kleine Graphen gehen auch.

**Zur App:** https://hoikurama.github.io/handschrift-app/

## So richtest du deine Schrift ein

Du brauchst ein iPad mit Stift und GoodNotes.

1. Öffne die App. Beim ersten Mal erscheint „Deine Handschrift einrichten“.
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
  Mit „Als Datei sichern“ (unter Einstellungen) kannst du sie auf ein anderes Gerät mitnehmen.
- Gespeichert wird eine ZIP-Datei. In der Dateien-App antippen, dann die `.goodnotes`-Datei darin öffnen.
- Die Knöpfe „Claude“ (Text schreiben lassen, Arbeitsblätter ausfüllen) gibt es nur, wenn die App
  als Claude-Artefakt geöffnet wird. Auf dieser Website fehlen sie. Den Prompt für ChatGPT & Co.
  findest du unter Einstellungen → „Spickzettel und Prompt für andere KIs“.
- Schreib Hausaufgaben nicht einfach ab, die App ist zum Abschreiben eigener Notizen gedacht.

## Was hier im Ordner liegt

| Datei | Inhalt |
|---|---|
| `index.html` | die App |
| `lernen.js` | liest die ausgefüllten Probenbögen und baut daraus die Schrift |
| `grund.json` | leere Karo- und Linienhefte als Vorlage, Kürzel, Prompt. Keine Handschrift |
| `bogen/` | die leeren Probenbögen als PDF, normal und mit 1,5- und 2-fach großen Kästchen |
