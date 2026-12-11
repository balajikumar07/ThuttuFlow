package expo.modules.thuttusms

import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * UPI app tagging (optional, off until the user grants "Notification access").
 * Keeps only which UPI app posted a notification and when, so a bank SMS can be tagged
 * "via Google Pay". The notification text is never read or kept.
 */
class UpiListenerService : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    val s = sbn ?: return
    if (s.packageName !in UpiPings.APPS) return
    UpiPings.add(applicationContext, s.packageName, s.postTime)
  }
}
