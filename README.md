# Halve It

**Can you cut it perfectly in half?**

Halve It is a daily puzzle game for Reddit. Every day there are five new shapes, the same for everyone, and you get one straight cut for each. Drag across a shape, the two halves pop apart, and you see how close you came to a perfect 50/50 split.

**Who it's for:** anyone on Reddit who enjoys a quick daily puzzle. A round takes about a minute, and there's nothing to learn beyond "cut it in half". It's built for communities that want a daily game for their members to compete on together.

**Key things to know:**

- A new puzzle is posted automatically every day at **00:05 UTC**. There is nothing to set up.
- Everyone gets the same shapes each day, and each player gets one attempt.
- Posting your score as a comment and joining the community are always your choice. Nothing is posted or done on your behalf unless you tap the button for it.
- Player data (cuts, results, streaks and leaderboard entries) is deleted automatically **30 days** after it was last updated.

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

Each shape gets **one try**, and you get **one round per day**. Leave part-way and you pick up where you stopped. If your drag doesn't go all the way through the shape, nothing happens and you can try again.

## Scoring

For each shape, your error is how far the bigger side is from 50%. Your score is the total error across all five shapes. **Lower is better**, and a perfect round scores 0.

## The shapes

Each day mixes different kinds of shape, and the round always gets harder as it goes:

- **Polygons, stars, blobs and block shapes** (L, T, U and plus shapes), plus **combs** and **spirals**.
- **One silhouette every day** from a library of 51 you'll recognise: countries and states (Australia, Africa, South America, India, the USA, Texas, Florida, France, Great Britain, Italy, Spain and Portugal), nature (trees, a cactus, a maple leaf, fruit, a flower), animals (a cat, rabbit, whale, turtle, butterfly, bird, duck), everyday objects (a key, bell, guitar, teapot, umbrella, rocket, light bulb) and food (pizza, ice cream, a strawberry). The caption tells you what you're cutting.
- **Shapes with holes:** triangles, circles, squares or stars cut out of the middle. Remember the hole isn't paper.
- **Clusters** of two or three separate pieces, where your one cut has to split the total area.
- **Crescent moons**, which fool the eye the most.

The difficulty of every shape is measured, so each day runs from easy to hard. Holes never appear in the first two shapes. The first and last shapes never repeat the day before's, and the same silhouette won't come back for at least two weeks.

## After you play

- **Your result card** shows your total, your rank among today's players, the share of players you beat, your streak, the day's average and the top three (in gold, silver and bronze).
- **Post score as comment** posts your score **from your own account** as a reply in the pinned results thread on the post, with a coloured square for each shape. It only happens when you tap the button.
- **Challenge a friend** gives you a link to the puzzle, with your score if you like, to copy and send to a friend however you want.
- **Join the community** to get tomorrow's shapes in your feed.
- **Report a problem** (on the post, and next to the countdown on the result screen) opens a message to the community's moderators.
- The post itself shows your result card once you've played, so the buttons are right there in the feed.

## Streaks and new puzzles

A new puzzle is posted automatically every day at **00:05 UTC**, with a countdown on the result card. Play on consecutive days to build your streak. Earlier posts stay playable, but only the current day's puzzle counts towards your streak.

## For moderators

**Installing:** add Halve It to your community from its app page. Installing (or updating) posts today's puzzle straight away, and a new one follows every day at 00:05 UTC. There are no settings to configure.

**Each daily post** gets a pinned comment from the app, "Share your Halve It results here!", and players' score comments are posted as replies to it.

**If a day's post is missing** or was deleted, choose **Halve It: post today's puzzle** from the subreddit's "…" menu. Only moderators see this option, and it never creates a duplicate.

**Reports:** "Report a problem" in the game sends a message to your community's modmail.

**Data:** cuts, results, streaks and leaderboard entries expire 30 days after they were last updated. When a puzzle post is deleted, what the app stored about that post is deleted too. Each day’s five shapes are kept so past puzzles never change; they are the same for everyone and hold no player data.

## Built with

Devvit Web, React, TypeScript and SVG, with Redis for results and leaderboards and a scheduled job for the daily post. Each day’s shapes are generated once on the server and saved, so everyone gets the same puzzle, and the server re-scores every cut.
