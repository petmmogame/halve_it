// Writes devvit.dev.json for playtests: the production devvit.json plus the
// moderator testing tools from tools/testing-menu.json. Playtests only install
// on the test subreddit (r/halve_it_dev), so the testing tools never reach
// r/halve_it or any other community.
import { readFileSync, writeFileSync } from 'node:fs';

const config = JSON.parse(readFileSync('devvit.json', 'utf8'));
const testing = JSON.parse(readFileSync('tools/testing-menu.json', 'utf8'));
config.menu.items = [...config.menu.items, ...testing];
writeFileSync('devvit.dev.json', `${JSON.stringify(config, null, 2)}\n`);
console.log(`devvit.dev.json written with ${testing.length} testing menu items`);
