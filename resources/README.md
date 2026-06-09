# App Icon & Splash Screen

This folder holds the **source** assets for the native Android (and iOS) launcher
icon and splash screen. They are processed by [`@capacitor/assets`] into every
required size and density.

## Files

| File | Purpose | Recommended size |
| --- | --- | --- |
| `icon.png` | App launcher icon. Square, full-bleed, no transparency. | 1024 × 1024 |
| `splash.png` | Splash screen. Logo centered, keep safe area in the middle 30%. | 2732 × 2732 (we ship 1920 × 1920 — generator will upscale) |

The current artwork is the SeriesTracker purple film/play badge — matching the
in-app primary color (`hsl(250 60% 52%)`) and the web favicon at
`public/favicon.png`.

## Regenerating the native assets

After replacing either file, run **once locally** (not in Lovable sandbox):

```bash
npm install --save-dev @capacitor/assets
npx @capacitor/assets generate --android
# (or `--ios --android` if you also ship iOS)
npx cap sync
```

This writes all required mipmap/drawable buckets into
`android/app/src/main/res/` and updates `colors.xml` for the splash background.

## Splash background color

The generator picks up the dominant background of `splash.png`. Our splash uses
the dark surface `#0F1218` to match `<meta name="theme-color">` in `index.html`
and the app's dark mode background. Light-mode users still see the same dark
splash for one frame, which is intentional (and matches Material 3 guidance).

[`@capacitor/assets`]: https://github.com/ionic-team/capacitor-assets