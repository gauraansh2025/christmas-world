# Christmas World

A 3D open-world winter game built from scratch with **Three.js (WebGL2)**, **TypeScript**, and **Vite**.

## Download & Play

- **Fastest (No Install):** Open [`christmas-world.html`](https://github.com/gauraansh2025/christmas-world/blob/main/christmas-world.html), click the **Download raw file** button, and open it directly in Chrome, Edge, or Firefox.
- **Built Archive:** Open [`christmas-world-playable.zip`](https://github.com/gauraansh2025/christmas-world/blob/main/christmas-world-playable.zip), download, extract, and serve locally (`python3 -m http.server 8000`).
- **Source Code:** Click **Code → Download ZIP** (or clone this repo), then run:
  ```bash
  npm install
  npm run dev
  ```

## Using Your Exact Player Character & SUV Models

1. **In-Game Import (No Editing Needed):** Click **Import Your Character & SUV Models** on the Main Menu (or Pause → Import 3D Models) and select your `.glb`, `.gltf`, `.fbx`, or `.obj` files.
2. **Startup Auto-Load:** Place your files at:
   - `public/models/player.glb` (`.gltf`, `.fbx`, `.obj` supported)
   - `public/models/suv.glb` (`.gltf`, `.fbx`, `.obj` supported)

## Features Included

- **Snowy Open World:** Central Town Square with giant 16m Christmas tree, Christmas Market, Residential Neighborhood with 3 walk-in furnished interiors, Winter Gazebo Garden, Parking Areas, Pine Forest, Frozen Lake with pier, Arched Christmas Bridge, and Mountain Viewpoint overlook.
- **Player & SUV Physics:** Third-person movement (walk/run/jump), footprints & tyre tracks, enter/exit SUV (`F`), steering/braking/suspension/wheel rotation, headlights (`L`), brake lights, reverse lights, and speedometer.
- **Living World AI:** Winter-clad NPCs on sidewalks & groups, AI traffic (sedans, SUVs, hatchbacks, vans) with synced traffic lights & collision avoidance.
- **Santa Claus Gift System:** Roaming Santa who waves, gifts NPCs, approaches the player, delivers a special gift with full-screen `"MERRY CHRISTMAS!"` notification, and updates the Gift Inventory (`I`).
- **Indian Chaiwala Stall:** Illuminated `CHAIWALA` roadside tea stall with kettle, stove flame, rising steam, glasses, milk cans, and `PRESS E TO DRINK CHAI` sequence awarding **FREE chai (`₹0`)**.
- **Atmosphere & Graphics:** Morning / Afternoon / Sunset / Night, Light Snow / Heavy Snow / Fog / Blizzard, Low / Medium / High / Ultra presets, procedural PBR textures, dynamic shadows, optional bloom, and Web Audio soundscape.

## Controls

| Key | Action |
|-----|--------|
| `WASD` / Arrows | Move / Drive |
| `Shift` | Sprint |
| `Space` | Jump / Brake |
| `F` | Enter / Exit SUV |
| `E` | Drink Free Chai / Interact |
| `L` | Toggle SUV Headlights |
| `I` | Gift Inventory |
| `M` | Fullscreen Map |
| `O` | Settings |
| `Esc` | Pause |
| Mouse Drag / Wheel | Orbit Camera / Zoom |
