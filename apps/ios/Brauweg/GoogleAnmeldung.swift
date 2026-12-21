import AuthenticationServices
import CryptoKit
import UIKit

/// „Mit Google anmelden" in der App — ein Systemfenster statt Googles Knopf.
///
/// Warum nicht wie auf der Webseite: Google lehnt Anmeldungen in eingebetteten
/// WebViews ab („disallowed_useragent"), und die App ist ein WKWebView. Ein
/// `ASWebAuthenticationSession` dagegen ist Safari selbst — dort darf Google
/// anmelden, und wer in Safari schon bei Google ist, tippt nur noch sein Konto an.
///
/// Der Ablauf ist der fuer installierte Apps (OAuth mit PKCE, ohne Geheimnis):
/// 1. Fenster auf `accounts.google.com` mit der iOS-Client-ID, der Nonce des
///    Servers und einer Pruefsumme (`code_challenge`).
/// 2. Google leitet auf `com.googleusercontent.apps.<id>:/oauth2redirect`
///    zurueck; das Fenster faengt das Schema selbst ab — kein Eintrag in der
///    Info.plist noetig.
/// 3. Den Code gegen das ID-Token tauschen (`oauth2.googleapis.com/token`),
///    mit dem Pruefwort, das nur dieses Geraet kennt.
///
/// Die Client-ID kommt vom Server (`/api/auth/google/config`, `iosClientId`),
/// nicht aus dem Build: So laesst sie sich auf Railway setzen, ohne neue
/// Pruefung bei Apple. Die Nonce geht unveraendert an Google und steht danach
/// im Token; der Server loest sie dort ein (packages/server/src/auth/google.ts).
///
/// Wie bei Apple geht das Token nicht an den Server, sondern an den Client
/// zurueck: Der schickt es an `/api/auth/google`, wie im Web, und bekommt
/// dieselben Antworten (Sitzung oder Schein fuer das Geburtsdatum).
final class GoogleAnmeldung: NSObject, ASWebAuthenticationPresentationContextProviding {

    /// Was der Client zurueckbekommt — `Huelle.googleSkript`.
    enum Ergebnis: Equatable {
        case token(idToken: String)
        /// Fenster geschlossen oder Zustimmung verweigert: kein Fehler, nur kein Ergebnis.
        case abgebrochen
        case fehlgeschlagen
    }

    static let anmeldeAdresse = "https://accounts.google.com/o/oauth2/v2/auth"
    static let tauschAdresse = "https://oauth2.googleapis.com/token"
    static let endung = ".apps.googleusercontent.com"

    private weak var fenster: UIWindow?
    private let netz: URLSession
    private let fertig: (Ergebnis) -> Void
    /// Haelt das Fenster am Leben, bis Google geantwortet hat.
    private var laufend: ASWebAuthenticationSession?
    /// Waehrend des Tauschs ist kein Fenster mehr offen, aber die Anmeldung laeuft noch.
    private var tauscht = false

    init(fenster: UIWindow?, netz: URLSession = .shared, fertig: @escaping (Ergebnis) -> Void) {
        self.fenster = fenster
        self.netz = netz
        self.fertig = fertig
        super.init()
    }

    func starten(clientId: String, nonce: String) {
        // Doppelt getippt: Das erste Fenster laeuft noch.
        guard laufend == nil, !tauscht else { return }
        guard let schema = GoogleAnmeldung.schema(fuer: clientId) else {
            fertig(.fehlgeschlagen)
            return
        }
        let pruefwort = GoogleAnmeldung.zufall(byte: 48)
        let zustand = GoogleAnmeldung.zufall(byte: 16)
        guard let adresse = GoogleAnmeldung.anfrage(
            clientId: clientId,
            schema: schema,
            nonce: nonce,
            zustand: zustand,
            herausforderung: GoogleAnmeldung.herausforderung(pruefwort)
        ) else {
            fertig(.fehlgeschlagen)
            return
        }

        let sitzung = ASWebAuthenticationSession(url: adresse, callbackURLScheme: schema) { [weak self] rueck, fehler in
            DispatchQueue.main.async {
                guard let self else { return }
                self.laufend = nil
                if let fehler = fehler as? ASWebAuthenticationSessionError, fehler.code == .canceledLogin {
                    self.fertig(.abgebrochen)
                    return
                }
                guard fehler == nil, let rueck else {
                    self.fertig(.fehlgeschlagen)
                    return
                }
                switch GoogleAnmeldung.auswerten(rueck, zustand: zustand) {
                case let .code(code):
                    self.einloesen(code: code, pruefwort: pruefwort, clientId: clientId, schema: schema)
                case .verweigert:
                    self.fertig(.abgebrochen)
                case .ungueltig:
                    self.fertig(.fehlgeschlagen)
                }
            }
        }
        sitzung.presentationContextProvider = self
        // Die Safari-Anmeldung bei Google mitnehmen: Wer dort angemeldet ist,
        // waehlt nur noch sein Konto. iOS fragt dafuer einmal „…möchte google.com
        // zum Anmelden verwenden" — das ist der Systemhinweis, kein Fehler.
        sitzung.prefersEphemeralWebBrowserSession = false
        laufend = sitzung
        if !sitzung.start() {
            laufend = nil
            fertig(.fehlgeschlagen)
        }
    }

    // MARK: - Code gegen Token

    private func einloesen(code: String, pruefwort: String, clientId: String, schema: String) {
        guard let ziel = URL(string: GoogleAnmeldung.tauschAdresse) else {
            fertig(.fehlgeschlagen)
            return
        }
        var anfrage = URLRequest(url: ziel, timeoutInterval: 20)
        anfrage.httpMethod = "POST"
        anfrage.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        anfrage.httpBody = GoogleAnmeldung.formular([
            ("grant_type", "authorization_code"),
            ("code", code),
            ("code_verifier", pruefwort),
            ("client_id", clientId),
            ("redirect_uri", GoogleAnmeldung.rueckweg(schema: schema)),
        ]).data(using: .utf8)
        tauscht = true
        netz.dataTask(with: anfrage) { [weak self] daten, antwort, _ in
            let status = (antwort as? HTTPURLResponse)?.statusCode ?? 0
            let token = status == 200 ? daten.flatMap(GoogleAnmeldung.idToken(aus:)) : nil
            DispatchQueue.main.async {
                guard let self else { return }
                self.tauscht = false
                self.fertig(token.map { .token(idToken: $0) } ?? .fehlgeschlagen)
            }
        }.resume()
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        fenster ?? ASPresentationAnchor()
    }

    // MARK: - Reine Teile (GoogleAnmeldungTests)

    /// `1234-abc.apps.googleusercontent.com` → `com.googleusercontent.apps.1234-abc`.
    /// Alles andere ist keine iOS-Client-ID von Google und oeffnet kein Fenster.
    static func schema(fuer clientId: String) -> String? {
        guard clientId.hasSuffix(endung) else { return nil }
        let kern = clientId.dropLast(endung.count)
        let erlaubt = kern.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-") }
        guard !kern.isEmpty, kern.count <= 120, erlaubt else { return nil }
        return "com.googleusercontent.apps.\(kern)"
    }

    static func rueckweg(schema: String) -> String {
        "\(schema):/oauth2redirect"
    }

    static func anfrage(clientId: String, schema: String, nonce: String, zustand: String,
                        herausforderung: String) -> URL? {
        URL(string: anmeldeAdresse + "?" + formular([
            ("client_id", clientId),
            ("redirect_uri", rueckweg(schema: schema)),
            ("response_type", "code"),
            ("scope", "openid email profile"),
            ("nonce", nonce),
            ("state", zustand),
            ("code_challenge", herausforderung),
            ("code_challenge_method", "S256"),
            // Immer das Konto waehlen lassen — sonst meldete ein Geraet mit
            // mehreren Google-Konten stumm das zuletzt benutzte an.
            ("prompt", "select_account"),
        ]))
    }

    enum Rueckweg: Equatable {
        case code(String)
        /// `error=access_denied`: Die Person hat bei Google abgelehnt.
        case verweigert
        case ungueltig
    }

    /// Liest die Ruecksprung-Adresse. Der Zustand muss der eigene sein — sonst
    /// koennte ein fremder Ruecksprung einen Code unterschieben.
    static func auswerten(_ rueck: URL, zustand: String) -> Rueckweg {
        let teile = URLComponents(url: rueck, resolvingAgainstBaseURL: false)?.queryItems ?? []
        let wert = { (name: String) in teile.first(where: { $0.name == name })?.value }
        guard wert("state") == zustand else { return .ungueltig }
        if wert("error") == "access_denied" { return .verweigert }
        guard let code = wert("code"), !code.isEmpty, code.count <= 2048 else { return .ungueltig }
        return .code(code)
    }

    /// RFC 7636: SHA-256 des Pruefworts, Base64url ohne Auffuellung.
    static func herausforderung(_ pruefwort: String) -> String {
        base64url(Data(SHA256.hash(data: Data(pruefwort.utf8))))
    }

    static func zufall(byte anzahl: Int) -> String {
        var daten = Data(count: anzahl)
        let ok = daten.withUnsafeMutableBytes { SecRandomCopyBytes(kSecRandomDefault, anzahl, $0.baseAddress!) }
        if ok != errSecSuccess {
            // Kommt praktisch nie vor; dann wenigstens nicht vorhersagbar wie Nullen.
            daten = Data((0..<anzahl).map { _ in UInt8.random(in: .min ... .max) })
        }
        return base64url(daten)
    }

    static func base64url(_ daten: Data) -> String {
        daten.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }

    /// `application/x-www-form-urlencoded` — nur die unreservierten Zeichen bleiben stehen.
    static func formular(_ felder: [(String, String)]) -> String {
        var frei = CharacterSet()
        frei.insert(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")
        let kodiert = { (text: String) in text.addingPercentEncoding(withAllowedCharacters: frei) ?? "" }
        return felder.map { "\(kodiert($0.0))=\(kodiert($0.1))" }.joined(separator: "&")
    }

    /// Das ID-Token aus Googles Antwort; Zugriffs- und Erneuerungstoken braucht hier niemand.
    static func idToken(aus daten: Data) -> String? {
        guard let json = try? JSONSerialization.jsonObject(with: daten) as? [String: Any],
              let token = json["id_token"] as? String, !token.isEmpty, token.count <= 8192 else { return nil }
        return token
    }
}
