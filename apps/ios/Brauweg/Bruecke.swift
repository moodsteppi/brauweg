import UIKit
import WebKit

/// Was der Client geteilt haben will — aus dem JSON von `navigator.share`.
struct Teilgut: Equatable {
    let text: String?
    let url: URL?

    /// `{title, text, url}` wie bei `navigator.share`; nil, wenn nichts zu teilen ist.
    static func aus(json: String?) -> Teilgut? {
        guard let json, let daten = json.data(using: .utf8),
              let objekt = (try? JSONSerialization.jsonObject(with: daten)) as? [String: Any] else { return nil }
        func feld(_ name: String) -> String? {
            guard let wert = (objekt[name] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines),
                  !wert.isEmpty else { return nil }
            return wert
        }
        let url = feld("url").flatMap { URL(string: $0) }
        let text = feld("text") ?? feld("title")
        if text == nil && url == nil { return nil }
        return Teilgut(text: text, url: url)
    }

    /// Fuer den Teilen-Dialog: Text und Adresse getrennt, damit Nachrichten und
    /// WhatsApp die Adresse als Link mit Vorschau zeigen.
    var dinge: [Any] {
        var ergebnis: [Any] = []
        if let text { ergebnis.append(text) }
        if let url { ergebnis.append(url) }
        return ergebnis
    }
}

/// Die Handgriffe, die der Client nativ braucht (siehe `Huelle.vorspann`) —
/// dieselben Namen wie `Bruecke.kt` der Android-Huelle: `teilen` und
/// `wachHalten`, dazu `summen` (Android nimmt dafuer `navigator.vibrate` des
/// WebViews, WebKit kennt es nicht), `pushErlauben` und — nur iOS — `appleAnmelden`, `googleAnmelden`
/// und `rumpeln` (das Sieg-Beben, `Rumpeln.swift`; Android kennt es nicht,
/// der Client prueft deshalb, ob `BrauwegNativ.rumpeln` da ist).
///
/// Bewusst nur das. Alles, was die Oberflaeche ausmacht, bleibt im Client —
/// eine zweite Oberflaeche in Swift waere eine zweite Wahrheit.
///
/// Nur die eigene Seite spricht mit der Bruecke: Nachrichten aus einem
/// eingebetteten Rahmen oder von einer anderen Herkunft verwirft sie. Fremde
/// Adressen oeffnet der `HauptController` ohnehin nie im WebView.
final class Bruecke: NSObject, WKScriptMessageHandler {

    /// `window.webkit.messageHandlers.brauweg`
    static let name = "brauweg"

    /// `window.webkit.messageHandlers.pushErlauben` — der zweite Weg zu
    /// `pushErlauben`, den der Client laut docs/PUSH.md kennt
    /// (packages/client/src/push/bruecke.ts). Nur mit eingeschaltetem Push angemeldet.
    static let pushName = "pushErlauben"

    /// Schwach: Der WebView haelt die Bruecke (ueber seinen
    /// WKUserContentController), der Controller haelt den WebView.
    private weak var controller: HauptController?
    private let haptik = Haptik()
    /// Das Sieg-Beben; faellt ohne `CHHapticEngine` auf `haptik` zurueck.
    private lazy var rumpeln = Rumpeln(ersatz: haptik)

    init(controller: HauptController) {
        self.controller = controller
        super.init()
    }

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        let herkunft = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame,
              herkunft.protocol == Huelle.schema,
              herkunft.host == Huelle.host else { return }
        if message.name == Bruecke.pushName {
            Mitteilungen.shared.erlauben()
            return
        }
        guard let rumpf = message.body as? [String: Any], let art = rumpf["art"] as? String else { return }
        let daten = rumpf["daten"]
        switch art {
        case "teilen":
            teilen(daten as? String)
        case "wachHalten":
            wachHalten((daten as? Bool) ?? false)
        case "summen":
            haptik.spielen(Haptik.pulse(aus: daten))
        case "rumpeln":
            // `{dauerMs, staerke}` — Unsinn und Null spielen nichts (RumpelAuftrag.aus).
            if let auftrag = RumpelAuftrag.aus(daten) { rumpeln.spielen(auftrag) }
        case "pushErlauben":
            Mitteilungen.shared.erlauben()
        case "appleAnmelden":
            // Die Nonce des Servers; ohne sie gaebe es nur ein Token, das er abweist.
            guard let nonce = daten as? String, !nonce.isEmpty, nonce.count <= 200 else { return }
            controller?.appleAnmelden(nonce: nonce)
        case "googleAnmelden":
            // iOS-Client-ID (vom Server, ueber den Client) und Nonce des Servers.
            // Was keine Google-ID ist, scheitert spaeter an GoogleAnmeldung.schema.
            guard let d = daten as? [String: Any],
                  let clientId = d["clientId"] as? String, !clientId.isEmpty, clientId.count <= 200,
                  let nonce = d["nonce"] as? String, !nonce.isEmpty, nonce.count <= 200 else { return }
            controller?.googleAnmelden(clientId: clientId, nonce: nonce)
        case "broremote":
            if let d = daten as? [String: Any] { controller?.broremoteBefehl(d) }
        default:
            break
        }
    }

    /// `navigator.share({title, text, url})` — der Teilen-Dialog des Systems.
    private func teilen(_ json: String?) {
        guard let gut = Teilgut.aus(json: json) else { return }
        controller?.zeigeTeilen(gut.dinge)
    }

    /// Bildschirm anlassen, solange der Client es will (Partykiste: das Handy
    /// liegt auf dem Tisch, useTischwache.ts). Gilt nur, solange die App vorne
    /// ist — mehr kann und soll `isIdleTimerDisabled` nicht.
    private func wachHalten(_ an: Bool) {
        UIApplication.shared.isIdleTimerDisabled = an
    }

    /// Bei jeder neuen Seite (Neuladen, Einladungslink): Die Sperren des
    /// alten Dokuments sind mit ihm verschwunden, ohne je `release` gesagt zu
    /// haben. Ohne das bliebe der Schirm nach einem Neuladen fuer immer an.
    func zuruecksetzen() {
        UIApplication.shared.isIdleTimerDisabled = false
        haptik.stoppen()
        rumpeln.stoppen()
        controller?.broremoteStoppen()
    }
}
