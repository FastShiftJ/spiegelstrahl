# Spiegelstrahl

Ein Laser-Rätsel für den Browser von Fast-Shift_J Studios. Drehe Spiegel und verschiebe lose Spiegel, bis der Strahl alle Kristalle trifft. 35 Level in vier Kapiteln, bis zu 3 Sterne pro Level.

- **Farben:** Prismen teilen den Strahl. Aus Sicht des Strahls biegt Rot nach links ab, Grün läuft geradeaus, Blau biegt nach rechts ab. Farbige Kristalle nehmen nur ihre Farbe an.
- **Portale, halbdurchlässige Spiegel und Türen:** Eine Tür öffnet sich, sobald ihr Schlüsselkristall leuchtet.
- **Zwei Laser und Schiebewände:** Schiebewände bewegen sich nur auf ihrer Schiene.
- **Tagesrätsel:** jeden Tag eines, für alle gleich, mit Zähler für Tage in Folge. Der Vorrat umfasst 364 Rätsel und beginnt danach von vorn.
- **Blitzrunde:** 90 Sekunden, so viele Rätsel wie möglich. Jedes gelöste bringt 10 Sekunden, Überspringen kostet 5.
- **Editor:** eigene Rätsel bauen, testen und per Code teilen.

## Spielen

`index.html` im Browser öffnen. Es ist keine Installation nötig, der Fortschritt wird im Browser gespeichert.

- **Antippen oder klicken:** Spiegel drehen
- **Ziehen:** lose (violette) Spiegel auf ein freies Feld legen
- **Tastatur:** Pfeiltasten wählen ein Feld, Leertaste dreht, M nimmt einen losen Spiegel auf und legt ihn ab, Z Rückgängig, R Neustart, T Tipp

Ein Tipp kostet einen Zug, Rückgängig gibt den Zug zurück. Drei Sterne gibt es für die kleinstmögliche Zugzahl.

## Level prüfen

```bash
node pruefen.mjs
```

Das Programm liest die Rätsel aus `index.html` und beweist durch vollständige Suche, dass jedes Level und jedes Tagesrätsel lösbar ist und wie viele Züge mindestens nötig sind.
