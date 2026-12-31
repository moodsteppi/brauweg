import XCTest
import UIKit
@testable import Brauweg

/// Welche Links die App oeffnet, und was sie dem Client mitgibt.
///
/// Die Einladung (#203) genau in der Form, die der Client selbst liest
/// (einladungslink.ts: 4 bis 24 Zeichen aus Buchstaben, Ziffern und
/// Bindestrich) — dieselben Faelle wie HuelleTest.kt der Android-Huelle.
final class HuelleTests: XCTestCase {

    func testBroRemoteSpielauswahl() {
        let host = "staging.brauweg-spielen.de"
        XCTAssertEqual(Huelle.pfadFuerLink(URL(string: "https://staging.brauweg-spielen.de/broremote?spiel=brotanks"), serverHost: host), "/broremote?spiel=brotanks")
        XCTAssertEqual(Huelle.pfadFuerLink(URL(string: "https://staging.brauweg-spielen.de/broremote?spiel=building#test"), serverHost: host), "/broremote?spiel=building#test")
        XCTAssertEqual(Huelle.pfadFuerLink(URL(string: "https://staging.brauweg-spielen.de/broremote?spiel=fremd"), serverHost: host), "/broremote")
    }

    func testEinladungWirdZumPfadDerHuelle() {
        XCTAssertEqual(Huelle.pfadFuerPfad("/beitritt/K7X9MQ"), "/beitritt/K7X9MQ")
        XCTAssertEqual(Huelle.pfadFuerPfad("/beitritt/k7x-9mq/"), "/beitritt/k7x-9mq")
    }

    func testAllesAndereBleibtAussen() {
        let pfade: [String?] = [nil, "/", "/beitritt/", "/beitritt/ab", "/beitritt/K7X9MQ/mehr", "/verify", "/beitritt/<x>"]
        for pfad in pfade {
            XCTAssertNil(Huelle.pfadFuerPfad(pfad), pfad ?? "nil")
        }
    }

    func testUniversalLinkNurFuerDenEigenenServer() {
        let www = URL(string: "https://www.brauweg-spielen.de/beitritt/K7X9MQ")!
        let staging = URL(string: "https://staging.brauweg-spielen.de/beitritt/K7X9MQ")!
        XCTAssertEqual(Huelle.pfadFuerLink(www, serverHost: "www.brauweg-spielen.de"), "/beitritt/K7X9MQ")
        XCTAssertEqual(Huelle.pfadFuerLink(staging, serverHost: "staging.brauweg-spielen.de"), "/beitritt/K7X9MQ")
        // Ein Code von Staging hat auf der Produktion keinen Tisch.
        XCTAssertNil(Huelle.pfadFuerLink(staging, serverHost: "www.brauweg-spielen.de"))
        XCTAssertNil(Huelle.pfadFuerLink(www, serverHost: "staging.brauweg-spielen.de"))
        // Gross geschriebener Host ist derselbe Host.
        XCTAssertEqual(Huelle.pfadFuerLink(URL(string: "https://WWW.Brauweg-Spielen.de/beitritt/K7X9MQ")!,
                                           serverHost: "www.brauweg-spielen.de"), "/beitritt/K7X9MQ")
    }

    func testIceClashEinladungErhaeltNurGueltigenRaumcode() {
        let host = "staging.brauweg-spielen.de"
        XCTAssertEqual(Huelle.pfadFuerLink(URL(string: "https://staging.brauweg-spielen.de/ice-clash?raum=ab12cd34"), serverHost: host), "/ice-clash?raum=AB12CD34")
        XCTAssertEqual(Huelle.pfadFuerLink(URL(string: "https://staging.brauweg-spielen.de/ice-clash?raum=ungueltig"), serverHost: host), "/ice-clash")
        XCTAssertEqual(Huelle.pfadFuerLink(URL(string: "https://staging.brauweg-spielen.de/tanks-online?raum=ab12cd34"), serverHost: host), "/tanks-online?raum=AB12CD34")
        XCTAssertNil(Huelle.pfadFuerLink(URL(string: "https://staging.brauweg-spielen.de/ice-clash?raum=AB12CD34"), serverHost: "www.brauweg-spielen.de"))
    }

    func testFremdeUndUnsichereLinksBleibenAussen() {
        let server = "www.brauweg-spielen.de"
        for link in [
            "http://www.brauweg-spielen.de/beitritt/K7X9MQ",
            "https://example.com/beitritt/K7X9MQ",
            "https://www.brauweg-spielen.de/",
            "https://www.brauweg-spielen.de/verify?token=abc",
            "brauweg://app/beitritt/K7X9MQ",
        ] {
            XCTAssertNil(Huelle.pfadFuerLink(URL(string: link)!, serverHost: server), link)
        }
        XCTAssertNil(Huelle.pfadFuerLink(nil, serverHost: server))
    }

    func testHerkunftPasstZumServer() {
        // APP_ORIGIN in packages/server/src/http/app.ts
        XCTAssertEqual(Huelle.herkunft, "brauweg://app")
        XCTAssertEqual("\(Huelle.schema)://\(Huelle.host)", Huelle.herkunft)
        XCTAssertEqual(Huelle.adresse(fuer: "/beitritt/K7X9MQ").absoluteString, "brauweg://app/beitritt/K7X9MQ")
        XCTAssertEqual(Huelle.adresse(fuer: "verify").absoluteString, "brauweg://app/verify")
    }

    func testApiBasisAusDerBuildEinstellung() {
        XCTAssertEqual(Huelle.bereinigt(" https://staging.brauweg-spielen.de/ "), "https://staging.brauweg-spielen.de")
        XCTAssertEqual(Huelle.bereinigt("http://127.0.0.1:3000"), "http://127.0.0.1:3000")
        for unsinn in [nil, "", "   ", "$(BRAUWEG_API_BASE)", "ftp://x.de", "www.brauweg-spielen.de", "https://"] {
            XCTAssertNil(Huelle.bereinigt(unsinn), unsinn ?? "nil")
        }
        // Die eingebaute Einstellung taugt (Debug: Staging, sofern Lokal.xcconfig nichts anderes sagt).
        XCTAssertNotNil(Huelle.bereinigt(Huelle.apiBasis))
    }

    func testVorspannTraegtDieAbsprache() {
        let js = Huelle.vorspann(apiBasis: "https://a\"b\\c", push: false)
        XCTAssertTrue(js.contains("apiBase: \"https://a\\\"b\\\\c\""), js)
        XCTAssertTrue(js.contains("plattform: 'ios'"))
        XCTAssertTrue(js.contains("push: false"))
        XCTAssertTrue(Huelle.vorspann(apiBasis: "https://x.de", push: true).contains("push: true"))
        // Dieselben Namen wie unter Android (Bruecke.kt).
        XCTAssertTrue(js.contains("apple: true"))
        XCTAssertTrue(js.contains("google: true"))
        for name in ["teilen:", "wachHalten:", "pushErlauben:", "appleAnmelden:", "googleAnmelden:",
                     "messageHandlers.\(Bruecke.name)"] {
            XCTAssertTrue(js.contains(name), name)
        }
    }

    func testPushTokenUndZurueckHabenDieVereinbartenNamen() {
        let push = Huelle.pushSkript(token: "ab01")
        XCTAssertTrue(push.contains("'brauweg:push-token'"))
        XCTAssertTrue(push.contains("plattform: 'ios', token: \"ab01\""))
        XCTAssertTrue(push.contains("window.BRAUWEG_APP.pushToken = d"))
        // Abgelehnt oder nicht da: null, nicht die Zeichenkette "nil" (docs/PUSH.md).
        XCTAssertTrue(Huelle.pushSkript(token: nil).contains("plattform: 'ios', token: null"))
        // Der Rueckfall-Name, den der Client kennt (push/bruecke.ts).
        XCTAssertEqual(Bruecke.pushName, "pushErlauben")
        XCTAssertTrue(Huelle.zurueckSkript.contains("'brauweg:zurueck', { cancelable: true }"))
        XCTAssertTrue(Huelle.zurueckSkript.contains("return e.defaultPrevented"))
        XCTAssertEqual(Mitteilungen.hex(Data([0x00, 0xAB, 0x0F])), "00ab0f")
    }

    /// Angetippte Mitteilung: Tisch und Spiel gehen als Ereignis und als
    /// `pushTisch` an den Client (mitteilung-antippen.ts), sicher maskiert.
    func testTischSkriptMeldetTischUndSpiel() {
        let skript = Huelle.tischSkript(tableId: "t-1", gameId: "doppelkopf")
        XCTAssertTrue(skript.contains("{ tableId: \"t-1\", gameId: \"doppelkopf\" }"))
        XCTAssertTrue(skript.contains("window.BRAUWEG_APP.pushTisch = d"))
        XCTAssertTrue(skript.contains("new CustomEvent('brauweg:push-tisch', { detail: d })"))
        XCTAssertTrue(Huelle.tischSkript(tableId: "a\"b", gameId: "g").contains("\"a\\\"b\""))
    }

    /// Antwort auf `appleAnmelden`: Token und Vorname maskiert, Abbruch und
    /// Fehler als feste Worte (packages/client/src/anmeldung/apple-nativ.ts).
    func testAppleSkriptMeldetTokenOderFehler() {
        let mitToken = Huelle.appleSkript(.token(idToken: "a.b\"c", vorname: "Anna"))
        XCTAssertTrue(mitToken.contains("new CustomEvent('brauweg:apple-anmeldung'"), mitToken)
        XCTAssertTrue(mitToken.contains("{ idToken: \"a.b\\\"c\", vorname: \"Anna\" }"), mitToken)
        XCTAssertTrue(Huelle.appleSkript(.token(idToken: "t", vorname: nil)).contains("vorname: null"))
        XCTAssertTrue(Huelle.appleSkript(.abgebrochen).contains("{ fehler: 'abgebrochen' }"))
        XCTAssertTrue(Huelle.appleSkript(.fehlgeschlagen).contains("{ fehler: 'fehlgeschlagen' }"))
    }

    /// Antwort auf `googleAnmelden`: Token maskiert, Abbruch und Fehler als
    /// feste Worte (packages/client/src/anmeldung/google-nativ.ts).
    func testGoogleSkriptMeldetTokenOderFehler() {
        let mitToken = Huelle.googleSkript(.token(idToken: "g.h\"i"))
        XCTAssertTrue(mitToken.contains("new CustomEvent('brauweg:google-anmeldung'"), mitToken)
        XCTAssertTrue(mitToken.contains("{ idToken: \"g.h\\\"i\" }"), mitToken)
        XCTAssertTrue(Huelle.googleSkript(.abgebrochen).contains("{ fehler: 'abgebrochen' }"))
        XCTAssertTrue(Huelle.googleSkript(.fehlgeschlagen).contains("{ fehler: 'fehlgeschlagen' }"))
    }

    func testJsTextSchuetztZeilenumbrueche() {
        XCTAssertEqual(Huelle.jsText("a\r\nb"), "\"a\\r\\nb\"")
        XCTAssertEqual(Huelle.jsText("\u{2028}"), "\"\\u2028\"")
    }

    func testHelleKopfzeileBrauchtDunkleSymbole() {
        XCTAssertFalse(Farben.istHell(Farben.blau))
        // Der Grund des Farbduells (styles.css, .fl-seite).
        XCTAssertTrue(Farben.istHell(UIColor(red: 0xEE / 255.0, green: 0xEE / 255.0, blue: 0xEE / 255.0, alpha: 1)))
    }
}
