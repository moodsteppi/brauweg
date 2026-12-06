import XCTest
@testable import Brauweg

/// Das Sieg-Beben: Parameterpruefung, Muster und Ersatzfolge.
final class RumpelnTests: XCTestCase {

    private func auftrag(_ felder: [String: Any]) -> RumpelAuftrag? {
        RumpelAuftrag.aus(felder)
    }

    func testGewoehnlicherAufruf() {
        // Filler: BrauwegNativ.rumpeln({ dauerMs: 1400, staerke: 0.9 })
        XCTAssertEqual(auftrag(["dauerMs": NSNumber(value: 1400), "staerke": NSNumber(value: 0.9)]),
                       RumpelAuftrag(dauer: 1.4, staerke: 0.9))
    }

    func testFehlendeFelderNehmenDieVorgabe() {
        XCTAssertEqual(auftrag([:]), RumpelAuftrag(dauer: 1.2, staerke: 0.8))
        XCTAssertEqual(auftrag(["dauerMs": NSNull(), "staerke": NSNumber(value: 0.5)]),
                       RumpelAuftrag(dauer: 1.2, staerke: 0.5))
    }

    func testGrenzenWerdenGekappt() {
        XCTAssertEqual(auftrag(["dauerMs": NSNumber(value: 60_000), "staerke": NSNumber(value: 7)]),
                       RumpelAuftrag(dauer: RumpelAuftrag.hoechstensSekunden, staerke: 1))
        XCTAssertEqual(auftrag(["dauerMs": NSNumber(value: 10)])?.dauer, RumpelAuftrag.mindestensSekunden)
    }

    func testNullUndUnsinnSpielenNichts() {
        XCTAssertNil(RumpelAuftrag.aus(nil))
        XCTAssertNil(RumpelAuftrag.aus(NSNull()))
        XCTAssertNil(RumpelAuftrag.aus(NSNumber(value: 1000)), "nur ein Objekt, keine nackte Zahl")
        XCTAssertNil(RumpelAuftrag.aus("rumpel"))
        XCTAssertNil(auftrag(["dauerMs": NSNumber(value: 0)]))
        XCTAssertNil(auftrag(["dauerMs": NSNumber(value: -5)]))
        XCTAssertNil(auftrag(["staerke": NSNumber(value: 0)]))
        XCTAssertNil(auftrag(["staerke": NSNumber(value: -1)]))
        XCTAssertNil(auftrag(["dauerMs": "1000"]))
        XCTAssertNil(auftrag(["dauerMs": NSNumber(value: Double.nan)]))
        XCTAssertNil(auftrag(["staerke": NSNumber(value: Double.infinity)]))
        XCTAssertNil(auftrag(["staerke": NSNumber(value: true)]), "true ist keine Staerke")
    }

    func testMusterDauertSoLangWieBestellt() throws {
        for dauer in [RumpelAuftrag.mindestensSekunden, 1.2, RumpelAuftrag.hoechstensSekunden] {
            let muster = try Rumpeln.muster(fuer: RumpelAuftrag(dauer: dauer, staerke: 1))
            XCTAssertEqual(muster.duration, dauer, accuracy: 0.01)
        }
    }

    func testKlopferWerdenDichter() {
        let zeiten = Rumpeln.klopfZeiten(anstieg: 2)
        XCTAssertLessThanOrEqual(zeiten.count, Rumpeln.hoechstensKlopfer)
        XCTAssertGreaterThanOrEqual(zeiten.count, 2)
        XCTAssertLessThan(zeiten.last!, 2, "der letzte Klopfer liegt vor dem Schlag")
        let abstaende = zip(zeiten.dropFirst(), zeiten).map { $0 - $1 }
        XCTAssertGreaterThan(abstaende.first!, abstaende.last!)
    }

    func testErsatzBleibtInDenGrenzenDerHaptik() {
        let pulse = Rumpeln.ersatzPulse(fuer: RumpelAuftrag(dauer: 3, staerke: 1))
        XCTAssertEqual(pulse.count, Haptik.hoechstensPulse)
        XCTAssertLessThanOrEqual(pulse.last!.nach, Haptik.hoechstensSekunden)
        XCTAssertEqual(pulse.first?.staerke, .tick)
        XCTAssertEqual(pulse.last?.staerke, .stark)
        XCTAssertEqual(pulse.map(\.nach), pulse.map(\.nach).sorted())
    }

    func testVorspannBietetRumpelnAn() {
        let js = Huelle.vorspann(apiBasis: "https://staging.brauweg-spielen.de", push: false)
        XCTAssertTrue(js.contains("rumpeln: function (d)"))
        XCTAssertTrue(js.contains("senden('rumpeln'"))
    }
}
