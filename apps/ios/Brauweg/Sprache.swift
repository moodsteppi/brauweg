import Foundation

/// Die Sprache der Huelle: nach dem Geraet, wie der Client bei „Automatisch“
/// (`erkenneSprache` in packages/client/src/i18n/sprachen.ts). Die Wahl im Spiel
/// kennt die Huelle nicht.
///
/// Sie sucht ihren Sprachordner selbst aus und gibt dem Client dieselbe Liste
/// mit (`BRAUWEG_APP.sprachen`, Huelle.vorspann). So sprechen Fehlerschirm und
/// Spiel dieselbe Sprache, solange im Spiel nichts anderes gewaehlt ist.
///
/// Nur die Systemabfragen (InfoPlist.xcstrings) waehlt iOS allein. Passt keine
/// Geraetesprache, nimmt es CFBundleDevelopmentRegion, darum steht dort `en`.
enum Sprache {
    static let verfuegbar = ["de", "en"]
    static let vorgabe = "en"

    /// Die erste Geraetesprache, die es gibt — verglichen nur am Hauptteil (`de-AT` ist Deutsch).
    static func erkenne(_ geraet: [String]) -> String {
        for eintrag in geraet {
            let haupt = eintrag.lowercased().split(whereSeparator: { $0 == "-" || $0 == "_" }).first.map(String.init) ?? ""
            if verfuegbar.contains(haupt) { return haupt }
        }
        return vorgabe
    }

    /// Was iOS fuer diese App eingestellt hat, wichtigste zuerst. Enthaelt auch
    /// die Sprache, die jemand in den Einstellungen nur fuer diese App waehlt;
    /// iOS startet die App danach neu, einmal lesen genuegt also.
    static let geraet = Locale.preferredLanguages

    static func buendel(_ sprache: String) -> Bundle {
        Bundle.main.path(forResource: sprache, ofType: "lproj").flatMap { Bundle(path: $0) } ?? .main
    }

    /// Der Sprachordner fuer `String(localized:bundle:)` aus Localizable.xcstrings.
    static let texte = buendel(erkenne(geraet))
}
