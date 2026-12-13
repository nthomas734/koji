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

`GET /api/alarms?k=<token>&trip=<slug>[&part=<key>][&day=tomorrow|today|YYYY-MM-DD]`

`day=2027-02-13` names a trip day outright, for trying the automation before the trip.

Plain ASCII text. One alarm a day, the wake-up (out-the-door and leave-by
moments are pushes, not alarms), as one line: the time in 24-hour `HH:mm`, a space, the label.

```
06:00 Wake up - out the door 7:00 - koji
```

The **set it →** link carries the same lines on one line with `;` between them.
The first version used a tab and a middle dot; on the iPhone the Shortcut ran
and set nothing, so the text is now plain (2026-12-10).

- `day` defaults to `tomorrow`, which is what the 9pm automation wants.
- An empty answer means nothing to set (not a trip day, or no out-the-door time).
- Get the link from **/admin/bookings → Alarms on your iPhone → Copy alarms link**.
  It carries a private key (an HMAC of the admin password, like the bookings
  calendar feed); changing the password changes the link.
- `&part=together` gives a part's days only, e.g. for Dez's phone.

## 1. The Shortcut "koji alarms"

It must be named exactly `koji alarms`: the trip page's link calls it by name.
Seven actions, in this order (as they read in the editor):

1. **Get text from** Shortcut Input
2. **Replace** `;` with a line break in that text
3. **Split** the result by New Lines
4. **Repeat with each** item in Split Text
5. **Match** `^(\d\d:\d\d)\s+(.*)$` in Repeat Item
6. **Get Group At Index** 1 in Matches (the time), and again for index 2 (the label)
7. **Add Alarm** (reads "Create an Alarm for … called …"): time = the first
   group, name = the second. End Repeat.

Before step 1, two actions clear what koji set earlier: **Find Alarms** where
Label contains `koji`, then **Delete Alarms** (those). Every label koji sends
ends ` - koji`, so his own alarms are never touched. These two were added on
the phone, not in the imported file.

A line that doesn't match leaves the alarm with no time, and the Shortcut then
stops to ask for one: that is the sign the text arrived changed.

It was built as a file and imported, not by hand (a copy for AirDrop is kept
outside the repo). The alarm's time must be stored as text holding the
variable; stored as a bare variable it imports empty.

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

## What was tested

On a Mac (macOS 15.7, 2026-12-10): the Shortcut, run through a
`shortcuts://run-shortcut?...&input=text&text=…` link, made the right alarms
with the right labels from both shapes of text (one line with `;`, and lines
with tabs). Feeding it a file from the `shortcuts` command line hangs; that is
the test harness, not the Shortcut.

Not proven until tried on the iPhone, which runs a much newer system:

- that the Shortcut imports and runs the same there;
- whether Add Alarm runs without a prompt from a Time of Day automation;
- alarms made this way pile up: nothing deletes old ones (they don't repeat,
  but they stay in the list until removed).
