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
  state/
    editor.ts        მთავარი store: სცენა, undo/redo, მონიშვნა, დაკვრა, ყველა ოპერაცია
    hooks.ts         React-ის hooks store-ზე მისაერთებლად
  components/
    Toolbar.tsx, LayersPanel.tsx, ExportModal.tsx, Toast.tsx
    stage/           canvas, მაუსის ინტერაქცია, გრიდი/სახაზავები
    inspector/       თვისებების პანელი, ველები, easing მრუდის რედაქტორი
    timeline/        ტაიმლაინი, transport ზოლი
  hooks/useKeyboard.ts   კლავიატურის shortcut-ები
legacy/                  ძველი ერთფაილიანი ვერსია (საცნობაროდ)
```

სცენა ავტომატურად ინახება ბრაუზერის localStorage-ში.
