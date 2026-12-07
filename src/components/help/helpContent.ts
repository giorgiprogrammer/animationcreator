import {
  Bone, Brush, Camera, Clapperboard, Download, Film, Hand, ImagePlus, Keyboard, Layers, LifeBuoy, Mic, MousePointer2, PenTool,
  Rocket, Sparkles, Square, Circle, Star, Type, Video, WandSparkles, PaintBucket, Pipette, Lasso, Smile, type LucideIcon,
} from 'lucide-react';

/*
 * The in-app guide, in Georgian and English. Text may hold **bold** and [[keys]] (shown as keyboard keys).
 * Tour steps point at parts of the real window; topics are the pages of the Help window.
 */

export type Lang = 'ka' | 'en';
export interface T { ka: string; en: string }

export type Block =
  | { k: 'p'; t: T }
  | { k: 'h'; t: T }
  | { k: 'steps'; items: T[] }
  | { k: 'list'; items: T[] }
  | { k: 'tip'; t: T }
  | { k: 'warn'; t: T }
  | { k: 'keys'; rows: [string, T][] }
  | { k: 'tools'; rows: [LucideIcon, string, T, T][] }
  | { k: 'map' }
  | { k: 'show'; step: string; t: T };

export interface Topic { id: string; icon: LucideIcon; title: T; blocks: Block[] }

export interface TourStep { id: string; sel: string[]; title: T; text: T; /** the label on the screen map */ short?: T }

const t = (ka: string, en: string): T => ({ ka, en });

export const UI_TEXT = {
  help: t('დახმარება', 'Help'),
  title: t('როგორ ვიმუშაო Motion Studio-ში', 'How to use Motion Studio'),
  search: t('ძებნა…', 'Search…'),
  none: t('ვერაფერი მოიძებნა', 'Nothing found'),
  tour: t('ეკრანის გაცნობა', 'Show me around'),
  next: t('შემდეგი', 'Next'),
  back: t('უკან', 'Back'),
  done: t('დასრულება', 'Finish'),
  toHelp: t('დახმარებაში დაბრუნება', 'Back to Help'),
  close: t('დახურვა', 'Close'),
  show: t('მაჩვენე ეკრანზე', 'Show me on screen'),
  of: t('/', 'of'),
  mapHint: t('დააწკაპუნე ნებისმიერ ნაწილზე: ეკრანზე გაჩვენებ, სად არის და რას აკეთებს.', 'Click any part: you will see where it is on the screen and what it does.'),
  open: t('დახმარება · F1', 'Help · F1'),
};

/** The guided tour: each step lights up part of the window. */
export const TOUR: TourStep[] = [
  {
    id: 'file', sel: ['#file-btn'], short: t('File', 'File'),
    title: t('File მენიუ', 'File menu'),
    text: t(
      'აქ არის ახალი ფილმი, ფაილის გახსნა და შენახვა ([[Ctrl+O]], [[Ctrl+S]]), სურათისა და ხმის იმპორტი, Copy / Paste და ექსპორტი. დემოებიც აქაა: **Load character demo** მზა პერსონაჟს გახსნის, რომ ნახო, როგორ არის აწყობილი.',
      'New movie, open and save a file ([[Ctrl+O]], [[Ctrl+S]]), import pictures and sounds, copy / paste and export are here. So are the demos: **Load character demo** opens a ready-made character so you can see how it is built.',
    ),
  },
  {
    id: 'name', sel: ['#docname'], short: t('სახელი', 'Name'),
    title: t('ფილმის სახელი', 'Movie name'),
    text: t('ფილმის სახელი. შენახული ფაილი ამ სახელს მიიღებს.', 'The name of the movie. Saved and exported files are named after it.'),
  },
  {
    id: 'tools', sel: ['#top .tools'], short: t('ხელსაწყოები', 'Tools'),
    title: t('ხელსაწყოები', 'Tools'),
    text: t(
      'რასაც სცენაზე მაუსით აკეთებ, აქ არჩეულ ხელსაწყოზეა დამოკიდებული: მონიშვნა და გადატანა, ფორმები, ტექსტი, Pen, ჯადოსნური ჯოხი, ფუნჯი, ძვლები, ხელი (სცენის გადაწევა), სურათის იმპორტი და კამერა. მიიტანე მაუსი ღილაკზე და ნახავ სახელს და კლავიშს. სანამ არ იცი რა აირჩიო, დარჩი **Select**-ზე ([[V]]).',
      'What the mouse does on the stage depends on the tool picked here: select and move, shapes, text, pen, magic wand, lasso, brush, paint bucket, eyedropper, bones, hand (pan), import picture and camera. Hover a button to see its name and key. When in doubt, use **Select** ([[V]]).',
    ),
  },
  {
    id: 'undo', sel: ['#top [aria-label="Undo"]', '#top [aria-label="Redo"]'], short: t('Ctrl+Z', 'Undo'),
    title: t('გაუქმება და დაბრუნება', 'Undo and redo'),
    text: t('შეცდომა არ არის საშიში: [[Ctrl+Z]] ბოლო მოქმედებას აუქმებს, [[Ctrl+Shift+Z]] აბრუნებს. შეგიძლია ბევრჯერ ზედიზედ.', 'Mistakes are safe: [[Ctrl+Z]] undoes the last action, [[Ctrl+Shift+Z]] brings it back. As many times as you like.'),
  },
  {
    id: 'view', sel: ['#top [aria-label="Camera view"]', '#top [aria-label="Toggle inspector"]'], short: t('ხედი, ზუმი', 'View, zoom'),
    title: t('ხედი', 'View'),
    text: t(
      'მარცხნიდან: **Camera view** ([[C]]) აჩვენებს, რა იქნება ვიდეოში; ბადე ([[G]]); სახაზავები; ზუმი ([[+]] [[-]], **Fit** მთელ სცენას ეკრანზე ატევს); ბოლო ორი ღილაკი მარცხენა (Layers) და მარჯვენა (Inspector) პანელს მალავს და აჩენს.',
      'From the left: **Camera view** ([[C]]) shows what the video will show; grid ([[G]]); rulers; zoom ([[+]] [[-]], **Fit** fits the whole stage); the last two buttons hide and show the left (Layers) and right (Inspector) panels.',
    ),
  },
  {
    id: 'layers', sel: ['#layers'], short: t('Layers: ფენები', 'Layers'),
    title: t('Layers: ფენები', 'Layers'),
    text: t(
      'სცენაზე ყველაფერი, რაც არის, აქ ფენების სიაშია. ზემოთ მდგომი სხვებზე წინ ჩანს. დააწკაპუნე მოსანიშნად, გადაათრიე რიგის შესაცვლელად ან ჯგუფში ჩასასმელად. თვალი მალავს, საკეტი ბლოკავს. ქვედა ზოლი: წინ / უკან, ჯგუფი, swap ჯგუფი, სიმბოლო, დუბლირება, წაშლა. **Library** ჩანართში სიმბოლოებია, **Parts**-ში მზა ნაწილები: თვალები, პირები, ხელები, პერსონაჟები.',
      'Everything on the stage is listed here as layers. Higher ones show in front. Click to select, drag to reorder or to put into a group. The eye hides, the lock locks. The bottom bar: forward / backward, group, swap group, symbol, duplicate, delete. The **Library** tab holds the symbols, **Parts** ready-made eyes, mouths, hands and characters.',
    ),
  },
  {
    id: 'stage', sel: ['#stage'], short: t('სცენა: აქ ხატავ', 'Stage: you draw here'),
    title: t('სცენა', 'Stage'),
    text: t(
      'აქ ხატავ და აწყობ. ჩარჩო (artboard) ის არეა, რაც ფილმში ჩანს. Select-ით: დააწკაპუნე მოსანიშნად, გადაათრიე გადასატანად, კუთხეებით ზომა, ზედა წრით ბრუნვა, ⊕ ბრუნვის წერტილია (pivot). ორმაგი კლიკი ჯგუფში შედის, [[Esc]] გამოდის. სურათები შეგიძლია პირდაპირ აქ ჩააგდო. ბორბალი: გადაწევა, [[Ctrl]] + ბორბალი: ზუმი.',
      'This is where you draw and build. The frame (artboard) is what the movie shows. With Select: click to select, drag to move, corners to resize, the top circle to rotate, ⊕ is the point it turns around (pivot). Double-click steps into a group, [[Esc]] steps out. Drop pictures right here. Wheel pans, [[Ctrl]] + wheel zooms.',
    ),
  },
  {
    id: 'insp', sel: ['#insp'], short: t('Inspector: თვისებები', 'Inspector: properties'),
    title: t('Inspector: თვისებები', 'Inspector'),
    text: t(
      'მონიშნულის ყველა თვისება: ადგილი (X, Y), ზომა, ბრუნვა, გამჭვირვალობა, ფერი, ეფექტები და სპეციალური განყოფილებები (სურათს: Crop, Mesh, Bones; ხმას: ხმის სიმაღლე…). ◇ ღილაკი ველის გვერდით ამ თვისებას keyframe-ს უწერს. ველში რიცხვის გადათრევაც შეიძლება.',
      'All the properties of the selection: position (X, Y), size, rotation, opacity, colour, effects and special sections (pictures: Crop, Mesh, Bones; sounds: volume…). The ◇ next to a field keyframes that property. You can also drag a number to change it.',
    ),
  },
  {
    id: 'scenes', sel: ['#scenes'], short: t('სცენები', 'Scenes'),
    title: t('სცენები', 'Scenes'),
    text: t('ფილმი სცენებისგან შედგება, ისინი ერთმანეთის მიყოლებით იკვრება. **+** ახალ სცენას ამატებს, ბარათზე დაწკაპუნება სცენას ხსნის, ორმაგი კლიკი სახელს ცვლის, გადათრევა რიგს ცვლის. **Movie** მთელ ფილმს უკრავს.', 'A movie is made of scenes played one after another. **+** adds a scene, clicking a card opens it, double-click renames, drag to reorder. **Movie** plays the whole film.'),
  },
  {
    id: 'transport', sel: ['#tl-bar'], short: t('დაკვრა, Auto-key, Add key', 'Play, Auto-key, Add key'),
    title: t('დაკვრა და დრო', 'Playback and time'),
    text: t(
      '▶ უკრავს / აჩერებს ([[Space]]). გვერდით: დასაწყისი, წინა / შემდეგი keyframe, დასასრული, გამეორება ([[L]]), ხმის დამატება ♪. შემდეგ: დრო და კადრი, FPS (კადრი წამში), სცენის ხანგრძლივობა, **Auto-key** (ჩართულზე ყოველი ცვლილება keyframe-ს წერს) და **Add key** ([[K]]).',
      '▶ plays / pauses ([[Space]]). Next to it: start, previous / next keyframe, end, loop ([[L]]), add sound ♪. Then: time and frame, FPS (frames per second), scene length, **Auto-key** (when on, every change writes a keyframe) and **Add key** ([[K]]).',
    ),
  },
  {
    id: 'tracks', sel: ['#tl-main'], short: t('ტაიმლაინი: keyframe-ები ◆', 'Timeline: keyframes ◆'),
    title: t('ტაიმლაინი', 'Timeline'),
    text: t(
      'მარცხნივ ფენები და მათი თვისებები, მარჯვნივ დრო. **◆** keyframe-ია: ის ამბობს „ამ მომენტში ფენა ასეთია“. პროგრამა keyframe-ებს შორის მოძრაობას თვითონ ავსებს. წითელი ხაზი (playhead) ახლანდელი მომენტია: დააწკაპუნე ან გადაათრიე ზედა ზოლში. keyframe-ს გადათრევა დროს უცვლის, ორმაგი კლიკი ზოლზე ახალს ამატებს, [[Del]] შლის.',
      'Layers and their properties on the left, time on the right. A **◆** is a keyframe: it says “at this moment the layer looks like this”. The program fills in the motion between keyframes. The red line (playhead) is the current moment: click or drag it in the top strip. Drag a keyframe to retime it, double-click a track to add one, [[Del]] deletes.',
    ),
  },
  {
    id: 'export', sel: ['#top .btn.primary'], short: t('ექსპორტი', 'Export'),
    title: t('ექსპორტი', 'Export'),
    text: t('მზა ფილმის გატანა: **MP4** ვიდეო (ყველგან იხსნება), **GIF**, **WebM**, **SVG** ვებგვერდისთვის, ან **JSON** ფაილი, რომ მერე ისევ გახსნა და შეცვალო.', 'Take the finished movie out: **MP4** video (plays everywhere), **GIF**, **WebM**, **SVG** for web pages, or a **JSON** file to open and edit again later.'),
  },
  {
    id: 'help', sel: ['#help-btn'], short: t('დახმარება', 'Help'),
    title: t('დახმარება ყოველთვის აქაა', 'Help is always here'),
    text: t('ეს ღილაკი (ან [[F1]]) ნებისმიერ დროს ხსნის ამ ინსტრუქციას: ნაბიჯ-ნაბიჯ გაკვეთილები, ყველა ხელსაწყო და კლავიში. წარმატებები!', 'This button (or [[F1]]) opens this guide any time: step-by-step lessons, every tool and key. Have fun!'),
  },
];

export const TOPICS: Topic[] = [
  {
    id: 'start', icon: Rocket, title: t('დასაწყისი', 'Start here'),
    blocks: [
      { k: 'p', t: t(
        '**Motion Studio** მულტფილმის სტუდიაა ბრაუზერში. აქ შეგიძლია დახატო ან ჩააგდო სურათები, ააწყო პერსონაჟი, ამოამოძრაო ის და ფილმი ვიდეოდ გაიტანო.',
        '**Motion Studio** is a cartoon studio in your browser. Draw or drop in pictures, build a character, make it move and export the movie as a video.',
      ) },
      { k: 'h', t: t('ეკრანის რუკა', 'Map of the screen') },
      { k: 'map' },
      { k: 'show', step: 'file', t: t('დაიწყე ეკრანის გაცნობა თავიდან ბოლომდე', 'Take the whole tour of the screen') },
      { k: 'h', t: t('სამი რამ, რაც უნდა იცოდე', 'Three things to know') },
      { k: 'list', items: [
        t('**შეცდომის არ შეგეშინდეს.** [[Ctrl+Z]] ყველაფერს აუქმებს, ბევრჯერ ზედიზედაც.', '**Do not fear mistakes.** [[Ctrl+Z]] undoes anything, many times over.'),
        t('**ნამუშევარი ავტომატურად ინახება** ამ ბრაუზერში. სხვა კომპიუტერზე გადასატანად ან სარეზერვოდ: File › **Save JSON** ([[Ctrl+S]]).', '**Your work saves itself** in this browser. To move it to another computer or keep a copy: File › **Save JSON** ([[Ctrl+S]]).'),
        t('**მიიტანე მაუსი ნებისმიერ ღილაკზე**: გამოჩნდება, რას აკეთებს და რა კლავიშით. ქვედა შეტყობინებებიც გეუბნება, რა ქნა პროგრამამ და რა არის შემდეგი ნაბიჯი.', '**Hover any button** to see what it does and its key. The messages at the bottom also tell you what just happened and what to do next.'),
      ] },
      { k: 'tip', t: t('პირველად ხარ? გახსენი ქვემოთ „პირველი ანიმაცია“: 2 წუთში ბურთს ამოამოძრავებ.', 'First time? Open “Your first animation” below: you will move a ball in two minutes.') },
    ],
  },
  {
    id: 'first', icon: Sparkles, title: t('პირველი ანიმაცია', 'Your first animation'),
    blocks: [
      { k: 'p', t: t(
        'ანიმაცია keyframe-ებით კეთდება. keyframe ნიშნავს: „ამ მომენტში ფენა აქ არის და ასე გამოიყურება“. ორი keyframe მიეცი, შუალედს პროგრამა თვითონ შეავსებს.',
        'Animation is made with keyframes. A keyframe means: “at this moment the layer is here and looks like this”. Give two keyframes and the program fills in the rest.',
      ) },
      { k: 'h', t: t('ბურთი, რომელიც გადაგორდება', 'A ball that rolls across') },
      { k: 'steps', items: [
        t('File › **New blank movie** (თუ სცენაზე უკვე რამე გაქვს და სუფთა გინდა).', 'File › **New blank movie** (if the stage has something on it and you want a clean one).'),
        t('ზედა ზოლში აირჩიე **Ellipse** ([[E]]) და სცენის მარცხენა მხარეს გადათრევით დახატე წრე. [[Shift]] ზუსტ წრეს ხატავს.', 'Pick **Ellipse** ([[E]]) in the top bar and drag on the left side of the stage to draw a circle. [[Shift]] keeps it round.'),
        t('დარწმუნდი, რომ წითელი ხაზი (playhead) ტაიმლაინზე **0 წამზეა** ([[Home]]).', 'Make sure the red line (playhead) on the timeline is at **0 seconds** ([[Home]]).'),
        t('დააჭირე **Add key** ([[K]]) ტაიმლაინის ზოლზე. ტაიმლაინზე ◆ გამოჩნდება: საწყისი ადგილი დამახსოვრებულია.', 'Press **Add key** ([[K]]) on the timeline bar. A ◆ appears: the starting place is remembered.'),
        t('ტაიმლაინის ზედა ზოლში დააწკაპუნე **2s**-ზე: playhead იქ გადავა.', 'Click **2s** in the top strip of the timeline: the playhead moves there.'),
        t('**Select** ([[V]]) ხელსაწყოთი გადაათრიე წრე მარჯვნივ. ახალი ◆ თავისით ჩაიწერება, რადგან ფენა უკვე ანიმირებულია.', 'With **Select** ([[V]]) drag the circle to the right. A new ◆ is written by itself, because the layer is already animated.'),
        t('დააჭირე [[Space]]: ბურთი იმოძრავებს! კიდევ ერთხელ [[Space]] აჩერებს.', 'Press [[Space]]: the ball moves! [[Space]] again stops it.'),
      ] },
      { k: 'h', t: t('გავხადოთ ცოცხალი', 'Make it feel alive') },
      { k: 'list', items: [
        t('**ბრუნვა:** 2s-ზე Inspector-ში Rotation 360 ჩაწერე: ბურთი გაგორდება.', '**Spin:** at 2s type 360 in Rotation in the Inspector: the ball rolls.'),
        t('**რბილი სტარტი და გაჩერება:** მონიშნე keyframe ტაიმლაინზე და Inspector-ში **Easing to next key**-ში აირჩიე Ease in-out (ან [[F9]]).', '**Soft start and stop:** select a keyframe on the timeline and pick Ease in-out in **Easing to next key** in the Inspector (or [[F9]]).'),
        t('**მრუდი გზა:** სცენაზე ბურთის გზა ჩანს. გადაათრიე მისი შუა წერტილი ◇ და ბურთი რკალზე იფრენს.', '**Curved path:** the ball’s path shows on the stage. Drag its middle point ◇ and the ball flies in an arc.'),
        t('**Auto-key:** ჩართე ტაიმლაინის ზოლზე და ყოველი ცვლილება თვითონ ჩაიწერება keyframe-ად. აღარ დაგჭირდება K.', '**Auto-key:** turn it on in the timeline bar and every change becomes a keyframe by itself. No more K needed.'),
      ] },
      { k: 'tip', t: t('ვიდეოდ გასატანად: **Export** › Video › MP4 › Download.', 'To get a video: **Export** › Video › MP4 › Download.') },
    ],
  },
  {
    id: 'tools', icon: MousePointer2, title: t('ხელსაწყოები', 'Tools'),
    blocks: [
      { k: 'p', t: t('ხელსაწყოები ზედა ზოლშია. სცენაზე მაუსი იმას აკეთებს, რაც არჩეული ხელსაწყოა.', 'The tools are in the top bar. On the stage the mouse does what the picked tool does.') },
      { k: 'show', step: 'tools', t: t('მაჩვენე ხელსაწყოების ზოლი', 'Show me the tool bar') },
      { k: 'tools', rows: [
        [MousePointer2, 'V', t('მონიშვნა', 'Select'), t('მონიშნე, გადაათრიე, კუთხეებით ზომა შეცვალე, ზედა წრით შეაბრუნე. ორმაგი კლიკი: ჯგუფში შესვლა, სურათის Crop, ფორმის წერტილების რედაქტირება. ისრები ფენას 1px-ით აწევს ([[Shift]]: 10px).', 'Select, drag, resize by the corners, rotate by the top circle. Double-click: step into a group, crop a picture, edit a shape’s points. Arrow keys nudge 1px ([[Shift]]: 10px).')],
        [Square, 'R', t('მართკუთხედი', 'Rectangle'), t('გადათრევით დახატე. [[Shift]]: კვადრატი.', 'Drag to draw. [[Shift]]: a square.')],
        [Circle, 'E', t('ელიფსი', 'Ellipse'), t('გადათრევით დახატე. [[Shift]]: წრე.', 'Drag to draw. [[Shift]]: a circle.')],
        [Star, 'S', t('ვარსკვლავი', 'Star'), t('გადათრევით დახატე. სხივების რაოდენობა Inspector-შია.', 'Drag to draw. The number of points is in the Inspector.')],
        [Type, 'T', t('ტექსტი', 'Text'), t('დააწკაპუნე სცენაზე და ტექსტი Inspector-ში ჩაწერე.', 'Click on the stage and type the text in the Inspector.')],
        [PenTool, 'P', t('Pen (კალამი)', 'Pen'), t('დააწკაპუნე წერტილ-წერტილ. პირველ წერტილზე დაწკაპუნება ფორმას ხურავს, [[Enter]] ან ორმაგი კლიკი ღიად ასრულებს. ფორმებისთვის, სურათიდან ნაწილის შემოსახაზად და მოძრაობის გზისთვის.', 'Click point by point. Clicking the first point closes the shape, [[Enter]] or a double-click ends it open. For shapes, for outlining a part of a picture and for motion paths.')],
        [WandSparkles, 'Q', t('ჯადოსნური ჯოხი', 'Magic wand'), t('დააწკაპუნე სურათზე: ერთნაირი ფერის ნაწილი თავისით შემოიხაზება. [[Shift]] უმატებს, [[Alt]] აკლებს. მერე Cut out / Copy out / Erase.', 'Click a picture: the area of similar colour is outlined by itself. [[Shift]] adds, [[Alt]] takes away. Then Cut out / Copy out / Erase.')],
        [Lasso, 'A', t('ლასო', 'Lasso'), t('შემოხაზე ნახატის ნაწილი: შტრიხები და შევსებები ხაზზე გაიჭრება და შიგნით მოქცეული ცალკე ნაწილებად აირჩევა. გადაათრიე, წაშალე ([[Del]]) ან **Group** (მერე შეგიძლია მოაბრუნო და გაზარდო). **Polygon**: კუთხეებზე დააწკაპუნე. სურათზე ლასო ამოსაჭრელ კონტურს ხატავს.', 'Draw a loop round part of a drawing: strokes and fills are cut along it and what is inside is picked as pieces of their own. Drag them, delete them ([[Del]]) or **Group** them (then turn and resize). **Polygon**: click the corners. Over a picture the lasso makes an outline to cut out.')],
        [Brush, 'B', t('ფუნჯი', 'Brush'), t('ხელით ხატვა: 7 ტიპის ფუნჯი, Shapes (მრუდე წრე სუფთა წრე ხდება), სარკე. [[Alt]] შლის: **Cut** მხოლოდ იმას შლის, სადაც საშლელი გაივლის, **Whole** მთელ ხაზს. ზემოთ ზოლში ფერი, ზომა, New frame (კადრ-კადრით ხატვა).', 'Draw by hand: 7 kinds of brush, Shapes (a rough circle becomes a neat one), mirror. [[Alt]] erases: **Cut** rubs out only where the eraser goes, **Whole** removes the whole line. The bar above has colour, size, New frame (frame-by-frame).')],
        [PaintBucket, 'F', t('ვედრო (შევსება)', 'Paint bucket'), t('დააწკაპუნე ჩაკეტილ ადგილში და ის ფერით შეივსება. შევსებაზე ხელახლა დაწკაპუნება ფერს უცვლის. **Gap** ხაზებში პატარა ღიობებს ხურავს.', 'Click inside a closed area and it fills with the colour. Clicking a fill again recolours it. **Gap** closes small gaps in the lines.')],
        [Pipette, 'D', t('პიპეტი', 'Eyedropper'), t('დააწკაპუნე სცენაზე რამეს (სურათსაც) და მისი ფერი აიღება. [[Shift]]+კლიკი ამ ფერს მონიშნულ ფენებს აძლევს.', 'Click anything on the stage (pictures too) and its colour is picked. [[Shift]]+click gives that colour to the selected layers.')],
        [Bone, 'J', t('ძვლები', 'Bones'), t('**Pose**: გადაათრიე ხელი ან ფეხი და მკლავი / ფეხი თავისით მოიხრება. **Draw**: სურათზე სახსრებზე დააწკაპუნე და ძვლები დაიხატება.', '**Pose**: drag a hand or a foot and the arm / leg bends by itself. **Draw**: click the joints on a picture and bones are drawn.')],
        [Hand, 'H', t('ხელი', 'Hand'), t('სცენის გადაწევა. იგივე: [[Space]]-ის დაჭერით გადათრევა, ან მაუსის ბორბალი.', 'Pan the stage. Same: hold [[Space]] and drag, or use the wheel.')],
        [ImagePlus, 'I', t('სურათის იმპორტი', 'Import picture'), t('სურათის ფაილის არჩევა. ასევე შეგიძლია სურათი სცენაზე ჩააგდო ან ჩასვა ([[Ctrl+V]]).', 'Pick a picture file. You can also drop a picture on the stage or paste it ([[Ctrl+V]]).')],
        [Video, '', t('კამერა', 'Camera'), t('სცენას კამერას უმატებს: ის ირჩევს, რა ჩანს ვიდეოში. ამოძრავე, დაზუმე, შეანჯღრიე.', 'Adds a camera: it decides what the video shows. Move it, zoom, shake.')],
      ] },
    ],
  },
  {
    id: 'layers', icon: Layers, title: t('ფენები და ჯგუფები', 'Layers and groups'),
    blocks: [
      { k: 'show', step: 'layers', t: t('მაჩვენე Layers პანელი', 'Show me the Layers panel') },
      { k: 'list', items: [
        t('**ფენა** სცენის ერთი ნივთია: ფორმა, სურათი, ტექსტი, ხმა არა (ხმა ტაიმლაინზეა). სიაში ზემოთ მდგომი წინ ჩანს.', 'A **layer** is one thing on the stage: a shape, a picture, a text. Higher in the list shows in front.'),
        t('**მონიშვნა:** დააწკაპუნე. რამდენიმეს მოსანიშნად [[Shift]] ან [[Ctrl]] + კლიკი, ან სცენაზე ცარიელი ადგილიდან ჩარჩოს გადათრევა.', '**Select:** click. For several, [[Shift]] or [[Ctrl]] + click, or drag a box from an empty spot on the stage.'),
        t('**სახელის შეცვლა:** ორმაგი კლიკი სახელზე.', '**Rename:** double-click the name.'),
        t('**თვალი** მალავს (ექსპორტშიც), **საკეტი** ბლოკავს, რომ შემთხვევით არ გადაწიო.', 'The **eye** hides (in exports too), the **lock** stops accidental moves.'),
      ] },
      { k: 'h', t: t('ჯგუფები: პერსონაჟის აწყობა', 'Groups: building a character') },
      { k: 'list', items: [
        t('მონიშნე ნაწილები და [[Ctrl+G]]: ისინი ერთ ჯგუფად იქცევა, რომელიც ერთად მოძრაობს. [[Ctrl+Shift+G]] ჯგუფს შლის.', 'Select parts and press [[Ctrl+G]]: they become one group that moves together. [[Ctrl+Shift+G]] ungroups.'),
        t('სცენაზე კლიკი მთელ ჯგუფს ირჩევს. **ორმაგი კლიკი** ჯგუფის შიგნით შედის (მაგ. მხოლოდ ხელი), [[Esc]] გამოდის. [[Ctrl]]+კლიკი პირდაპირ ნაწილს ირჩევს.', 'A click selects the whole group. **Double-click** steps inside (e.g. just the hand), [[Esc]] steps out. [[Ctrl]]+click picks the part directly.'),
        t('**Pivot ⊕** ის წერტილია, რომლის გარშემოც ნაწილი ბრუნავს. მკლავისთვის გადაათრიე მხარზე, წინამხრისთვის იდაყვზე.', '**Pivot ⊕** is the point a part turns around. For an arm drag it to the shoulder, for a forearm to the elbow.'),
        t('ჯგუფში ჯგუფიც შეიძლება: სხეული › მკლავი › წინამხარი › მტევანი. ასე წინამხარი მკლავთან ერთად მოძრაობს.', 'Groups can hold groups: body › arm › forearm › hand. That way the forearm moves with the arm.'),
      ] },
      { k: 'h', t: t('Swap ჯგუფი: ერთი ნაწილი ერთ დროს', 'Swap group: one part at a time') },
      { k: 'p', t: t('პირის ფორმები, თვალები (ღია / დახუჭული), ხელის პოზები. მონიშნე ვარიანტები და დააჭირე **Swap group** ღილაკს Layers-ის ქვედა ზოლში. რომელი ჩანს, Inspector-ში ირჩევ, ან **[** და **]** კლავიშებით.', 'Mouth shapes, eyes (open / shut), hand poses. Select the variants and press **Swap group** in the Layers bottom bar. Pick which one shows in the Inspector, or with the **[** and **]** keys.') },
      { k: 'tip', t: t('მზა მაგალითი: File › **Load character demo**. გახსენი ჯგუფები Layers-ში და ნახე, როგორ არის აწყობილი.', 'A ready example: File › **Load character demo**. Open its groups in Layers and see how it is built.') },
    ],
  },
  {
    id: 'parts', icon: Smile, title: t('მზა ნაწილები', 'Ready-made parts'),
    blocks: [
      { k: 'p', t: t(
        'ხატვა არ გეხერხება? Layers პანელის **Parts** ჩანართში 200-ზე მეტი მზა ნაწილია: პერსონაჟები, ტანები (Bodies), ხელ-ფეხი, თავები, თვალები, წარბები, ცხვირები, პირები, თმა და წვერი, ქუდები და სათვალეები, ხელის მტევნები, საუბრის ბუშტები, ეფექტები და დეკორაციები. ყველაფერი ჩვეულებრივი ფორმებითაა აწყობილი, ასე რომ ფერს, ზომას და ფორმას თავისუფლად შეცვლი.',
        'Not good at drawing? The **Parts** tab of the Layers panel holds over 200 ready-made parts: characters, bodies, arms and legs, heads, eyes, brows, noses, mouths, hair and beards, hats and glasses, hands, speech bubbles, effects and scenery. All are made of ordinary shapes, so colour, size and shape are yours to change.',
      ) },
      { k: 'steps', items: [
        t('გახსენი **Parts** ჩანართი (Layers-ის გვერდით).', 'Open the **Parts** tab (next to Layers).'),
        t('ზემოთ აირჩიე ფერები: **Skin** (კანი), **Hair** (თმა), **Colour** (ტანსაცმელი, თვალის გუგა), **Line** (კონტური). **Outline** კონტურს რთავს და თიშავს.', 'Pick colours at the top: **Skin**, **Hair**, **Colour** (clothes, the iris), **Line** (outlines). **Outline** turns the outline on and off.'),
        t('აირჩიე ჯგუფი (Eyes, Mouths…) და დააწკაპუნე ნაწილზე: სცენის შუაში ჩაჯდება. ან გადაათრიე სცენაზე სასურველ ადგილას.', 'Pick a kind (Eyes, Mouths…) and click a part: it lands in the middle of the view. Or drag it onto the stage where you want it.'),
      ] },
      { k: 'tip', t: t('სახის ნაწილები (თვალები, პირი, ცხვირი, თმა, ქუდი, სათვალე…) სახეზე ჯდება: ჯერ მონიშნე პერსონაჟი ან თავი და დააწკაპუნე ნაწილზე. თვალები თვალების ადგილას დაჯდება, თმა თავზე, სახის ზომაზე მორგებული, და თავთან ერთად იმოძრავებს. გრძელი თმის უკანა ნაწილი თავის უკან ჩადგება.', 'Face parts (eyes, mouth, nose, hair, a hat, glasses…) land on a face: select a character or a head first, then click the part. Eyes go where eyes go, hair on top, sized to the face, and they move with the head. The back of long hair goes behind the head.') },
      { k: 'list', items: [
        t('**პერსონაჟები** (Kid, Girl, Man, Woman, Grandpa, Robot, Dog, Bunny…) მზად არიან ანიმაციისთვის: მხარი › იდაყვი, თეძო › მუხლი და კისერი სახსრებზე ბრუნავს (Bones ან Rotation).', '**Characters** (Kid, Girl, Man, Woman, Grandpa, Robot, Dog, Bunny…) are ready to animate: shoulder › elbow, hip › knee and the neck turn at their joints (Bones, or Rotation).'),
        t('**ტანები** (Bodies) სხვადასხვა აღნაგობის (ბავშვი, მოზრდილი, გამხდარი, მსუქანი, ძლიერი) და ტანსაცმლით (მაისური, კაბა, კოსტიუმი, ჰუდი, სვიტერი, ქვედაკაბა…) სუფთა თავით მოდის: მონიშნე და მიამატე თვალები, პირი, თმა.', '**Bodies** come in several builds (kid, adult, slim, chubby, strong) and outfits (T-shirt, dress, suit, hoodie, sweater, skirt…) with a blank head: select one and add eyes, a mouth, hair.'),
        t('მოხამხამე თვალები (Round, Big shiny, Dot, Eyelashes, Anime, Robot…) swap ჯგუფია: Open / Half / Closed. ჩასვი keyframe Closed-ზე და დაახამხამებს.', 'Blinking eyes (Round, Big shiny, Dot, Eyelashes, Anime, Robot…) are swap groups: Open / Half / Closed. Key Closed for a blink.'),
        t('**მოლაპარაკე პირს** და **Talking lips**-ს Closed / Oh / Open ფორმები აქვს: **Lip sync** ღილაკი მათ თავად იპოვის.', 'The **Talking mouth** and **Talking lips** have Closed / Oh / Open shapes: the **Lip sync** button finds them itself.'),
        t('თავის გარეშე დამატებული **Long (back)** თმა თავის უკან უნდა იყოს: Layers-ში სახის ქვემოთ გადაათრიე.', '**Long (back)** hair added on its own belongs behind the head: drag it below the face in Layers.'),
      ] },
    ],
  },
  {
    id: 'timeline', icon: Clapperboard, title: t('Keyframe-ები და ტაიმლაინი', 'Keyframes and timeline'),
    blocks: [
      { k: 'show', step: 'tracks', t: t('მაჩვენე ტაიმლაინი', 'Show me the timeline') },
      { k: 'h', t: t('keyframe-ის დამატების 4 გზა', '4 ways to add a keyframe') },
      { k: 'list', items: [
        t('**◇ Inspector-ში** ველის გვერდით: მხოლოდ ამ თვისებას (მაგ. Rotation).', '**◇ in the Inspector** next to a field: just that property (e.g. Rotation).'),
        t('**Add key** ([[K]]): მონიშნული ფენების ყველა ანიმირებულ თვისებას (ან ადგილს, თუ ჯერ არაფერია).', '**Add key** ([[K]]): all animated properties of the selected layers (or their position if none yet).'),
        t('**Auto-key** ჩართული: ნებისმიერი ცვლილება თვითონ იწერება.', '**Auto-key** on: any change is written by itself.'),
        t('**ორმაგი კლიკი** ტაიმლაინის ზოლზე.', '**Double-click** a track on the timeline.'),
      ] },
      { k: 'tip', t: t('როცა თვისებას უკვე აქვს keyframe-ები, მისი შეცვლა playhead-ის მომენტში ახალ keyframe-ს წერს ან არსებულს ასწორებს.', 'Once a property has keyframes, changing it writes or updates a keyframe at the playhead.') },
      { k: 'h', t: t('keyframe-ებთან მუშაობა', 'Working with keyframes') },
      { k: 'list', items: [
        t('**გადათრევა** დროს უცვლის. [[Shift]]+კლიკი რამდენიმეს ნიშნავს, ერთად გადაიტანება.', '**Drag** to retime. [[Shift]]+click selects several to move together.'),
        t('**წაშლა:** მონიშნე და [[Del]].', '**Delete:** select and press [[Del]].'),
        t('**Easing** (სიჩქარის ხასიათი): მონიშნე keyframe, Inspector-ში **Easing to next key**. Linear თანაბარია, Ease in-out რბილად იწყება და ჩერდება. [[F9]] სწრაფად აყენებს Ease in-out-ს.', '**Easing** (how speed changes): select a keyframe, **Easing to next key** in the Inspector. Linear is even, Ease in-out starts and stops softly. [[F9]] sets Ease in-out quickly.'),
        t('**Copy / Paste:** [[Ctrl+C]] და [[Ctrl+V]] keyframe-ებს playhead-ზე სვამს, სხვა ფენაზეც.', '**Copy / paste:** [[Ctrl+C]] and [[Ctrl+V]] paste keyframes at the playhead, onto other layers too.'),
      ] },
      { k: 'h', t: t('დრო', 'Time') },
      { k: 'list', items: [
        t('[[Space]] დაკვრა / პაუზა, [[Home]] / [[End]] დასაწყისი / დასასრული, [[,]] და [[.]] ერთი კადრით უკან / წინ.', '[[Space]] play / pause, [[Home]] / [[End]] start / end, [[,]] and [[.]] one frame back / forward.'),
        t('**FPS** რამდენი კადრია წამში (24 ან 30 ჩვეულებრივია). **Duration** სცენის სიგრძეა წამებში.', '**FPS** is frames per second (24 or 30 is usual). **Duration** is the scene length in seconds.'),
        t('**Onion skin** ([[O]], 👻 ღილაკი) წინა მომენტებს წითლად და მომდევნოს მწვანედ აჩვენებს: კარგია მოძრაობის დასაგეგმად.', '**Onion skin** ([[O]], the 👻 button) shows the moments before in red and after in green: handy for planning motion.'),
      ] },
      { k: 'h', t: t('მოძრაობის გზა', 'Motion path') },
      { k: 'p', t: t('როცა ფენა ადგილს იცვლის, სცენაზე მისი გზა ჩანს. **◇** შუა წერტილის გადათრევა გზას ღუნავს, **▢** keyframe-ის ადგილს ცვლის, ორმაგი კლიკი გზაზე ახალ keyframe-ს ამატებს. Inspector › Motion path: **Turn along the path** ფენას მიმართულებით აბრუნებს (თევზი, მანქანა).', 'When a layer moves, its path shows on the stage. Drag the middle **◇** to bend it, a **▢** to move that keyframe, double-click the path to add one. Inspector › Motion path: **Turn along the path** turns the layer the way it goes (fish, car).') },
    ],
  },
  {
    id: 'pictures', icon: ImagePlus, title: t('სურათები და ამოჭრა', 'Pictures and cutting out'),
    blocks: [
      { k: 'h', t: t('სურათის დამატება', 'Adding a picture') },
      { k: 'p', t: t('ჩააგდე ფაილი სცენაზე, ჩასვი [[Ctrl+V]]-ით, ან ზედა ზოლის სურათის ღილაკი ([[I]]). PNG, JPG, WebP, GIF, SVG. გამჭვირვალე ფონიანი PNG საუკეთესოა პერსონაჟისთვის.', 'Drop the file on the stage, paste it with [[Ctrl+V]], or use the picture button in the top bar ([[I]]). PNG, JPG, WebP, GIF, SVG. A PNG with a see-through background is best for characters.') },
      { k: 'list', items: [
        t('**Crop:** ორმაგი კლიკი სურათზე, მერე სახელურები. [[Enter]] ასრულებს.', '**Crop:** double-click the picture, then the handles. [[Enter]] finishes.'),
        t('**Effects** Inspector-ში: Blur, Brightness, Contrast, Saturation, Hue. ისინიც ანიმირდება.', '**Effects** in the Inspector: Blur, Brightness, Contrast, Saturation, Hue. They animate too.'),
      ] },
      { k: 'h', t: t('ერთი სურათიდან ნაწილების გამოყოფა', 'Splitting one picture into parts') },
      { k: 'p', t: t('ერთიან სურათს ხელი რომ ცალკე ამოამოძრაო, ის ცალკე ფენად უნდა ამოჭრა.', 'To move an arm of a single picture on its own, cut it out into a layer of its own.') },
      { k: 'steps', items: [
        t('შემოხაზე ნაწილი: **ჯადოსნური ჯოხით** ([[Q]]) დააწკაპუნე მასზე, ან **Pen**-ით ([[P]]) შემოუარე და პირველ წერტილზე დახურე.', 'Outline the part: click it with the **magic wand** ([[Q]]), or go round it with the **Pen** ([[P]]) and close it on the first point.'),
        t('დააჭირე **Cut out** ([[X]]): ნაწილი ცალკე ფენა ხდება, სურათში ხვრელი რჩება. **Copy out** ([[Shift+X]]) სურათს მთლიანს ტოვებს.', 'Press **Cut out** ([[X]]): the part becomes its own layer and the picture keeps a hole. **Copy out** ([[Shift+X]]) leaves the picture whole.'),
        t('მონიშნე ძველი სურათი და Inspector-ში **Fill holes**: ხვრელი გარშემო არსებულით შეივსება, რომ ნაწილის მოძრაობისას ცარიელი ადგილი არ ჩანდეს.', 'Select the original picture and press **Fill holes** in the Inspector: the hole is painted in from around it, so no gap shows when the part moves.'),
        t('ამოჭრილ ნაწილს ⊕ pivot სახსარზე გადაუტანე (მაგ. მხარზე) და შეაბრუნე.', 'Move the cut part’s ⊕ pivot to its joint (e.g. the shoulder) and rotate it.'),
      ] },
      { k: 'tip', t: t('ჯოხის ზოლზე: **Tolerance** რამდენად მსგავსი ფერი აიღოს; **Invert** ყველაფერს აბრუნებს (დააწკაპუნე ფონზე, მერე Invert: მთელი პერსონაჟი შემოიხაზება). **Erase** შემოხაზულს შლის და ადგილს ავსებს.', 'On the wand bar: **Tolerance** is how alike the colour must be; **Invert** flips the pick (click the background, then Invert: the whole character is outlined). **Erase** removes what is outlined and fills the spot.') },
      { k: 'h', t: t('სურათი ვექტორად (Trace)', 'Picture to shapes (Trace)') },
      { k: 'p', t: t('მონიშნე სურათი და Inspector-ში **Trace to shapes**: სურათი ბრტყელი ფერების ვექტორულ ფორმებად იქცევა, ყოველ ფერს თავისი ფორმა აქვს. მათ ჩვეულებრივ ნახატივით ღებავ, შლი, ჭრი ლასოთი, აჯგუფებ და ამოძრავებ. ფოტო იმალება, არ იშლება.', 'Select a picture and use **Trace to shapes** in the Inspector: the picture becomes flat-colour vector shapes, one per colour. Recolour, erase, cut with the lasso, group and animate them like your own drawing. The photo is hidden, not deleted.') },
      { k: 'list', items: [
        t('**Line art:** ქაღალდზე დახატული ნახატის ფოტო: ხაზები სუფთა ფორმებად იქცევა, ქაღალდი ქრება. ხელით ხატე, მერე გააცოცხლე.', '**Line art:** a photo of a drawing on paper: the lines become clean shapes, the paper goes. Draw by hand, then bring it to life.'),
        t('**Logo, Cartoon, Photo:** რამდენი ფერი და დეტალი. ზოლზე **Colours** და **Detail** ცვლი და შედეგი მაშინვე ხელახლა იხაზება.', '**Logo, Cartoon, Photo:** how many colours and how much detail. Change **Colours** and **Detail** on the bar and it traces again at once.'),
        t('**No background** ფონის ფერს (ქაღალდს, ერთფეროვან ფონს) აშორებს. **Done** ([[Enter]]) ინახავს, **Cancel** ფოტოს აბრუნებს.', '**No background** leaves out the backdrop colour (paper, a plain background). **Done** ([[Enter]]) keeps it, **Cancel** brings the photo back.'),
      ] },
    ],
  },
  {
    id: 'bones', icon: Bone, title: t('მოხრა და ძვლები', 'Bending and bones'),
    blocks: [
      { k: 'h', t: t('სურათის მოხრა (Mesh)', 'Bending a picture (Mesh)') },
      { k: 'steps', items: [
        t('მონიშნე სურათი და დააჭირე [[W]] (ან Inspector › **Mesh**).', 'Select a picture and press [[W]] (or Inspector › **Mesh**).'),
        t('გადაათრიე ბადის მწვანე წერტილები: სურათი რბილად მოიხრება (ლოყა, თმა, კაბა ქარში).', 'Drag the green mesh points: the picture bends softly (a cheek, hair, a dress in the wind).'),
        t('[[Esc]] ასრულებს. მოხრა keyframe-ით ანიმირდება, როგორც ნებისმიერი თვისება.', '[[Esc]] finishes. The bend animates with keyframes like any property.'),
      ] },
      { k: 'h', t: t('ძვლები: ხელი და ფეხი თავისით იხრება', 'Bones: arms and legs bend by themselves') },
      { k: 'p', t: t('აირჩიე **Bones** ([[J]]). ზოლზე ორი რეჟიმია:', 'Pick **Bones** ([[J]]). Its bar has two modes:') },
      { k: 'list', items: [
        t('**Pose:** გადაათრიე მტევანი ან ტერფი: მხარი და იდაყვი (თეძო და მუხლი) თავისით შემობრუნდება. **Joints 1/2/3/All**: რამდენი სახსარი ბრუნავს. **Pin**: ნაწილს ადგილზე ამაგრებს (მაგ. ფეხი იატაკზე).', '**Pose:** drag a hand or a foot: the shoulder and elbow (hip and knee) turn by themselves. **Joints 1/2/3/All**: how many joints turn. **Pin**: holds a part in place (e.g. a foot on the floor).'),
        t('**Draw:** სურათზე დააწკაპუნე სახსრებზე რიგრიგობით (მხარი → იდაყვი → მაჯა) და ორმაგი კლიკით დაასრულე. ძვლები შეიქმნება და სურათი მათ თავისით მიება. მერე **Pose**-ში გადაათრიე და სურათი მოიხრება.', '**Draw:** on a picture click the joints in turn (shoulder → elbow → wrist) and double-click to end. Bones are made and the picture binds to them by itself. Then drag in **Pose** and the picture bends.'),
      ] },
      { k: 'p', t: t('ძვლები ჯგუფებიდანაც მუშაობს: თუ პერსონაჟი ჯგუფებად არის აწყობილი და pivot-ები სახსრებზეა, ჩონჩხი უკვე მზადაა.', 'Bones also come from groups: if the character is built of groups with pivots at the joints, the skeleton is already there.') },
      { k: 'h', t: t('სურათის ძვლებზე მიბმა და წონები', 'Binding a picture to bones, and weights') },
      { k: 'list', items: [
        t('Inspector › Mesh › **Bind to bones**: სურათი ძვლებთან ერთად იღუნება (Draw ამას თვითონ აკეთებს).', 'Inspector › Mesh › **Bind to bones**: the picture bends with the bones (Draw does this by itself).'),
        t('**Reach:** რა მანძილზე მიჰყვება სურათი ძვლებს. მთელი ტანის სურათზე **Near the bones** ტანსა და თავს ადგილზე ტოვებს.', '**Reach:** how far from the bones the picture follows them. On a whole-body picture **Near the bones** keeps the body and head still.'),
        t('**Paint weights:** თუ სადმე არასწორად იღუნება, ხელით დახატე: წითელი = მთლიანად მიჰყვება არჩეულ ძვალს, ლურჯი = არ მიჰყვება. [[Alt]] აკლებს, [[Shift]] არბილებს, [[Esc]] ასრულებს.', '**Paint weights:** if it bends wrongly somewhere, paint it: red = follows the chosen bone fully, blue = not at all. [[Alt]] takes away, [[Shift]] smooths, [[Esc]] ends.'),
      ] },
      { k: 'tip', t: t('ძვლით მოხრა Rotation-ს წერს: ჩართე **Auto-key** და პოზიდან პოზამდე ანიმაცია პირდაპირ ძვლებით გააკეთე.', 'Posing with bones writes Rotation: turn on **Auto-key** and animate pose to pose right with the bones.') },
    ],
  },
  {
    id: 'drawing', icon: Brush, title: t('ხატვა კადრ-კადრით', 'Drawing frame by frame'),
    blocks: [
      { k: 'list', items: [
        t('**ფუნჯი** ([[B]]): ხატე სცენაზე. ზოლზე ფერი, ზომა ([[{]] [[}]]), Pressure (პლანშეტის კალამი), ხაზის მოსწორება. [[Alt]] შლის.', '**Brush** ([[B]]): draw on the stage. The bar has colour, size ([[{]] [[}]]), pressure (tablet pen), smoothing. [[Alt]] erases.'),
        t('**საშლელი** (ზოლის ღილაკი ან [[Alt]]): **Cut** რეჟიმში მხოლოდ იმ ადგილს შლის, სადაც გაივლის: გადაჭრილი ხაზი ორ ნაწილად იყოფა, შუაში წაშლა ხვრელს ტოვებს. **Whole** მთელ ხაზს შლის (Pen-ის ხაზებსაც).', '**Eraser** (bar button or [[Alt]]): **Cut** rubs out only where it goes: a line cut through becomes two pieces, rubbing inside a shape leaves a hole. **Whole** removes the whole line (pen lines too).'),
        t('**ვედრო** ([[F]]): დააწკაპუნე ხაზებით შემოსაზღვრულ ადგილში და შეივსება ფუნჯის ფერით. შევსება ხაზების ქვეშ ჯდება, შიგნით არსებულ ნაწილებს (თვალებს) ხვრელად ტოვებს. თუ ადგილი ღიაა, აირჩიე უფრო დიდი **Gap**. შევსებაზე სხვა ფერით დაწკაპუნება ფერს უცვლის.', '**Paint bucket** ([[F]]): click inside an area the lines close in and it fills with the brush colour. The fill sits under the lines and leaves what is inside (eyes) as holes. If the area is open, pick a bigger **Gap**. Clicking a fill with another colour recolours it.'),
        t('**ლასო** ([[A]]): შემოხაზე ნახატის ნაწილი და ის ცალკე ნაწილებად ამოიჭრება და აირჩევა. გადაათრიე სხვაგან, წაშალე, ან **Group**-ით გააერთიანე, რომ მოაბრუნო და გაზარდო. [[Shift]] არჩეულს უმატებს.', '**Lasso** ([[A]]): draw a loop round part of a drawing and it is cut out as pieces of their own, picked. Drag them elsewhere, delete them, or **Group** them to turn and resize. [[Shift]] adds to what is picked.'),
        t('**Merge** ([[Ctrl+M]], ფუნჯისა და ლასოს ზოლზე ან Inspector-ში): ერთი ფერის შტრიხები ერთ ფორმად ერთდება, ყოველ ფერს თავისი ფორმა აქვს. მონიშნე შტრიხები ან მთელი ნახატი (Drawing).', '**Merge** ([[Ctrl+M]], on the brush and lasso bars or in the Inspector): strokes of one colour join into one shape, each colour its own. Select the strokes or a whole drawing.'),
        t('**ფერები**: ფუნჯისა და ვედროს ზოლზე არის პიპეტი ([[D]]) და პალიტრის ღილაკი. პალიტრაში ინახება ფილმის ფერები (**Add to palette**, **Save all**), ჩანს სცენაში გამოყენებული და ბოლოს გამოყენებული ფერები. ფერის ყველგან შესაცვლელად აირჩიე ახალი ფერი და ძველ ფერზე დააჭირე ⇄-ს.', '**Colours**: the brush and bucket bars have the eyedropper ([[D]]) and the colours button. The palette keeps the colours of the movie (**Add to palette**, **Save all**) and shows the colours the scene uses and the ones used lately. To change a colour everywhere, pick the new colour and press ⇄ on the old one.'),
        t('**ფუნჯის ტიპები** (ზოლის პირველ რიგში): **Pen** თანაბარი ხაზი; **Ink** ბოლოებში წვრილდება და სწრაფ მოძრაობაზე თხელდება; **Marker** განიერი და ოდნავ გამჭვირვალე; **Pencil** წვრილი, ესკიზისთვის; **Calligraphy** დახრილი წვერი; **Soft** რბილი კიდეებით (ჩრდილი, ლოყების სიწითლე); **Shape** შემოხაზული ადგილი ივსება.', '**Brush kinds** (first row of the bar): **Pen** an even line; **Ink** thin at the ends and where you move fast; **Marker** wide and a little see-through; **Pencil** thin, for sketching; **Calligraphy** a slanted nib; **Soft** blurred edges (shading, blush); **Shape** fills the area you draw round.'),
        t('**მხატვრობის გარეშე:** ხატვის ბოლოს მაუსი გააჩერე ნახევარი წამით: მრუდე წრე სუფთა წრე ხდება, ასევე ელიფსი, სამკუთხედი, ოთხკუთხედი და სწორი ხაზი. **Shapes** ღილაკით ეს ყოველთვის ხდება. [[Shift]] ხატვისას სწორ ხაზს ავლებს. **Smoothing** სლაიდერი ხელის კანკალს ასწორებს.', '**No drawing skills needed:** at the end of a stroke hold the mouse still for half a second: a rough circle becomes a neat one, the same for an ellipse, triangle, rectangle and straight line. With **Shapes** on it always happens. [[Shift]] while drawing makes a straight line. The **Smoothing** slider takes out a shaky hand.'),
        t('**სარკე** (ზოლის მეორე რიგში): ერთ მხარეს ხატავ და მეორეზე სარკისებურად ჩნდება (სახე, სხეული); ორივე მიმართულებით ოთხი ერთდროულად. სარკის ხაზის გადასაწევად ცისფერი წერტილი გადაათრიე.', '**Mirror** (second row of the bar): draw one side and the other appears mirrored (faces, bodies); both ways gives four at once. Drag the blue dot to move the mirror line.'),
        t('შტრიხები ერთ ნახატში (Drawing) გროვდება. **New drawing** ახალს იწყებს.', 'Strokes collect in one drawing. **New drawing** starts a new one.'),
      ] },
      { k: 'h', t: t('კადრ-კადრით ანიმაცია', 'Frame-by-frame animation') },
      { k: 'steps', items: [
        t('ფუნჯის ზოლზე დააჭირე **New frame**: შეიქმნება პირველი ცარიელი კადრი. დახატე.', 'Press **New frame** on the brush bar: the first empty frame is made. Draw.'),
        t('ისევ **New frame**: დრო 2 კადრით წინ წავა და ახალი ცარიელი კადრი გაჩნდება. ჩართე **Onion skin** ([[O]]): წინა ნახატი მკრთალად ჩანს, მის მიხედვით დახატე შემდეგი.', '**New frame** again: time moves on 2 frames and a new empty frame appears. Turn on **Onion skin** ([[O]]): the last drawing shows faintly, draw the next one over it.'),
        t('გაიმეორე და [[Space]]-ით ნახე.', 'Repeat, and press [[Space]] to watch.'),
      ] },
    ],
  },
  {
    id: 'sound', icon: Mic, title: t('ხმა და ლაპარაკი', 'Sound and lip sync'),
    blocks: [
      { k: 'list', items: [
        t('**დამატება:** ♪ ღილაკი ტაიმლაინის ზოლზე, ან ხმის ფაილის (MP3, WAV…) ტაიმლაინზე ჩაგდება.', '**Add:** the ♪ button on the timeline bar, or drop a sound file (MP3, WAV…) on the timeline.'),
        t('ტაიმლაინზე ხმის ტალღა ჩანს. გადაათრიე გადასატანად, კიდეები ჭრის. ხმის სიმაღლე Inspector-შია. [[M]] რედაქტორში ხმას თიშავს.', 'The sound wave shows on the timeline. Drag to move it, drag the edges to trim. Volume is in the Inspector. [[M]] mutes the editor.'),
      ] },
      { k: 'h', t: t('ავტომატური ლაპარაკი (lip sync)', 'Automatic talking (lip sync)') },
      { k: 'steps', items: [
        t('გააკეთე პირის **swap ჯგუფი**: დახურული, ცოტა ღია, ღია, ფართოდ ღია.', 'Make a **swap group** of mouths: closed, a bit open, open, wide open.'),
        t('მონიშნე ის. Inspector-ში **Lip sync from sound**: აირჩიე ხმა და რომელი პირი რა ხმამაღლობას შეესაბამება.', 'Select it. In the Inspector, **Lip sync from sound**: pick the sound and which mouth goes with which loudness.'),
        t('**Generate lip sync**: პირი ხმის მიხედვით თვითონ იმოძრავებს.', '**Generate lip sync**: the mouth moves with the sound by itself.'),
      ] },
    ],
  },
  {
    id: 'camera', icon: Camera, title: t('კამერა', 'Camera'),
    blocks: [
      { k: 'list', items: [
        t('ზედა ზოლის **კამერის** ღილაკი კამერას ამატებს: ნარინჯისფერი ჩარჩო. ვიდეოში მხოლოდ ის ჩანს, რაც ჩარჩოშია.', 'The **camera** button in the top bar adds a camera: an orange frame. The video shows only what is inside it.'),
        t('ჩარჩოს კიდე გადაწევს, კუთხეები ზუმავს, Inspector-ში **Zoom**, **Rotation** და **Shake** (კანკალი დარტყმისთვის). ყველაფერი keyframe-ებით ანიმირდება.', 'Drag its edge to pan, the corners to zoom; the Inspector has **Zoom**, **Rotation** and **Shake** (for a hit). Everything animates with keyframes.'),
        t('[[C]] (Camera view) აჩვენებს ზუსტად იმას, რაც ვიდეოში იქნება. ისევ [[C]] რედაქტირებას აბრუნებს.', '[[C]] (Camera view) shows exactly what the video will. [[C]] again goes back to editing.'),
      ] },
    ],
  },
  {
    id: 'scenes', icon: Film, title: t('სცენები და ფილმი', 'Scenes and the movie'),
    blocks: [
      { k: 'show', step: 'scenes', t: t('მაჩვენე სცენების ზოლი', 'Show me the scenes bar') },
      { k: 'list', items: [
        t('**+** ახალ სცენას ამატებს, ბარათზე დაწკაპუნება სცენაში გადადის ([[PageUp]] / [[PageDown]]).', '**+** adds a scene, clicking a card goes to it ([[PageUp]] / [[PageDown]]).'),
        t('ბარათებს შორის ღილაკი **გადასვლას** ცვლის: Cut, Fade (შავში), Dissolve (ერთმანეთში).', 'The button between cards changes the **transition**: Cut, Fade (through black), Dissolve (into each other).'),
        t('**Movie** მთელ ფილმს უკრავს სცენებით, გადასვლებით და ხმით.', '**Movie** plays the whole film with scenes, transitions and sound.'),
        t('ფენების გადატანა სცენიდან სცენაში: [[Ctrl+C]], სხვა სცენა, [[Ctrl+V]]: იმავე ადგილას ჩაჯდება.', 'Moving layers between scenes: [[Ctrl+C]], another scene, [[Ctrl+V]]: they land in the same place.'),
      ] },
      { k: 'h', t: t('სიმბოლოები: ერთხელ გააკეთე, ბევრგან გამოიყენე', 'Symbols: make once, use many times') },
      { k: 'p', t: t('სიარულის ციკლი, თვალის დახამხამება, ხე. მონიშნე ფენები და [[F8]]: სიმბოლო გახდება და **Library** ჩანართში გამოჩნდება. ორმაგი კლიკი რედაქტირებს (ყველა ასლი ერთად იცვლება). Inspector-ში **Loop / Ping-pong / Play once** და სიჩქარე.', 'A walk cycle, a blink, a tree. Select layers and press [[F8]]: it becomes a symbol and shows in the **Library** tab. Double-click edits it (every copy changes). The Inspector has **Loop / Ping-pong / Play once** and speed.') },
    ],
  },
  {
    id: 'save', icon: Download, title: t('შენახვა და ექსპორტი', 'Saving and export'),
    blocks: [
      { k: 'list', items: [
        t('**ავტომატური შენახვა:** ყოველი ცვლილება ამ ბრაუზერში ინახება. ფანჯარა რომ დახურო, მერე ისევ აქ დაგხვდება.', '**Auto-save:** every change is kept in this browser. Close the window and it is still here next time.'),
        t('**Save JSON** ([[Ctrl+S]]): მთელი ფილმი ერთ ფაილად, სურათებით და ხმით. **Open JSON** ([[Ctrl+O]]) ხსნის. ასე გადაიტან სხვა კომპიუტერზე.', '**Save JSON** ([[Ctrl+S]]): the whole movie in one file, pictures and sounds included. **Open JSON** ([[Ctrl+O]]) opens it. Use it to move to another computer.'),
      ] },
      { k: 'warn', t: t('ბრაუზერის მონაცემების გასუფთავება ავტომატურ შენახვას შლის. მნიშვნელოვანი ნამუშევარი დროდადრო **Save JSON**-ით შეინახე.', 'Clearing the browser’s data wipes the auto-save. Save important work with **Save JSON** now and then.') },
      { k: 'show', step: 'export', t: t('მაჩვენე Export ღილაკი', 'Show me the Export button') },
      { k: 'h', t: t('რომელი ფორმატი ავირჩიო?', 'Which format?') },
      { k: 'list', items: [
        t('**MP4:** ჩვეულებრივი ვიდეო ხმით: ტელეფონი, YouTube, სოციალური ქსელები. ყველაზე ხშირად ეს გჭირდება.', '**MP4:** an ordinary video with sound: phones, YouTube, social media. Usually this is the one.'),
        t('**GIF:** მოკლე, უხმო, თავისით ტრიალებს: ჩატები, ვებგვერდები.', '**GIF:** short, silent, loops by itself: chats, web pages.'),
        t('**WebM:** ვიდეო, რომელიც რეალურ დროში იწერება.', '**WebM:** a video recorded in real time.'),
        t('**SVG:** ანიმაცია ვებგვერდისთვის, ნებისმიერ ზომაზე მკვეთრი.', '**SVG:** an animation for web pages, sharp at any size.'),
        t('**JSON:** პროექტის ფაილი, რომ მერე გახსნა და გააგრძელო.', '**JSON:** the project file, to open and continue later.'),
        t('**Game · Sprite sheet:** თამაშისთვის (Unity, Godot, Phaser…). იხ. ქვემოთ.', '**Game · Sprite sheet:** for games (Unity, Godot, Phaser…). See below.'),
      ] },
      { k: 'h', t: t('ანიმაცია თამაშისთვის (Unity და სხვა)', 'Animations for a game (Unity and others)') },
      { k: 'steps', items: [
        t('ყოველი მოძრაობა ცალკე **სცენაში** გააკეთე: idle, walk, run, attack… პერსონაჟი ყველა სცენაში ერთ ადგილას იყოს. ([[Ctrl+C]] / [[Ctrl+V]] სცენებს შორის იმავე ადგილას სვამს.)', 'Make each move in its own **scene**: idle, walk, run, attack… with the character in the same place in each. ([[Ctrl+C]] / [[Ctrl+V]] between scenes keeps the place.)'),
        t('ფონი დამალე (თვალი Layers-ში): ყველაფერი, რაც ჩანს, კადრში მოხვდება. სცენის ფერი და კამერა არ ითვლება.', 'Hide the background (the eye in Layers): everything visible goes into the frames. The stage colour and the camera are left out.'),
        t('**Export › Game · Sprite sheet**: მონიშნე სცენები, დაარქვი სახელები (walk, attack), აირჩიე Loop, FPS და ზომა, დააჭირე **Make sprite sheets**, მერე **Download**.', '**Export › Game · Sprite sheet**: tick the scenes, name them (walk, attack), set Loop, FPS and size, press **Make sprite sheets**, then **Download**.'),
        t('**Unity:** გახსენი ZIP და საქაღალდე Unity-ის Project ფანჯარაში გადაათრიე. თან მოყოლილი სკრიპტი თვითონ შექმნის sprite-ებს, ანიმაციებს, Animator Controller-ს და prefab-ს. prefab სცენაზე გადაათრიე და Play.', '**Unity:** unzip and drag the folder into Unity’s Project window. The script that comes with it makes the sprites, animations, an Animator Controller and a prefab by itself. Drag the prefab into the scene and press Play.'),
      ] },
      { k: 'tip', t: t('Godot-ის, Phaser-ის და სხვა ძრავების ინსტრუქცია ZIP-ის README.txt-შია. ყველა კადრი ერთი ზომისაა და ბადეში დგას, ამიტომ ნებისმიერი ძრავი ჭრის კადრის ზომით.', 'Steps for Godot, Phaser and other engines are in README.txt in the ZIP. Every frame has one size in a plain grid, so any engine can cut it by cell size.') },
    ],
  },
  {
    id: 'keys', icon: Keyboard, title: t('კლავიშები', 'Keyboard shortcuts'),
    blocks: [
      { k: 'keys', rows: [
        ['Ctrl+Z', t('გაუქმება', 'Undo')],
        ['Ctrl+Shift+Z', t('დაბრუნება', 'Redo')],
        ['Ctrl+S / Ctrl+O', t('შენახვა / გახსნა (JSON)', 'Save / open (JSON)')],
        ['Ctrl+C / X / V', t('კოპირება / ამოჭრა / ჩასმა', 'Copy / cut / paste')],
        ['Ctrl+D', t('დუბლირება', 'Duplicate')],
        ['Ctrl+G / Ctrl+Shift+G', t('დაჯგუფება / დაშლა', 'Group / ungroup')],
        ['Ctrl+A', t('ყველაფრის მონიშვნა', 'Select all')],
        ['Del', t('წაშლა', 'Delete')],
        ['Ctrl+M', t('შტრიხების გაერთიანება (Merge)', 'Merge strokes')],
        ['Esc', t('რეჟიმიდან გამოსვლა / მონიშვნის მოხსნა', 'Leave a mode / deselect')],
        ['V R E S T P', t('Select, მართკუთხედი, ელიფსი, ვარსკვლავი, ტექსტი, Pen', 'Select, rectangle, ellipse, star, text, pen')],
        ['Q A B F D J H', t('ჯადოსნური ჯოხი, ლასო, ფუნჯი, ვედრო, პიპეტი, ძვლები, ხელი', 'Magic wand, lasso, brush, paint bucket, eyedropper, bones, hand')],
        ['I', t('სურათის იმპორტი', 'Import picture')],
        ['Space', t('დაკვრა / პაუზა (დაჭერით და თრევით: სცენის გადაწევა)', 'Play / pause (hold and drag: pan)')],
        ['Home / End', t('დასაწყისი / დასასრული', 'Start / end')],
        [', / .', t('ერთი კადრით უკან / წინ', 'One frame back / forward')],
        ['K', t('keyframe მონიშნულზე', 'Keyframe the selection')],
        ['F9', t('Ease in-out მონიშნულ keyframe-ებზე', 'Ease in-out on selected keyframes')],
        ['L', t('გამეორება', 'Loop')],
        ['O', t('Onion skin', 'Onion skin')],
        ['W', t('სურათის მოხრა (Mesh)', 'Bend a picture (mesh)')],
        ['X / Shift+X', t('Cut out / Copy out', 'Cut out / copy out')],
        ['[ / ]', t('Swap ჯგუფის წინა / შემდეგი ნაწილი', 'Previous / next part of a swap group')],
        ['F8', t('სიმბოლოს შექმნა', 'Make a symbol')],
        ['C', t('Camera view', 'Camera view')],
        ['G / Shift+R', t('ბადე / სახაზავები', 'Grid / rulers')],
        ['+ / - / Shift+1', t('ზუმი / მთელი სცენა', 'Zoom / fit the stage')],
        ['M', t('ხმის დადუმება რედაქტორში', 'Mute the editor')],
        ['PageUp / PageDown', t('წინა / შემდეგი სცენა', 'Previous / next scene')],
        ['F1', t('ეს დახმარება', 'This help')],
      ] },
    ],
  },
  {
    id: 'trouble', icon: LifeBuoy, title: t('თუ რამე არ გამოდის', 'If something does not work'),
    blocks: [
      { k: 'list', items: [
        t('**სცენაზე დაწკაპუნებით ვერ ვნიშნავ:** შეიძლება სხვა ხელსაწყოა არჩეული. დააჭირე [[V]]. ან ფენა დაბლოკილია (საკეტი Layers-ში).', '**Clicking on the stage does not select:** another tool may be picked. Press [[V]]. Or the layer is locked (the lock in Layers).'),
        t('**ვერაფერს ვცვლი სცენაზე:** შესაძლოა Camera view-ში ხარ. დააჭირე [[C]].', '**Nothing on the stage can be changed:** you may be in Camera view. Press [[C]].'),
        t('**მოძრაობა არ ჩანს დაკვრისას:** ფენას ორი keyframe მაინც სჭირდება სხვადასხვა დროს და სხვადასხვა მნიშვნელობით. იხ. „პირველი ანიმაცია“.', '**No motion when playing:** a layer needs at least two keyframes at different times with different values. See “Your first animation”.'),
        t('**შევცვალე, მაგრამ მთელ ანიმაციაზე შეიცვალა:** თვისებას keyframe-ები არ ჰქონდა. დაამატე ◇ ან ჩართე Auto-key.', '**I changed it but it changed for the whole animation:** the property had no keyframes. Add a ◇ or turn on Auto-key.'),
        t('**რეჟიმში ჩავრჩი** (crop, mesh, წონები, pen): [[Esc]].', '**Stuck in a mode** (crop, mesh, weights, pen): [[Esc]].'),
        t('**პანელი გაქრა:** ზედა ზოლის მარჯვნივ Layers და Inspector ღილაკებით გამოაჩინე.', '**A panel disappeared:** bring it back with the Layers and Inspector buttons at the right of the top bar.'),
        t('**სცენა ეკრანიდან გავიდა:** [[Shift+1]] მთელ სცენას აჩვენებს.', '**The stage went off screen:** [[Shift+1]] shows the whole stage.'),
        t('**რამე წავშალე:** [[Ctrl+Z]].', '**I deleted something:** [[Ctrl+Z]].'),
      ] },
    ],
  },
];
