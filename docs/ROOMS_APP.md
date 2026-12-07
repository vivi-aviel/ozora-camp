# אפליקציית החדרים – Ozora Camp (מסמך העברה מלא)

> מסמך זה מרכז **את כל** מה שסוכם ונבנה לאפליקציית החדרים של המתחם.
> לשיחה חדשה: לקרוא את הקובץ הזה כולו לפני שעושים משהו.

---

## 1. מי ומה

- **אביאל אבולעפיה** – הבעלים של Ozora Camp, סימונטורניה, הונגריה (10–12 דק׳ נסיעה מפסטיבל OZORA). מדבר **עברית**.
- **קטלין** – בעלת המקום/הצוות במתחם. מדברת **הונגרית בלבד**. טלפון **אנדרואיד**.
- **המתחם:** 8 חדרים + 2 קרוואנים **של קטלין** (בתוך המתחם).
  - חדר 8 – לשימוש האישי של אביאל → **אין לו QR** ולא נכנס לאפליקציה.
  - יחידות באפליקציה: `r1`–`r7` (חדרים 1–7), `c1`–`c2` (קרוואן 1–2 של קטלין).
- **לא קשור לאפליקציה הזאת:** ג׳וזף (Vidák József) והקרוואנים הממונעים שלו, החוזים מולו, דירות. אלה נושאים של **האתר ללקוחות** ומטופלים בשיחה אחרת.

## 2. שלושה מסכים

| מסך | קובץ | שפה | מי |
|---|---|---|---|
| אורח (נפתח מ־QR) | `room.html` | עברית / English / Español (לפי שפת הטלפון, אפשר להחליף) | האורחים |
| קטלין | `staff.html` | הונגרית | קטלין |
| ניהול | `admin/rooms.html` | עברית | אביאל |

קישורים חיים:
- אורח: `https://vivi-aviel.github.io/ozora-camp/room.html?r=r1` (r1…r7, c1, c2)
- קטלין: https://vivi-aviel.github.io/ozora-camp/staff.html
- ניהול: https://vivi-aviel.github.io/ozora-camp/admin/rooms.html
- יש גם קישור "חדרים" בתפריט של מסך הניהול הראשי (`admin/index.html`).

## 3. טכני

- **ריפו:** GitHub `vivi-aviel/ozora-camp`, אתר סטטי ב־GitHub Pages. הלינק הראשי של האתר חייב להישאר קבוע.
- **Supabase:** פרויקט `agihjbqthsdcnandfxmm` (אירלנד). עורך SQL: https://supabase.com/dashboard/project/agihjbqthsdcnandfxmm/sql/new
- **קבצים:**
  - `room.html` – מסך אורח (כולל כל הטקסטים בשלוש שפות).
  - `staff.html`, `admin/rooms.html` – מעטפת; הלוגיקה המשותפת ב־`assets/js/rooms-ops.js` (`OPS_MODE` = `staff` / `admin`).
  - `assets/js/rooms-common.js` – חיבור Supabase, תרגום (MyMemory), רשימות קבועות (ציוד לחדר, התעניינות, סטטוסים), צלצול/סירנה, קואורדינטות המתחם `46.758056,18.546444`.
  - `assets/css/rooms-ops.css` – עיצוב מסכי קטלין/ניהול.
  - `supabase/rooms.sql` – כל מסד הנתונים (טבלאות, הרשאות, פונקציות). **כבר הורץ** בפרודקשן.
  - `room-sw.js`, `room.webmanifest`, `staff.webmanifest`, `assets/icons/icon-192.png`, `icon-512.png` – התקנה כאפליקציה (PWA).
  - `docs/rooms-screens/` – צילומי מסך של כל המסכים.
- **טבלאות:** `staff`, `app_settings` (מפתח `room_info`), `menu_items`, `room_stays`, `room_guests`, `room_orders`, `room_messages`, `room_payments`.
- **פונקציות לאורח:** `room_join`, `room_state`, `room_order`, `room_cancel`, `room_message`, `room_set_lang`. לאביאל: `room_reset` (מאפס חדר, הנתונים נשמרים).
- **מחירים** בתפריט נלקחים מהמסד (לא מהדפדפן). שער ברירת מחדל: 400 פורינט ליורו (בהגדרות).
- **תרגום:** MyMemory (חינמי). איכות סבירה; ההודעה המקורית תמיד מוצגת קטן מתחת לתרגום.
- **עדכונים חיים:** Supabase realtime + בדיקה כל כמה שניות.
- **Cache:** בקבצי ה־HTML יש `?v=...` על ה־CSS/JS. כשמשנים CSS/JS – לעדכן את המספר, אחרת הדפדפן מציג גרסה ישנה.
- **קומיטים:** לסיים כל הודעת קומיט ב:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01ARiCtcXcjA4pAf7uPr5Dct
  ```
  (בשיחה חדשה – לפי הוראות השיחה החדשה.)

## 4. מה הוגדר כבר בפרודקשן (שלבי ההתקנה)

1. ✅ הורץ `supabase/rooms.sql`.
2. ✅ נפתח משתמש לקטלין: **csakketi@gmail.com**, סיסמה **katalin** (חלשה – להחליף בהמשך), ונוספה לטבלת `staff`.
3. ✅ אביאל הכניס את הטלפון של קטלין בהגדרות.
4. ✅ הורצו טקסטי המידע לאורחים (ראה סעיף 7).
5. ⏳ **תפריט** – עוד אין. מחכה לקטלין.
6. ⏳ **Wi‑Fi** – עוד אין. מחכה לקטלין.
7. ⏳ **הדפסת QR** – אביאל באמצע. (הקודים תוקנו להיות חדים וריבועיים; אם נראים עקומים – לפתוח `admin/rooms.html?v=3` לרענון.)
8. ⏳ **שליחת ההודעה לקטלין + 4 התמונות** (סעיף 9).

אביאל נכנס למסך הניהול עם **avielabulafia@gmail.com** (משתמש אדמין קיים).

## 5. מסך האורח – כל היכולות

- **כניסה:** סריקת QR → שם, מספר אנשים, טלפון (וואטסאפ), שפה → נכנסים. בלי הורדה.
- **קוד QR קבוע לכל חדר.** כמה אורחים יכולים להיכנס מאותו חדר. אורח זר → אביאל מוחק אותו (מקבל התראה "אורח חדש התחבר" עם תקין/מחיקה).
- **אוכל ושתייה:** תפריט עם מחיר קבוע ב־€ וב־Ft, כמויות, הערה (תמיד אפשר הערה). אחד יכול להזמין **לכל החדר** (כתוב בראש התפריט + "בהערה מה למי").
- **הזמנה מראש:** יום ושעה (למשל ארוחת בוקר מחר ב־9).
- **ביטול:** תוך 2 דקות, ורק אם קטלין עוד לא התחילה.
- **כביסה:** האורח מבקש → קטלין מכבסת ומכניסה מחיר → נכנס לחשבון + הודעה לאורח.
- **לחדר (בחינם):** נייר טואלט, מגבות, שמיכה נוספת, החלפת מצעים, ניקיון, אחר – עם כמויות.
- **סטטוס חי:** נשלח → קטלין ראתה → בטיפול → מוכן (או אזל/בוטל).
- **צ׳אט עם קטלין:** האורח כותב בשפה שלו, קטלין רואה בהונגרית ועונה בהונגרית, האורח מקבל בשפה שלו.
- **חשבון:** כל מה שהוזמן, סה״כ לתשלום לקטלין (בנפרד ממחיר החדר), מצב תשלום, **בקשת צ׳ק־אאוט**.
- **מידע:** Wi‑Fi עם כפתור העתקה; טקסטים מהאתר (סעיף 7); ניווט למתחם (Waze / Google Maps); **"מה יש בסביבה"** – פסטיבל OZORA (Ozora Gate) + 7 מקומות עם כפתור ניווט (סעיף 8); כפתורי **"מעוניינים גם ב…"**: ציוד קמפינג, קרוואן ממונע, הסעה לפסטיבל, מונית.
- **חירום:** "איבדתי מפתח / לא יכול להיכנס" ו"התראה דחופה" – לחיצה ארוכה 2 שניות, הערה אופציונלית, כפתורי חיוג לקטלין / אביאל / 112.
- **התקנה:** אנדרואיד – כפתור "התקנה". אייפון – פס קבוע "שמרו את האפליקציה במסך הבית" + כפתור "איך?" + הסבר שקופץ פעם אחת אחרי הכניסה (Safari, כולל ⋯ בגרסאות חדשות; Chrome באייפון – הוראה משלו). בתוך וואטסאפ/אינסטגרם – הסבר לפתוח ב־Safari.
- **בלי קליטה:** פס "אין קליטה", האפליקציה נפתחת עם המידע האחרון.
- **הוסר לבקשת אביאל:** שעות שקט; טקסט על פחים/זבל (לא היה באתר).

## 6. מסך קטלין (הונגרית) – כל היכולות

- כניסה עם מייל וסיסמה; כפתור "🔔 Koppints ide…" להפעלת צליל והתראות; המסך נשאר דולק.
- **צלצול על כל הזמנה ועל כל הודעה – חובה** (דרישה של אביאל). **סירנה נפרדת לחירום** שלא נפסקת עד "Láttam – megyek".
- **לשוניות:** Rendelések (הזמנות) · Előrendelések (הזמנות מראש – עמודה נפרדת) · Üzenetek (צ׳אט) · Szobák (חדרים) · Étlap (תפריט).
- **בכל הזמנה:** 👁 Láttam (ראיתי) → Folyamatban (בטיפול) → Kész ✓ (מוכן); "Elfogyott" (אזל) לכל פריט – מוריד את החיוב, מסמן את הפריט כלא זמין בתפריט ושולח לאורח הודעה בשפה שלו; "Összeg módosítása" – שינוי סכום (המקורי נשמר ומוצג); בכביסה – "Mosás ára".
- **צ׳אט:** תשובות מהירות + טקסט חופשי, מתורגם אוטומטית.
- **חדרים:** אורחים, חשבון, רישום תשלום (€ או Ft; מזומן/כרטיס/העברה), מצב: Tartozik / Részben fizetve / Fizetve.
- **תפריט:** קטלין רק מסמנת זמין/אזל. את הפריטים והמחירים עורך אביאל.

## 7. מסך הניהול של אביאל (עברית)

- רואה **הכול**: הזמנות, הזמנות מראש, כל השיחות **עם תרגום לעברית**, חדרים, אורחים, חשבונות וחובות.
- מחיקת אורח; **איפוס חדר** (כשאורחים עוזבים – הנתונים נשמרים בארכיון במסד).
- **התראות באפליקציה (לא טלגרם!):** אם קטלין לא אישרה חירום תוך **3 דקות**; אם הזמנה מחכה **15 דקות** בלי שקטלין ראתה.
- **תפריט:** הוספה/עריכה, קטגוריות (אוכל / שתייה / חטיפים / אקסטרות), שם בעברית + תרגום אוטומטי לאנגלית/ספרדית/הונגרית, מחיר € → Ft מחושב לפי השער.
- **הגדרות:** טלפון קטלין, טלפון אביאל (972526821668), שם וסיסמת Wi‑Fi, שער פורינט ליורו, טקסטי מידע לאורחים בעברית/אנגלית/ספרדית (+ תרגום אוטומטי).
- **קודי QR:** קוד לכל יחידה (r1–r7, c1–c2) + הדפסה.

**טקסטי המידע שהורצו** (מפתחות: `festival`, `hot_water`, `fan`, `checkout`, `visitors`, `taxi`; לקוחים מהאתר):
- 10–12 דקות נסיעה מהפסטיבל.
- מים חמים 24/7 בכל המתחם.
- מאוורר בכל חדר. אין מזגן – הלילות קרירים.
- צ׳ק־אאוט עד השעה 12:00.
- אין להכניס למתחם מי שלא הזמין חדר – כולל קרובים, שכנים וחברים, גם לא כדי להתקלח. מי שמזמין אותם לא יורשה לחזור.
- מוניות והסעות לפסטיבל – בקשו מקטלין דרך האפליקציה.

## 8. "מה יש בסביבה" (מהאתר + צילומי גוגל מפות שאביאל שלח)

כל כפתור פותח את המקום ב־Google Maps (חיפוש לפי השם המדויק):
- פסטיבל OZORA → **Ozora Gate**
- **MOL** – תחנת דלק עם מינימרקט, צמודה למתחם
- **Pékség Kabasi** – מאפייה ממש ליד המתחם
- **Tulipán Étterem** – מסעדה הונגרית מומלצת מאוד
- **Útonálló Kebab** – קבב ואוכל מהיר, פתוח עד מאוחר
- **mini Coop ABC** – מכולת (בסופ״ש נסגר מוקדם)
- **Könyöklő Büfé** – בר קטן ומקומי
- **OTP ATM** – כספומט 24 שעות, ליד Orvosi Ügyelet (חיפוש: "Simontornya Orvosi Ügyelet OTP ATM")

## 9. ההודעה לקטלין (מוכנה – עוד לא נשלחה)

הודעה אחת בהונגרית: פתיחה ("היי קטלין מה נשמע, בניתי אפליקציה שתעזור לנו מאוד מול הלקוחות") → מה יש באפליקציה → התקנה (קישור, מייל, סיסמה, התקנה למסך הבית, הפעלת צליל) → חשוב (לא לסגור את האפליקציה, ווליום, "Láttam") → מה אביאל צריך ממנה.

```
Szia Katalin, hogy vagy? 😊

Készítettem egy alkalmazást, ami nagyon sokat fog segíteni nekünk a vendégekkel. Minden szobában lesz egy QR-kód: a vendég beszkenneli, beírja a nevét és a telefonszámát, és onnan mindent az alkalmazáson keresztül kér tőled. Te mindent magyarul látsz, a vendég a saját nyelvén.

📱 MI VAN AZ ALKALMAZÁSBAN?
• 🍽️ Rendelések – étel és ital az étlapról, fix árakkal (€ és Ft), megjegyzéssel. Egy vendég az egész szobának is rendelhet.
• 📅 Előrendelések – külön oszlopban, nappal és órával (pl. reggeli holnap 9-re).
• 🧺 Mosás – kimosod, beírod az árát, és automatikusan rákerül a vendég számlájára.
• 🧻 Kérések a szobába – WC-papír, törölköző, takaró, ágyneműcsere, takarítás.
• 💬 Üzenetek – te magyarul írsz, a vendég a saját nyelvén kapja meg, és fordítva. Vannak gyors válaszok is.
• ❌ Elfogyott – egy gombnyomás, és a vendég automatikusan üzenetet kap, és nem fizeti ki.
• 💶 Számla – minden szoba számlája automatikusan összeadva. Rögzíted a befizetést, és látod, ki tartozik. Az összeget módosíthatod is.
• 👁 A vendég látja az állapotot: elküldve → Katalin látta → folyamatban → kész.
• 🚨 Vészhelyzet (elveszett kulcs / sürgős) – külön hangos sziréna, amíg meg nem nyomod: „Láttam – megyek”.
• 🔔 Minden új rendelésnél és üzenetnél csörög a telefon.

📲 TELEPÍTÉS
1. Nyisd meg Chrome-ban: https://vivi-aviel.github.io/ozora-camp/staff.html
2. Lépj be:
   E-mail: csakketi@gmail.com
   Jelszó: katalin
3. Chrome jobb felső sarok ⋮ → „Alkalmazás telepítése” (vagy „Hozzáadás a kezdőképernyőhöz”). Utána mindig az ikonról nyisd meg.
4. Koppints a „🔔 Koppints ide a hang és az értesítések bekapcsolásához” gombra, és engedélyezd az értesítéseket.

⚠️ FONTOS: az alkalmazást ne zárd be (a képernyő kikapcsolhat), a hangerő legyen fent, és a telefon ne legyen némán. Új rendelésnél nyomd meg: „👁 Láttam”.

📋 AMIRE SZÜKSÉGEM VAN TŐLED:
1. 🍽️ Étlap és árak – minden étel, ital, snack és extra árral együtt (Ft-ban vagy €-ban). Ha valamiben több dolog van (pl. reggeli), írd le, mi van benne.
2. 🧺 Mosás – mennyibe kerül egy gép, és benne van-e a szárítás?
3. 📶 Wi-Fi – a hálózat neve és a jelszó.
4. 💶 Hogyan fizethetnek neked a vendégek? Készpénz, kártya, átutalás?
5. ⏰ Hány órától hány óráig tudsz rendelést fogadni?

Ha bármi kérdésed van, írj nekem! Köszönöm szépen! 🙏
Aviel
```

**4 התמונות שנשלחות איתה** (הונגרית, נתוני דוגמה): `docs/rooms-screens/katalin_1_orders.jpg`, `katalin_2_preorder_laundry.jpg`, `katalin_3_chat_rooms.jpg`, `katalin_4_menu_emergency.jpg`.

## 10. מה פתוח (לפי סדר)

1. **תשובות מקטלין** → להכניס: תפריט ומחירים (מסך ניהול → תפריט), מחיר כביסה (לקטלין לדעת; היא מכניסה בכל כביסה), Wi‑Fi (הגדרות), אמצעי תשלום, **שעות זמינות** → לבנות הודעה לאורחים מחוץ לשעות (ואולי לאפשר רק הזמנה מראש בזמן הזה).
2. **הדפסת QR ותלייה** בכל חדר/קרוואן; בדיקה בסריקה אחת; איפוס החדר שנבדק.
3. **צלצול כשהאפליקציה של קטלין סגורה לגמרי** (Push: Supabase Edge Function + VAPID). כרגע – רק כשהאפליקציה פתוחה (גם עם מסך כבוי).
4. **מסך ארכיון** לחדרים שאופסו (הנתונים כבר נשמרים).
5. **להחליף סיסמה לקטלין** לסיסמה חזקה.

## 11. כללים קבועים מאביאל

- **שלב אחרי שלב.** לתת שלב אחד, לחכות ל"עשיתי", ואז הבא.
- **לשלוח תמונות** של מה שנבנה (צילומי מסך), לא רק להסביר.
- **כל מה שהולך לקטלין – בהונגרית.** הודעה אחת מסודרת, לא כמה.
- **בלי טלגרם.** ההתראות של אביאל – בתוך האפליקציה.
- **בלי הודעת פרטיות.**
- **עיצוב בדיוק כמו האתר:** ירוק מרווה `#4E6B5C`, רקע חול `#F6F7F3`, פונט Heebo, תמונת המתחם בכותרת.
- כשנותנים קוד SQL – שורות קצרות (שורות ארוכות נשברות בהעתקה מהטלפון), עם הלינק לעורך ה־SQL.
- הכול בחינם (GitHub Pages + Supabase חינמי).
