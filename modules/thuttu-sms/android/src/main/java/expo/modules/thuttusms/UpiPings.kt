package expo.modules.thuttusms

import android.content.Context

/** A short list of (UPI app package, time) kept on this phone for two days. No text. */
object UpiPings {
  val APPS = setOf(
    "com.google.android.apps.nbu.paisa.user",
    "com.phonepe.app",
    "net.one97.paytm",
    "in.org.npci.upiapp",
    "com.dreamplug.androidapp",
    "in.amazon.mShop.android.shopping"
  )

  private const val PREFS = "thuttu_upi_pings"
  private const val KEY = "pings"
  private const val KEEP_MS = 2L * 24 * 60 * 60 * 1000
  private const val MAX = 200

  private fun load(context: Context): List<Pair<String, Long>> {
    val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "") ?: ""
    return raw.split("\n").mapNotNull { line ->
      val i = line.lastIndexOf('|')
      if (i <= 0) null else line.substring(i + 1).toLongOrNull()?.let { Pair(line.substring(0, i), it) }
    }
  }

  private fun save(context: Context, list: List<Pair<String, Long>>) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .edit()
      .putString(KEY, list.joinToString("\n") { "${it.first}|${it.second}" })
      .apply()
  }

  @Synchronized
  fun add(context: Context, pkg: String, at: Long) {
    val cutoff = System.currentTimeMillis() - KEEP_MS
    val list = load(context).filter { it.second >= cutoff }.toMutableList()
    // A notification that updates in place posts again: keep one entry per app per minute.
    if (list.none { it.first == pkg && Math.abs(it.second - at) < 60_000 }) list.add(Pair(pkg, at))
    save(context, list.takeLast(MAX))
  }

  @Synchronized
  fun read(context: Context, since: Long): List<Pair<String, Long>> =
    load(context).filter { it.second >= since }

  @Synchronized
  fun clear(context: Context) {
    save(context, emptyList())
  }
}
