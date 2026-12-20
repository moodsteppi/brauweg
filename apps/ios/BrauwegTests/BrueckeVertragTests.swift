import XCTest
@testable import Brauweg

/// Der Brueckenvertrag (05.12.2026): `packages/client/src/bruecke/vertrag.json`
/// ist die eine Liste, an der Client, iOS und Android geprueft werden. Diese
/// Proben werden rot, wenn iOS einen Pflichtbefehl nicht ansagt, wenn es
/// etwas ansagt, das der Vertrag nicht kennt, oder wenn der angesagte Weg im
/// Vorspann fehlt.
final class BrueckeVertragTests: XCTestCase {

    private struct Befehl: Decodable {
        let name: String
        let weg: String?
        let pflicht: Bool
        let plattformen: [String]?
    }

    private struct Vertrag: Decodable {
        let befehle: [Befehl]
    }

    /// Die Datei liegt im Repo, nicht im App-Paket: Der Pfad geht von dieser
    /// Quelldatei aus (apps/ios/BrauwegTests → Wurzel).
    private func vertrag() throws -> Vertrag {
        let wurzel = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .deletingLastPathComponent()
        let datei = wurzel.appendingPathComponent("packages/client/src/bruecke/vertrag.json")
        return try JSONDecoder().decode(Vertrag.self, from: Data(contentsOf: datei))
    }

    func testJederPflichtbefehlIstAngesagt() throws {
        let angesagt = Set(Huelle.faehigkeiten(push: false))
        for b in try vertrag().befehle where b.pflicht {
            XCTAssertTrue(angesagt.contains(b.name), "Pflichtbefehl \(b.name) fehlt in Huelle.faehigkeiten")
        }
    }

    func testNichtsAngesagtWasDerVertragNichtKennt() throws {
        let bekannt = Set(try vertrag().befehle.filter { $0.plattformen?.contains("ios") ?? true }.map(\.name))
        for f in Huelle.faehigkeiten(push: true) {
            XCTAssertTrue(bekannt.contains(f), "\(f) steht nicht in vertrag.json (oder nicht fuer iOS)")
        }
    }

    func testPushNurMitSchalter() {
        XCTAssertFalse(Huelle.faehigkeiten(push: false).contains("pushErlauben"))
        XCTAssertTrue(Huelle.faehigkeiten(push: true).contains("pushErlauben"))
    }

    func testDerWegStehtImVorspann() throws {
        let js = Huelle.vorspann(apiBasis: "https://x.de", push: true)
        XCTAssertTrue(js.contains("faehigkeiten: ['teilen', 'wachHalten', 'summen', 'pushErlauben', 'appleAnmelden', 'broremote', 'pflichtUpdate']"))
        for b in try vertrag().befehle {
            guard let weg = b.weg else { continue }
            if weg.hasPrefix("BrauwegNativ.") {
                let name = String(weg.dropFirst("BrauwegNativ.".count))
                XCTAssertTrue(js.contains("    \(name): function"), "BrauwegNativ.\(name) fehlt im Vorspann")
            } else if weg == "BroRemoteNativ" {
                XCTAssertTrue(js.contains("window.BroRemoteNativ = function"))
            } else if weg == "navigator.vibrate" {
                XCTAssertTrue(js.contains("setze('vibrate'"))
            } else {
                XCTFail("unbekannter Weg \(weg) — der Vorspann muss ihn kennen")
            }
        }
    }
}
