# Meowmentum

A cozy habit tracker with a pixel-art cat that keeps you company. Check off habits, keep a daily check-in streak, log sleep, run pomodoros, and spend the fish you earn on outfits for your cat.

**[Try the live demo →](https://pleasure1347.github.io/meowmentum/demo)** (made-up data, runs entirely in your browser) · **[Windows app ↓](https://github.com/pleasure1347/meowmentum/releases/latest)**

![A short tour: checking off habits, writing the journal, mood stats and the cat shop](docs/demo.gif)

![Today: daily check-in, last night's sleep, today's pomodoros and a pinned habit](docs/screenshots/today.jpg)

| Stats | Cat & shop | Sleep |
| --- | --- | --- |
| ![Stats page with completion rates and yearly heatmaps](docs/screenshots/stats.jpg) | ![The cat page with the companion, wallet and shop](docs/screenshots/cat.jpg) | ![Sleep charts: hours per night and bedtime bars](docs/screenshots/sleep.jpg) |

## Features

- **Habits:** daily check marks, streaks and completion rates. Backfill missed days with cards, and use next-day confirmation for habits like "early bedtime".
- **Daily check-in:** a game-like streak that earns fish 🐟 and, with luck, four-leaf clovers 🍀.
- **Sleep:** log bedtime, wake-up and quality, see charts and averages, and an "early bedtime" habit ticks itself.
- **Focus:** a pomodoro timer with ambient sound, desktop notifications and pomodoro-goal habits.
- **Stats & achievements:** yearly heatmaps, trends, milestone medals and a confetti celebration.
- **Mood & journal:** a mood for each day, feelings to pick, and a short journal; the Stats page shows how mood moves with sleep, focus and habits.
- **Shop & outfits:** five cats and twelve accessories, worn everywhere the cat appears.
- **Everyday comfort:** in-app reminders, private mode (names show as `••••` until hovered), daily automatic backup to a folder, Chinese/English, light/dark themes, and works offline as an installable PWA.

## How it's built

- React 19, TypeScript, Vite, Tailwind CSS v4; Electron for the Windows app
- Local-first: all data lives in the browser (IndexedDB via Dexie). Records are sync-ready (client ids, timestamps, soft deletes) for a later Supabase sync.
- Business rules (dates, streaks, backfill, sleep nights, the fish economy) are pure functions in `src/domain/`, covered by Vitest tests.
- All art is original pixel art drawn in code; sound effects and ambient sound are synthesized with the Web Audio API.
- Accessible by design: keyboard support, screen-reader labels, data tables behind every chart, and reduced-motion support.

## Windows app

Download `Meowmentum-Setup-<version>.exe` from [Releases](https://github.com/pleasure1347/meowmentum/releases/latest). It is the same app in its own window (Electron), works offline, and can open at login. It isn't code-signed, so Windows may warn about an unknown publisher: click **More info → Run anyway**. Its data is separate from the browser version; move it with Settings → Export / Import backup.

## Run it locally

```bash
npm install
npm run dev        # development server
npm test           # unit and UI tests
npm run build      # production build in dist/
npm run desktop    # the Windows app, from the build
npm run desktop:build   # the Windows installer, in release/
```

Open `/demo` to look around with made-up data. The demo uses its own database and never touches your real records.

The showcase video is recorded from the demo by `scripts/record-demo.mjs` (headless Chrome + ffmpeg; see the comment at its top). Pushing a `v*` tag builds the Windows installer and attaches it to a GitHub Release.

## Privacy

There is no account and no server: your habits stay on your device. Backups are plain JSON files that you export yourself, or that the app writes to a folder you pick.

## Credits

Fonts: [Inter](https://github.com/rsms/inter), [Noto Sans SC](https://github.com/notofonts/noto-cjk) and [Fusion Pixel](https://github.com/TakWolf/fusion-pixel-font), all under the SIL Open Font License 1.1 (see `public/licenses/`).

## License

[MIT](LICENSE)

---

**中文简介：** Meowmentum 是一个陪你坚持的习惯追踪器：打勾、签到、记录睡眠、番茄钟、心情日记，用攒下的小鱼干给像素小猫买衣服。有网页版（可装到手机和电脑）和 Windows 安装版。数据只存在你自己的设备上。界面可以切换中文 / English。
