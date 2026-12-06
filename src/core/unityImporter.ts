/**
 * The Unity editor script shipped with a sprite sheet export: on import it slices the sheets into
 * sprites, makes an animation clip per sheet, an Animator Controller with a state per clip and a prefab.
 */
export const UNITY_IMPORTER = String.raw`// Motion Studio -> Unity
// Builds sprites, animation clips, an Animator Controller and a prefab from the sprite sheets
// Motion Studio exports (Export > Game · Sprite sheet). It runs by itself when the export is
// imported; to run it again: right-click the .motionstudio.json file > Motion Studio > Rebuild animations.
// Keep this file inside a folder named "Editor" (the export has it so). Needs the "2D Sprite" package
// (2D projects have it; otherwise Window > Package Manager > Unity Registry > 2D Sprite).
#if UNITY_EDITOR
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Animations;
using UnityEditor.U2D.Sprites;
using UnityEngine;

namespace MotionStudio
{
    [System.Serializable]
    public class SheetClip
    {
        public string name;
        public string sheet;
        public int frames;
        public int columns;
        public int rows;
        public float fps;
        public bool loop;
        public int width;
        public int height;
    }

    [System.Serializable]
    public class SheetData
    {
        public string format;
        public int version;
        public string name;
        public float fps;
        public int cellWidth;
        public int cellHeight;
        public float pivotX;
        public float pivotY;
        public float pixelsPerUnit;
        public SheetClip[] clips;
    }

    public class MotionStudioImporter : AssetPostprocessor
    {
        const string Suffix = ".motionstudio.json";

        // a new or changed export is built as soon as Unity has imported it
        static void OnPostprocessAllAssets(string[] imported, string[] deleted, string[] moved, string[] movedFrom)
        {
            var list = imported.Where(p => p.EndsWith(Suffix)).ToList();
            if (list.Count == 0) return;
            EditorApplication.delayCall += () => { foreach (var p in list) Build(p); };
        }

        // when this script comes in together with the export, the export was imported before the script
        // compiled: build every export that has no Animator Controller yet
        [InitializeOnLoadMethod]
        static void BuildNew()
        {
            EditorApplication.delayCall += () =>
            {
                foreach (var guid in AssetDatabase.FindAssets("t:TextAsset"))
                {
                    var p = AssetDatabase.GUIDToAssetPath(guid);
                    if (!p.EndsWith(Suffix)) continue;
                    var d = Read(p);
                    if (d != null && !File.Exists(Dir(p) + "/" + d.name + ".controller")) Build(p);
                }
            };
        }

        [MenuItem("Assets/Motion Studio/Rebuild animations")]
        static void Rebuild()
        {
            foreach (var o in Selection.objects)
            {
                var p = AssetDatabase.GetAssetPath(o);
                if (p.EndsWith(Suffix)) Build(p);
            }
        }

        [MenuItem("Assets/Motion Studio/Rebuild animations", true)]
        static bool CanRebuild()
        {
            return Selection.objects.Any(o => AssetDatabase.GetAssetPath(o).EndsWith(Suffix));
        }

        static string Dir(string path)
        {
            return Path.GetDirectoryName(path).Replace('\\', '/');
        }

        static SheetData Read(string path)
        {
            try
            {
                var d = JsonUtility.FromJson<SheetData>(File.ReadAllText(path));
                return d != null && d.format == "motion-studio-sprites" && d.clips != null ? d : null;
            }
            catch (System.Exception e)
            {
                Debug.LogWarning("Motion Studio: cannot read " + path + ": " + e.Message);
                return null;
            }
        }

        public static void Build(string jsonPath)
        {
            var d = Read(jsonPath);
            if (d == null) return;
            var dir = Dir(jsonPath);
            var clips = new List<AnimationClip>();
            Sprite first = null;
            foreach (var c in d.clips)
            {
                var sprites = Slice(dir + "/" + c.sheet, d, c);
                if (sprites.Count == 0)
                {
                    Debug.LogWarning("Motion Studio: no sprites in " + dir + "/" + c.sheet);
                    continue;
                }
                if (first == null) first = sprites[0];
                clips.Add(MakeClip(dir, d, c, sprites));
            }
            if (clips.Count == 0) return;
            var ctrl = MakeController(dir, d, clips);
            MakePrefab(dir, d, ctrl, first);
            AssetDatabase.SaveAssets();
            Debug.Log("Motion Studio: " + d.name + " ready: " + string.Join(", ", clips.Select(x => x.name)) + " (" + dir + ")");
        }

        /** Cut a sheet into its frames, in a grid of cellWidth x cellHeight from the top left. */
        static List<Sprite> Slice(string texPath, SheetData d, SheetClip c)
        {
            var ti = AssetImporter.GetAtPath(texPath) as TextureImporter;
            if (ti == null) return new List<Sprite>();
            ti.textureType = TextureImporterType.Sprite;
            ti.spriteImportMode = SpriteImportMode.Multiple;
            ti.spritePixelsPerUnit = d.pixelsPerUnit > 0 ? d.pixelsPerUnit : 100;
            ti.alphaIsTransparency = true;
            ti.mipmapEnabled = false;
            ti.textureCompression = TextureImporterCompression.Uncompressed;
            int max = 2048;
            while (max < Mathf.Max(c.width, c.height) && max < 16384) max *= 2;
            ti.maxTextureSize = max;
            ti.SaveAndReimport();

            var factory = new SpriteDataProviderFactories();
            factory.Init();
            var dp = factory.GetSpriteEditorDataProviderFromObject(ti);
            dp.InitSpriteEditorDataProvider();
            // sprites keep their ids on a rebuild, so whatever uses them keeps working
            var old = new Dictionary<string, GUID>();
            foreach (var r in dp.GetSpriteRects()) old[r.name] = r.spriteID;
            var rects = new List<SpriteRect>();
            for (int i = 0; i < c.frames; i++)
            {
                int col = i % c.columns, row = i / c.columns;
                string n = c.name + "_" + i.ToString("000");
                GUID id;
                if (!old.TryGetValue(n, out id)) id = GUID.Generate();
                rects.Add(new SpriteRect
                {
                    name = n,
                    rect = new Rect(col * d.cellWidth, c.height - (row + 1) * d.cellHeight, d.cellWidth, d.cellHeight),
                    alignment = SpriteAlignment.Custom,
                    pivot = new Vector2(d.pivotX, 1f - d.pivotY),
                    spriteID = id,
                });
            }
            dp.SetSpriteRects(rects.ToArray());
#if UNITY_2021_2_OR_NEWER
            var names = dp.GetDataProvider<ISpriteNameFileIdDataProvider>();
            if (names != null) names.SetNameFileIdPairs(rects.Select(r => new SpriteNameFileIdPair(r.name, r.spriteID)).ToList());
#endif
            dp.Apply();
            (dp.targetObject as AssetImporter).SaveAndReimport();
            return AssetDatabase.LoadAllAssetsAtPath(texPath).OfType<Sprite>()
                .Where(s => s.name.StartsWith(c.name + "_"))
                .OrderBy(s => s.name, System.StringComparer.Ordinal).ToList();
        }

        static AnimationClip MakeClip(string dir, SheetData d, SheetClip c, List<Sprite> sprites)
        {
            float fps = c.fps > 0 ? c.fps : d.fps > 0 ? d.fps : 12;
            string path = dir + "/" + c.name + ".anim";
            var clip = AssetDatabase.LoadAssetAtPath<AnimationClip>(path);
            bool fresh = clip == null;
            if (fresh) clip = new AnimationClip();
            clip.frameRate = fps;
            var binding = EditorCurveBinding.PPtrCurve("", typeof(SpriteRenderer), "m_Sprite");
            var keys = new ObjectReferenceKeyframe[sprites.Count + 1];
            for (int i = 0; i < sprites.Count; i++) keys[i] = new ObjectReferenceKeyframe { time = i / fps, value = sprites[i] };
            // the last frame shows for a whole frame too
            keys[sprites.Count] = new ObjectReferenceKeyframe { time = sprites.Count / fps, value = sprites[sprites.Count - 1] };
            AnimationUtility.SetObjectReferenceCurve(clip, binding, keys);
            var s = AnimationUtility.GetAnimationClipSettings(clip);
            s.loopTime = c.loop;
            AnimationUtility.SetAnimationClipSettings(clip, s);
            if (fresh) AssetDatabase.CreateAsset(clip, path);
            else EditorUtility.SetDirty(clip);
            return clip;
        }

        static AnimatorController MakeController(string dir, SheetData d, List<AnimationClip> clips)
        {
            string path = dir + "/" + d.name + ".controller";
            var ctrl = AssetDatabase.LoadAssetAtPath<AnimatorController>(path);
            bool fresh = ctrl == null;
            if (fresh) ctrl = AnimatorController.CreateAnimatorControllerAtPath(path);
            var sm = ctrl.layers[0].stateMachine;
            foreach (var clip in clips)
            {
                var st = sm.states.Select(x => x.state).FirstOrDefault(x => x.name == clip.name);
                if (st == null) st = sm.AddState(clip.name);
                st.motion = clip;
            }
            if (fresh)
            {
                // an idle clip plays first, else the first one
                var idle = sm.states.Select(x => x.state).FirstOrDefault(x => x.name.ToLower().Contains("idle"));
                sm.defaultState = idle != null ? idle : sm.states[0].state;
            }
            EditorUtility.SetDirty(ctrl);
            return ctrl;
        }

        static void MakePrefab(string dir, SheetData d, AnimatorController ctrl, Sprite first)
        {
            string path = dir + "/" + d.name + ".prefab";
            if (File.Exists(path)) return; // keep what was changed on it
            var go = new GameObject(d.name);
            go.AddComponent<SpriteRenderer>().sprite = first;
            go.AddComponent<Animator>().runtimeAnimatorController = ctrl;
            PrefabUtility.SaveAsPrefabAsset(go, path);
            Object.DestroyImmediate(go);
        }
    }
}
#endif
`;
