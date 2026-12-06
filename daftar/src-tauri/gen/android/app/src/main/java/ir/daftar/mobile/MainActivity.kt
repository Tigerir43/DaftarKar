package ir.daftar.mobile

import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)

    // The page is laid out between the system bars and above the keyboard: the content area is padded by
    // the bars, the display cutout and — while it is open — the keyboard, so a focused field or the buttons
    // of a bottom sheet are never covered.
    val content = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
      view.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
      WindowInsetsCompat.CONSUMED
    }

    // until the page reports its own theme: the one used last time, else the system's
    val prefs = getPreferences(MODE_PRIVATE)
    val systemDark = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
    applyTheme(if (prefs.contains(PREF_DARK)) prefs.getBoolean(PREF_DARK, false) else systemDark)
  }

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    webView.addJavascriptInterface(Bridge(), "DaftarAndroid")
  }

  /** Colours the area behind the system bars like the app background and picks readable bar icons. */
  private fun applyTheme(dark: Boolean) {
    window.setBackgroundDrawable(ColorDrawable(Color.parseColor(if (dark) BACKGROUND_DARK else BACKGROUND_LIGHT)))
    val controller = WindowCompat.getInsetsController(window, window.decorView)
    controller.isAppearanceLightStatusBars = !dark
    controller.isAppearanceLightNavigationBars = !dark
  }

  /**
   * The only native entry points exposed to the page besides Tauri's own commands. Both are harmless by
   * construction: one takes a boolean and changes colours, the other can only ask the system to *show*
   * a dialer, mail or browser screen for an address — it reads nothing and sends nothing by itself.
   */
  private inner class Bridge {
    /** The theme chosen inside the app, which may differ from the system's. */
    @JavascriptInterface
    fun setDarkTheme(dark: Boolean) {
      getPreferences(MODE_PRIVATE).edit().putBoolean(PREF_DARK, dark).apply()
      runOnUiThread { applyTheme(dark) }
    }

    /**
     * Hands a phone number, an e-mail address or a web link to the system. A phone number opens the dialer
     * with the number filled in (the user presses call), so no call permission is needed. Any other scheme
     * is refused. Returns false when no installed app can handle the address.
     */
    @JavascriptInterface
    fun openExternal(url: String): Boolean {
      val uri = Uri.parse(url)
      val action = when (uri.scheme?.lowercase()) {
        "tel" -> Intent.ACTION_DIAL
        "mailto" -> Intent.ACTION_SENDTO
        "http", "https" -> Intent.ACTION_VIEW
        else -> return false
      }
      return try {
        startActivity(Intent(action, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        true
      } catch (e: ActivityNotFoundException) {
        false
      }
    }
  }

  private companion object {
    const val PREF_DARK = "dark_theme"
    // the app's --bg colour in each theme (src/styles/index.css)
    const val BACKGROUND_LIGHT = "#f5f6fa"
    const val BACKGROUND_DARK = "#0b1020"
  }
}
