How the real models in `src/assets/00_models.js` were prepared (2026-12-22/23). Only needed again to change a model. Everything is CC0, no login.
Work in a scratch folder S with the downloads in `S/dl/` and these scripts in `S/pack/` (`npm install` there; Python needs numpy, scipy, Pillow, xatlas):
Since 2026-12-23 only the movement, props and scanned surfaces are used: the downloaded soldier and guns were taken out again, their scripts are kept for reference.
- soldier ("Sci-Fi Soldier", Grab3D) and movement (Universal Animation Library, Quaternius): `clips.mjs S`, `low.mjs S`, `bake.py`, `paint2.py`
- guns (3dmodelscc0): `guns.mjs S`, `guntex.py S`
- props and scanned surfaces (Poly Haven): `ph.py OUT 1k old_military_crate power_box_01 concrete_road_barrier_02`, `phtex.py OUT 2k green_metal_rust hangar_concrete_floor`, `props.mjs PROPS_DIR`, `surf.py SCANS_DIR PROPS_DIR out/tex`
Then `python3 tools/models/models.py S/pack/out` writes `src/assets/00_models.js`.
