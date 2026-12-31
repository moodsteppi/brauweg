import XCTest
@testable import Brauweg

/// Die reinen Teile der Google-Anmeldung: Schema, Anfrage, Ruecksprung, PKCE.
/// Das Systemfenster selbst laesst sich im Test nicht oeffnen.
final class GoogleAnmeldungTests: XCTestCase {

    private let id = "1043031479107-abc123def.apps.googleusercontent.com"

    func testSchemaIstDieUmgedrehteClientId() {
        XCTAssertEqual(GoogleAnmeldung.schema(fuer: id), "com.googleusercontent.apps.1043031479107-abc123def")
        XCTAssertEqual(GoogleAnmeldung.rueckweg(schema: "com.googleusercontent.apps.x"),
                       "com.googleusercontent.apps.x:/oauth2redirect")
    }

    /// Was keine iOS-Client-ID von Google ist, oeffnet kein Fenster — die ID
    /// kommt ueber den Client vom Server und wird hier nicht blind geglaubt.
    func testFremdeIdsOeffnenNichts() {
        XCTAssertNil(GoogleAnmeldung.schema(fuer: "beispiel.de"))
        XCTAssertNil(GoogleAnmeldung.schema(fuer: ".apps.googleusercontent.com"))
        XCTAssertNil(GoogleAnmeldung.schema(fuer: "a/b.apps.googleusercontent.com"))
        XCTAssertNil(GoogleAnmeldung.schema(fuer: "a:b.apps.googleusercontent.com"))
        XCTAssertNil(GoogleAnmeldung.schema(fuer: "ä.apps.googleusercontent.com"))
    }

    func testAnfrageTraegtNonceUndPkce() throws {
        let schema = try XCTUnwrap(GoogleAnmeldung.schema(fuer: id))
        let adresse = try XCTUnwrap(GoogleAnmeldung.anfrage(
            clientId: id, schema: schema, nonce: "n+1/=", zustand: "z", herausforderung: "h"))
        XCTAssertEqual(adresse.host, "accounts.google.com")
        let teile = try XCTUnwrap(URLComponents(url: adresse, resolvingAgainstBaseURL: false)?.queryItems)
        let wert = { (name: String) in teile.first(where: { $0.name == name })?.value }
        XCTAssertEqual(wert("client_id"), id)
        XCTAssertEqual(wert("redirect_uri"), "\(schema):/oauth2redirect")
        XCTAssertEqual(wert("response_type"), "code")
        XCTAssertEqual(wert("scope"), "openid email profile")
        // Die Nonce des Servers muss unveraendert ins Token: Sonderzeichen kodiert.
        XCTAssertEqual(wert("nonce"), "n+1/=")
        XCTAssertTrue(adresse.absoluteString.contains("nonce=n%2B1%2F%3D"), adresse.absoluteString)
        XCTAssertEqual(wert("state"), "z")
        XCTAssertEqual(wert("code_challenge"), "h")
        XCTAssertEqual(wert("code_challenge_method"), "S256")
    }

    func testRuecksprungNurMitEigenemZustand() throws {
        let gut = try XCTUnwrap(URL(string: "com.googleusercontent.apps.x:/oauth2redirect?state=z&code=4%2F0Ab"))
        XCTAssertEqual(GoogleAnmeldung.auswerten(gut, zustand: "z"), .code("4/0Ab"))
        XCTAssertEqual(GoogleAnmeldung.auswerten(gut, zustand: "anders"), .ungueltig)

        let abgelehnt = try XCTUnwrap(URL(string: "com.googleusercontent.apps.x:/oauth2redirect?state=z&error=access_denied"))
        XCTAssertEqual(GoogleAnmeldung.auswerten(abgelehnt, zustand: "z"), .verweigert)

        let ohneCode = try XCTUnwrap(URL(string: "com.googleusercontent.apps.x:/oauth2redirect?state=z"))
        XCTAssertEqual(GoogleAnmeldung.auswerten(ohneCode, zustand: "z"), .ungueltig)
    }

    /// RFC 7636, Anhang B: das Beispiel aus der Norm.
    func testHerausforderungNachNorm() {
        XCTAssertEqual(GoogleAnmeldung.herausforderung("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
                       "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")
    }

    func testZufallIstBase64urlUndVerschieden() {
        let a = GoogleAnmeldung.zufall(byte: 48)
        let b = GoogleAnmeldung.zufall(byte: 48)
        XCTAssertNotEqual(a, b)
        XCTAssertEqual(a.count, 64)
        XCTAssertNil(a.rangeOfCharacter(from: CharacterSet(charactersIn: "+/=")))
    }

    func testFormularKodiertAlles() {
        XCTAssertEqual(GoogleAnmeldung.formular([("a b", "x&y=z"), ("c", "ä~.-_")]),
                       "a%20b=x%26y%3Dz&c=%C3%A4~.-_")
    }

    func testIdTokenAusAntwort() {
        let antwort = Data(#"{"access_token":"a","id_token":"x.y.z","expires_in":3599}"#.utf8)
        XCTAssertEqual(GoogleAnmeldung.idToken(aus: antwort), "x.y.z")
        XCTAssertNil(GoogleAnmeldung.idToken(aus: Data(#"{"access_token":"a"}"#.utf8)))
        XCTAssertNil(GoogleAnmeldung.idToken(aus: Data("kaputt".utf8)))
    }
}
