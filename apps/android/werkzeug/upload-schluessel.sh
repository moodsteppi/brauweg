#!/usr/bin/env bash
#
# Upload-Schluessel fuer Google Play erzeugen und als GitHub-Secrets hinterlegen.
#
#   bash apps/android/werkzeug/upload-schluessel.sh
#
# WER DAS AUSFUEHRT: ein Mensch, einmal, am eigenen Rechner (macOS, Linux
# oder Git Bash). Nicht die CI und keine Claude-Sitzung — der Schluessel und
# sein Passwort duerfen in keinem Chat, Commit, PR-Text oder Log stehen
# (docs/APP-RELEASE.md, 4.6). Darum ist dieses Skript so gebaut, dass es das
# Passwort selbst NIE zu sehen bekommt: `keytool` fragt es verdeckt ab, und
# `gh secret set` fragt es noch einmal verdeckt ab. Hier wird nichts davon
# gelesen, gespeichert oder ausgegeben.
#
# Was es tut:
#   1. sucht ein `keytool` (gehoert zum JDK), ohne etwas zu installieren;
#   2. erzeugt den Schluesselbund AUSSERHALB jedes Repositorys und weigert
#      sich, einen vorhandenen zu ueberschreiben — ein ueberschriebener
#      Upload-Schluessel ist weg, und ein neuer kostet Tage beim Play-Support;
#   3. legt auf Wunsch die vier Secrets an, die der Workflow „Android-APK"
#      erwartet (alle vier oder keins, sonst bricht der Lauf ab);
#   4. sagt, was danach von Hand bleibt.
#
# Was es NICHT tut: Firebase (Push) einrichten, etwas zu Google Play
# hochladen, ein Konto anlegen.

set -euo pipefail

REPO="${BRAUWEG_REPO:-moodsteppi/brauweg}"
ALIAS="brauweg"
ORDNER="${1:-$HOME/Broweg/schluessel/android}"
DATEI="$ORDNER/brauweg-upload.jks"

sag() { printf '\n%s\n' "$*"; }
ende() { printf '\nABBRUCH: %s\n' "$*" >&2; exit 1; }

# --- 1. keytool finden ------------------------------------------------------
# macOS legt unter /usr/bin/keytool nur einen Platzhalter ab, der ohne JDK
# „Unable to locate a Java Runtime" meldet. Deshalb nicht nur nachsehen, ob
# es die Datei gibt, sondern ob sie laeuft.
laeuft() { [ -x "$1" ] && "$1" -help >/dev/null 2>&1; }
KEYTOOL=""
for kandidat in \
  "${JAVA_HOME:+$JAVA_HOME/bin/keytool}" \
  "$(command -v keytool 2>/dev/null || true)" \
  /opt/homebrew/opt/openjdk/bin/keytool \
  /usr/local/opt/openjdk/bin/keytool \
  "/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/keytool" \
  "/c/Program Files/Android/Android Studio/jbr/bin/keytool.exe"; do
  if [ -n "$kandidat" ] && laeuft "$kandidat"; then KEYTOOL="$kandidat"; break; fi
done
[ -n "$KEYTOOL" ] || ende "Kein lauffaehiges keytool gefunden. Es gehoert zum JDK: Temurin 21 als ZIP von adoptium.net entpacken und JAVA_HOME darauf setzen (nichts installieren), dann noch einmal."
sag "keytool: $KEYTOOL"

# --- 2. Ablageort pruefen ---------------------------------------------------
mkdir -p "$ORDNER"
chmod 700 "$ORDNER"
if git -C "$ORDNER" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  ende "$ORDNER liegt in einem Git-Repository. Der Schluessel gehoert nicht dorthin — anderen Ordner als erstes Argument angeben."
fi
if [ -e "$DATEI" ]; then
  ende "$DATEI gibt es schon. Dieses Skript ueberschreibt keinen Schluessel. Ist es der richtige, weiter mit Schritt 3 von Hand (docs/APP-RELEASE.md, 4.6)."
fi

# --- 3. Schluessel erzeugen -------------------------------------------------
sag "Jetzt fragt keytool nach einem Passwort (zweimal). Regeln:
  - mindestens 12 Zeichen, aus dem Passwortmanager erzeugt;
  - KEIN Backslash (\\): Die CI schreibt das Passwort in eine
    Properties-Datei, und dort ist \\ ein Fluchtzeichen;
  - das Passwort gleich im Passwortmanager ablegen — es wird unten noch
    zweimal gebraucht und spaeter bei jedem Schluesselwechsel."
# PKCS12: ein Passwort fuer Schluesselbund UND Schluessel, keytool fragt kein
# zweites ab. -dname gesetzt, damit keytool nicht sechs Fragen zu Name und Ort
# stellt; der Inhalt ist frei und steht nirgends im Store.
"$KEYTOOL" -genkeypair -v \
  -keystore "$DATEI" -storetype PKCS12 \
  -alias "$ALIAS" -keyalg RSA -keysize 4096 -validity 10000 \
  -dname "CN=BroweGGames, O=Broweg, C=DE"
chmod 600 "$DATEI"
sag "Schluesselbund liegt in: $DATEI"

sag "ZWEI KOPIEN, bevor es weitergeht:
  1. die Datei als Anhang in den Passwortmanager (zum Passwort);
  2. eine Kopie offline (USB-Stick im Schrank).
Geht der Upload-Schluessel verloren, setzt Google ihn zurueck — das dauert
Tage, und bis dahin geht kein Update raus."

# --- 4. Secrets in GitHub ---------------------------------------------------
if ! command -v gh >/dev/null 2>&1 || ! gh auth status >/dev/null 2>&1; then
  sag "gh ist nicht da oder nicht angemeldet. Die vier Secrets dann im Browser anlegen:
  github.com/$REPO → Settings → Secrets and variables → Actions → New repository secret
    ANDROID_UPLOAD_KEYSTORE_BASE64    Ausgabe von:  base64 < \"$DATEI\" | tr -d '\\n'
    ANDROID_UPLOAD_KEYSTORE_PASSWORT  das Passwort
    ANDROID_UPLOAD_KEY_ALIAS          $ALIAS
    ANDROID_UPLOAD_KEY_PASSWORT       dasselbe Passwort"
  exit 0
fi

printf '\nDie vier Secrets jetzt in %s anlegen? [j/N] ' "$REPO"
read -r antwort
case "$antwort" in
  j|J|ja|Ja) ;;
  *) sag "Nichts angelegt. Spaeter von Hand: docs/APP-RELEASE.md, 4.6 Punkt 4."; exit 0 ;;
esac

# Die Datei geht ueber die Standardeingabe, nicht als Argument: So steht sie
# in keiner Prozessliste und in keinem Shell-Verlauf. `tr` statt `base64 -w0`,
# weil macOS den Schalter nicht kennt.
base64 < "$DATEI" | tr -d '\n' | gh secret set ANDROID_UPLOAD_KEYSTORE_BASE64 --repo "$REPO"
# Der Alias ist nicht geheim (steht oben im Skript).
gh secret set ANDROID_UPLOAD_KEY_ALIAS --repo "$REPO" --body "$ALIAS"
sag "Jetzt fragt gh ZWEIMAL nach dem Passwort (verdeckt) — beide Male dasselbe wie eben bei keytool."
gh secret set ANDROID_UPLOAD_KEYSTORE_PASSWORT --repo "$REPO"
gh secret set ANDROID_UPLOAD_KEY_PASSWORT --repo "$REPO"

sag "Angelegt. In GitHub stehen jetzt:"
gh secret list --repo "$REPO" | awk '{print "  " $1}' | grep ANDROID_ || true

sag "WAS NOCH BLEIBT:
  1. Pruefen: GitHub → Actions → „Android-APK“ → Run workflow auf dem
     Release-Zweig. In der Zusammenfassung muss „Signiert mit dem
     Upload-Schluessel“ stehen, und unter dem Lauf liegt
     brauweg-play-<Version>-<Lauf>-<Commit> mit app-release.aab.
  2. Nach dem ERSTEN Upload in die Play Console: Testen und veroeffentlichen →
     App-Integritaet → App-Signatur → SHA-256 des APP-SIGNATURSCHLUESSELS
     (nicht des Upload-Schluessels) nach Railway als ANDROID_SHA256.
     Erst dann oeffnen Einladungslinks in der App (docs/APP-RELEASE.md, 4.7).
  3. Push ist davon getrennt und optional: vier weitere Secrets
     ANDROID_FIREBASE_APP_ID, ANDROID_FIREBASE_API_KEY,
     ANDROID_FIREBASE_PROJEKT_ID, ANDROID_FIREBASE_SENDER_ID (aus dem
     Firebase-Projekt) und FCM_SERVICE_ACCOUNT auf dem Server (docs/PUSH.md).
     Ohne sie baut die App ohne Mitteilungen."
