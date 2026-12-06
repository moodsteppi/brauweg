import CoreHaptics
import UIKit

/// Was der Client mit `rumpeln` bestellt: wie lange und wie stark.
///
/// Aufruf aus dem Client: `window.BrauwegNativ.rumpeln({ dauerMs: 1400, staerke: 0.9 })`,
/// das landet als `{ art: 'rumpeln', daten: { dauerMs, staerke } }` in der Bruecke
/// (dieselbe Huelle wie `summen`, siehe `Huelle.vorspann`).
struct RumpelAuftrag: Equatable {
    let dauer: TimeInterval
    let staerke: Float

    /// Obergrenze: Ein Sieg soll sich wie ein kurzes Beben anfuehlen, nicht
    /// wie ein klingelndes Telefon — und eine Seite soll das Handy nicht
    /// minutenlang ruetteln koennen (dieselbe Sorge wie `Haptik.hoechstensSekunden`).
    static let hoechstensSekunden: TimeInterval = 3
    /// Darunter bleibt vom Anschwellen nichts uebrig, nur der Schlussschlag.
    static let mindestensSekunden: TimeInterval = 0.2
    /// Fehlt ein Feld, gilt das — der Client soll mit `rumpeln({})` schon ein
    /// brauchbares Beben bekommen, statt nichts.
    static let vorgabeMs: Double = 1200
    static let vorgabeStaerke: Double = 0.8

    /// Aus dem Wert von `postMessage`: ein Objekt `{dauerMs, staerke}`.
    /// nil heisst: nichts spielen. Das gilt fuer Unsinn (kein Objekt, Text
    /// statt Zahl, NaN) und — wie `vibrate(0)` — fuer Dauer oder Staerke 0.
    /// Zu grosse Werte werden gekappt, nicht verworfen: Wer 5000 ms bestellt,
    /// meint „lang", nicht „gar nicht".
    static func aus(_ wert: Any?) -> RumpelAuftrag? {
        guard let objekt = wert as? [String: Any] else { return nil }
        guard let dauerMs = zahl(objekt["dauerMs"], vorgabe: vorgabeMs),
              let staerke = zahl(objekt["staerke"], vorgabe: vorgabeStaerke),
              dauerMs > 0, staerke > 0 else { return nil }
        let sekunden = min(hoechstensSekunden, max(mindestensSekunden, dauerMs / 1000))
        return RumpelAuftrag(dauer: sekunden, staerke: Float(min(1, staerke)))
    }

    /// Fehlt das Feld (oder ist es `null`/`undefined`), gilt die Vorgabe;
    /// steht etwas anderes als eine endliche Zahl da, ist der Auftrag kaputt.
    private static func zahl(_ roh: Any?, vorgabe: Double) -> Double? {
        if roh == nil || roh is NSNull { return vorgabe }
        guard let nummer = roh as? NSNumber,
              // `true` kommt aus WebKit ebenfalls als NSNumber an — und hiesse 1.
              CFGetTypeID(nummer) != CFBooleanGetTypeID() else { return nil }
        let wert = nummer.doubleValue
        return wert.isFinite ? wert : nil
    }
}

/// Das Sieg-„Erdbeben" (Filler, docs/FILLER-UEBERARBEITUNG-2026-12-06.md Punkt 23):
/// ein Rumpeln, das anschwillt, unter dem es immer dichter klopft, und das mit
/// einem kraeftigen Schlag endet, der kurz nachzittert.
///
/// Warum nicht `summen`: `Haptik` kennt nur kurze, feste Anschlaege und
/// hoechstens zehn davon — fuer ein Beben braucht es ein durchgehendes
/// Rumpeln, und das kann nur `CHHapticEngine`. Wo sie fehlt (iPad, sehr alte
/// Geraete), spielt `Haptik` eine Ersatzfolge aus Anschlaegen.
final class Rumpeln {

    /// Anteil der Dauer, der anschwillt; der Rest ist das Nachzittern nach dem Schlag.
    static let anteilAnschwellen: Double = 0.85
    /// Hoechstens so viele Klopfer unter dem Rumpeln — mehr verschwimmt ohnehin.
    static let hoechstensKlopfer = 24

    private let ersatz: Haptik
    private let kannHaptik: Bool
    private var engine: CHHapticEngine?
    private var spieler: CHHapticPatternPlayer?

    init(ersatz: Haptik) {
        self.ersatz = ersatz
        kannHaptik = CHHapticEngine.capabilitiesForHardware().supportsHaptics
    }

    func spielen(_ auftrag: RumpelAuftrag) {
        guard kannHaptik else {
            ersatz.spielen(Self.ersatzPulse(fuer: auftrag))
            return
        }
        do {
            let engine = try bereiteEngine()
            // Nach einer Unterbrechung (Anruf, App im Hintergrund) steht die
            // Engine; `start()` auf einer laufenden Engine schadet nicht.
            try engine.start()
            try? spieler?.stop(atTime: CHHapticTimeImmediate)
            let neu = try engine.makePlayer(with: Self.muster(fuer: auftrag))
            spieler = neu
            try neu.start(atTime: CHHapticTimeImmediate)
        } catch {
            // Eine Engine, die einmal versagt hat, beim naechsten Mal neu anlegen —
            // und den Sieg trotzdem spueren lassen.
            engine = nil
            spieler = nil
            ersatz.spielen(Self.ersatzPulse(fuer: auftrag))
        }
    }

    /// Neue Seite: Ein Beben des alten Dokuments soll nicht weiterlaufen.
    func stoppen() {
        try? spieler?.stop(atTime: CHHapticTimeImmediate)
        spieler = nil
    }

    private func bereiteEngine() throws -> CHHapticEngine {
        if let engine { return engine }
        let neu = try CHHapticEngine()
        neu.playsHapticsOnly = true
        // Zwischen zwei Siegen liegt viel Zeit; eine durchlaufende Engine kostet Akku.
        neu.isAutoShutdownEnabled = true
        // Der Server des Systems ist neu gestartet: Alle Spieler der alten
        // Engine sind tot. Beim naechsten `spielen` entsteht ein neuer.
        neu.resetHandler = { [weak self] in
            DispatchQueue.main.async {
                self?.spieler = nil
                try? self?.engine?.start()
            }
        }
        // Angehalten (Hintergrund, Audio-Unterbrechung, Leerlauf): nichts zu
        // tun, `spielen` startet sie vor jedem Beben wieder.
        neu.stoppedHandler = { [weak self] _ in
            DispatchQueue.main.async { self?.spieler = nil }
        }
        engine = neu
        return neu
    }

    // MARK: - Das Muster (rein, damit es sich pruefen laesst)

    /// Das Beben als `CHHapticPattern`:
    /// - ein durchgehendes, dumpfes Rumpeln (niedrige Schaerfe) ueber den Anstieg,
    /// - darunter Klopfer, die zum Ende hin dichter und haerter werden,
    /// - am Ende des Anstiegs ein kraeftiger, scharfer Schlag,
    /// - danach ein kurzes Nachzittern, das ausklingt.
    /// Die Kurve `hapticIntensityControl` regelt alles zugleich (sie
    /// multipliziert), deshalb schwellen Rumpeln und Klopfer gemeinsam an.
    static func muster(fuer auftrag: RumpelAuftrag) throws -> CHHapticPattern {
        let gesamt = auftrag.dauer
        let anstieg = gesamt * anteilAnschwellen
        let nachzittern = gesamt - anstieg
        let s = auftrag.staerke

        var ereignisse: [CHHapticEvent] = [
            CHHapticEvent(eventType: .hapticContinuous, parameters: [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: s),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.15),
            ], relativeTime: 0, duration: anstieg),
        ]
        for zeit in klopfZeiten(anstieg: anstieg) {
            let fortschritt = Float(zeit / anstieg)
            ereignisse.append(CHHapticEvent(eventType: .hapticTransient, parameters: [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: s * (0.5 + 0.5 * fortschritt)),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.2 + 0.4 * fortschritt),
            ], relativeTime: zeit))
        }
        // Der Schlag: volle Staerke, hart.
        ereignisse.append(CHHapticEvent(eventType: .hapticTransient, parameters: [
            CHHapticEventParameter(parameterID: .hapticIntensity, value: s),
            CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.8),
        ], relativeTime: anstieg))
        ereignisse.append(CHHapticEvent(eventType: .hapticContinuous, parameters: [
            CHHapticEventParameter(parameterID: .hapticIntensity, value: s * 0.7),
            CHHapticEventParameter(parameterID: .hapticSharpness, value: 0.1),
        ], relativeTime: anstieg, duration: nachzittern))

        let staerkeKurve = CHHapticParameterCurve(parameterID: .hapticIntensityControl, controlPoints: [
            .init(relativeTime: 0, value: 0.2),
            .init(relativeTime: anstieg * 0.6, value: 0.55),
            .init(relativeTime: anstieg, value: 1),
            .init(relativeTime: gesamt, value: 0),
        ], relativeTime: 0)
        // Das Rumpeln wird zum Ende hin rauer — vom Grollen zum Krachen.
        let schaerfeKurve = CHHapticParameterCurve(parameterID: .hapticSharpnessControl, controlPoints: [
            .init(relativeTime: 0, value: -0.1),
            .init(relativeTime: anstieg, value: 0.3),
            .init(relativeTime: gesamt, value: 0),
        ], relativeTime: 0)
        return try CHHapticPattern(events: ereignisse, parameterCurves: [staerkeKurve, schaerfeKurve])
    }

    /// Wann unter dem Rumpeln geklopft wird: zum Ende hin dichter.
    /// `anstieg * sqrt(x)` fuer gleichmaessige x staucht die Abstaende nach
    /// hinten — wie Erdstoesse, die sich haeufen, bevor es kracht. Der letzte
    /// Klopfer liegt vor dem Schlag, nicht auf ihm.
    static func klopfZeiten(anstieg: TimeInterval) -> [TimeInterval] {
        // Etwa acht Klopfer je Sekunde, gekappt.
        let anzahl = min(hoechstensKlopfer, max(2, Int((anstieg * 8).rounded())))
        return (1...anzahl).map { i in anstieg * (Double(i) / Double(anzahl + 1)).squareRoot() }
    }

    /// Ohne `CHHapticEngine`: dieselbe Gestalt aus Anschlaegen von `Haptik` —
    /// leise und locker zu Beginn, dichter und staerker zum Ende, Schlag zum
    /// Schluss. Innerhalb der Grenzen von `Haptik` (hoechstens zehn).
    static func ersatzPulse(fuer auftrag: RumpelAuftrag) -> [Puls] {
        let anstieg = auftrag.dauer * anteilAnschwellen
        let klopfer = Haptik.hoechstensPulse - 1
        var pulse = (0..<klopfer).map { i -> Puls in
            let x = Double(i) / Double(klopfer)
            let staerke: Staerke = x < 0.34 ? .tick : (x < 0.67 ? .leicht : .stark)
            return Puls(nach: anstieg * x.squareRoot(), staerke: staerke)
        }
        pulse.append(Puls(nach: anstieg, staerke: .stark))
        return pulse
    }
}
