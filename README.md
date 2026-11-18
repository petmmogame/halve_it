# Halve It

**Can you cut it perfectly in half?**

Halve It is a daily puzzle game for Reddit. Every day there are five new shapes, the same for everyone, and you get one straight cut for each. Drag across a shape, the two halves pop apart, and you see how close you came to a perfect 50/50 split.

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

Each shape gets **one try**, and you get **one round per day**. If your drag doesn't go all the way through the shape, nothing happens and you can try again.

## Scoring

For each shape, your error is how far the bigger side is from 50%. Your score is the total error across all five shapes. **Lower is better**, and a perfect round scores 0.

## The shapes

Each day mixes different kinds of shape, and the round always gets harder as it goes:

- **Polygons, stars, blobs and block shapes** (L, T, U and plus shapes) open the round.
- **Silhouettes** you'll recognise: a heart, house, cat, ghost, cloud, fish, mushroom, pine tree, crown, raindrop, arrow, lightning bolt, Australia and Italy. The caption tells you what you're cutting.
- **Shapes with holes:** triangles, circles, squares or stars cut out of the middle. Remember the hole isn't paper.
- **Clusters** of two or three separate pieces, where your one cut has to split the total area.
- **Crescent moons**, which fool the eye the most.

The difficulty of every shape is measured, so each day runs from easy to hard. Holes never appear in the first two shapes.

## After you play

- **Your result card** shows your total, your rank among today's players, the share of players you beat, your streak, the day's average and the top three (in gold, silver and bronze).
- **Post as comment** adds your result to the post's comments, with a coloured square for each shape.
- **Challenge a friend:** type a Redditor's username to send them your score and a link to the puzzle. When they open it, they'll see who they need to beat.
- **Join the community** to get tomorrow's shapes in your feed.
- Come back to the post at any time to see your five cuts again.

## Streaks and new puzzles

A new puzzle is posted automatically every day at **00:05 UTC**, with a countdown on the result card. Play on consecutive days to build your streak. Earlier posts stay playable, but only the current day's puzzle counts towards your streak.

## For moderators

Installing Halve It posts today's puzzle in your community, and a new one follows every day. If a day's post is ever missing, choose **Halve It: post today's puzzle** from the subreddit menu (moderators only).

## Built with

Devvit Web, React, TypeScript and SVG, with Redis for results and leaderboards and a scheduled job for the daily post. Shapes are generated from the date, so everyone gets the same puzzle, and the server re-scores every cut.
