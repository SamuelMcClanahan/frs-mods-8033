Hi, this is Virat from Team 10989 (FRS Mods, the open-source extension). Thanks for being fine with the mod's checks.

Our GitHub Actions job loads rebuilt.frsim.com once a day, only when your /version build id changes, in a normal Chrome, to confirm the mod still loads. It never downloads or stores game assets in the repo, and the game's code is never redistributed. Your site now refuses it (it never reaches the game), so it can't tell us whether a game update broke the mod.

Could you allow that traffic (for example by letting a request header we send through, or the GitHub Actions IP ranges), or tell us a better way to check? If you would rather we did not run it at all, we will turn it off and only check by hand on a normal PC.
