# Providing Your Exact Player Character & SUV 3D Assets

Christmas World is built with a dedicated **Exact Asset Loader** (`src/entities/ModelImporter.ts`).
No generic model permanently replaces your assets — drop your own files in either way:

## Option 1: Place directly in `public/models/` (Recommended for permanent build)
- Player character: `public/models/player.glb` (also auto-checks `.gltf`, `.fbx`, `.obj`)
- Player SUV: `public/models/suv.glb` (also auto-checks `.gltf`, `.fbx`, `.obj`)

On startup, the game automatically loads them, normalizes scale/grounding, extracts embedded animation clips (`idle`, `walk`, `run`, `jump`, `wave`, `interact`) if present, detects SUV wheel meshes by name/position (`wheel`, `tyre`, `tire`, `rim`), and fits headlight/brake/reverse lights and colliders.

## Option 2: Live In-Game Import (Instant Drag & Drop / File Picker)
Open the **Main Menu → Import 3D Assets** (or **Pause → Settings → 3D Assets**) and choose your `.glb`, `.gltf`, `.fbx`, or `.obj` files for:
- Player Character Model
- SUV Vehicle Model

The game swaps them into the live 3D scene immediately with zero reload!
