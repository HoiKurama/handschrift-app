# Handschrift

Eine Web-App, die getippten Text in **deine eigene Handschrift** verwandelt und als GoodNotes-Datei speichert.
Formeln, Brüche, Wurzeln und kleine Graphen gehen auch.

**Zur App:** https://hoikurama.github.io/handschrift-app/

## So richtest du deine Schrift ein

Du brauchst ein iPad mit Stift und GoodNotes.

1. Öffne die App. Beim ersten Mal erscheint „Deine Handschrift einrichten“.
2. Lade die Probenbögen herunter und öffne sie in GoodNotes:
   - **Buchstaben** (5 Seiten, Pflicht)
   - **Paare** (2 Seiten, damit die Schrift verbunden aussieht)
   - **Mathe** (5 Seiten, freiwillig; ohne ihn nimmt die App einfache Ersatz-Zeichen für Formeln)
3. Schreib mit deinem normalen Stift hinter jede blaue Beschriftung, was oben auf der Seite steht.
   Schreib wie immer, nicht schöner als sonst. Insgesamt etwa eine Dreiviertelstunde.
4. In GoodNotes: „Teilen“ → „Exportieren“ → Format **GoodNotes** → „In Dateien sichern“.
   (Nicht als PDF, nur im GoodNotes-Format stecken deine Striche.)
5. In der App die Dateien hochladen, die erkannten Proben kurz ansehen (falsche antippen) und „Schrift bauen“.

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
| `bogen/` | die drei leeren Probenbögen als PDF |
