# Decision log

The main choices behind this game, why they were made, and what each one costs.

## Technology

| Decision | Alternatives | Why | Trade-off |
| --- | --- | --- | --- |
| Run in the browser | Native app, Unity | One link works on laptop and phone, nothing to install | Less graphics power than a native game |
| JavaScript | Python through Pyodide | Browsers run it directly, with no extra runtime to download | No static type checks |
| Three.js | Raw WebGL, a full game engine | Handles cameras, lights, bones and shadows while staying small | Game loop and collisions had to be written |
| Plain scripts for game files | ES modules with a build step | Edit a file and reload | Files share global names and depend on load order |
| Own collision checks | Physics library | Only box overlap on three axes is needed | No realistic physics |
| Fixed steps of about 1/60 s | One update per frame | Stops the runner passing through thin barriers on slow frames | Slightly more work on slow devices |

## Game design

| Decision | Why | Trade-off |
| --- | --- | --- |
| The player is the only one who plays (no AI player) | The goal is a game to play | No demo or training mode |
| One realistic runner, new outfits instead of a cast | Consistent, believable look | Less variety |
| Indian bazaar street first, then Tokyo, beach and night market | A setting with its own character | Each place needs its own models |
| No writing on street signs | Cleaner street | Barriers rely on arrows and colour |
| Runner stays still and the street moves | Positions stay small and simple | Everything else must be moved each frame |
| Random scenes with rules instead of hand-made levels | Endless play that stays beatable | Less authored variety |
| Shop uses in-game coins only | No real payments to handle | No revenue |
| Phones run 1.65 times faster than laptops | A narrow screen feels slower | Phone and laptop scores are not directly comparable |

## Graphics and performance

| Decision | Why | Trade-off |
| --- | --- | --- |
| Build the street in code, use photos for some surfaces | Small download, full control | More code than loading finished models |
| Use MakeHuman data for the runner | A realistic body that is public domain | Needs a conversion script |
| Animate with code | No motion files to download or license | Less lifelike than motion capture |
| Automatic graphics levels | Phones and laptops differ widely | Slower devices get a softer picture |
| Sounds generated with Web Audio | No audio files | Simpler sound than recordings |

## Data and hosting

| Decision | Why | Trade-off |
| --- | --- | --- |
| Save progress in localStorage | No accounts or server | Stays on one device and can be edited by the player |
| Host on GitHub Pages | Free static hosting from the repository | Cannot run server code |
| Service worker for offline play | Fast repeat visits, works without internet | The cache version must be raised when big files change |
| Leaderboard left for later | It needs a server that can check scores | No competition between players yet |
