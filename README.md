# Halve It

**Can you cut it perfectly in half?**

Halve It is a daily puzzle game for Reddit. Every day there are five new shapes, the same for everyone, and you get one straight cut for each. Drag across a shape, the two halves pop apart, and you see how close you came to a perfect 50/50 split.

**Who it's for:** anyone on Reddit who enjoys a quick daily puzzle. A round takes about a minute, and there's nothing to learn beyond "cut it in half".

**Key things to know:**

- A new puzzle is posted automatically every day at **00:05 UTC**.
- Everyone gets the same shapes each day, and each player gets one attempt.
- Posting your score as a comment, posting a challenge and joining the community are always your choice. Nothing is posted or done on your behalf unless you tap the button for it.
- Player data (cuts, results, streaks, flairs and leaderboard entries) is deleted automatically **30 days** after it was last updated.

## How to play

1. Open today's **Halve It** post and tap **Start cutting**.
2. **Drag one straight line** across the shape. Try to leave the same area on both sides.
3. Let go and the shape splits. You see the two percentages, for example **52.9 / 47.1**, and a verdict:

   | Verdict | Off by |
   | --- | --- |
   | Dead centre | less than 1 |
   | Clean cut | less than 3 |
   | A bit lopsided | less than 6 |
   | Butchered | 6 or more |

4. Tap **Next shape** and repeat for all five.

Each shape gets **one try**, and you get **one round per day**. Leave part-way and you pick up where you stopped. A drag that doesn't cross the whole shape doesn't count, so you can try again.

## Scoring

For each shape, your error is how far the bigger side is from 50%. Your score is the total error across all five shapes. **Lower is better**, and a perfect round scores 0.

## The shapes

Every day brings five shapes you'll recognise, from a library of over 500: animals, food, clothes, vehicles, buildings, tools, instruments, sports gear, hand gestures and more, plus the outlines of the USA and Australia. The caption tells you what you're cutting.

- **Five different kinds of thing a day:** never two animals of the same sort, or two vehicles.
- **No look-alikes on the same day**, so every shape feels new.
- **No repeats within a month:** a shape you've cut won't come back for at least 30 days.
- **Easy to hard:** the difficulty of every shape is measured, so each day starts gently and ends with the trickiest.

## After you play

- **Your result card** shows your total, your rank among today's players, your streak, the day's average and the top three (in gold, silver and bronze).
- **Post score as comment** posts your score **from your own account** as a reply in the pinned results thread on the post, with a coloured square for each shape. It only happens when you tap the button.
- **Play Halve It #N** takes you to the newest daily game you haven't finished. After that, **Play a player's game** opens an unplayed challenge, then **Create your own game**.
- **Join the community** to get tomorrow's shapes in your feed.
- **User Flairs** (top of the card) can be worn in the community: your streak, a perfect cut, daily wins, 2nd and 3rd places and making a challenge. Your flair only changes when you tap one; a worn streak or win count then keeps itself up to date.
- **Report a problem** opens a message to the community's moderators.

## Make your own challenge

Tap **Create** on the result card and draw five shapes of your own: drag loops on the mat (overlaps merge, crossings are fine), and each shape is checked so it can be cut fairly. **Post game** posts your challenge **from your own account** as "Halve It challenge by u/yourname", with its own leaderboard. One challenge a day; challenges end after 30 days.

If a challenge is inappropriate, tap **Report this challenge**. After more than three players report it, it goes to the community's moderators.

## Streaks and new puzzles

A new puzzle is posted every day at **00:05 UTC**. Play on consecutive days to build your streak. Earlier posts stay playable, but only the current day's puzzle counts towards your streak.

## For moderators

**Installing:** add Halve It to your community from its app page. Installing (or updating) posts today's puzzle straight away, and a new one follows every day at 00:05 UTC, with no settings to configure.

**Each daily post** gets a pinned comment, "Share your Halve It results here!"; players' score comments reply to it.

**If a day's post is missing** or was deleted, choose **Halve It: post today's puzzle** from the subreddit's "…" menu. Only moderators see it; it never posts duplicates.

**Flairs:** upload the emoji in `assets/brand/emoji` under their file names, then choose **Halve It: set up user flairs** from the "…" menu. Create post flairs named "Official Game" and "User Creation"; daily posts and challenges get them automatically.

**Reports:** "Report a problem" in the game sends a message to your community's modmail. Player challenges have "Report this challenge" instead: from the fourth player's report on, each reaches your mod queue.

**Data:** player data expires 30 days after it was last updated; challenges and their reports, 30 days after posting. Deleting a puzzle post deletes what the app stored about it. Each day’s five shapes are kept so past puzzles never change; they hold no player data.

## Built with

Devvit Web, React, TypeScript and SVG, with Redis for results and leaderboards and a scheduled job for the daily post.

**Credits:** object outlines are traced from Noto Emoji by Google (Apache License 2.0; see THIRD_PARTY_NOTICES.md). Country outlines come from Natural Earth (public domain).
