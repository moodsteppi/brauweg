package de.brauweg.app

import android.app.Activity
import android.os.Build
import android.os.SystemClock
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.UpdateAvailability

/**
 * Pflicht-Update ueber Google Play — das Gegenstueck zu `UpdatePruefer` und
 * `Updateschirm` der iOS-Huelle (docs/APP-PFLICHTUPDATE.md).
 *
 * Warum Pflicht: Die App buendelt den Client aus genau einem Commit
 * (CLAUDE.md, Regel 8). Nach einem Update-Tag spricht der Server schon die
 * neue Sprache; eine alte App liefe dann gegen einen Server, den sie nicht
 * kennt.
 *
 * Unter iOS fragt die Huelle selbst bei Apple nach und zeichnet eine eigene
 * Sperre. Unter Android kennt Play die Antwort schon und bringt mit dem
 * „sofortigen" In-App-Update (IMMEDIATE) seinen eigenen Vollbildschirm mit,
 * der laedt, installiert und die App neu startet. Bricht jemand dort ab,
 * steht dahinter das Schild der Huelle (MainActivity.zeigeUpdate) mit
 * „Jetzt aktualisieren".
 *
 * Nur in Release-Builds gegen die Produktion, und nur wenn die App aus Play
 * kommt — eine Test-APK oder ein Build aus Android Studio hat dort kein
 * Release, das sie ueberholen koennte. Wie unter iOS: Ohne Antwort (offline)
 * wird nie neu gesperrt.
 */
class PflichtUpdate(
    private val activity: ComponentActivity,
    private val sperre: (Boolean) -> Unit,
) {
    private val manager by lazy { AppUpdateManagerFactory.create(activity) }

    private val start = activity.registerForActivityResult(
        ActivityResultContracts.StartIntentSenderForResult(),
    ) { ergebnis ->
        // Abgebrochen: Das Schild bleibt stehen, der Knopf darauf startet neu.
        if (ergebnis.resultCode != Activity.RESULT_OK) sperre(true)
    }

    /** Play nur einmal je Prozess von selbst oeffnen — danach nur per Knopf. */
    private var selbstGeoeffnet = false
    private var zuletzt = 0L

    private val eingeschaltet: Boolean by lazy {
        !BuildConfig.DEBUG && Huelle.serverHost == "www.brauweg-spielen.de" && ausPlay()
    }

    private fun ausPlay(): Boolean {
        val paket = activity.packageName
        val installiert = runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                activity.packageManager.getInstallSourceInfo(paket).installingPackageName
            } else {
                @Suppress("DEPRECATION")
                activity.packageManager.getInstallerPackageName(paket)
            }
        }.getOrNull()
        return installiert == "com.android.vending"
    }

    /** Bei jedem Zurueckkommen der App — hoechstens alle 15 Minuten wirklich. */
    fun pruefen() {
        if (!eingeschaltet) return
        val jetzt = SystemClock.elapsedRealtime()
        if (zuletzt != 0L && jetzt - zuletzt < ABSTAND_MS) return
        zuletzt = jetzt
        abfragen(oeffnen = !selbstGeoeffnet)
    }

    /** Der Knopf auf dem Schild: Play sofort oeffnen. */
    fun starten() {
        if (!eingeschaltet) return
        abfragen(oeffnen = true)
    }

    private fun abfragen(oeffnen: Boolean) {
        // Jede AppUpdateInfo startet hoechstens EIN Update — darum vor jedem
        // Start frisch holen.
        manager.appUpdateInfo
            .addOnSuccessListener { info ->
                val verfuegbar = info.updateAvailability()
                val laeuft = verfuegbar == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS
                val faellig = laeuft || (
                    verfuegbar == UpdateAvailability.UPDATE_AVAILABLE &&
                        info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)
                    )
                sperre(faellig)
                if (faellig && (oeffnen || laeuft)) {
                    selbstGeoeffnet = true
                    runCatching {
                        manager.startUpdateFlowForResult(
                            info,
                            start,
                            AppUpdateOptions.newBuilder(AppUpdateType.IMMEDIATE).build(),
                        )
                    }
                }
            }
            .addOnFailureListener {
                // Offline oder Play nicht erreichbar: nichts neu sperren.
            }
    }

    private companion object {
        const val ABSTAND_MS = 15 * 60 * 1000L
    }
}
