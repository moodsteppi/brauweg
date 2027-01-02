import XCTest
@testable import Brauweg

/// Die Huelle waehlt ihre Sprache wie der Client (`erkenneSprache` in
/// packages/client/src/i18n/sprachen.ts) — und die Sprachordner, die Xcode aus
/// Localizable.xcstrings macht, liegen wirklich im App-Paket.
final class SpracheTests: XCTestCase {

    func testErkennungWieImClient() {
        XCTAssertEqual(Sprache.erkenne(["de-AT"]), "de")
        XCTAssertEqual(Sprache.erkenne(["en-GB", "de-DE"]), "en")
        XCTAssertEqual(Sprache.erkenne(["fr-FR", "de-DE"]), "de")
        XCTAssertEqual(Sprache.erkenne(["fr-FR"]), "en")
        XCTAssertEqual(Sprache.erkenne([]), "en")
    }

    func testBeideSprachordnerLiegenImPaket() {
        for (sprache, erwartet) in [("de", "Keine Verbindung"), ("en", "No connection")] {
            let buendel = Sprache.buendel(sprache)
            XCTAssertNotEqual(buendel.bundlePath, Bundle.main.bundlePath, "\(sprache).lproj fehlt")
            XCTAssertEqual(buendel.localizedString(forKey: "Keine Verbindung", value: "fehlt", table: nil), erwartet)
        }
    }

    func testClientBekommtDieselbeListe() {
        let js = Huelle.vorspann(apiBasis: "https://x.de", push: false, sprachen: ["fr-FR", "de-DE"])
        XCTAssertTrue(js.contains("sprachen: [\"fr-FR\", \"de-DE\"]"), js)
    }
}
