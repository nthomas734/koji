# Alarms in the iPhone Clock app

koji can't make alarms itself: a web page has no way into the Clock app. The
Shortcuts app can, so koji hands Shortcuts the times as plain text and one
Shortcut turns each line into an alarm.

Two ways in, one Shortcut:

1. **Every night at 9pm, by itself.** A personal automation fetches tomorrow's
   alarms from koji and runs the Shortcut.
2. **By hand from the trip page.** Signed in, each day's "Out the door" block
   has **set it →** under the alarm time. It opens the same Shortcut with that
   day's lines already in it.

## What koji sends

`GET /api/alarms?k=<token>&trip=<slug>[&part=<key>][&day=tomorrow|today]`

Plain text, one alarm per line: the time in 24-hour `HH:mm`, a tab, the label.

```
06:00	Wake up · out the door 7:00
06:45	Out the door in 15
07:00	Leave in 15 · Train from Kurashiki 7:32am
16:15	Leave in 15 · Ferry home 5:35pm
```

- `day` defaults to `tomorrow`, which is what the 9pm automation wants.
- An empty answer means nothing to set (not a trip day, or no out-the-door time).
- Get the link from **/admin/bookings → Alarms on your iPhone → Copy alarms link**.
  It carries a private key (an HMAC of the admin password, like the bookings
  calendar feed); changing the password changes the link.
- `&part=together` gives a part's days only, e.g. for Dez's phone.

## 1. Build the Shortcut "koji alarms"

In the Shortcuts app, **+** for a new shortcut. Name it exactly `koji alarms`
(lower case, one space): the trip page's link calls it by that name.

1. At the top of the editor, tap the input line ("Receive … input from") and
   set it to receive **Text**. "If there's no input": **Stop and Respond** or
   **Continue**, either is fine. (The automation and the link both pass text in.)
2. Add **Split Text**. Split **Shortcut Input** by **New Lines**.
3. Add **Repeat with Each** item in **Split Text**.
4. Inside the repeat:
   1. Add **Split Text**. Split **Repeat Item** by **Custom**, and type a
      tab into the custom field. (On iPhone a tab is hard to type: copy one from
      a note, or use **Replace Text** first to replace the tab with ` | ` and
      split by ` | `. Either works; the label never contains a tab.)
   2. Add **Get Item from List**: **First Item** of the inner **Split Text**.
      This is the time, `06:00`.
   3. Add **Get Item from List**: **Last Item** of the inner **Split Text**.
      This is the label.
   4. Add **Create Alarm** (Clock). Time: the first item (tap the time field,
      choose the variable). Label: the last item. Leave Repeat off.
5. End Repeat. Done.

Test it from the trip page: sign in, open a trip day with an out-the-door time,
tap **set it →**. iOS asks once to let koji run a shortcut, and Create Alarm
may ask once for permission to change alarms.

## 2. The 9pm automation

Shortcuts → **Automation** → **+** → **Time of Day**.

1. **9:00 PM**, **Daily**. Choose **Run Immediately** (not "Run After
   Confirmation"), and turn off **Notify When Run** if you like.
2. New blank automation. Add **Get Contents of URL**, with the alarms link from
   /admin/bookings (method GET).
3. Add **Run Shortcut**: **koji alarms**, input **Contents of URL**.

That's all: when the trip isn't on tomorrow, the page is empty and nothing is
made. While travelling, the phone's 9pm follows the phone's clock, and the
link picks "tomorrow" by each trip day's own zone, so it works on Tokyo time.

## Not tested

None of this was run on a phone: Shortcuts can't be driven from the machine
koji is built on. Checked: the feed's output and token, the `shortcuts://`
link the page builds (both in the dev server and against Japan 2027's Thu
Feb 18). Unproven until tried on the iPhone:

- that `shortcuts://run-shortcut?name=koji%20alarms&input=text&text=…`
  passes multi-line text with tabs through intact (iOS has been known to
  mangle `%0A`; if it does, the label lands in the time field and Create Alarm
  fails);
- the exact action names and menus above, written from Shortcuts as of iOS 17/18;
- whether Create Alarm runs without a prompt from a Time of Day automation;
- that alarms made this way pile up: the Shortcut never deletes old ones, so
  each night adds new alarms (yesterday's don't repeat, but they stay in the
  list until removed).
