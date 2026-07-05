package app.lovable.c86ef8753f2c4bdc9e58a5134db86e2a

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

class UpNextWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (id in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_up_next)
            val intent = Intent(context, UpNextRemoteViewsService::class.java).apply {
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
                data = android.net.Uri.parse(toUri(Intent.URI_INTENT_SCHEME))
            }
            views.setRemoteAdapter(R.id.widget_list, intent)
            views.setEmptyView(R.id.widget_list, R.id.widget_empty)

            // Tap any row → open that specific entry via deep link.
            // The fill-in intent (see UpNextRemoteViewsService) supplies the
            // per-row `data` URI (seriestracker://entry/<id>) which merges
            // with this template so the launcher opens the correct entry.
            val launch = Intent(Intent.ACTION_VIEW).apply {
                // Base URI — the row fill-in intent overrides `data`.
                data = android.net.Uri.parse("seriestracker://entry/")
                `package` = context.packageName
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pending = PendingIntent.getActivity(
                context, 0, launch,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
            )
            views.setPendingIntentTemplate(R.id.widget_list, pending)

            appWidgetManager.updateAppWidget(id, views)
        }
    }
}
