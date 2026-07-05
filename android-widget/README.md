# "Up Next" Android Home Screen Widget

A native Android App Widget that shows your next 5 series/episodes from
SeriesTracker right on the home screen. The web app pushes data through a
small Capacitor plugin (`UpNextWidget`) into `SharedPreferences`; the widget
reads that data and renders a scrollable list.

## Install

After you have run `npx cap add android` once:

1. **Copy files** from this folder into `android/app/src/main/`:
   - `java/app/lovable/c86ef8753f2c4bdc9e58a5134db86e2a/*.kt` → same path under `android/app/src/main/java/...`
   - `res/layout/widget_up_next*.xml` → `android/app/src/main/res/layout/`
   - `res/xml/widget_up_next_info.xml` → `android/app/src/main/res/xml/`
   - `res/drawable/widget_*.xml` → `android/app/src/main/res/drawable/`
2. **Merge `manifest-snippets.xml`** into the `<application>` block of
   `android/app/src/main/AndroidManifest.xml`.
3. **Add the string resource** to `res/values/strings.xml`:
   `<string name="widget_up_next_description">SeriesTracker — Up Next</string>`
4. **Register the plugin** in `MainActivity.kt`:
   ```kotlin
   import app.lovable.c86ef8753f2c4bdc9e58a5134db86e2a.UpNextWidgetPlugin
   class MainActivity : BridgeActivity() {
     override fun onCreate(savedInstanceState: Bundle?) {
       registerPlugin(UpNextWidgetPlugin::class.java)
       super.onCreate(savedInstanceState)
     }
   }
   ```
5. Run `npx cap sync android` then `npx cap run android`.
6. Long-press the home screen → Widgets → SeriesTracker → "Up Next".

The widget refreshes whenever you add, edit, or delete an entry, plus a
passive 30-minute background tick.

## Sizes

Two size variants ship together:

- **Up Next (4×2, resizable up to 5×4)** — scrolling list of the next 5 rows.
- **Up Next Compact (2×1, resizable up to 3×2)** — single "next up" tile.
  Backed by `UpNextSmallWidgetProvider`; long-press home screen → Widgets →
  SeriesTracker → "Up Next Compact".

## Deep-link taps (open a specific entry)

Row taps now open the exact entry via `seriestracker://entry/<id>`. Add this
intent filter **inside the existing `<activity android:name=".MainActivity">`
block** of `AndroidManifest.xml` — the snippet is in
`manifest-snippets.xml`:

```xml
<intent-filter android:autoVerify="false">
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data android:scheme="seriestracker" android:host="entry" />
</intent-filter>
```

The web app already listens for these URLs via `@capacitor/app`'s
`appUrlOpen` event and navigates to `/edit/<id>`.
