# MyPal setup

MyPal is a personal food and macro tracker that runs as a web app saved to your iPhone Home Screen.
App code: `app/`. Built site: `docs/` (served by GitHub Pages).

## 1. Turn on GitHub Pages (one time, 30 seconds)

1. Open https://github.com/subrojitsaha/Personal/settings/pages
2. Under **Build and deployment**, set Source to **Deploy from a branch**.
3. Branch: `claude/project-thread-94l3je`, folder: `/docs`. Save.
4. After about a minute the app is live at **https://subrojitsaha.github.io/Personal/**

## 2. Add it to your Home Screen

1. Open the URL above in **Safari** (not Chrome).
2. Tap the Share button, then **Add to Home Screen**, then **Add**.
3. Always open MyPal from the Home Screen icon. The icon and Safari keep separate data on iOS.

## 3. Free food sheet (no API key needed)

Your sheet: [MyPal Foods](https://docs.google.com/spreadsheets/d/1U0rKWnmYoPChvKLcRQWc673OfWeXUFzN9qIVvwQ6nNM/edit). One food per row, values per 100 g.

1. Open the sheet, tap **Share**, set General access to **Anyone with the link**, role **Viewer**. (The app reads it without signing in, so it needs this. Only someone with the link can see it.)
2. In MyPal: Settings > Food sheet, paste the sheet link, tap **Pull foods now**.
3. From then on the app pulls the sheet every time you open it (at most every 10 minutes). Rows you delete from the sheet disappear from the app.

To add a packaged food: send a photo of its nutrition label to Claude in the MyPal project chat. Claude reads it and adds a row. You can also type rows in yourself.

Columns: Name, Brand, Serving label, Serving g, then Calories kcal, Protein g, Carbs g, Fat g and the micronutrients, all per 100 g. Leave a cell empty when the label doesn't list it. Name plus Brand identifies a food, so editing a row updates that food in the app.

Alternative if you'd rather not share by link: File > Share > Publish to web > Foods tab, CSV, Publish, and paste that CSV link into MyPal instead.

## 4. Logging from chat

The sheet has three tabs:

- **Foods**: one food per row, values per 100 g. The "My foods" column decides whether a food shows in My foods (Yes) or is a one-off used only for diary entries (No).
- **Log**: one row per thing you ate (ID, Date, Meal, Food, Brand, Amount, Unit). Each row becomes a diary entry. Say "add it to my diary" in the Food Log chat and Claude writes the row.

The app checks all three every 15 seconds while it's open.


## Food data

- Your own foods and meals first.
- IFCT 2017 (Indian Food Composition Tables, NIN): 542 raw ingredients, bundled and offline. It has no cooked dishes, so build those as **My meals** from ingredients (Foods tab > New meal), then log by serving or by grams.
- Open Food Facts (packaged products) and USDA FoodData Central (generic foods), searched online. USDA uses a shared demo key with an hourly limit; a free personal key from https://fdc.nal.usda.gov/api-key-signup goes in Settings.

## Developing

```
cd app && npm install && npm run dev      # local
npm run build                              # writes ../docs, then commit and push
python3 -I scripts/build-ifct.py <ifct index.csv> src/data/ifct.json   # regenerate IFCT data
```
