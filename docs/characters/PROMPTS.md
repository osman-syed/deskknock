# Making a DeskKnock character in Gemini

Each character is one square image: a 3×3 grid of 9 poses on solid green. `c01` (Navy hoodie) is the pilot. The table below gives descriptions for `c02`–`c25`.

## Steps

1. Open Google Gemini and choose **Images**. Set the aspect ratio to **1:1**.
2. Paste the **base prompt** below, replacing `{DESCRIPTION}` with a row from the table. Generate until you like the face. This is the base image.
3. In the same chat (or a new one), attach the base image and paste the **sheet prompt**. Generate until all 9 cells look right.
4. Download the sheet as PNG and save it to `art/sheets/<id>.png` (the `art/` folder is git-ignored).
5. Run `npm run import-character -- art/sheets/<id>.png <id> --label "<label>"`.
6. Fix any validation error (see below) by regenerating the sheet, then re-run. Commit `resources/characters/`.

### Validation errors

| Message | Meaning |
|---|---|
| `cell N (<frame>) is empty` | Almost nothing in that cell. Gemini skipped a pose or the grid is not 3×3. Regenerate. |
| `cell N (<frame>) touches the edge — is the grid 3×3?` | The figure runs into the cell border: wrong grid, or the figure is too large. Regenerate. |
| `cell N (<frame>) background isn't solid green` | The top-left of that cell is not flat #00FF00 (gradient, border line or label). Regenerate. |
| `head positions differ too much (cell N)` | The head in that cell sits much higher or lower than in the others. Regenerate. |

## Base prompt

```
Create a 3D animated-movie style character render (Pixar-like): soft studio lighting, smooth stylized skin, large expressive eyes, friendly proportions. Character: {DESCRIPTION}. Framing: waist-up, centred, facing the camera, head fully in frame with space above it, both hands visible. Background: solid flat bright green (#00FF00), no gradient, no shadow, no floor, no text. Square 1:1 image. Pose: standing relaxed, arms at sides, gentle friendly smile.
```

## Sheet prompt (attach the base image)

```
Using the attached character as reference (same face, hair, skin, outfit, same Pixar-like 3D style and lighting), create ONE square image: a 3×3 grid of 9 equal square cells showing this same character waist-up, facing the camera, same size and position in every cell. Solid flat bright green (#00FF00) background everywhere, no borders, no gaps, no labels, no text. Cells, left to right, top to bottom: 1. relaxed, gentle smile, arms down 2. same as 1 but eyes closed (blinking) 3. waving with right hand raised, hand tilted clearly to the LEFT about 20°, big smile 4. same as 3 but hand tilted clearly to the RIGHT about 20° 5. holding a white coffee mug with both hands, content smile 6. yawning, one hand over mouth, eyes shut 7. palms pressed together in front of chest, hopeful eyebrows 8. thumbs up with right hand, winking 9. index finger raised in a "one second" gesture, apologetic smile
```

## Characters

Descriptions are invented people, not real ones, and all outfits are office-appropriate.

| id | label | description |
|---|---|---|
| c02 | Red blazer | woman in her late 20s, light olive skin, shoulder-length wavy chestnut hair, a tailored red blazer over a white top |
| c03 | Green hijab | woman in her 30s, medium brown skin, a sage-green hijab, round glasses, a cream knit sweater |
| c04 | Grey suit | man in his 40s, fair skin, short brown hair, a neat short beard, a charcoal grey suit with a white shirt |
| c05 | Yellow cardigan | woman in her early 20s, deep brown skin, voluminous natural curls, a mustard-yellow cardigan over a white tee |
| c06 | Plaid shirt | man in his 30s, tan skin, black hair in a side part, a blue plaid button-up shirt |
| c07 | Silver bob | woman in her 50s, fair skin, a silver-grey bob, rectangular glasses, a teal blouse |
| c08 | Denim jacket | man in his late 20s, dark brown skin, a short fade haircut, a light denim jacket over a white tee |
| c09 | Lavender blouse | woman in her 40s, East Asian, light skin, long straight black hair, a lavender silk blouse |
| c10 | Burgundy sweater | man in his 50s, olive skin, grey-streaked hair and a full grey beard, a burgundy crew-neck sweater |
| c11 | Navy hijab | woman in her late 20s, light brown skin, a navy hijab, a beige trench-style jacket over a white shirt |
| c12 | Orange tee | man in his early 20s, light brown skin, messy dark curls, a rust-orange t-shirt |
| c13 | Polka dots | woman in her 30s, very fair skin, a red-blonde ponytail with freckles, a white blouse with small navy polka dots |
| c14 | Black turtleneck | man in his 30s, East Asian, light tan skin, short black hair, round black glasses, a black turtleneck |
| c15 | Pink shirt | woman in her 50s, dark brown skin, short cropped grey-black natural hair, a soft pink shirt with a thin gold necklace |
| c16 | Brown vest | man in his 40s, medium tan skin, wavy dark brown hair slicked back, a trimmed black beard, a brown waistcoat over a cream shirt |
| c17 | Mint cardigan | woman in her early 30s, brown skin, long braids tied back, a mint-green cardigan over a grey top |
| c18 | White shirt | man in his 20s, very fair skin, blond hair with a messy fringe, a crisp white shirt with the sleeves rolled |
| c19 | Teal blazer | woman in her 40s, medium olive skin, dark curly hair in a bun, large tortoiseshell glasses, a teal blazer |
| c20 | Olive jacket | man in his 50s, brown skin, a shaved head, a salt-and-pepper goatee, an olive-green zip jacket over a grey tee |
| c21 | Coral top | woman in her late 20s, tan skin, long wavy auburn hair, a coral short-sleeve top |
| c22 | Striped tee | man in his 30s, deep dark skin, short twists, a navy and white striped long-sleeve tee |
| c23 | Plum dress | woman in her 30s, light skin, a sleek dark brown bob with a fringe, a plum knit dress with a collar |
| c24 | Beige coat | man in his 40s, South Asian, medium brown skin, short black hair with grey temples, thin metal glasses, a beige jacket over a blue shirt |
| c25 | Mustard hoodie | man in his early 20s, light skin, long straight platinum-blonde hair tied in a half bun, a mustard-yellow hoodie |

## Private characters (team build only)

Characters based on existing franchises (Marvel, anime, ...) must never be committed: the repo is public. Import them into the git-ignored `resources/characters-private/` instead, with ids starting `p-`:

    npm run import-character -- art/sheets/p-ironman.png p-ironman --label "Iron Man" --out resources/characters-private

`npm run dist` merges them into the `.deb` (`scripts/stage-characters.mjs`). Share that `.deb` only within the team. For the base prompt, replace `{DESCRIPTION}` with the character's name plus a short look description (for example `Iron Man: red-and-gold armour, helmet off, Tony-style goatee`); keep the same Pixar-like style so they match the cast.

A character that wears green (green hair, a green outfit) would get cut out by the green key. Generate it on solid magenta (#FF00FF) instead: in both prompts replace `bright green (#00FF00)` with `bright magenta (#FF00FF)`, and import with `--bg magenta`.
