# Jurtu GT3 | Race Weekend

Open **Jurtu-GT3.html** for the standard game, or **Jurtu-GT3-Chromebook.html** for the lighter version. Both include offline AI races and time trials. Speech is disabled in both builds. Optional captions are under Settings → Race messages.

See the [career guide](Career%20Guide.md) for championship rules, rivalry, the Harbour night circuit, endurance events and local saves.

## Garage and controls

- Garage → Showroom opens the inspection view. Drag to orbit, scroll to zoom, and try Doors, Engine bay and Hold to rev.
- C cycles Chase, Cockpit, Bonnet and Helmet. Cockpit and Helmet show hands following the wheel.
- W accelerates. S brakes and then reverses. Space brakes. A and D steer.
- H toggles the wiper. M toggles game sound. L toggles the racing line. N toggles names.
- Skip a race introduction with Space. P pauses an offline session. R restarts it. Esc returns to the lobby.
- V opens replay. Private races support replay after you finish.

## Race strategy

Set your initial fuel in Setup. Fuel adds weight and burns with engine load. B requests a stop. T cycles your next tyres and requests a stop. Enter on the right before the start line, slow to 60 km/h and stop in the marked service area. Wait for service to complete. The stop refills to your starting amount, replaces tyres and repairs mechanical and body damage. Refuel before reaching zero.

Offline incidents can trigger yellow flags or a safety car. Avoid overtaking until green. Pit speeding, cutting corners and passing under yellow can each cost five seconds. Three track limits warnings cost three seconds. Time penalties affect the final order.

After finishing, select Stats for lap comparisons and stint data. Podium unlocks after everyone finishes or retires.

## Private races for 2–8 drivers

1. On the Mac, double-click **Host Jurtu GT3.command**. Keep its Terminal window open. It starts a Node.js server on port 8787 and opens the game. The launcher uses Node from the shell or the installed ChatGPT app.
2. Friends on the same network open the address printed beside **Friends** in Terminal. Chromebook drivers can add **/lite** to the address. The address beginning with 127.0.0.1 only works on the host Mac.
3. Each driver picks a car in Garage, then selects Event → Private multiplayer. The host picks the laps, weather and time of day. Choose a driver name, leave the code empty and press Host / Join Room.
4. Share the room code with the other drivers. They enter it on the same server and press Host / Join Room. Once at least two drivers are in the room, the host starts the race. The countdown waits for drivers to load.
5. Keep the game window active. A driver who leaves or disconnects for 30 seconds is classified DNF. Esc leaves the room. Press Control-C in Terminal to stop hosting.

Private races use human drivers only. The server synchronizes the grid, positions, race clock and finish times. Driving physics run in each browser, so contact can differ between clients. The AI safety car is offline only. Rooms are designed for friendly races and do not provide competitive anti-cheat or public matchmaking.

## Hosting beyond the local network

The game includes the server code. No internet service has been deployed. For a shared internet host, keep both HTML files alongside the drive folder containing server.cjs. Run `node drive/server.cjs` on a Node.js host behind an HTTPS reverse proxy to 127.0.0.1:8787. Preserve the original Host header and forward /, /lite and /room to the same process. Set PORT to change the port. Room data is in memory and clears on restart.
