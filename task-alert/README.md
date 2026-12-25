# Task Alert

A Chrome extension that alerts you when a new task appears on a Handshake page you have open. It reads the page text only. It never clicks, claims or books anything, and it does not need your password.

## Install

1. Unzip the folder somewhere permanent.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `task-alert` folder.
4. Reload any Handshake tabs that were already open.

## Set up

1. Open the Handshake page where tasks show up and click the Task Alert icon.
2. Enter the text a task shows, such as its button label. The starting phrases are guesses. If the page has a message when there are no tasks, enter that under **Or when this text disappears**.
3. Click **Watch this page**, then **Send test alert**.
4. For phone alerts, install the [ntfy](https://ntfy.sh) app, tick the phone box and subscribe to the name shown.

Keep the tab open, stay signed in and keep the computer awake. The badge shows **ON** while it is watching. It shows **!** and warns you once if it has not been able to read the page for about three minutes.

## Good to know

- **Refresh is off by default.** Without it, you only get alerts if Handshake updates the page by itself. Ask Handshake whether automatic refreshing is allowed before turning it on. It pauses while you are using the page and for 10 minutes after an alert.
- **Phone alerts go through ntfy.sh**, a third-party service. They contain a generic message with no account details or link.
- **Text already on the page** when you start watching does not trigger an alert.

## Tests

```bash
node --test test/*.test.js
```

The browser test needs Playwright and uses a fake page, not the real Handshake site.
