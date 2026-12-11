using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Xml;
using CodeWalker.GameFiles;
using SharpDX;

namespace Modovik.Native.Host;

/// <summary>
/// «Несколько наших вещей на одну вещь игры» (задача владельца 10.12.2026): кобура, рожки и дракончик — одной
/// заменой вещи «цепочка с балаклавой». Надел эту вещь — на персонаже всё вместе.
///
/// Игра рисует вещь педа одним drawable, и у всех его шейдеров одна текстура цвета — лист расцветки
/// (`teef_diff_005_a_uni.ytd`): эффект педа подставляет его во все шейдеры, имя листа в модели игре не
/// важно (заменёнки каталога лежат под чужими именами и работают). Поэтому склейка — это один drawable:
///   • геометрии всех деталей — в одну скинованную модель высокой детализации, каждая со своим шейдером
///     (копией шейдера своей детали, порядок деталей — порядок запроса);
///   • развёртка (`TexCoord0`) каждой детали переезжает в свою клетку общего листа — лист цвета на каждую
///     букву, нормали и блеск — общими листами во встроенном словаре (`astral_combo_n`, `astral_combo_s`);
///     листы собирает приложение, здесь только развёртка и ссылки шейдеров;
///   • привязка детали: `skin` — веса своей вещи как есть (вещь сама одежда), `bone` — вся деталь жёстко
///     на одной кости скелета педа: вес 255 на её номер, как у пряжек и подвесок игры; вершины — в осях
///     модели в позе привязки (`bind` — матрицы привязки костей пола цели, по столбцам, оси RAGE);
///   • `matrix` детали — её положение, поворот и масштаб в осях модели; модель «на кости» (жёсткая часть
///     исходной вещи, проп головы) сперва переводится из осей своей кости в оси модели;
///   • своя модель (`mesh`, разобранный .glb) берёт раскладку вершин и шейдер у детали-образца
///     (`shaderFrom`): так у неё те же семантики, что ждёт шейдер педа.
/// Раскладка вершин исходных геометрий не меняется (касательные, цвета, вторая развёртка — те же байты);
/// у геометрии без весов добавляются веса и номера костей (как у `skin-from-body`). Палитра костей
/// (`BoneIds`) у переписанных весов снимается: номер в вершине — номер в скелете педа, как у одежды игры.
/// Детализации ниже высокой у склейки нет: у деталей они свои и не совпадают.
///
/// После сборки файл открывается заново и сверяется: число геометрий, у каждой — те же числа вершин и
/// индексов, что у исходной, веса на месте, развёртка в своей клетке, листы во встроенном словаре.
/// Команда детерминирована: одинаковый запрос даёт те же байты.
///
/// Вызов: `combine-ped-drawable --input &lt;запрос.json&gt; --output &lt;результат.ydd&gt;`.
/// </summary>
internal static class CombinePedDrawableCommands
{
    private const string RequestFormat = "astral.combine-ped-drawable";
    private const int RequestVersion = 1;
    private const int MaxRequestBytes = 24 * 1024 * 1024;
    private const int MaxModelBytes = 64 * 1024 * 1024;
    private const int MaxDdsBytes = 32 * 1024 * 1024;
    internal const int MinParts = 2;
    internal const int MaxParts = 4;
    private const int MaxGeometries = 48;
    private const int MaxVertices = 196608;
    private const int MaxShaders = 48;
    private const int MaxBones = 256;
    /* Деталь не уходит от тела дальше этого (метры, оси модели): иначе это не вещь, а ошибка позы. */
    private const float MaxExtent = 3f;
    /* Развёртка детали может чуть выходить за 0…1 — на запас клетки (поле листа). */
    private const float UvTolerance = 0.03f;
    private const uint SkinSemantics = (1u << 1) | (1u << 2);
    private const int Position = 0, Weights = 1, Indices = 2, Normal = 3, TexCoord0 = 6, Tangent = 14;
    /* Типы весов и номеров костей у новых семантик — `Colour`, как у одежды игры и у `patch-animal-model`. */
    private const ulong ColourType = 9;

    internal const string NormalAtlasName = "astral_combo_n";
    internal const string SpecAtlasName = "astral_combo_s";
    /* Цвета вершин своей модели — как у вещей игры (см. запись вершин своей модели). */
    private static readonly byte[] GameColour0 = [255, 128, 0, 255];
    private static readonly byte[] GameColour1 = [0, 0, 0, 0];

    private static readonly uint DiffuseHash = JenkHash.GenHash("diffusesampler");
    private static readonly uint BumpHash = JenkHash.GenHash("bumpsampler");
    private static readonly uint SpecHash = JenkHash.GenHash("specsampler");

    /* Как у встроенных листов и словарей игры (`patch-animal-model`). */
    private const uint EmbeddedTextureVft = 1080128872;
    private const uint EmbeddedDictionaryVft = 1079473560;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = false,
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
        MaxDepth = 8,
    };

    public static async Task<object> CombineAsync(string input, string output)
    {
        var requestBytes = await File.ReadAllBytesAsync(input);
        if (requestBytes.Length is 0 or > MaxRequestBytes)
            throw new InvalidDataException("Запрос склейки должен быть от 1 байта до 24 МиБ.");
        CombineRequest request;
        try
        {
            request = JsonSerializer.Deserialize<CombineRequest>(requestBytes, JsonOptions)
                ?? throw new InvalidDataException("Запрос склейки пуст.");
        }
        catch (JsonException error)
        {
            throw new InvalidDataException("Запрос склейки не разобран: " + error.Message);
        }
        if (request.Format != RequestFormat || request.Version != RequestVersion)
            throw new InvalidDataException("Запрос неизвестного вида: нужен format \"astral.combine-ped-drawable\" версии 1.");
        var outputPath = Path.GetFullPath(output);
        if (!outputPath.EndsWith(".ydd", StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("Склейка пишется в файл .ydd.");

        var bind = ValidBind(request.Bind);
        var parts = (request.Parts ?? []).Select((part, index) => ValidPart(part, index, bind.Length)).ToArray();
        if (parts.Length is < MinParts or > MaxParts)
            throw new InvalidDataException($"Склейка — от {MinParts} до {MaxParts} деталей, а в запросе {parts.Length}.");
        if (parts.All(part => part.Model is null))
            throw new InvalidDataException("В склейке нет ни одной вещи-модели: шейдер и раскладку вершин своей модели взять не у кого.");
        foreach (var part in parts)
            if (part.Mesh is not null && (part.ShaderFrom is not { } from || from < 0 || from >= parts.Length || parts[from].Model is null))
                throw new InvalidDataException($"Деталь {part.Index + 1}: у своей модели образец шейдера (shaderFrom) — не вещь-модель склейки.");
        var normal = request.Normal is null ? null : await ValidSheet(request.Normal, NormalAtlasName, "NORMAL");
        var spec = request.Spec is null ? null : await ValidSheet(request.Spec, SpecAtlasName, "SPECULAR");

        /* Детали-модели: файл открывается, берётся его единственный drawable. */
        var loaded = new Dictionary<int, (YddFile Ydd, Drawable Drawable, byte[] Bytes)>();
        foreach (var part in parts.Where(part => part.Model is not null))
            loaded[part.Index] = await LoadPartAsync(part);
        var containerIndex = parts.First(part => part.Model is not null).Index;
        var (containerYdd, container, _) = loaded[containerIndex];

        var work = Path.Combine(Path.GetTempPath(), "astral-combine-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(work);
        try
        {
            var report = Combine(container, parts, loaded, bind, normal, spec, work);
            var bytes = containerYdd.Save();
            var reopened = Reopen(bytes, report);
            Directory.CreateDirectory(Path.GetDirectoryName(outputPath)!);
            await File.WriteAllBytesAsync(outputPath, bytes);
            return Answer(outputPath, bytes, report, reopened);
        }
        finally
        {
            try
            {
                Directory.Delete(work, true);
            }
            catch (IOException)
            {
            }
            catch (UnauthorizedAccessException)
            {
            }
        }
    }

    /* ------------------------------------------------------------------ *
     * Запрос.
     * ------------------------------------------------------------------ */

    private sealed class Part
    {
        public int Index;
        public string? Model;
        public MeshData? Mesh;
        public int? ShaderFrom;
        public bool Bone;
        public int BoneIndex;
        public float[] Matrix = Identity();
        public bool Moved;
        public int ShiftU;
        public int ShiftV;
        public float[] Cell = [0, 0, 1, 1];
        public bool UseNormal = true;
        public bool UseSpec = true;
    }

    private sealed class Sheet
    {
        public required string Name;
        public required string File;
        public required string Usage;
        public required byte[] Bytes;
        public int Width;
        public int Height;
        public int Levels;
        public required string Format;
    }

    private static float[] Identity() => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

    private static float[][] ValidBind(float[][]? bind)
    {
        if (bind is null || bind.Length is 0 or > MaxBones)
            throw new InvalidDataException($"Нет матриц привязки скелета (bind): нужно от 1 до {MaxBones}.");
        foreach (var matrix in bind)
            if (matrix is null || matrix.Length != 16 || matrix.Any(value => !float.IsFinite(value) || Math.Abs(value) > 100f))
                throw new InvalidDataException("Матрица привязки кости — 16 конечных чисел по столбцам.");
        return bind;
    }

    private static Part ValidPart(PartRequest? raw, int index, int bones)
    {
        if (raw is null) throw new InvalidDataException($"Деталь {index + 1} пуста.");
        var part = new Part { Index = index };
        if ((raw.Model is null) == (raw.Mesh is null))
            throw new InvalidDataException($"Деталь {index + 1}: нужна ровно одна из двух — вещь (model) или своя модель (mesh).");
        if (raw.Model is not null)
        {
            var full = Path.GetFullPath(raw.Model);
            if (!full.EndsWith(".ydd", StringComparison.OrdinalIgnoreCase) || !File.Exists(full))
                throw new InvalidDataException($"Деталь {index + 1}: вещь — существующий файл .ydd.");
            part.Model = full;
        }
        if (raw.Mesh is not null) part.Mesh = ValidMesh(raw.Mesh, index);
        part.ShaderFrom = raw.ShaderFrom;
        part.Bone = raw.Mode switch
        {
            "skin" => false,
            "bone" => true,
            _ => throw new InvalidDataException($"Деталь {index + 1}: привязка (mode) — «skin» или «bone»."),
        };
        if (part.Mesh is not null && !part.Bone)
            throw new InvalidDataException($"Деталь {index + 1}: у своей модели нет весов — только привязка к кости (bone).");
        if (part.Bone)
        {
            if (raw.Bone is not { } bone || bone < 0 || bone >= bones)
                throw new InvalidDataException($"Деталь {index + 1}: кость вне скелета (0…{bones - 1}).");
            if (bone > 255) throw new InvalidDataException($"Деталь {index + 1}: номер кости больше 255 в вершину не помещается.");
            part.BoneIndex = bone;
        }
        if (raw.Matrix is not null)
        {
            if (raw.Matrix.Length != 16 || raw.Matrix.Any(value => !float.IsFinite(value) || Math.Abs(value) > 100f))
                throw new InvalidDataException($"Деталь {index + 1}: матрица положения — 16 конечных чисел по столбцам.");
            part.Matrix = raw.Matrix;
        }
        part.Moved = !IsIdentity(part.Matrix);
        var shift = raw.UvShift ?? [0, 0];
        if (shift.Length != 2 || shift.Any(value => value is < -16 or > 16))
            throw new InvalidDataException($"Деталь {index + 1}: сдвиг развёртки — два целых в −16…16.");
        part.ShiftU = shift[0];
        part.ShiftV = shift[1];
        var cell = raw.Cell ?? throw new InvalidDataException($"Деталь {index + 1}: нет клетки листа (cell).");
        if (cell.Length != 4 || cell.Any(value => !float.IsFinite(value) || value < 0 || value > 1) || cell[2] <= cell[0] || cell[3] <= cell[1])
            throw new InvalidDataException($"Деталь {index + 1}: клетка листа — u0, v0, u1, v1 в 0…1, u1 > u0, v1 > v0.");
        part.Cell = cell;
        part.UseNormal = raw.Normal ?? true;
        part.UseSpec = raw.Spec ?? true;
        return part;
    }

    private static MeshData ValidMesh(MeshRequest raw, int index)
    {
        var positions = raw.Positions ?? [];
        var normals = raw.Normals ?? [];
        var uvs = raw.Uvs ?? [];
        var indices = raw.Indices ?? [];
        var count = positions.Length / 3;
        if (positions.Length % 3 != 0 || count is < 3 or > ushort.MaxValue)
            throw new InvalidDataException($"Деталь {index + 1}: у своей модели 3…65535 вершин.");
        if (normals.Length != positions.Length || uvs.Length != count * 2)
            throw new InvalidDataException($"Деталь {index + 1}: нормали и развёртка своей модели не по числу вершин.");
        if (indices.Length is 0 || indices.Length % 3 != 0 || indices.Any(value => value < 0 || value >= count))
            throw new InvalidDataException($"Деталь {index + 1}: индексы своей модели — тройки номеров её вершин.");
        if (positions.Any(value => !float.IsFinite(value) || Math.Abs(value) > MaxExtent) || normals.Any(value => !float.IsFinite(value)) || uvs.Any(value => !float.IsFinite(value)))
            throw new InvalidDataException($"Деталь {index + 1}: у своей модели числа вне пределов.");
        return new MeshData(positions, normals, uvs, indices.Select(value => (ushort)value).ToArray());
    }

    private static async Task<Sheet> ValidSheet(SheetRequest raw, string name, string usage)
    {
        var file = Path.GetFullPath(raw.Dds ?? "");
        if (!file.EndsWith(".dds", StringComparison.OrdinalIgnoreCase) || !File.Exists(file))
            throw new InvalidDataException($"Лист {name}: нужен существующий файл .dds.");
        var bytes = await File.ReadAllBytesAsync(file);
        if (bytes.Length is < 128 or > MaxDdsBytes) throw new InvalidDataException($"Лист {name}: файл пуст или слишком велик.");
        if (raw.Width is < 4 or > 4096 || raw.Height is < 4 or > 4096 || raw.Levels is < 1 or > 13)
            throw new InvalidDataException($"Лист {name}: размер 4…4096, уровней 1…13.");
        var format = raw.Format switch
        {
            "DXT1" => "D3DFMT_DXT1",
            "DXT5" => "D3DFMT_DXT5",
            _ => throw new InvalidDataException($"Лист {name}: сжатие — DXT1 или DXT5."),
        };
        return new Sheet { Name = name, File = name + ".dds", Usage = usage, Bytes = bytes, Width = raw.Width, Height = raw.Height, Levels = raw.Levels, Format = format };
    }

    private static async Task<(YddFile, Drawable, byte[])> LoadPartAsync(Part part)
    {
        var bytes = await File.ReadAllBytesAsync(part.Model!);
        if (bytes.Length is 0 or > MaxModelBytes) throw new InvalidDataException($"Деталь {part.Index + 1}: файл вещи пуст или слишком велик.");
        var ydd = new YddFile { Name = Path.GetFileName(part.Model) };
        try
        {
            ydd.Load(bytes);
        }
        catch (Exception error) when (error is not OutOfMemoryException)
        {
            throw new InvalidDataException($"Деталь {part.Index + 1}: файл не открывается как .ydd Legacy: {error.Message}");
        }
        var items = ydd.DrawableDict?.Drawables?.data_items;
        if (!ydd.Loaded || items is null || items.Length == 0 || items.Any(item => item is null))
            throw new InvalidDataException($"Деталь {part.Index + 1}: в файле нет вещи.");
        if (items.Length > 1)
            throw new InvalidDataException($"Деталь {part.Index + 1}: в файле {items.Length} вещи, а склеивается одна.");
        var drawable = items[0];
        if (drawable.ShaderGroup?.Shaders?.data_items is not { Length: > 0 })
            throw new InvalidDataException($"Деталь {part.Index + 1}: у вещи нет шейдеров.");
        if (drawable.DrawableModels?.High is not { Length: > 0 })
            throw new InvalidDataException($"Деталь {part.Index + 1}: у вещи нет модели высокой детализации.");
        return (ydd, drawable, bytes);
    }

    /* ------------------------------------------------------------------ *
     * Склейка.
     * ------------------------------------------------------------------ */

    private sealed class PartReport
    {
        public int Index;
        public string Kind = "model";
        public string Mode = "skin";
        public int Bone = -1;
        public int Geometries;
        public int Vertices;
        public int Indices;
        public int RigidModels;
        public int AddedWeights;
        public int Shaders;
        public int FirstShader;
        public float[] Cell = [];
        public List<(int Vertices, int Indices)> Shapes = [];
        public string[] DroppedTextures = [];
        public List<string> CarriedTextures = [];
        public string[] DroppedLods = [];
    }

    private sealed class Report
    {
        public List<PartReport> Parts = [];
        public int Geometries;
        public int Vertices;
        public int Shaders;
        public string[] Textures = [];
        public Vector3 Min;
        public Vector3 Max;
        public uint ContainerHash;
        public string? ContainerName;
    }

    private static Report Combine(Drawable container, Part[] parts, Dictionary<int, (YddFile Ydd, Drawable Drawable, byte[] Bytes)> loaded, float[][] bind, Sheet? normal, Sheet? spec, string work)
    {
        var report = new Report { ContainerName = container.Name };
        var group = container.ShaderGroup!;

        /* Листы склейки — новый встроенный словарь: прежние листы деталей не переносятся (их места заняли листы склейки). */
        var textures = new List<Texture>();
        foreach (var sheet in new[] { normal, spec })
        {
            if (sheet is null) continue;
            File.WriteAllBytes(Path.Combine(work, sheet.File), sheet.Bytes);
            var texture = new Texture();
            texture.ReadXml(Fragment(TextureXml(sheet)), work);
            texture.VFT = EmbeddedTextureVft;
            textures.Add(texture);
        }

        var shaders = new List<ShaderFX>();
        var geometries = new List<DrawableGeometry>();
        /* Прочие встроенные листы деталей (палитра, детали, маски) едут в склейку под своими именами. */
        var carried = new Dictionary<uint, Texture>();
        foreach (var part in parts)
        {
            var partReport = new PartReport
            {
                Index = part.Index,
                Kind = part.Mesh is null ? "model" : "mesh",
                Mode = part.Bone ? "bone" : "skin",
                Bone = part.Bone ? part.BoneIndex : -1,
                FirstShader = shaders.Count,
                Cell = part.Cell,
            };
            report.Parts.Add(partReport);
            if (part.Mesh is not null)
            {
                var template = loaded[part.ShaderFrom!.Value];
                var (templateGeometry, templateShader) = TemplateOf(template.Drawable, part.ShaderFrom.Value);
                shaders.Add(CloneShader(templateShader, part.UseNormal ? normal : null, part.UseSpec ? spec : null, out var templateCarried, out _));
                foreach (var texture in templateCarried) Carry(texture, part, carried, textures, partReport);
                partReport.Shaders = 1;
                var geometry = MeshGeometry(part, templateGeometry, shaders.Count - 1, bind);
                geometries.Add(geometry);
                Count(partReport, geometry);
                continue;
            }
            var drawable = loaded[part.Index].Drawable;
            var source = drawable.ShaderGroup!.Shaders!.data_items;
            var dropped = new SortedSet<string>(StringComparer.Ordinal);
            foreach (var shader in source)
            {
                shaders.Add(CloneShader(shader, part.UseNormal ? normal : null, part.UseSpec ? spec : null, out var own, out var lost));
                foreach (var texture in own) Carry(texture, part, carried, textures, partReport);
                foreach (var name in lost) dropped.Add(name);
            }
            partReport.Shaders = source.Length;
            partReport.DroppedTextures = dropped.ToArray();
            partReport.DroppedLods = LowerLods(drawable);
            foreach (var model in drawable.DrawableModels!.High!)
            {
                if (model?.Geometries is null) continue;
                var rigid = model.HasSkin == 0;
                if (rigid && model.BoneIndex != 0) partReport.RigidModels += 1;
                for (var slot = 0; slot < model.Geometries.Length; slot += 1)
                {
                    var geometry = model.Geometries[slot];
                    if (geometry?.VertexBuffer?.Info is null) continue;
                    var shaderIndex = model.ShaderMapping is { } map && slot < map.Length ? map[slot] : geometry.ShaderID;
                    if (shaderIndex >= source.Length)
                        throw new InvalidDataException($"Деталь {part.Index + 1}: геометрия смотрит на шейдер {shaderIndex}, а их {source.Length}.");
                    var converted = ConvertGeometry(part, geometry, model, partReport.FirstShader + shaderIndex, bind, partReport);
                    geometries.Add(converted);
                    Count(partReport, converted);
                }
            }
            if (partReport.Geometries == 0) throw new InvalidDataException($"Деталь {part.Index + 1}: у вещи нет ни одной геометрии.");
        }

        if (shaders.Count > MaxShaders) throw new InvalidDataException($"В склейке {shaders.Count} шейдеров — больше {MaxShaders}.");
        if (geometries.Count > MaxGeometries) throw new InvalidDataException($"В склейке {geometries.Count} геометрий — больше {MaxGeometries}.");
        var vertices = geometries.Sum(geometry => geometry.VertexData?.VertexCount ?? 0);
        if (vertices > MaxVertices) throw new InvalidDataException($"В склейке {vertices} вершин — больше {MaxVertices}.");

        /* Словарь и шейдеры: параметры-листы склейки — те же объекты, что в словаре (так их пишет CodeWalker). */
        var dictionary = new TextureDictionary { FileVFT = EmbeddedDictionaryVft, FileUnknown = 1 };
        dictionary.BuildFromTextureList(textures);
        foreach (var shader in shaders)
            foreach (var parameter in shader.ParametersList?.Parameters ?? [])
                if (parameter.Data is TextureBase reference && dictionary.Lookup(reference.NameHash) is { } embedded)
                    parameter.Data = embedded;
        group.TextureDictionary = textures.Count > 0 ? dictionary : null;
        group.Shaders.data_items = shaders.ToArray();
        report.Textures = textures.Select(texture => texture.Name).ToArray();

        /* Одна скинованная модель высокой детализации. */
        var combined = container.DrawableModels!.High![0];
        combined.HasSkin = 1;
        combined.BoneIndex = 0;
        var mapping = geometries.Select(geometry => geometry.ShaderID).ToArray();
        var boxes = geometries.Select(geometry => geometry.AABB).ToArray();
        var min = boxes[0].Min;
        var max = boxes[0].Max;
        foreach (var box in boxes)
        {
            min = Vector4.Min(min, box.Min);
            max = Vector4.Max(max, box.Max);
        }
        combined.Geometries = geometries.ToArray();
        combined.ShaderMapping = mapping;
        combined.BoundsData = geometries.Count > 1 ? new[] { new AABB_s { Min = min, Max = max } }.Concat(boxes).ToArray() : [boxes[0]];
        combined.GeometriesCount1 = combined.GeometriesCount2 = combined.GeometriesCount3 = (ushort)geometries.Count;
        byte buckets = 0;
        foreach (var geometry in geometries) buckets |= (byte)(1 << Math.Min(7, (int)shaders[geometry.ShaderID].RenderBucket));
        combined.RenderMask = buckets;
        container.DrawableModels.High = [combined];
        container.DrawableModels.Med = null;
        container.DrawableModels.Low = null;
        container.DrawableModels.VLow = null;
        container.FlagsHigh = buckets;
        container.RenderMaskHigh = buckets;
        container.RenderMaskFlagsMed = 0;
        container.RenderMaskFlagsLow = 0;
        container.RenderMaskFlagsVlow = 0;
        /* Только высокая детализация: она и видна на любом расстоянии. */
        container.LodDistHigh = Math.Max(container.LodDistHigh, 9998f);
        container.LodDistMed = 9998f;
        container.LodDistLow = 9998f;
        container.LodDistVlow = 9998f;

        var low = new Vector3(min.X, min.Y, min.Z);
        var high = new Vector3(max.X, max.Y, max.Z);
        container.BoundingBoxMin = low;
        container.BoundingBoxMax = high;
        container.BoundingCenter = (low + high) / 2f;
        container.BoundingSphereRadius = (high - low).Length() / 2f;
        report.Min = low;
        report.Max = high;
        report.Geometries = geometries.Count;
        report.Vertices = vertices;
        report.Shaders = shaders.Count;

        container.BuildAllModels();
        container.BuildVertexDecls();
        container.AssignGeometryShaders(group);
        return report;
    }

    private static void Count(PartReport report, DrawableGeometry geometry)
    {
        var vertices = geometry.VertexData?.VertexCount ?? 0;
        var indices = geometry.IndexBuffer?.Indices?.Length ?? 0;
        report.Geometries += 1;
        report.Vertices += vertices;
        report.Indices += indices;
        report.Shapes.Add((vertices, indices));
    }

    private static string[] LowerLods(Drawable drawable)
    {
        var models = drawable.DrawableModels;
        var list = new List<string>();
        if (models?.Med is { Length: > 0 }) list.Add("medium");
        if (models?.Low is { Length: > 0 }) list.Add("low");
        if (models?.VLow is { Length: > 0 }) list.Add("veryLow");
        return list.ToArray();
    }

    /* Образец для своей модели: первая геометрия детали-образца с развёрткой float2 и её шейдер. */
    private static (DrawableGeometry, ShaderFX) TemplateOf(Drawable drawable, int partIndex)
    {
        var shaders = drawable.ShaderGroup!.Shaders!.data_items;
        foreach (var model in drawable.DrawableModels!.High!)
        {
            if (model?.Geometries is null) continue;
            for (var slot = 0; slot < model.Geometries.Length; slot += 1)
            {
                var geometry = model.Geometries[slot];
                var info = geometry?.VertexBuffer?.Info;
                if (info is null || !Has(info, Position) || info.GetComponentType(Position) != VertexComponentType.Float3) continue;
                if (!Has(info, TexCoord0) || info.GetComponentType(TexCoord0) is not (VertexComponentType.Float2 or VertexComponentType.Half2)) continue;
                var shaderIndex = model.ShaderMapping is { } map && slot < map.Length ? map[slot] : geometry!.ShaderID;
                if (shaderIndex < shaders.Length) return (geometry!, shaders[shaderIndex]);
            }
        }
        throw new InvalidDataException($"Деталь {partIndex + 1} не годится образцом своей модели: у её геометрий нет развёртки.");
    }

    /*
     * Копия шейдера детали — новыми объектами, те же хэши и порядок параметров (XML CodeWalker не годится:
     * имя параметра вне его справочника уходит числом и читается обратно чужим хэшем). Листы нормалей и
     * блеска — листы склейки, лист цвета — ссылкой по имени (его подставляет расцветка: встроенная копия
     * не едет, `lost`), прочие встроенные листы — ссылкой по имени и с собой в словарь склейки (`carried`).
     */
    private static ShaderFX CloneShader(ShaderFX source, Sheet? normal, Sheet? spec, out List<Texture> carried, out List<string> lost)
    {
        carried = [];
        lost = [];
        var list = source.ParametersList ?? throw new InvalidDataException("У шейдера детали нет параметров.");
        var count = Math.Min(list.Count, Math.Min(list.Parameters?.Length ?? 0, list.Hashes?.Length ?? 0));
        var parameters = new ShaderParameter[count];
        var hashes = new MetaName[count];
        for (var index = 0; index < count; index += 1)
        {
            var parameter = list.Parameters![index];
            var hash = (uint)list.Hashes![index];
            hashes[index] = list.Hashes[index];
            object? data = parameter.Data;
            if (parameter.DataType == 0)
            {
                var texture = parameter.Data as TextureBase;
                string? replace = null;
                if (hash == BumpHash && normal is not null) replace = normal.Name;
                else if (hash == SpecHash && spec is not null) replace = spec.Name;
                if (replace is not null) data = Reference(replace, texture);
                else if (texture is not null)
                {
                    if (texture is Texture embedded && !string.IsNullOrEmpty(texture.Name))
                    {
                        if (hash == DiffuseHash) lost.Add(texture.Name);
                        else carried.Add(embedded);
                    }
                    data = Reference(texture.Name ?? "", texture);
                }
            }
            else if (parameter.Data is Vector4[] array)
            {
                data = array.Clone();
            }
            parameters[index] = new ShaderParameter { DataType = parameter.DataType, Unknown_1h = parameter.Unknown_1h, Data = data };
        }
        var block = new ShaderParametersBlock { Parameters = parameters, Hashes = hashes, Count = count };
        var shader = new ShaderFX
        {
            Name = source.Name,
            FileName = source.FileName,
            RenderBucket = source.RenderBucket,
            RenderBucketMask = source.RenderBucketMask,
            Unknown_12h = source.Unknown_12h,
            ParametersList = block,
            ParameterCount = (byte)count,
            ParameterSize = block.ParametersSize,
            ParameterDataSize = block.ParametersDataSize,
            TextureParametersCount = block.TextureParamsCount,
        };
        block.Owner = shader;
        return shader;
    }

    /* Встроенный лист детали — в словарь склейки; у двух деталей лист с одним именем обязан быть тем же листом. */
    private static void Carry(Texture texture, Part part, Dictionary<uint, Texture> carried, List<Texture> textures, PartReport report)
    {
        var hash = texture.NameHash != 0 ? texture.NameHash : JenkHash.GenHash((texture.Name ?? "").ToLowerInvariant());
        if (carried.TryGetValue(hash, out var known))
        {
            if (ReferenceEquals(known, texture)) return;
            var same = known.Width == texture.Width && known.Height == texture.Height && known.Format == texture.Format && known.Levels == texture.Levels
                && (known.Data?.FullData ?? []).AsSpan().SequenceEqual(texture.Data?.FullData ?? []);
            if (!same)
                throw new InvalidDataException($"Деталь {part.Index + 1}: встроенный лист «{texture.Name}» есть и у другой детали, но другой — в одной модели два листа с одним именем не уживутся.");
            return;
        }
        if (hash == JenkHash.GenHash(NormalAtlasName) || hash == JenkHash.GenHash(SpecAtlasName))
            throw new InvalidDataException($"Деталь {part.Index + 1}: встроенный лист называется как лист склейки.");
        carried[hash] = texture;
        textures.Add(texture);
        report.CarriedTextures.Add(texture.Name ?? "");
    }

    /* Ссылка на лист по имени; поля ссылки — как у ссылки детали (встроенный лист — как у импорта CodeWalker). */
    private static TextureBase Reference(string name, TextureBase? like)
    {
        var plain = like is not null && like is not Texture;
        return new TextureBase
        {
            VFT = plain ? like!.VFT : 0,
            Unknown_4h = plain ? like!.Unknown_4h : 1,
            Unknown_32h = plain ? like!.Unknown_32h : (ushort)2,
            Name = name,
            NameHash = JenkHash.GenHash(name.ToLowerInvariant()),
        };
    }

    /* ------------------------------------------------------------------ *
     * Геометрии.
     * ------------------------------------------------------------------ */

    private static bool Has(VertexDeclaration info, int semantic) => ((info.Flags >> semantic) & 1) != 0;

    private static bool CarriesSkin(VertexDeclaration info) => (info.Flags & SkinSemantics) == SkinSemantics;

    /*
     * Геометрия детали в склейку. Матрица вершины: `part.Matrix · pre`, где `pre` — привязка кости для
     * жёсткой модели на кости (её вершины в осях кости), иначе единичная. Веса: «skin» — как были (жёсткая
     * модель на кости — 255 на свою кость), «bone» — 255 на кость детали.
     */
    private static DrawableGeometry ConvertGeometry(Part part, DrawableGeometry source, DrawableModel model, int shaderIndex, float[][] bind, PartReport report)
    {
        var buffer = source.VertexBuffer!;
        var oldInfo = buffer.Info;
        var oldData = buffer.Data1 ?? buffer.Data2 ?? throw new InvalidDataException($"Деталь {part.Index + 1}: у геометрии нет вершин.");
        if (oldData.VertexBytes is null || source.IndexBuffer?.Indices is null)
            throw new InvalidDataException($"Деталь {part.Index + 1}: у геометрии нет вершин или индексов.");
        if (!Has(oldInfo, Position) || oldInfo.GetComponentType(Position) != VertexComponentType.Float3)
            throw new InvalidDataException($"Деталь {part.Index + 1}: позиции вершин не float3.");
        var rigidBone = model.HasSkin == 0 && model.BoneIndex != 0 ? model.BoneIndex : -1;
        if (rigidBone >= bind.Length)
            throw new InvalidDataException($"Деталь {part.Index + 1}: модель на кости {rigidBone}, а в скелете {bind.Length} костей.");
        var skinned = model.HasSkin == 1 && CarriesSkin(oldInfo);
        /* Вещь без весов на корне в режиме «skin» не встанет: в игре она стояла бы в позе манекена (веса даёт `skin-from-body` до склейки). */
        if (!part.Bone && !skinned && rigidBone < 0)
            throw new InvalidDataException($"Деталь {part.Index + 1}: у вещи нет весов костей — ей нужна кость (bone) или веса тела.");

        var pre = rigidBone >= 0 ? bind[rigidBone] : null;
        var matrix = pre is null ? part.Matrix : Multiply(part.Matrix, pre);
        var moved = pre is not null || part.Moved;
        /* Кость, на которую переписываются веса: «bone» — кость детали, жёсткая модель в «skin» — её своя. */
        var weightBone = part.Bone ? part.BoneIndex : rigidBone;
        var rewrite = weightBone >= 0;

        VertexDeclaration info;
        if (CarriesSkin(oldInfo))
        {
            info = oldInfo;
        }
        else
        {
            var types = (ulong)oldInfo.Types;
            types &= ~(0xFFul << 4);
            types |= (ColourType << 4) | (ColourType << 8);
            info = new VertexDeclaration { Flags = oldInfo.Flags | SkinSemantics, Types = (VertexDeclarationTypes)types, Unknown_6h = oldInfo.Unknown_6h };
            info.UpdateCountAndStride();
            report.AddedWeights += 1;
        }
        var count = oldData.VertexCount;
        var oldStride = oldData.VertexStride > 0 ? oldData.VertexStride : oldInfo.Stride;
        var stride = info.Stride;
        if (count < 1 || oldData.VertexBytes.Length < count * oldStride)
            throw new InvalidDataException($"Деталь {part.Index + 1}: буфер вершин короче заявленного.");
        var target = new byte[count * stride];
        var sameLayout = ReferenceEquals(info, oldInfo);
        for (var vertex = 0; vertex < count; vertex += 1)
        {
            if (sameLayout)
            {
                Buffer.BlockCopy(oldData.VertexBytes, vertex * oldStride, target, vertex * stride, Math.Min(oldStride, stride));
                continue;
            }
            for (var semantic = 0; semantic < 16; semantic += 1)
            {
                if (!Has(oldInfo, semantic) || semantic is Weights or Indices) continue;
                var size = VertexComponentTypes.GetSizeInBytes(oldInfo.GetComponentType(semantic));
                Buffer.BlockCopy(oldData.VertexBytes, vertex * oldStride + oldInfo.GetComponentOffset(semantic), target, vertex * stride + info.GetComponentOffset(semantic), size);
            }
        }

        var positionAt = info.GetComponentOffset(Position);
        var normalType = Has(info, Normal) ? info.GetComponentType(Normal) : VertexComponentType.Nothing;
        var tangentType = Has(info, Tangent) ? info.GetComponentType(Tangent) : VertexComponentType.Nothing;
        if (moved && normalType is not (VertexComponentType.Nothing or VertexComponentType.Float3))
            throw new InvalidDataException($"Деталь {part.Index + 1}: нормали упакованы ({normalType}) — сдвинуть и повернуть такую деталь нельзя.");
        if (moved && tangentType is not (VertexComponentType.Nothing or VertexComponentType.Float4 or VertexComponentType.Float3))
            throw new InvalidDataException($"Деталь {part.Index + 1}: касательные упакованы ({tangentType}) — сдвинуть и повернуть такую деталь нельзя.");
        var normalAt = normalType == VertexComponentType.Float3 ? info.GetComponentOffset(Normal) : -1;
        var tangentAt = tangentType is VertexComponentType.Float4 or VertexComponentType.Float3 ? info.GetComponentOffset(Tangent) : -1;
        var uvType = Has(info, TexCoord0) ? info.GetComponentType(TexCoord0) : VertexComponentType.Nothing;
        if (uvType is not (VertexComponentType.Nothing or VertexComponentType.Float2 or VertexComponentType.Half2))
            throw new InvalidDataException($"Деталь {part.Index + 1}: развёртка в формате {uvType} — её не переложить в клетку листа.");
        var uvAt = uvType == VertexComponentType.Nothing ? -1 : info.GetComponentOffset(TexCoord0);
        var weightsAt = info.GetComponentOffset(Weights);
        var indicesAt = info.GetComponentOffset(Indices);
        var normalMatrix = NormalMatrix(matrix);

        var low = new Vector3(float.MaxValue);
        var high = new Vector3(float.MinValue);
        for (var vertex = 0; vertex < count; vertex += 1)
        {
            var at = vertex * stride;
            var position = ReadVector3(target, at + positionAt);
            if (moved) position = Transform(matrix, position);
            if (!float.IsFinite(position.X) || !float.IsFinite(position.Y) || !float.IsFinite(position.Z) ||
                Math.Abs(position.X) > MaxExtent || Math.Abs(position.Y) > MaxExtent || Math.Abs(position.Z) > MaxExtent)
                throw new InvalidDataException($"Деталь {part.Index + 1}: вершина ушла дальше {MaxExtent} м от персонажа — положение детали неверное.");
            if (moved) WriteVector3(target, at + positionAt, position);
            low = Vector3.Min(low, position);
            high = Vector3.Max(high, position);
            if (moved && normalAt >= 0)
                WriteVector3(target, at + normalAt, Normalized(Rotate(normalMatrix, ReadVector3(target, at + normalAt))));
            if (moved && tangentAt >= 0)
                WriteVector3(target, at + tangentAt, Normalized(Rotate(normalMatrix, ReadVector3(target, at + tangentAt))));
            if (rewrite)
            {
                for (var slot = 0; slot < 4; slot += 1)
                {
                    target[at + weightsAt + slot] = (byte)(slot == 2 ? 255 : 0);
                    target[at + indicesAt + slot] = (byte)weightBone;
                }
            }
            if (uvAt >= 0) RemapUv(target, at + uvAt, uvType, part);
        }

        var data = new VertexData { VertexStride = stride, VertexCount = count, Info = info, VertexType = (VertexType)info.Flags, VertexBytes = target };
        var vertexBuffer = new VertexBuffer { VertexStride = (ushort)stride, Flags = buffer.Flags, Info = info, Data1 = data, Data2 = data, VertexCount = (uint)count };
        var indices = (ushort[])source.IndexBuffer.Indices.Clone();
        return new DrawableGeometry
        {
            VertexBuffer = vertexBuffer,
            VertexData = data,
            IndexBuffer = new IndexBuffer { Indices = indices, IndicesCount = (uint)indices.Length },
            /* Переписанные веса — номер кости скелета напрямую; свои веса — со своей палитрой, если она была. */
            BoneIds = rewrite ? null : source.BoneIds is { Length: > 0 } ids ? (ushort[])ids.Clone() : null,
            ShaderID = (ushort)shaderIndex,
            AABB = new AABB_s { Min = new Vector4(low.X, low.Y, low.Z, low.X), Max = new Vector4(high.X, high.Y, high.Z, high.X) },
        };
    }

    /* Своя модель: раскладка вершин образца (те же семантики и типы, что ждёт шейдер), веса — 255 на кость детали. */
    private static DrawableGeometry MeshGeometry(Part part, DrawableGeometry template, int shaderIndex, float[][] bind)
    {
        var mesh = part.Mesh!;
        var oldInfo = template.VertexBuffer!.Info;
        VertexDeclaration info;
        if (CarriesSkin(oldInfo))
        {
            info = oldInfo;
        }
        else
        {
            var types = (ulong)oldInfo.Types;
            types &= ~(0xFFul << 4);
            types |= (ColourType << 4) | (ColourType << 8);
            info = new VertexDeclaration { Flags = oldInfo.Flags | SkinSemantics, Types = (VertexDeclarationTypes)types, Unknown_6h = oldInfo.Unknown_6h };
            info.UpdateCountAndStride();
        }
        var count = mesh.Positions.Length / 3;
        var stride = info.Stride;
        var bytes = new byte[count * stride];
        var normals = ComputeTangents(mesh);
        var normalMatrix = NormalMatrix(part.Matrix);
        var low = new Vector3(float.MaxValue);
        var high = new Vector3(float.MinValue);
        for (var vertex = 0; vertex < count; vertex += 1)
        {
            var at = vertex * stride;
            var position = Transform(part.Matrix, new Vector3(mesh.Positions[vertex * 3], mesh.Positions[vertex * 3 + 1], mesh.Positions[vertex * 3 + 2]));
            if (!float.IsFinite(position.X) || Math.Abs(position.X) > MaxExtent || Math.Abs(position.Y) > MaxExtent || Math.Abs(position.Z) > MaxExtent)
                throw new InvalidDataException($"Деталь {part.Index + 1}: своя модель ушла дальше {MaxExtent} м от персонажа.");
            low = Vector3.Min(low, position);
            high = Vector3.Max(high, position);
            var normal = Normalized(Rotate(normalMatrix, new Vector3(mesh.Normals[vertex * 3], mesh.Normals[vertex * 3 + 1], mesh.Normals[vertex * 3 + 2])));
            var tangent = Normalized(Rotate(normalMatrix, normals[vertex]));
            for (var semantic = 0; semantic < 16; semantic += 1)
            {
                if (!Has(info, semantic)) continue;
                var offset = at + info.GetComponentOffset(semantic);
                var type = info.GetComponentType(semantic);
                switch (semantic)
                {
                    case Position:
                        WriteVector3(bytes, offset, position);
                        break;
                    case Weights:
                        bytes[offset + 2] = 255;
                        break;
                    case Indices:
                        for (var slot = 0; slot < 4; slot += 1) bytes[offset + slot] = (byte)part.BoneIndex;
                        break;
                    case Normal:
                        WriteDirection(bytes, offset, type, normal, 0f, part);
                        break;
                    case Tangent:
                        WriteDirection(bytes, offset, type, tangent, 1f, part);
                        break;
                    case 15:
                        WriteDirection(bytes, offset, type, Normalized(Vector3.Cross(normal, tangent)), 1f, part);
                        break;
                    case 4:
                    case 5:
                        /* Цвета вершин — как у вещей игры (опись 11.12, 99 сеток mp_m_freemode_01 и его пропов): первый набор
                           255/128/0/255 (R 240–255, G 121–128, B всегда 0, A 255), второй — всегда 0/0/0/0. */
                        if (VertexComponentTypes.GetSizeInBytes(type) == 4)
                        {
                            var colour = semantic == 4 ? GameColour0 : GameColour1;
                            for (var channel = 0; channel < 4; channel += 1) bytes[offset + channel] = colour[channel];
                        }
                        break;
                    default:
                        if (semantic >= TexCoord0 && semantic <= 13)
                        {
                            /* Вторая и прочие развёртки — те же числа, что первая; первая переедет в клетку ниже. */
                            var u = mesh.Uvs[vertex * 2];
                            var v = mesh.Uvs[vertex * 2 + 1];
                            if (type == VertexComponentType.Float2)
                            {
                                WriteFloat(bytes, offset, u);
                                WriteFloat(bytes, offset + 4, v);
                            }
                            else if (type == VertexComponentType.Half2)
                            {
                                WriteHalf(bytes, offset, u);
                                WriteHalf(bytes, offset + 2, v);
                            }
                        }
                        break;
                }
            }
            RemapUv(bytes, at + info.GetComponentOffset(TexCoord0), info.GetComponentType(TexCoord0), part);
        }
        var data = new VertexData { VertexStride = stride, VertexCount = count, Info = info, VertexType = (VertexType)info.Flags, VertexBytes = bytes };
        var vertexBuffer = new VertexBuffer { VertexStride = (ushort)stride, Flags = template.VertexBuffer.Flags, Info = info, Data1 = data, Data2 = data, VertexCount = (uint)count };
        return new DrawableGeometry
        {
            VertexBuffer = vertexBuffer,
            VertexData = data,
            IndexBuffer = new IndexBuffer { Indices = (ushort[])mesh.Indices.Clone(), IndicesCount = (uint)mesh.Indices.Length },
            BoneIds = null,
            ShaderID = (ushort)shaderIndex,
            AABB = new AABB_s { Min = new Vector4(low.X, low.Y, low.Z, low.X), Max = new Vector4(high.X, high.Y, high.Z, high.X) },
        };
    }

    private static void WriteDirection(byte[] bytes, int offset, VertexComponentType type, Vector3 value, float w, Part part)
    {
        switch (type)
        {
            case VertexComponentType.Float3:
                WriteVector3(bytes, offset, value);
                break;
            case VertexComponentType.Float4:
                WriteVector3(bytes, offset, value);
                WriteFloat(bytes, offset + 12, w);
                break;
            case VertexComponentType.Half4:
                WriteHalf(bytes, offset, value.X);
                WriteHalf(bytes, offset + 2, value.Y);
                WriteHalf(bytes, offset + 4, value.Z);
                WriteHalf(bytes, offset + 6, w);
                break;
            default:
                throw new InvalidDataException($"Деталь {part.Index + 1}: у образца направление в формате {type} — своя модель в нём не пишется.");
        }
    }

    /* Касательные своей модели — по развёртке треугольников (сумма по углам, как у разобранных моделей). */
    private static Vector3[] ComputeTangents(MeshData mesh)
    {
        var count = mesh.Positions.Length / 3;
        var tangents = new Vector3[count];
        Vector3 P(int index) => new(mesh.Positions[index * 3], mesh.Positions[index * 3 + 1], mesh.Positions[index * 3 + 2]);
        Vector2 T(int index) => new(mesh.Uvs[index * 2], mesh.Uvs[index * 2 + 1]);
        for (var at = 0; at + 2 < mesh.Indices.Length; at += 3)
        {
            int a = mesh.Indices[at], b = mesh.Indices[at + 1], c = mesh.Indices[at + 2];
            var e1 = P(b) - P(a);
            var e2 = P(c) - P(a);
            var d1 = T(b) - T(a);
            var d2 = T(c) - T(a);
            var det = d1.X * d2.Y - d2.X * d1.Y;
            if (Math.Abs(det) < 1e-12f) continue;
            var tangent = (e1 * d2.Y - e2 * d1.Y) / det;
            tangents[a] += tangent;
            tangents[b] += tangent;
            tangents[c] += tangent;
        }
        for (var index = 0; index < count; index += 1)
            if (tangents[index].LengthSquared() < 1e-12f) tangents[index] = Vector3.UnitX;
        return tangents;
    }

    private static void RemapUv(byte[] bytes, int offset, VertexComponentType type, Part part)
    {
        float u, v;
        if (type == VertexComponentType.Float2)
        {
            u = BitConverter.ToSingle(bytes, offset);
            v = BitConverter.ToSingle(bytes, offset + 4);
        }
        else
        {
            u = (float)BitConverter.UInt16BitsToHalf(BitConverter.ToUInt16(bytes, offset));
            v = (float)BitConverter.UInt16BitsToHalf(BitConverter.ToUInt16(bytes, offset + 2));
        }
        u -= part.ShiftU;
        v -= part.ShiftV;
        if (!float.IsFinite(u) || !float.IsFinite(v) || u < -UvTolerance || u > 1 + UvTolerance || v < -UvTolerance || v > 1 + UvTolerance)
            throw new InvalidDataException($"Деталь {part.Index + 1}: развёртка выходит за лист (u={F(u)}, v={F(v)}) — повторяющуюся текстуру в клетку не уложить.");
        u = Math.Clamp(u, 0f, 1f);
        v = Math.Clamp(v, 0f, 1f);
        var cu = part.Cell[0] + u * (part.Cell[2] - part.Cell[0]);
        var cv = part.Cell[1] + v * (part.Cell[3] - part.Cell[1]);
        if (type == VertexComponentType.Float2)
        {
            WriteFloat(bytes, offset, cu);
            WriteFloat(bytes, offset + 4, cv);
        }
        else
        {
            WriteHalf(bytes, offset, cu);
            WriteHalf(bytes, offset + 2, cv);
        }
    }

    /* ------------------------------------------------------------------ *
     * Матрицы (по столбцам, как в `@modovik/rage-drawable/pose`).
     * ------------------------------------------------------------------ */

    private static bool IsIdentity(float[] m)
    {
        var identity = Identity();
        for (var index = 0; index < 16; index += 1)
            if (Math.Abs(m[index] - identity[index]) > 1e-6f) return false;
        return true;
    }

    private static float[] Multiply(float[] a, float[] b)
    {
        var result = new float[16];
        for (var column = 0; column < 4; column += 1)
            for (var row = 0; row < 4; row += 1)
            {
                var sum = 0f;
                for (var k = 0; k < 4; k += 1) sum += a[k * 4 + row] * b[column * 4 + k];
                result[column * 4 + row] = sum;
            }
        return result;
    }

    private static Vector3 Transform(float[] m, Vector3 p) => new(
        m[0] * p.X + m[4] * p.Y + m[8] * p.Z + m[12],
        m[1] * p.X + m[5] * p.Y + m[9] * p.Z + m[13],
        m[2] * p.X + m[6] * p.Y + m[10] * p.Z + m[14]);

    /* Обратная транспонированная верхней 3×3 — для нормалей и касательных (масштаб может быть неравным). */
    private static float[] NormalMatrix(float[] m)
    {
        float a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], i = m[10];
        var det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
        if (Math.Abs(det) < 1e-12f) throw new InvalidDataException("Матрица детали вырождена: масштаб в ноль.");
        var inv = 1f / det;
        /* Строки обратной матрицы — столбцы её транспонированной: сразу «обратная транспонированная», по строкам. */
        return
        [
            (e * i - f * h) * inv, (f * g - d * i) * inv, (d * h - e * g) * inv,
            (c * h - b * i) * inv, (a * i - c * g) * inv, (b * g - a * h) * inv,
            (b * f - c * e) * inv, (c * d - a * f) * inv, (a * e - b * d) * inv,
        ];
    }

    private static Vector3 Rotate(float[] n, Vector3 v) => new(
        n[0] * v.X + n[1] * v.Y + n[2] * v.Z,
        n[3] * v.X + n[4] * v.Y + n[5] * v.Z,
        n[6] * v.X + n[7] * v.Y + n[8] * v.Z);

    private static Vector3 Normalized(Vector3 v)
    {
        var length = v.Length();
        return length > 1e-8f ? v / length : Vector3.UnitZ;
    }

    private static Vector3 ReadVector3(byte[] bytes, int at) =>
        new(BitConverter.ToSingle(bytes, at), BitConverter.ToSingle(bytes, at + 4), BitConverter.ToSingle(bytes, at + 8));

    private static void WriteVector3(byte[] bytes, int at, Vector3 value)
    {
        WriteFloat(bytes, at, value.X);
        WriteFloat(bytes, at + 4, value.Y);
        WriteFloat(bytes, at + 8, value.Z);
    }

    private static void WriteFloat(byte[] bytes, int at, float value) => BitConverter.TryWriteBytes(bytes.AsSpan(at, 4), value);

    private static void WriteHalf(byte[] bytes, int at, float value) =>
        BitConverter.TryWriteBytes(bytes.AsSpan(at, 2), BitConverter.HalfToUInt16Bits((System.Half)value));

    /* ------------------------------------------------------------------ *
     * Лист во встроенный словарь — тот же фрагмент XML, что у `patch-animal-model`.
     * ------------------------------------------------------------------ */

    private static string TextureXml(Sheet sheet)
    {
        var side = Math.Max(sheet.Width, sheet.Height);
        var flags = new List<string> { "NOT_HALF", "X32", "X64", "X128" };
        if (side >= 512) flags.Add("X512");
        if (side >= 1024) flags.Add("X1024");
        if (side >= 2048) flags.Add("X2048");
        flags.Add("UNK24");
        return new StringBuilder()
            .Append("<Item>")
            .Append("<Name>").Append(sheet.Name).Append("</Name>")
            .Append("<Unk32 value=\"128\" />")
            .Append("<Usage>").Append(sheet.Usage).Append("</Usage>")
            .Append("<UsageFlags>").Append(string.Join(", ", flags)).Append("</UsageFlags>")
            .Append("<ExtraFlags value=\"0\" />")
            .Append("<Width value=\"").Append(sheet.Width).Append("\" />")
            .Append("<Height value=\"").Append(sheet.Height).Append("\" />")
            .Append("<MipLevels value=\"").Append(sheet.Levels).Append("\" />")
            .Append("<Format>").Append(sheet.Format).Append("</Format>")
            .Append("<FileName>").Append(sheet.File).Append("</FileName>")
            .Append("</Item>")
            .ToString();
    }

    private static XmlElement Fragment(string xml)
    {
        var holder = new XmlDocument();
        holder.LoadXml(xml);
        return holder.DocumentElement!;
    }

    private static string F(float value) => value.ToString("0.###", CultureInfo.InvariantCulture);

    /* ------------------------------------------------------------------ *
     * Открыть заново и сверить.
     * ------------------------------------------------------------------ */

    private sealed class Reopened
    {
        public int Geometries;
        public int Skinned;
        public int Vertices;
        public string[] Textures = [];
    }

    private static Reopened Reopen(byte[] bytes, Report report)
    {
        var ydd = new YddFile();
        try
        {
            ydd.Load(bytes);
        }
        catch (Exception error) when (error is not OutOfMemoryException)
        {
            throw new InvalidDataException("Склейка не открывается заново: " + error.Message);
        }
        var drawable = ydd.DrawableDict?.Drawables?.data_items is { Length: 1 } items ? items[0] : null;
        if (!ydd.Loaded || drawable is null) throw new InvalidDataException("Склейка после открытия заново: в файле не одна вещь.");
        var models = drawable.DrawableModels?.High;
        if (models is not { Length: 1 } || drawable.DrawableModels!.Med is { Length: > 0 })
            throw new InvalidDataException("Склейка после открытия заново: моделей не одна или есть детализация ниже высокой.");
        var model = models[0];
        if (model.HasSkin != 1) throw new InvalidDataException("Склейка после открытия заново: модель не скинована.");
        var geometries = model.Geometries ?? [];
        var shapes = report.Parts.SelectMany(part => part.Shapes).ToArray();
        if (geometries.Length != shapes.Length)
            throw new InvalidDataException($"Склейка после открытия заново: геометрий {geometries.Length}, а собрано {shapes.Length}.");
        var shaders = drawable.ShaderGroup?.Shaders?.data_items ?? [];
        if (shaders.Length != report.Shaders)
            throw new InvalidDataException($"Склейка после открытия заново: шейдеров {shaders.Length}, а собрано {report.Shaders}.");
        var result = new Reopened { Geometries = geometries.Length };
        var at = 0;
        foreach (var part in report.Parts)
        {
            for (var slot = 0; slot < part.Geometries; slot += 1, at += 1)
            {
                var geometry = geometries[at];
                var (vertices, indices) = part.Shapes[slot];
                var data = geometry.VertexBuffer?.Data1 ?? geometry.VertexBuffer?.Data2;
                if (data?.VertexCount != vertices || geometry.IndexBuffer?.Indices?.Length != indices)
                    throw new InvalidDataException($"Склейка после открытия заново: у детали {part.Index + 1} геометрия {slot + 1} потеряла вершины или треугольники.");
                if (geometry.VertexBuffer?.Info is not { } info || !CarriesSkin(info))
                    throw new InvalidDataException($"Склейка после открытия заново: у детали {part.Index + 1} геометрия {slot + 1} без весов костей.");
                var shader = model.ShaderMapping is { } map && at < map.Length ? map[at] : geometry.ShaderID;
                if (shader < part.FirstShader || shader >= part.FirstShader + part.Shaders)
                    throw new InvalidDataException($"Склейка после открытия заново: у детали {part.Index + 1} геометрия смотрит на чужой шейдер.");
                if (Has(info, TexCoord0) && info.GetComponentType(TexCoord0) is VertexComponentType.Float2 or VertexComponentType.Half2)
                    CheckCell(data, info, part);
                result.Skinned += 1;
                result.Vertices += vertices;
            }
        }
        var embedded = drawable.ShaderGroup?.TextureDictionary?.Textures?.data_items ?? [];
        result.Textures = embedded.Select(texture => texture.Name ?? "").ToArray();
        foreach (var name in report.Textures)
            if (!result.Textures.Contains(name, StringComparer.OrdinalIgnoreCase))
                throw new InvalidDataException($"Склейка после открытия заново: нет листа {name} во встроенном словаре.");
        return result;
    }

    private static void CheckCell(VertexData data, VertexDeclaration info, PartReport part)
    {
        var stride = data.VertexStride > 0 ? data.VertexStride : info.Stride;
        var offset = info.GetComponentOffset(TexCoord0);
        var half = info.GetComponentType(TexCoord0) == VertexComponentType.Half2;
        var slack = half ? 2e-3f : 1e-5f;
        for (var vertex = 0; vertex < data.VertexCount; vertex += 1)
        {
            var at = vertex * stride + offset;
            float u = half ? (float)BitConverter.UInt16BitsToHalf(BitConverter.ToUInt16(data.VertexBytes, at)) : BitConverter.ToSingle(data.VertexBytes, at);
            float v = half ? (float)BitConverter.UInt16BitsToHalf(BitConverter.ToUInt16(data.VertexBytes, at + 2)) : BitConverter.ToSingle(data.VertexBytes, at + 4);
            if (u < part.Cell[0] - slack || u > part.Cell[2] + slack || v < part.Cell[1] - slack || v > part.Cell[3] + slack)
                throw new InvalidDataException($"Склейка после открытия заново: развёртка детали {part.Index + 1} вышла из своей клетки.");
        }
    }

    private static object Answer(string path, byte[] bytes, Report report, Reopened reopened) => new
    {
        file = Path.GetFileName(path),
        bytes = bytes.Length,
        sha256 = Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant(),
        semantic = new
        {
            semanticReopen = true,
            name = report.ContainerName,
            geometries = reopened.Geometries,
            skinned = reopened.Skinned,
            vertices = reopened.Vertices,
            shaders = report.Shaders,
            textures = reopened.Textures,
            bounds = new { min = new[] { report.Min.X, report.Min.Y, report.Min.Z }, max = new[] { report.Max.X, report.Max.Y, report.Max.Z } },
            parts = report.Parts.Select(part => new
            {
                index = part.Index,
                kind = part.Kind,
                mode = part.Mode,
                bone = part.Bone,
                geometries = part.Geometries,
                vertices = part.Vertices,
                triangles = part.Indices / 3,
                shaders = part.Shaders,
                rigidModels = part.RigidModels,
                addedWeights = part.AddedWeights,
                cell = part.Cell,
                droppedTextures = part.DroppedTextures,
                carriedTextures = part.CarriedTextures,
                droppedLods = part.DroppedLods,
            }).ToArray(),
        },
    };

    /* ------------------------------------------------------------------ *
     * Разбор JSON.
     * ------------------------------------------------------------------ */

    private sealed record MeshData(float[] Positions, float[] Normals, float[] Uvs, ushort[] Indices);

    private sealed class CombineRequest
    {
        public string? Format { get; set; }
        public int Version { get; set; }
        public float[][]? Bind { get; set; }
        public PartRequest?[]? Parts { get; set; }
        public SheetRequest? Normal { get; set; }
        public SheetRequest? Spec { get; set; }
    }

    private sealed class PartRequest
    {
        public string? Model { get; set; }
        public MeshRequest? Mesh { get; set; }
        public int? ShaderFrom { get; set; }
        public string? Mode { get; set; }
        public int? Bone { get; set; }
        public float[]? Matrix { get; set; }
        public int[]? UvShift { get; set; }
        public float[]? Cell { get; set; }
        /* Читают ли шейдеры детали общие листы нормалей и блеска: у детали без своего листа — прежняя ссылка шейдера. */
        public bool? Normal { get; set; }
        public bool? Spec { get; set; }
    }

    private sealed class MeshRequest
    {
        public float[]? Positions { get; set; }
        public float[]? Normals { get; set; }
        public float[]? Uvs { get; set; }
        public int[]? Indices { get; set; }
    }

    private sealed class SheetRequest
    {
        public string? Dds { get; set; }
        public int Width { get; set; }
        public int Height { get; set; }
        public int Levels { get; set; }
        public string? Format { get; set; }
    }
}
