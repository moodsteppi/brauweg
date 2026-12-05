package de.brauweg.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader

/**
 * Die ganze Android-Huelle: ein WebView mit dem gebuendelten Client.
 *
 * Vorbild ist die iOS-Huelle (apps/ios, `HauptController`): Client aus dem
 * Paket, der Server im Netz, Anmeldung per Token. Keine zweite Oberflaeche —
 * mit zwei Ausnahmen, der Meldung ohne Netz (siehe [zeigeOffline]) und der
 * Sperre bei einem Pflicht-Update ([PflichtUpdate]).
 */
class MainActivity : ComponentActivity() {

    private lateinit var ansicht: WebView
    private lateinit var offlineSchild: View
    private lateinit var updateSchild: View

    private val netz by lazy { getSystemService(ConnectivityManager::class.java) }
    private val takt = Handler(Looper.getMainLooper())

    /**
     * Lief der Client ohne Netz an? Dann hat sein erster Abruf (`api.me()`)
     * nichts bekommen, und er zeigt den Anmeldeschirm, obwohl ein Token da
     * ist. Kommt das Netz zurueck, wird deshalb neu geladen. Geht das Netz
     * dagegen MITTEN im Spiel weg, bleibt die Seite stehen: Der Client baut
     * seine Verbindung selbst neu auf, und ein Neuladen wuerfe nur die
     * Ansicht zurueck.
     */
    private var ohneNetzGeladen = false

    /** Das zuletzt von Firebase geholte Token (nur mit Push an). */
    private var pushToken: String? = null

    /**
     * Der Tisch einer angetippten Mitteilung, bis die Seite ihn abgenommen
     * hat. Firebase legt die `data` der Nachricht (anlaesse.ts: `tableId`,
     * `gameId`) beim Antippen als Extras in den Start-Intent.
     */
    private var offenerTisch: Pair<String, String>? = null

    private val broremote = BroRemoteNetz { json -> broremoteMelden(json) }
    private val pflichtUpdate = PflichtUpdate(this) { gesperrt -> zeigeUpdate(gesperrt) }

    private val erlaubnisFrage =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { pushHolen() }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        /*
         * Ab targetSdk 35 zeichnet Android randlos, abwaehlen geht nicht mehr.
         * Statt den Client die Raender rechnen zu lassen (env(safe-area-inset-*)
         * liefert in aelteren WebViews 0), bekommt die Ansicht die Raender als
         * Innenabstand — dahinter liegt das Brauweg-Blau des Fensters, und die
         * Symbole der Leisten stehen hell darauf.
         */
        enableEdgeToEdge()
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }
        setzeAusrichtung(null)

        val lader = WebViewAssetLoader.Builder()
            .setDomain(Huelle.HOST)
            .addPathHandler("/", PaketLader(this))
            .build()

        ansicht = WebView(this).apply {
            setBackgroundColor(BLAU)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            // Kein Zugriff auf Dateien des Geraets: Der Client kommt ueber den
            // Lader, nicht ueber file://.
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            // target="_blank" oeffnet im selben Fenster statt gar nicht.
            settings.setSupportMultipleWindows(false)
            // Toene am Tisch ohne vorheriges Tippen — wie unter iOS
            // (`mediaTypesRequiringUserActionForPlayback = []`). Sonst bleibt
            // „du bist dran" stumm, bis man einmal irgendwo hingetippt hat.
            settings.mediaPlaybackRequiresUserGesture = false
            // Die Schriftgroesse des Systems nicht noch einmal auf den Client
            // rechnen: Er ist auf feste Masse gebaut (Karten, Tische), und bei
            // 130 % Systemschrift liefen Knoepfe ueber ihre Platten. Der
            // WKWebView der iOS-Huelle skaliert ebenfalls nicht.
            settings.textZoom = 100
            addJavascriptInterface(
                Bruecke(
                    activity = this@MainActivity,
                    pushErlaubnis = { pushErlauben() },
                    broremote = { json -> broremoteBefehl(json) },
                ),
                "BrauwegNativ",
            )
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest,
                ): WebResourceResponse? = lader.shouldInterceptRequest(request.url)

                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    val ziel = request.url
                    if (ziel.host == Huelle.HOST) return false
                    // Ein Link der App (Einladung, BroRemote, Ice Clash, Tanks)
                    // bleibt in der App, auch wenn er in der App angetippt wird.
                    Huelle.pfadFuerLink(ziel)?.let {
                        laden(it)
                        return true
                    }
                    // Alles Fremde im Browser: Der WebView soll nie eine fremde
                    // Seite tragen, die dann die Bruecke saehe.
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, ziel))
                    } catch (_: ActivityNotFoundException) {
                        // Kein Browser installiert — dann eben nicht.
                    }
                    return true
                }

                override fun onPageStarted(view: WebView, url: String, favicon: Bitmap?) {
                    // Wie `Bruecke.zuruecksetzen` unter iOS: Die Sperren des
                    // alten Dokuments sind mit ihm verschwunden, ohne je
                    // `release` gesagt zu haben. Ohne das bliebe der Schirm nach
                    // einem Neuladen fuer immer an, und eine lokale
                    // BroRemote-Lobby liefe ohne Seite weiter.
                    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    broremote.stoppen()
                }

                override fun onPageFinished(view: WebView, url: String) {
                    // Nach jedem Laden neu melden: Ein Neuladen (Einladungslink,
                    // Netz zurueck) wirft das window-Objekt samt Token weg.
                    tokenMelden()
                    tischMelden()
                }

                /*
                 * Auch bei `history.pushState`: Der Client wechselt seine
                 * Schirme ohne Neuladen, `/broremote` und `/tanks-online`
                 * erreicht man auch aus dem Hub heraus.
                 */
                override fun doUpdateVisitedHistory(view: WebView, url: String, isReload: Boolean) {
                    setzeAusrichtung(runCatching { Uri.parse(url).path }.getOrNull())
                }

                override fun onReceivedError(
                    view: WebView,
                    request: WebResourceRequest,
                    error: WebResourceError,
                ) {
                    // Der Client selbst kommt aus dem Paket und scheitert nicht
                    // am Netz. Scheitert trotzdem die Seite als Ganzes, lieber die
                    // Meldung als ein weisser Schirm.
                    if (request.isForMainFrame) {
                        ohneNetzGeladen = true
                        zeigeOffline(true)
                    }
                }
            }
        }

        offlineSchild = baueSchild(
            titel = R.string.offline_titel,
            text = R.string.offline_text,
            knopf = R.string.offline_nochmal,
        ) {
            if (online()) {
                zeigeOffline(false)
                ohneNetzGeladen = false
                ansicht.reload()
            }
        }
        updateSchild = baueSchild(
            titel = R.string.update_titel,
            text = R.string.update_text,
            knopf = R.string.update_knopf,
        ) { pflichtUpdate.starten() }
        val wurzel = FrameLayout(this).apply {
            setBackgroundColor(BLAU)
            addView(ansicht, FrameLayout.LayoutParams(MATCH, MATCH))
            addView(offlineSchild, FrameLayout.LayoutParams(MATCH, MATCH))
            addView(updateSchild, FrameLayout.LayoutParams(MATCH, MATCH))
        }
        ViewCompat.setOnApplyWindowInsetsListener(wurzel) { v, insets ->
            val r = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout(),
            )
            v.setPadding(r.left, r.top, r.right, r.bottom)
            WindowInsetsCompat.CONSUMED
        }
        setContentView(wurzel)

        /*
         * Die Zurueck-Taste.
         *
         * Der Client blaettert nicht ueber den Verlauf des WebViews — seine
         * Schirme sind Zustand in App.tsx, `canGoBack()` ist fast nie wahr.
         * Deshalb zuerst der Client: Er bekommt `brauweg:zurueck` und sagt mit
         * `preventDefault()`, dass er zurueckgeblaettert hat (zuruecktaste.ts).
         * Sonst der Verlauf des WebViews, und zuletzt tritt die App in den
         * Hintergrund, statt sich zu beenden: So bricht ein Tipp daneben keine
         * laufende Partie ab — die App ist beim naechsten Oeffnen genau da,
         * wo sie war. Genau so verhaelt sich Android 12+ auch von selbst bei
         * einer Start-Activity ohne eigenen Rueckruf.
         */
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // Hinter der Update-Sperre gibt es nichts zurueckzublaettern.
                if (updateSchild.visibility == View.VISIBLE) {
                    moveTaskToBack(true)
                    return
                }
                ansicht.evaluateJavascript(Huelle.ZURUECK_SKRIPT) { ergebnis ->
                    when {
                        ergebnis == "true" -> Unit
                        ansicht.canGoBack() -> ansicht.goBack()
                        else -> moveTaskToBack(true)
                    }
                }
            }
        })

        if (!online()) {
            ohneNetzGeladen = true
            zeigeOffline(true)
        }

        offenerTisch = tischAus(intent)
        if (savedInstanceState != null) {
            ansicht.restoreState(savedInstanceState)
        } else {
            ansicht.loadUrl(Huelle.HERKUNFT + (Huelle.pfadFuerLink(intent?.data) ?: "/"))
        }

        // Das Token braucht keine Erlaubnis — nur das Anzeigen einer
        // Benachrichtigung (Android 13+). Um die bittet erst der Client.
        if (PushQuelle.AKTIV) pushHolen()
    }

    /**
     * Ein Link oder eine angetippte Mitteilung, waehrend die App schon laeuft
     * (launchMode singleTask). Der Client liest Codes beim Start aus der
     * Adresse — also wird die Adresse neu geladen. Die Sitzung liegt im
     * localStorage und ueberlebt das. Ein Tisch kommt dagegen als Ereignis an
     * die laufende Seite.
     */
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (updateSchild.visibility == View.VISIBLE) return
        Huelle.pfadFuerLink(intent.data)?.let { laden(it) }
        tischAus(intent)?.let {
            offenerTisch = it
            tischMelden()
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        ansicht.saveState(outState)
    }

    override fun onStart() {
        super.onStart()
        netz.registerDefaultNetworkCallback(netzWache)
        // Im Hintergrund hoert niemand zu — ging das Netz dort weg, sagt es
        // kein Rueckruf mehr.
        if (!online()) zeigeOffline(true)
    }

    override fun onResume() {
        super.onResume()
        pflichtUpdate.pruefen()
    }

    override fun onStop() {
        super.onStop()
        runCatching { netz.unregisterNetworkCallback(netzWache) }
        takt.removeCallbacks(nachsehen)
        // Wie `broremote.hintergrund()` unter iOS: Im Hintergrund nimmt
        // Android die Sockets ohnehin bald weg; der Client erfaehrt es so
        // sofort und kann beim Zurueckkommen neu starten.
        broremote.hintergrund()
        // Wie `imHintergrund` unter iOS: Controller und Arenen lassen
        // gedrueckte Knoepfe los (Controller.tsx, BauArena.tsx), statt dass ein
        // Panzer weiterfaehrt, waehrend das Handy in der Tasche liegt.
        ansicht.evaluateJavascript("window.dispatchEvent(new Event('brauweg:hintergrund'));", null)
    }

    override fun onDestroy() {
        broremote.stoppen()
        super.onDestroy()
    }

    private fun laden(pfad: String) {
        ansicht.loadUrl(Huelle.HERKUNFT + pfad)
    }

    // ---- Ausrichtung -------------------------------------------------------

    /**
     * Hochkant, ausser auf der BroRemote-Buehne und bei BroTanks Online — wie
     * `supportedInterfaceOrientations` unter iOS. Auf Tablets jede Richtung
     * (dort laesst Android 16 eine feste Ausrichtung ohnehin nicht mehr zu).
     */
    private fun setzeAusrichtung(pfad: String?) {
        val tablet = resources.configuration.smallestScreenWidthDp >= 600
        requestedOrientation = when {
            tablet -> ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
            Huelle.querErlaubt(pfad) -> ActivityInfo.SCREEN_ORIENTATION_FULL_USER
            else -> ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        }
    }

    // ---- Ohne Netz ---------------------------------------------------------

    private fun online(): Boolean {
        val n = netz.activeNetwork ?: return false
        return netz.getNetworkCapabilities(n)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
    }

    private val netzWache = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            takt.post { netzZurueck() }
        }

        override fun onLost(network: Network) {
            // Nicht sofort: Beim Wechsel WLAN → Mobilfunk ist das Netz fuer
            // einen Moment weg, und die Meldung soll nicht aufblitzen.
            takt.removeCallbacks(nachsehen)
            takt.postDelayed(nachsehen, GNADENFRIST_MS)
        }
    }

    private val nachsehen = Runnable { if (!online()) zeigeOffline(true) }

    private fun netzZurueck() {
        takt.removeCallbacks(nachsehen)
        if (offlineSchild.visibility != View.VISIBLE) return
        zeigeOffline(false)
        if (ohneNetzGeladen) {
            ohneNetzGeladen = false
            ansicht.reload()
        }
    }

    /**
     * Die Meldung ohne Netz — nativ, weil ohne Server nichts im Client
     * funktioniert, was sie anzeigen koennte: Er startete sonst auf dem
     * Anmeldeschirm (erster Abruf gescheitert) oder zeigte einen Tisch, an
     * dem nichts passiert. Das Schild liegt ueber dem WebView und faengt die
     * Beruehrungen ab; darunter bleibt alles stehen.
     *
     * Ausnahme wie unter iOS: Auf der BroRemote-Seite spielt man im lokalen
     * Netz auch ohne Internet weiter.
     */
    private fun zeigeOffline(an: Boolean) {
        val lokal = Uri.parse(ansicht.url ?: "").path == "/broremote" && BroRemoteNetz.VERFUEGBAR
        offlineSchild.visibility = if (an && !lokal) View.VISIBLE else View.GONE
    }

    // ---- Pflicht-Update ----------------------------------------------------

    /**
     * Die Sperre vor dem ganzen Client, solange Play ein neueres Release
     * meldet — wie der `Updateschirm` der iOS-Huelle. Den eigentlichen
     * Update-Schirm zeigt Play selbst ([PflichtUpdate]); dieses Schild steht
     * nur dahinter, falls jemand dort abbricht.
     */
    private fun zeigeUpdate(gesperrt: Boolean) {
        updateSchild.visibility = if (gesperrt) View.VISIBLE else View.GONE
        if (gesperrt) updateSchild.bringToFront()
    }

    private fun baueSchild(titel: Int, text: Int, knopf: Int, beimKnopf: () -> Unit): View {
        fun dp(wert: Int): Int =
            TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, wert.toFloat(), resources.displayMetrics).toInt()

        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(BLAU)
            setPadding(dp(32), dp(32), dp(32), dp(32))
            isClickable = true
            isFocusable = true
            visibility = View.GONE
            addView(TextView(context).apply {
                setText(titel)
                setTextColor(WEISS)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
                gravity = Gravity.CENTER
            })
            addView(TextView(context).apply {
                setText(text)
                setTextColor(WEISS)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
                gravity = Gravity.CENTER
                setPadding(0, dp(12), 0, dp(24))
            })
            addView(
                Button(context).apply {
                    setText(knopf)
                    setOnClickListener { beimKnopf() }
                },
                LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT),
            )
        }
    }

    // ---- Push (nur mit -Ppush=an, siehe PushQuelle) -------------------------

    private fun pushErlauben() {
        if (!PushQuelle.AKTIV) return
        val gefragt = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        if (gefragt) erlaubnisFrage.launch(Manifest.permission.POST_NOTIFICATIONS) else pushHolen()
    }

    private fun pushHolen() {
        PushQuelle.tokenHolen(this) { token ->
            runOnUiThread {
                pushToken = token
                tokenMelden()
            }
        }
    }

    private fun tokenMelden() {
        val token = pushToken ?: return
        ansicht.evaluateJavascript(Huelle.pushTokenSkript(token), null)
    }

    /** `tableId`/`gameId` aus einer angetippten Mitteilung, sonst null. */
    private fun tischAus(intent: Intent?): Pair<String, String>? {
        val extras = intent?.extras ?: return null
        val tisch = extras.getString("tableId")?.takeIf { it.isNotBlank() && it.length <= 100 } ?: return null
        val spiel = extras.getString("gameId")?.takeIf { it.isNotBlank() && it.length <= 60 } ?: return null
        return tisch to spiel
    }

    /**
     * Den Tisch an die Seite geben. Er bleibt zusaetzlich als
     * `BRAUWEG_APP.pushTisch` liegen (Huelle.tischSkript), darum genuegt es,
     * ihn einmal nach dem Laden zu melden.
     */
    private fun tischMelden() {
        val (tisch, spiel) = offenerTisch ?: return
        offenerTisch = null
        ansicht.evaluateJavascript(Huelle.tischSkript(tisch, spiel), null)
    }

    // ---- BroRemote im lokalen Netz -----------------------------------------

    /**
     * Ein Befehl des Clients an das lokale BroRemote-Netz — nur von der
     * BroRemote-Seite selbst, wie unter iOS (`broremoteBefehl`). `scan`
     * oeffnet den QR-Scanner von Google Play (ohne Kameraerlaubnis der App).
     */
    private fun broremoteBefehl(json: String) {
        if (updateSchild.visibility == View.VISIBLE) return
        if (Uri.parse(ansicht.url ?: "").path != "/broremote") return
        broremote.befehl(json, this)
    }

    private fun broremoteMelden(json: String) {
        runOnUiThread { ansicht.evaluateJavascript(Huelle.broremoteSkript(json), null) }
    }

    private companion object {
        val BLAU = 0xFF1A3F7A.toInt()
        val WEISS = 0xFFFFFFFF.toInt()
        const val MATCH = ViewGroup.LayoutParams.MATCH_PARENT
        const val GNADENFRIST_MS = 2000L
    }
}
