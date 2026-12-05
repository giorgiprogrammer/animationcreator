# Motion Studio

ბრაუზერის ანიმაციის სტუდია: Vite + React + TypeScript.

## გაშვება

```bash
npm install      # მხოლოდ პირველად
npm run dev      # გახსენით http://localhost:5173
```

| ბრძანება | რას აკეთებს |
| --- | --- |
| `npm run dev` | დეველოპმენტის სერვერი hot reload-ით |
| `npm run build` | ტიპების შემოწმება + production build (`dist/`) |
| `npm run preview` | build-ის ლოკალური ნახვა |
| `npm run typecheck` | მხოლოდ TypeScript-ის შემოწმება |

## სურათები

- იმპორტი: ღილაკი ხელსაწყოებში ან კლავიში **I**, File › Import image…, ფაილის გადმოთრევა სცენაზე ან **Ctrl+V**.
- PNG, JPG, WebP, GIF (პირველი კადრი) და SVG. 2048px-ზე დიდი სურათი მცირდება.
- სურათები ინახება IndexedDB-ში; Save JSON ფაილში ჩაშენებულია, ასე რომ ფაილი სრულად გადასატანია.
- მანიპულაციები: გადატანა, ზომა (პროპორციით, Shift ათავისუფლებს), ბრუნვა, opacity, Flip H/V, კუთხეების მომრგვალება, ჩარჩო, Fit/Fill artboard, Original size, Replace.
- Crop: სურათზე ორმაგი კლიკი, Enter ან Inspector › Crop. სახელურებით ჭრი, შიგნით თრევით ჩარჩოს აადგილებ, Shift ინარჩუნებს პროპორციას; მზა პროპორციები 1:1, 4:3, 3:4, 16:9, 9:16 და ზუსტი X/Y/W/H პიქსელებში. Enter/Esc ასრულებს.
- Effects (ყველა ფენაზე, keyframe-ებით): Blur, Brightness, Contrast, Saturation, Hue.

## ჯგუფები და pivot (პერსონაჟის აწყობა)

- **Ctrl+G** აჯგუფებს მონიშნულს, **Ctrl+Shift+G** შლის ჯგუფს. ჯგუფს აქვს საკუთარი გადაადგილება, ბრუნვა, მასშტაბი, opacity და keyframe-ები; ნაწილები თავის ანიმაციას ინარჩუნებენ. ჯგუფში ჯგუფიც შეიძლება.
- სცენაზე კლიკი ჯგუფს ირჩევს, **ორმაგი კლიკი** მის შიგნით შედის, **Esc** გამოდის. **Ctrl+კლიკი** პირდაპირ ფენას ირჩევს.
- **Pivot** (⊕ სცენაზე): ბრუნვა და მასშტაბი მის გარშემო ხდება. გადაათრიე სახსარზე (მხარი, იდაყვი); კუთხეებსა და ცენტრზე ეკვრის. Inspector-ში Pivot X/Y და Center pivot.
- Layers პანელში ფენის ჯგუფში გადათრევა (ჯგუფის შუა ნაწილზე დააგდე) ან გამოტანა; ფენა სცენაზე ადგილს არ იცვლის.
- მაგალითი: File › **Load character demo**.

## Swap ჯგუფები (პირის ფორმები, თვალები, ხელები)

- Swap ჯგუფი ერთდროულად **მხოლოდ ერთ ნაწილს** აჩვენებს — მაგ. პირის რამდენიმე ფორმიდან ერთს (lip sync).
- შექმნა: მონიშნე ალტერნატივები და Layers პანელში დააჭირე **Swap group** ღილაკს (ან Inspector-ში). არსებულ ჯგუფს Inspector-ში ჩართე "Swap group: show one part at a time".
- რომელი ნაწილი ჩანს: Inspector-ის chip-ები, **[** და **]** (წინა/შემდეგი), ან Layers პანელში ნაწილის წინ წერტილი. **◆** key-ს წერს.
- Swap key-ები საფეხურებრივია (hold): ნაწილი მყისიერად იცვლება და შემდეგ key-მდე რჩება.
- დამალულ ნაწილს რომ მონიშნავ, სცენაზე დროებით ის გამოჩნდება, რომ დაარედაქტირო; ექსპორტზე ეს გავლენას არ ახდენს.
- მუშაობს SVG (CSS `visibility` ანიმაცია), WebM და JSON ექსპორტში. მაგალითი: character demo-ში მოლაპარაკე პირი.

## სტრუქტურა

```
src/
  core/            სუფთა ლოგიკა, React-ის გარეშე
    types.ts         Doc, Layer, Keyframe ტიპები
    model.ts         ფენების შექმნა, დემო სცენა, JSON-ის ვალიდაცია
    easing.ts        easing ფუნქციები და cubic-bezier
    props.ts         ანიმირებადი თვისებები, ინტერპოლაცია (valueAt)
    geometry.ts      ფორმების კონტური, hit-test, კოორდინატები
    render.ts        სცენის დახატვა canvas-ზე
    exportSvg.ts     SVG + CSS @keyframes ექსპორტი
    recordWebm.ts    WebM ჩაწერა MediaRecorder-ით
    scene.ts         ფენების ხე: ჯგუფები, მატრიცები, საზღვრები
    mat.ts           2D მატრიცები (pivot-ით ტრანსფორმაცია)
    demoCharacter.ts პერსონაჟის დემო
    assets.ts        იმპორტირებული სურათები: IndexedDB, შეკუმშვა, JSON-ში ჩაშენება
  state/
    editor.ts        მთავარი store: სცენა, undo/redo, მონიშვნა, დაკვრა, ყველა ოპერაცია
    hooks.ts         React-ის hooks store-ზე მისაერთებლად
    importFiles.ts   სურათების/სცენის იმპორტი (არჩევა, drop, paste)
  components/
    Toolbar.tsx, LayersPanel.tsx, ExportModal.tsx, Toast.tsx
    stage/           canvas, მაუსის ინტერაქცია, გრიდი/სახაზავები
    inspector/       თვისებების პანელი, ველები, easing მრუდის რედაქტორი
    timeline/        ტაიმლაინი, transport ზოლი
  hooks/useKeyboard.ts   კლავიატურის shortcut-ები
legacy/                  ძველი ერთფაილიანი ვერსია (საცნობაროდ)
```

სცენა ავტომატურად ინახება ბრაუზერის localStorage-ში.
