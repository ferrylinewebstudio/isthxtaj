# isthxtaj.com

This repository is the whole website for isthxtaj.com. The site is one file, `index.html`. Any change you save here goes live on isthxtaj.com in about a minute.

## How to make a change

1. Open `index.html` in this repository.
2. Click the pencil icon (Edit) at the top right of the file.
3. Press Ctrl+F (Cmd+F on a Mac) and search for the words you want to change.
4. Change only the words between the tags. For example, in `<h3>Mixing</h3>`, change only `Mixing`. Leave the `< >` parts alone.
5. Click **Commit changes**, then **Commit changes** again.
6. Wait about a minute, then refresh isthxtaj.com. If it hasn't changed yet, do a hard refresh (Ctrl+Shift+R, or Cmd+Shift+R on a Mac).

If something breaks, open the **History** of `index.html`, find the last version that worked, and restore it. Nothing is ever lost.

## Where things are

| What | Search for |
|---|---|
| Browser tab title and Google listing | `<title>` and `<meta name="description"` (near the top) |
| Text under your name | `Check out some of` |
| Service prices | `$50 / hour`, `$275` and the other prices in the Services section |
| Prices in the booking form | `+ session time` (keep them the same as the Services section) |
| Phone number | `929` (appears in several places: change every one) |
| Email | `isthxtaj@gmail.com` (several places) |
| Booking days and hours | `Booking rules` (the line under it sets the hours: `[10,23]` = 10 AM to 11 PM on weekends, `[20,23]` = 8 PM to 11 PM on weekdays) |
| Main colors | `--p:` (main purple) and `--p2:` (light purple) on line 17 |
| Footer | `<footer>` |

The song lists and the bottom player are built from Apple Music and SoundCloud IDs, so they're harder to edit by hand. Swapping songs is the one change worth asking for help with.

## Domain

isthxtaj.com is registered at Porkbun. The site is hosted for free on GitHub Pages (Settings > Pages in this repository). Don't delete or edit the file named `CNAME`: it keeps the site connected to isthxtaj.com.

Site by Ferryline Web Studio · ferrylinewebstudio@gmail.com

## Automatic catalog updates

The **Refresh music and video** workflow runs at 00:17, 06:17, 12:17 and 18:17 UTC, subject to GitHub scheduling delays. To refresh sooner, select Actions → Refresh music and video → Run workflow on main. GitHub can disable scheduled workflows after 60 days of inactivity in public repositories. Re-enable the workflow in Actions if needed.

The generated listings in index.html come from scripts/sync.py. Edit the source URLs or artist ID there when changing accounts. Apple playlist URLs come from the playlist cover links. Keep the section markup and the single-line DB and LISTS declarations intact when updating the design.

* Apple US artist lookup supplies six songs by release date, including songs from albums. The two public Apple playlists keep their own order. If Apple returns only part of a playlist the previous list is kept.
* SoundCloud supplies public Spotlight pins in profile order. The first pin is featured. Exact title matches by isthxtaj? in the Apple data use Apple previews. Other pins use SoundCloud’s Widget API for 30-second clips in the same preview controls. Their meters follow SoundCloud waveform peaks. Apple songs without previews link to Apple Music.
* The main YouTube channel supplies its latest video, excluding Shorts identified by their URLs. Titles determine the label and short description. Unrecognized titles use “Latest upload”.
* Check the run log for warnings. If a public source fails, its previous listing stays visible and the other sources can still update. The workflow commits only changed HTML and requests a GitHub Pages rebuild.

## Client booking emails

Worker v5 reads plain text from the public `booking-emails.json` on GitHub Pages. Edit `received` for the initial acknowledgment. Other keys control the two approval amounts, proposed dates, declines, and deposit or full-payment confirmations. Keep the existing field names. Use \n for line breaks and {total} for the formatted price in the approval body. Leave links, markup, personal information and secrets out of this public file.

After a Pages build and cache refresh, new messages use the updated wording. Saved retries keep the original message. Missing or invalid templates fall back to wording bundled with the Worker. Sender, links, booking summaries and payment rules remain server-side.
