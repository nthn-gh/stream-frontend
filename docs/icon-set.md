# STREAM icon set

One icon set for the therapist web portal (`stream-frontend`) and the Android app (`STREAM`): **Lucide** (ISC licence). 24px grid, 2px stroke, outline only. No emoji as icons, anywhere.

This is the single mapping both repos follow. Add a row here before using a new icon on either platform. If Lucide has no equivalent for something Android needs, list it under "No match" instead of inventing an icon.

## Rules

| Rule | Value |
|---|---|
| Sizes | 16px in table cells and inline with small text; 20px in navigation and in buttons that also have a text label; 24px for icon-only controls (Android: 16.dp / 20.dp / 24.dp) |
| Stroke | 2px. Do not change per use. No filled variants |
| Colour | Inherit the text colour (`currentColor` / `LocalContentColor`). Use a semantic colour only to show status (success, warning, error, info), and never as the only signal: pair it with text or a different icon shape |
| Decorative icons | An icon next to a visible text label is decorative: web `aria-hidden="true"`, Android `contentDescription = null` |
| Icon-only controls | The control carries the name: web `aria-label` on the button (or `label` on `AppIcon` if the icon stands alone), Android `contentDescription` |
| Touch target | 44px / 44dp minimum for anything clickable, regardless of icon size |
| Focus | A clickable icon needs a visible focus style on the control, not on the icon |

## Web usage

`src/components/shared/AppIcon.vue` is the only place icons are sized and labelled.

```vue
<script setup lang="ts">
import { Send } from 'lucide-vue-next'
import AppIcon from '@/components/shared/AppIcon.vue'
</script>

<template>
  <!-- icon + text: decorative -->
  <button class="sl-btn sl-btn-primary"><AppIcon :icon="Send" size="md" /> Send</button>

  <!-- icon only: the button is named -->
  <button class="sl-btn-icon" aria-label="Send message"><AppIcon :icon="Send" size="lg" /></button>
</template>
```

Props: `icon` (the Lucide component, a named import so unused icons are tree-shaken), `size` (`sm` | `md` | `lg`, default `md`), `label` (optional; only when the icon alone conveys meaning). Colour comes from the parent or from `color` on the icon.

## Android usage

`StreamIcons` in the Android repo (`ui/icons/StreamIcons.kt`) is **generated** from this package's icon data (`lucide-vue-next` 1.0.0) by `tools/gen-stream-icons.mjs`, so web and Android draw identical glyphs. Each entry is an `ImageVector` (`Icon(StreamIcons.Send, contentDescription = ...)`); sizes are `IconSize.Small/Medium/Large` = 16/20/24dp. No Lucide library is a dependency: the maintained `icons-lucide-android` 2.2.1 needs Kotlin 2.2.21 and Compose foundation 1.9.3. The Android repo's own `docs/icon-set.md` has the Material -> `StreamIcons` mapping. To add an icon, add a row to the table below, then to the generator list, and regenerate.

## Mapping (semantic name -> Lucide)

Web import names are the PascalCase form (`layout-dashboard` -> `LayoutDashboard`). Android column shows the Material icon each one replaces.

| Meaning | Lucide | Replaces on Android |
|---|---|---|
| dashboard (staff nav) | `layout-dashboard` | `Dashboard` |
| home (patient) | `house` | `Home` |
| patients / people | `users` | `People`, `SupervisedUserCircle` |
| person / profile | `user` | `Person` |
| add patient | `user-plus` | `PersonAdd` |
| add / new | `plus` | `Add` |
| exercise | `dumbbell` | `FitnessCenter` |
| assign plan | `clipboard-check` | `AssignmentTurnedIn`, `Assignment` |
| session / activity | `activity` | `MonitorHeart` |
| play | `play` | `PlayArrow` |
| pause / stop / repeat / refresh | `pause`, `square`, `repeat`, `refresh-cw` | `Pause`, `Stop`, `Repeat`, `Refresh` |
| alerts / notifications | `bell` | `Notifications` |
| important alert | `bell-ring` | `NotificationImportant` |
| message | `message-square` | `Message` |
| email / email read | `mail`, `mail-check` | `Email`, `MarkEmailRead` |
| send | `send` | `Send` |
| search | `search` | none |
| settings | `settings` | `Settings` |
| log out | `log-out` | `Logout`, `ExitToApp` |
| back / forward / next | `arrow-left`, `arrow-right`, `chevron-right` | `ArrowBack`, `ArrowForward`, `NavigateNext` |
| close | `x` | none |
| check / success | `check`, `circle-check` | `Check`, `CheckCircle` |
| warning | `triangle-alert` | `Warning` |
| error | `circle-alert` | none |
| info | `info` | `Info` |
| help | `circle-help` | `Help` |
| show / hide password | `eye`, `eye-off` | `Visibility`, `VisibilityOff` |
| lock / key | `lock`, `key-round` | `Lock`, `VpnKey` |
| expand / collapse | `chevron-down`, `chevron-up` | `ExpandMore`, `ExpandLess`, `ArrowDropDown` |
| report (document) | `file-text` | none |
| progress chart | `chart-column` | `BarChart` |
| trend | `trending-up`, `trending-down` | `TrendingUp`, `TrendingDown` |
| calendar / no sessions | `calendar`, `calendar-x` | `CalendarToday`, `EventBusy` |
| time | `clock`, `alarm-clock`, `timer` | `AccessTime`, `Alarm`, `Timer` |
| admin | `shield-check` | `Shield` |
| camera / video | `camera`, `circle-play` | `CameraAlt`, `SmartDisplay` |
| hospital / clinician | `hospital`, `stethoscope` | `LocalHospital`, `MedicalServices` |
| medical info | `file-heart` | `MedicalInformation` |
| accessibility | `accessibility` | `Accessibility` |
| seating | `armchair` | `Chair` |
| birthday | `cake` | `Cake` |
| id | `id-card` | `Badge` |
| favourite | `heart` | `Favorite` |
| streak | `flame` | `Whatshot` |
| achievement | `trophy` | `EmojiEvents` |
| tip | `lightbulb` | `TipsAndUpdates` |
| goal | `target` | `TrackChanges` |
| cognition | `brain` | `Psychology` |
| phone | `phone` | `Call` |
| add note | `file-plus` | `NoteAdd` |
| dot / bullet | `circle` | `Circle` |

### No match (to confirm in the Android phase)

`SpaceBar` has no obvious Lucide equivalent (candidate: `space`). Confirm against the chosen Android package before use; if absent, keep the Material vector for that one icon and note it here.

Web names above were checked against `lucide-vue-next` 1.0.0. Android names are re-checked against the package in B6.
