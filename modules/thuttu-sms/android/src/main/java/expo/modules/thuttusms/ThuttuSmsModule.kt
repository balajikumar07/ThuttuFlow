package expo.modules.thuttusms

import android.Manifest
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.provider.Telephony
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Thuttu Flow SMS reader (Phase 9b).
 * - Reads bank SMS from the inbox newer than a time the app gives (never older than the
 *   activation time; the app decides that).
 * - Tells the app when a new bank SMS arrives while it is open (sender and time only, no
 *   text); the app then reads it from the inbox, so each SMS has one source and one time.
 * - Only senders whose header matches the list the app gives are passed on; personal SMS
 *   never leave this class. Nothing is stored here: the app parses each message and keeps
 *   only the parsed fields (amount, last 4 digits, merchant…), never the text.
 * - No network.
 */
class ThuttuSmsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private var receiver: BroadcastReceiver? = null
  @Volatile private var headers: List<String> = emptyList()

  override fun definition() = ModuleDefinition {
    Name("ThuttuSms")

    Events("onSms")

    Function("hasPermission") {
      granted(Manifest.permission.READ_SMS) && granted(Manifest.permission.RECEIVE_SMS)
    }

    Function("setHeaders") { list: List<String> ->
      headers = clean(list)
    }

    AsyncFunction("readInbox") { since: Double, list: List<String>, limit: Int ->
      readInbox(since.toLong(), clean(list), limit)
    }

    Function("upiAccessGranted") {
      upiAccessGranted()
    }

    Function("openUpiAccessSettings") {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }

    Function("recentUpiPings") { since: Double ->
      UpiPings.read(context, since.toLong()).map { mapOf("pkg" to it.first, "at" to it.second.toDouble()) }
    }

    Function("clearUpiPings") {
      UpiPings.clear(context)
    }

    OnStartObserving("onSms") { startLive() }
    OnStopObserving("onSms") { stopLive() }
    OnDestroy { stopLive() }
  }

  private fun granted(permission: String): Boolean =
    context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

  private fun clean(list: List<String>): List<String> =
    list.map { key(it) }.filter { it.length >= 3 }.distinct()

  /** "VM-HDFCBK-S" → "VMHDFCBKS" so a header like "HDFCBK" matches inside it. */
  private fun key(s: String): String = s.uppercase().filter { it in 'A'..'Z' || it in '0'..'9' }

  private fun matches(sender: String, list: List<String>): Boolean {
    val k = key(sender)
    return list.any { k.contains(it) }
  }

  private fun readInbox(since: Long, list: List<String>, limit: Int): List<Map<String, Any>> {
    val out = ArrayList<Map<String, Any>>()
    if (list.isEmpty() || !granted(Manifest.permission.READ_SMS)) return out
    val cursor = context.contentResolver.query(
      Uri.parse("content://sms/inbox"),
      arrayOf("address", "body", "date"),
      "date > ?",
      arrayOf(since.toString()),
      "date ASC"
    ) ?: return out
    cursor.use { c ->
      val iAddress = c.getColumnIndex("address")
      val iBody = c.getColumnIndex("body")
      val iDate = c.getColumnIndex("date")
      if (iAddress < 0 || iBody < 0 || iDate < 0) return out
      while (c.moveToNext() && out.size < limit) {
        val sender = c.getString(iAddress) ?: continue
        if (!matches(sender, list)) continue
        out.add(
          mapOf(
            "sender" to sender,
            "body" to (c.getString(iBody) ?: ""),
            "receivedAt" to c.getLong(iDate).toDouble()
          )
        )
      }
    }
    return out
  }

  private fun startLive() {
    if (receiver != null) return
    val ctx = appContext.reactContext ?: return
    val r = object : BroadcastReceiver() {
      override fun onReceive(c: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
        // A long SMS arrives in parts: one signal per sender.
        val senders = LinkedHashSet<String>()
        for (p in parts) {
          val sender = p?.displayOriginatingAddress ?: continue
          senders.add(sender)
        }
        val now = System.currentTimeMillis()
        val list = headers
        for (sender in senders) {
          if (!matches(sender, list)) continue
          sendEvent("onSms", mapOf("sender" to sender, "receivedAt" to now.toDouble()))
        }
      }
    }
    val filter = IntentFilter(Telephony.Sms.Intents.SMS_RECEIVED_ACTION)
    // Only the system (which holds BROADCAST_SMS) can send us this broadcast.
    if (Build.VERSION.SDK_INT >= 33) {
      ctx.registerReceiver(r, filter, Manifest.permission.BROADCAST_SMS, null, Context.RECEIVER_EXPORTED)
    } else {
      ctx.registerReceiver(r, filter, Manifest.permission.BROADCAST_SMS, null)
    }
    receiver = r
  }

  private fun stopLive() {
    val r = receiver ?: return
    receiver = null
    try {
      appContext.reactContext?.unregisterReceiver(r)
    } catch (_: IllegalArgumentException) {
      // Already gone.
    }
  }

  private fun upiAccessGranted(): Boolean {
    val flat = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners") ?: ""
    return flat.split(":").any { ComponentName.unflattenFromString(it)?.packageName == context.packageName }
  }
}
