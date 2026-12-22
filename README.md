# Editor

Java-Editor fürs iPad mit echtem Java 25 im Browser. Auf dem iPhone zum Lesen, Ausführen und für kleine Änderungen.

Online: GitHub Pages dieses Repos (Branch `main`, Ordner `/`). In Safari über „Teilen → Zum Home-Bildschirm“ als App ablegen.

## Was er kann

- Mehrere Dateien: neu, duplizieren, umbenennen, löschen mit Rückgängig, importieren, teilen
- `void main()` und klassische Klassen, Eingabe in der Konsole, Stopp auch bei Endlosschleifen
- Compiler-Fehler und Exceptions direkt an der Zeile
- JUnit 4 und 5: eine Datei mit `@Test` ohne `main` läuft als Test
- Programmdateien, die das Programm liest oder schreibt
- Alles sichern: eine JSON-Datei mit allen Dateien (Einstellungen → Speicher), Laden legt sie dazu und überschreibt nichts

## Aufbau

| Datei | Inhalt |
|---|---|
| `index.html` | Editor |
| `js/editor.js` | Bedienung des Editors (Oberfläche aus Second Brain) |
| `js/icons.js`, `js/toast.js` | Symbole und Hinweise |
| `css/` | Farben (`tokens.css`), Editor (`ide.css`), Grundgerüst (`app.css`), Toast |
| `engine.js` | startet Java, übersetzt, führt aus, stoppt, Dateien |
| `test.html`, `test.js`, `tests.js`, `style.css` | Selbsttest (/editor/test.html) |
| `lib/` | JUnit und Hamcrest |
| `vendor/java-web/` | Java im Browser, unverändert aus npm `@project516/java-web` 0.1.3 |
| `vendor/codemirror/` | CodeMirror 5.65.16 |
| `fonts/` | JetBrains Mono |

Kein Build-Schritt: Datei ändern, committen, fertig.

## Hinweise zum Ändern

- `engine.js` spricht direkt mit `vendor/java-web/java-web-worker.js`. Das Nachrichtenformat gehört zu Version 0.1.3. Nach einem Update zuerst den Selbsttest laufen lassen.
- Code-Dateien liegen im `localStorage` (`ramz.files.v1`), Dateien der Programme in IndexedDB `java-web`. Beides nur auf dem jeweiligen Gerät, kein Abgleich.
- Nach einem Stopp oder einer Eingabe startet Java im Hintergrund neu und übersetzt einmal leer, damit der nächste Lauf schneller ist.
- Der Server muss Teilabrufe (Range) für die `.jar`-Dateien beantworten.
- Offline nutzbar, sobald Java einmal vollständig geladen wurde (Stand unter Einstellungen → Offline).
- Bei jeder Änderung an App-Dateien `APP` in `sw.js` hochzählen.

## Lizenzen

- java-web: AGPL-3.0-only, Quellcode: https://github.com/Project516/java-web, Lizenztext in `vendor/java-web/LICENSE`
- OpenJDK-Klassenbibliothek: Lizenztexte in `vendor/java-web/jdk/legal/`
- CodeMirror: MIT, `vendor/codemirror/LICENSE`
- JUnit und Hamcrest: siehe `lib/HINWEIS.txt`
- JetBrains Mono: SIL Open Font License, `fonts/LICENSE.txt`

## Vergleich mit CheerpJ

`vergleich/` laesst java-web und CheerpJ 5 dieselben Pruefungen ausfuehren
(Seite: /editor/vergleich/). CheerpJ wird dabei vom Server von Leaning
Technologies geladen. `vergleich/lib/junit.jar`: siehe HINWEIS.txt.

