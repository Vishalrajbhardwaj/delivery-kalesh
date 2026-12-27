# Delivery Kalesh 🛵📦

Ek parcel, chhe rider, zero tameez. A low-poly 3D scooter delivery brawl (Three.js + vanilla JS).

## Chalane ka tareeka
Node.js 20.19+ (ya 22.12+) chahiye.

    npm install
    npm run dev

Browser khud khul jayega (usually http://localhost:5173).

    npm run build   # dist/ banata hai, plus ek single file: dist/delivery-kalesh.html
    npm test        # bina browser ke saare routes par bot matches

## Controls
| Key | Kaam |
|---|---|
| W / S | Gas / brake, reverse |
| A / D | Left / right (arrow keys bhi) |
| Shift | Drift |
| Space | Punch. Parcel tumhare paas ho to 0.5s daba ke rakho = throw |
| F | Snatch: paas wale carrier se seedha parcel chheeno (6s cooldown) |
| H | Horn: gaay hatao |
| M | Sound on/off |
| L | Road lock on/off (on = scooter road se bahar nahi jata, aur steer chhodne par road ke saath chalta hai) |
| E | Papa Ki Pari (6s traffic aur riders ke aar-paar) |
| V | Camera zoom |
| B | Auto-brake on/off |
| P / Esc | Pause |

Phone par on-screen buttons aa jaate hain.

## Rules
- **Race:** jo pehle parcel green zone tak pahunchaye. 3 minute mein delivery na ho to sabse zyada hold time wala jeetega.
- **Deathmatch:** 2 minute. Sabse zyada total hold time jeetega. Drop zone band rehta hai.
- Parcel le jaane wala thoda slow hota hai, isliye peechha karna possible hai.

## Kalesh ke saaman
- **Accident:** tez takkar (traffic, deewar, gaay, rider) se rider girta hai aur parcel sadak par.
- **Gaay** raaste mein khadi hai, **gaddhe** speed todte hain, neele **nitro** can se 3s boost.
- **Police** beech-beech mein aati hai aur parcel wale ke peeche padti hai. Pakda to challan: parcel gaya.
- **Baarish** mein scooter phisalta hai aur brake der se lagta hai. **Raat** mode mein headlight aur streetlight.
- **Garage:** har match se coins milte hain; Engine, Tyre aur Bumper upgrade karo (isi browser mein save).
- Menu mein bots ki difficulty aur 1 ya 3 delivery wali race chuno.

## Code
| File | Kya hai |
|---|---|
| `src/config.js` | Routes, bots, brands, timers (tuning yahin se) |
| `src/sim.js` | Physics, parcel, punch, traffic, rules |
| `src/ai.js`, `src/nav.js` | Bot brain aur pathfinding |
| `src/layout.js` | Buildings, pedh, thele ki positions |
| `src/scene.js` | Three.js models aur camera |
| `src/main.js` | Menu, HUD, input, game loop |

Sab models aur textures code se bante hain; koi external asset nahi.
