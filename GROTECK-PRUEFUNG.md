# GroTeck – Worker-Rückwegprüfung

30.12.2026 · GT-NODE-RUECKWEG-3012 · Dennis Christian Großer ([ORCID 0009-0001-0727-9505](https://orcid.org/0009-0001-0727-9505)) · GroTeck Hausmeisterservice / KiBi Spezial · Anstoß und Prüfkriterien Dennis, Code und Tests mit KI-Unterstützung.

Originalprojekt: ashtuchkin/node-millenium, MIT laut ursprünglicher README. Die Originalentwicklung bleibt beim ursprünglichen Autor. Ausgangscommit [0c4b0fc](https://github.com/dcgrosi/node-millenium/tree/0c4b0fc04744c425ccfc2492d1026bc2535b6bc9). Änderung ausschließlich in Dennis' eigenem Fork, keine Änderung am Upstream.

## Befund
Der Master speichert ausstehende Worker-Callbacks. Die ursprüngliche Exit-Behandlung protokolliert nur den Exit. Bei fehlender Antwort bleibt der Callback gespeichert und der Messrahmen kann nicht abgeschlossen werden. Reproduziert im isolierten VM-Mock des Originalservers: Exit, keine Frame-Rückgabe, Callback 1 weiterhin vorhanden. Die abgesicherte Variante registriert alle erwarteten Frame-Ergebnisse vor der Verarbeitung und schließt jede Erwartung genau einmal als Erfolg, Fehler oder Timeout ab.

## Änderung
- Worker-Anfragen erhalten einen terminierten Rückweg; Exit, Disconnect, Kanal-/Sendefehler oder Timeout geben einen Fehler zurück.
- Antworten mit fremden oder bereits abgeschlossenen Request-IDs werden ignoriert. Request-IDs gelten je Worker-Instanz.
- Der Frame-Collector zählt jede registrierte Teilaufgabe einmal. Kein zu früher Abschluss bei synchronen Rückgaben, keine doppelte Zählung bei Wiederholung.
- Unvollständige Frames werden ausdrücklich gekennzeichnet und **nicht** als vollständige CSV-Messwerte gespeichert; keine erfundenen Nullmessungen.
- Kein Neustart-/Auto-Recovery-Verfahren, keine behauptete Verbesserung der Verbindungskapazität. Die übrigen historischen Messmethoden bleiben unverändert.

## Gegenprobe
```sh
node --check server.js
node --test test/frame-safety.test.js
```
Node v24.24.0, 17/17 lokale Tests bestanden: Worker-IDs, doppelte/fremde/späte Antworten, Exit, Disconnect, Fehler beim Senden, Timeouts, synchrone Rückgaben, vollständige/unvollständige Frames, ungültige Daten, Prozessfehler, leere Worker-Liste, keine CSV-Ausgabe bei Fehlern. Tests verwenden EventEmitter und einen VM-Mock, keine echten Server, Prozesse, Cloud-Instanzen oder Netzwerkverbindungen. Kein realer Lasttest. Mathematischer Bezug: zulässige eindeutige Rückwegzuordnung und Kontrolle der vollständigen Ergebnismenge; keine Übertragung eines mathematischen Nachweises auf die gesamte Netzwerksoftware.

30.12.2026 · GT-NODE-RUECKWEG-3012 · lokaler Prüflauf 17/17 · keine Aussage über Produktivbetrieb

## Übernahme in den eigenen Fork · 30.12.2026
Dennis freigegeben um 11:25 MEZ. [PR #1](https://github.com/dcgrosi/node-millenium/pull/1) in `dcgrosi/node-millenium/master` gemergt (65dd9a15fdae88a88783ffa006cc15381bd62462); alle fünf geänderten Dateien exakt zurückgelesen. [Hauptzweig-Gegenprüfung](https://github.com/dcgrosi/node-millenium/actions/runs/52730502130) erfolgreich, 17/17 Tests, 0 Fehler. Kein Upstream-Merge, kein Netz-, Last- oder Produktivtest.
