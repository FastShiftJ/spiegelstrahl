# Spiegelstrahl

Ein Laser-Rätsel für den Browser von Fast-Shift_J Studios. Drehe Spiegel und verschiebe lose Spiegel, bis der Strahl alle Kristalle trifft. 15 Level, bis zu 3 Sterne pro Level.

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

Das Programm liest die Level aus `index.html` und beweist per Breitensuche, dass jedes lösbar ist und wie viele Züge mindestens nötig sind.
