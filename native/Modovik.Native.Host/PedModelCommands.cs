using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;
using CodeWalker.GameFiles;
using SharpDX;

namespace Modovik.Native.Host;

/// <summary>
/// «Своя модель» NPC (14.12.2026, прототип этапа 1): геометрия штатного педа заменяется чужой моделью, а скелет остаётся прежним.
///
/// Берётся штатный `.ydd` педа (`s_m_y_valet_01.ydd`), в нём по хэшу находятся нужные вещи (`head_000_r`, `uppr_000_r`, `lowr_000_r`, волосы),
/// и у каждой уровни детализации (высокая, средняя, низкая) получают новые геометрии:
///   • раскладка вершин и параметры буфера — у первой геометрии этого же уровня штатной вещи (так у шейдера педа те же семантики:
///     нормаль, цвета, развёртка, касательная, веса костей, номера костей);
///   • вершины приходят готовыми: позиции в позе привязки скелета педа, нормали, развёртка, веса (четыре байта) и номера костей педа
///     (по скелету, `BoneIds` снимается — как у одежды игры и у `combine-ped-drawable`); касательные считаются по развёртке;
///   • `hide` — вместо геометрии одна выродившаяся (три точки в одном месте): вещь остаётся в файле, но ничего не рисует (волосы, шапка);
///   • шейдеры, листы, скелет (98 костей в `head_*`), `.yft`, `.ymt` не трогаются — анимации и поведение NPC остаются штатными.
/// Вещи, которых нет в запросе, остаются как есть.
///
/// После сборки файл открывается заново: число геометрий, вершин и индексов каждого уровня, веса на месте, кости целы, номера костей ≤ числа костей.
/// Команда детерминирована.
///
/// Вызов: `build-ped-model --input &lt;запрос.json&gt; --output &lt;результат.ydd&gt;`.
/// </summary>
internal static class PedModelCommands
{
    private const string RequestFormat = "astral.build-ped-model";
    private const int RequestVersion = 1;
    private const int MaxRequestBytes = 32 * 1024 * 1024;
    private const int MaxSourceBytes = 64 * 1024 * 1024;
    private const int MaxGeometries = 16;
    private const int MaxGeometryVertices = 8192;
    private const int Position = 0, Weights = 1, Indices = 2, Normal = 3, Colour0 = 4, Colour1 = 5, TexCoord0 = 6, Tangent = 14;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = false,
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
        MaxDepth = 12,
    };

    private static readonly string[] LevelNames = ["high", "medium", "low"];

    public static async Task<object> BuildAsync(string input, string output)
    {
        var requestBytes = await File.ReadAllBytesAsync(input);
        if (requestBytes.Length is 0 or > MaxRequestBytes)
            throw new InvalidDataException("Запрос модели педа должен быть от 1 байта до 32 МиБ.");
        PedRequest request;
        try
        {
            request = JsonSerializer.Deserialize<PedRequest>(requestBytes, JsonOptions) ?? throw new InvalidDataException("Запрос модели педа пуст.");
        }
        catch (JsonException error)
        {
            throw new InvalidDataException("Запрос модели педа не разобран: " + error.Message);
        }
        if (request.Format != RequestFormat || request.Version != RequestVersion)
            throw new InvalidDataException("Запрос неизвестного вида: нужен format \"astral.build-ped-model\" версии 1.");
        var outputPath = Path.GetFullPath(output);
        if (!outputPath.EndsWith(".ydd", StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("Модель педа пишется в файл .ydd.");
        if (string.IsNullOrEmpty(request.Source) || request.Drawables is not { Length: > 0 })
            throw new InvalidDataException("В запросе нет файла педа или нет вещей для замены.");

        var sourceBytes = await File.ReadAllBytesAsync(request.Source);
        if (sourceBytes.Length is 0 or > MaxSourceBytes) throw new InvalidDataException("Файл педа пуст или слишком велик.");
        var ydd = new YddFile { Name = Path.GetFileName(request.Source) };
        try
        {
            ydd.Load(sourceBytes);
        }
        catch (Exception error) when (error is not OutOfMemoryException)
        {
            throw new InvalidDataException("Файл педа не открывается как .ydd Legacy: " + error.Message);
        }
        var drawables = ydd.DrawableDict?.Drawables?.data_items;
        var hashes = ydd.DrawableDict?.Hashes;
        if (!ydd.Loaded || drawables is null || hashes is null || drawables.Length != hashes.Length)
            throw new InvalidDataException("В файле педа нет словаря вещей.");

        var report = new List<DrawableReport>();
        foreach (var target in request.Drawables)
        {
            var at = Array.IndexOf(hashes, target.Hash);
            if (at < 0 || drawables[at] is not { } drawable)
                throw new InvalidDataException($"В файле педа нет вещи с хэшем {target.Hash:x8}.");
            report.Add(Replace(drawable, target, hashes[at]));
        }

        var bytes = ydd.Save();
        var reopened = Reopen(bytes, report);
        Directory.CreateDirectory(Path.GetDirectoryName(outputPath)!);
        await File.WriteAllBytesAsync(outputPath, bytes);
        return new
        {
            file = Path.GetFileName(outputPath),
            bytes = bytes.Length,
            sourceBytes = sourceBytes.Length,
            sha256 = Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant(),
            semantic = new
            {
                semanticReopen = true,
                drawables = report.Select(item => new
                {
                    hash = item.Hash.ToString("x8", CultureInfo.InvariantCulture),
                    hidden = item.Hidden,
                    bones = item.Bones,
                    levels = item.Levels.Select(level => new { level = level.Name, geometries = level.Geometries, vertices = level.Vertices, triangles = level.Triangles, skinned = level.Skinned, maxBone = level.MaxBone }).ToArray(),
                }).ToArray(),
                reopened,
            },
        };
    }

    /* ------------------------------------------------------------------ *
     * Замена геометрий.
     * ------------------------------------------------------------------ */

    private sealed class LevelReport
    {
        public string Name = "";
        public int Geometries;
        public int Vertices;
        public int Triangles;
        public bool Skinned;
        public int MaxBone;
    }

    private sealed class DrawableReport
    {
        public uint Hash;
        public bool Hidden;
        public int Bones;
        public List<LevelReport> Levels = [];
    }

    private static DrawableReport Replace(Drawable drawable, DrawableRequest target, uint hash)
    {
        var report = new DrawableReport { Hash = hash, Hidden = target.Hide, Bones = drawable.Skeleton?.Bones?.Items?.Length ?? 0 };
        var models = drawable.DrawableModels ?? throw new InvalidDataException($"У вещи {hash:x8} нет моделей.");
        var bounds = new List<AABB_s>();
        foreach (var name in LevelNames)
        {
            var stock = name switch { "high" => models.High, "medium" => models.Med, _ => models.Low };
            if (stock is not { Length: > 0 }) continue;
            GeometryRequest[]? geometries = null;
            if (target.Hide) geometries = new[] { HiddenSpec() };
            else if (target.Lods is not null && target.Lods.TryGetValue(name, out var list)) geometries = list;
            if (geometries is null) continue;
            if (geometries.Length is 0 or > MaxGeometries) throw new InvalidDataException($"Вещь {hash:x8}, уровень {name}: геометрий должно быть от 1 до {MaxGeometries}.");
            var model = stock[0];
            var template = (model.Geometries ?? []).FirstOrDefault(g => g?.VertexBuffer?.Info is { } info && Has(info, Position) && Has(info, Weights) && Has(info, Indices))
                ?? throw new InvalidDataException($"Вещь {hash:x8}, уровень {name}: у штатной геометрии нет весов костей — образца раскладки нет.");
            var shader = model.ShaderMapping is { Length: > 0 } map ? map[0] : template.ShaderID;
            var colours = ModeColours(template);
            var made = geometries.Select((spec, index) => MakeGeometry(spec, template, shader, colours, hash, name, index)).ToArray();
            model.Geometries = made;
            model.ShaderMapping = made.Select(geometry => geometry.ShaderID).ToArray();
            var boxes = made.Select(geometry => geometry.AABB).ToArray();
            var all = boxes[0];
            foreach (var box in boxes)
            {
                all.Min = Vector4.Min(all.Min, box.Min);
                all.Max = Vector4.Max(all.Max, box.Max);
            }
            model.BoundsData = made.Length > 1 ? new[] { all }.Concat(boxes).ToArray() : [boxes[0]];
            model.GeometriesCount1 = model.GeometriesCount2 = model.GeometriesCount3 = (ushort)made.Length;
            if (name == "high") bounds.Add(all);
            /* Остальные модели уровня (у штатных педов их нет) отбрасываются: одна модель на уровень. */
            switch (name)
            {
                case "high": models.High = [model]; break;
                case "medium": models.Med = [model]; break;
                default: models.Low = [model]; break;
            }
            var level = new LevelReport { Name = name, Geometries = made.Length, Skinned = true };
            foreach (var geometry in made)
            {
                level.Vertices += geometry.VertexData?.VertexCount ?? 0;
                level.Triangles += (geometry.IndexBuffer?.Indices?.Length ?? 0) / 3;
                level.MaxBone = Math.Max(level.MaxBone, MaxBoneIndex(geometry));
            }
            report.Levels.Add(level);
        }
        if (report.Levels.Count == 0) throw new InvalidDataException($"Вещь {hash:x8}: в запросе нет ни одного уровня, который есть у штатной вещи.");
        if (bounds.Count > 0)
        {
            var low = new Vector3(bounds[0].Min.X, bounds[0].Min.Y, bounds[0].Min.Z);
            var high = new Vector3(bounds[0].Max.X, bounds[0].Max.Y, bounds[0].Max.Z);
            drawable.BoundingBoxMin = low;
            drawable.BoundingBoxMax = high;
            drawable.BoundingCenter = (low + high) / 2f;
            drawable.BoundingSphereRadius = (high - low).Length() / 2f;
        }
        drawable.BuildAllModels();
        drawable.BuildVertexDecls();
        drawable.AssignGeometryShaders(drawable.ShaderGroup);
        return report;
    }

    /* Выродившаяся геометрия: три одинаковые точки в нуле, вес целиком на корневой кости. */
    private static GeometryRequest HiddenSpec() => new()
    {
        Positions = FloatBytes([0f, 0f, 0f, 0f, 0f, 0f, 0f, 0f, 0f]),
        Normals = FloatBytes([0f, 0f, 1f, 0f, 0f, 1f, 0f, 0f, 1f]),
        Uvs = FloatBytes([0f, 0f, 0f, 0f, 0f, 0f]),
        Indices = [0, 1, 2],
        Joints = new byte[12],
        Weights = [255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0],
    };

    private static byte[] FloatBytes(float[] values)
    {
        var bytes = new byte[values.Length * 4];
        Buffer.BlockCopy(values, 0, bytes, 0, bytes.Length);
        return bytes;
    }

    private static float[] Floats(byte[]? bytes, int count, string what)
    {
        if (bytes is null || bytes.Length != count * 4) throw new InvalidDataException($"{what}: ожидалось {count} чисел, пришло {(bytes?.Length ?? 0) / 4.0:0.##}.");
        var values = new float[count];
        Buffer.BlockCopy(bytes, 0, values, 0, bytes.Length);
        foreach (var value in values)
            if (!float.IsFinite(value) || Math.Abs(value) > 1000f) throw new InvalidDataException($"{what}: число вне предела.");
        return values;
    }

    private static bool Has(VertexDeclaration info, int semantic) => ((info.Flags >> semantic) & 1) != 0;

    /* Самые частые цвета вершин штатной геометрии: у педов они несут маску кожи и затенение, у своей модели — один набор на всё. */
    private static (byte[] First, byte[] Second) ModeColours(DrawableGeometry template)
    {
        var info = template.VertexBuffer!.Info;
        var data = template.VertexData ?? template.VertexBuffer.Data1 ?? template.VertexBuffer.Data2;
        byte[] first = [255, 128, 0, 255];
        byte[] second = [0, 0, 0, 0];
        if (data?.VertexBytes is not { } bytes) return (first, second);
        var stride = data.VertexStride > 0 ? data.VertexStride : info.Stride;
        (byte[] Value, string Key)? Mode(int semantic)
        {
            if (!Has(info, semantic)) return null;
            var counts = new Dictionary<string, (int Count, byte[] Value)>();
            var offset = info.GetComponentOffset(semantic);
            for (var vertex = 0; vertex < data.VertexCount; vertex += 1)
            {
                var value = bytes.AsSpan(vertex * stride + offset, 4).ToArray();
                var key = Convert.ToHexString(value);
                counts[key] = counts.TryGetValue(key, out var current) ? (current.Count + 1, value) : (1, value);
            }
            if (counts.Count == 0) return null;
            var best = counts.OrderByDescending(pair => pair.Value.Count).First();
            return (best.Value.Value, best.Key);
        }
        if (Mode(Colour0) is { } c0) first = c0.Value;
        if (Mode(Colour1) is { } c1) second = c1.Value;
        return (first, second);
    }

    private static int MaxBoneIndex(DrawableGeometry geometry)
    {
        var data = geometry.VertexData;
        var info = geometry.VertexBuffer?.Info;
        if (data?.VertexBytes is not { } bytes || info is null || !Has(info, Indices)) return 0;
        var stride = data.VertexStride > 0 ? data.VertexStride : info.Stride;
        var offset = info.GetComponentOffset(Indices);
        var weightOffset = info.GetComponentOffset(Weights);
        var max = 0;
        for (var vertex = 0; vertex < data.VertexCount; vertex += 1)
            for (var slot = 0; slot < 4; slot += 1)
                if (bytes[vertex * stride + weightOffset + slot] > 0)
                    max = Math.Max(max, bytes[vertex * stride + offset + slot]);
        return max;
    }

    private static DrawableGeometry MakeGeometry(GeometryRequest spec, DrawableGeometry template, int shaderIndex, (byte[] First, byte[] Second) colours, uint hash, string level, int index)
    {
        var where = $"Вещь {hash:x8}, уровень {level}, геометрия {index + 1}";
        var info = template.VertexBuffer!.Info;
        var positions = spec.Positions is { Length: > 0 } ? Floats(spec.Positions, spec.Positions.Length / 4, where + ", позиции") : throw new InvalidDataException(where + ": нет позиций.");
        if (positions.Length % 3 != 0) throw new InvalidDataException(where + ": позиции не кратны трём.");
        var count = positions.Length / 3;
        if (count is 0 or > MaxGeometryVertices) throw new InvalidDataException($"{where}: {count} вершин, а допустимо от 1 до {MaxGeometryVertices}.");
        var normals = Floats(spec.Normals, count * 3, where + ", нормали");
        var uvs = Floats(spec.Uvs, count * 2, where + ", развёртка");
        var indices = spec.Indices ?? throw new InvalidDataException(where + ": нет индексов.");
        if (indices.Length == 0 || indices.Length % 3 != 0) throw new InvalidDataException(where + ": индексы не кратны трём.");
        foreach (var vertex in indices)
            if (vertex >= count) throw new InvalidDataException(where + ": индекс вне вершин.");
        if (spec.Joints is not { } joints || joints.Length != count * 4 || spec.Weights is not { } weights || weights.Length != count * 4)
            throw new InvalidDataException(where + ": кости или веса не по четыре на вершину.");

        var stride = info.Stride;
        var bytes = new byte[count * stride];
        var tangents = ComputeTangents(positions, uvs, indices);
        var low = new Vector3(float.MaxValue);
        var high = new Vector3(float.MinValue);
        for (var vertex = 0; vertex < count; vertex += 1)
        {
            var at = vertex * stride;
            var position = new Vector3(positions[vertex * 3], positions[vertex * 3 + 1], positions[vertex * 3 + 2]);
            low = Vector3.Min(low, position);
            high = Vector3.Max(high, position);
            var normal = Normalized(new Vector3(normals[vertex * 3], normals[vertex * 3 + 1], normals[vertex * 3 + 2]));
            var tangent = Normalized(tangents[vertex]);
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
                    {
                        /* Сумма весов ровно 255: остаток — самому тяжёлому. */
                        var sum = 0;
                        var best = 0;
                        for (var slot = 0; slot < 4; slot += 1)
                        {
                            bytes[offset + slot] = weights[vertex * 4 + slot];
                            sum += bytes[offset + slot];
                            if (bytes[offset + slot] > bytes[offset + best]) best = slot;
                        }
                        if (sum != 255) bytes[offset + best] = (byte)Math.Clamp(bytes[offset + best] + 255 - sum, 0, 255);
                        break;
                    }
                    case Indices:
                        for (var slot = 0; slot < 4; slot += 1) bytes[offset + slot] = joints[vertex * 4 + slot];
                        break;
                    case Normal:
                        WriteDirection(bytes, offset, type, normal, 0f, where);
                        break;
                    case Tangent:
                        WriteDirection(bytes, offset, type, tangent, 1f, where);
                        break;
                    case 15:
                        WriteDirection(bytes, offset, type, Normalized(Vector3.Cross(normal, tangent)), 1f, where);
                        break;
                    case Colour0:
                    case Colour1:
                        if (VertexComponentTypes.GetSizeInBytes(type) == 4)
                        {
                            var colour = semantic == Colour0 ? colours.First : colours.Second;
                            for (var channel = 0; channel < 4; channel += 1) bytes[offset + channel] = colour[channel];
                        }
                        break;
                    default:
                        if (semantic >= TexCoord0 && semantic <= 13)
                        {
                            var u = uvs[vertex * 2];
                            var v = uvs[vertex * 2 + 1];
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
        }
        var data = new VertexData { VertexStride = stride, VertexCount = count, Info = info, VertexType = (VertexType)info.Flags, VertexBytes = bytes };
        var buffer = new VertexBuffer { VertexStride = (ushort)stride, Flags = template.VertexBuffer.Flags, Info = info, Data1 = data, Data2 = data, VertexCount = (uint)count };
        return new DrawableGeometry
        {
            VertexBuffer = buffer,
            VertexData = data,
            IndexBuffer = new IndexBuffer { Indices = (ushort[])indices.Clone(), IndicesCount = (uint)indices.Length },
            BoneIds = null,
            ShaderID = (ushort)shaderIndex,
            AABB = new AABB_s { Min = new Vector4(low.X, low.Y, low.Z, low.X), Max = new Vector4(high.X, high.Y, high.Z, high.X) },
        };
    }

    /* ------------------------------------------------------------------ *
     * Проверка после сборки.
     * ------------------------------------------------------------------ */

    private static object Reopen(byte[] bytes, List<DrawableReport> report)
    {
        var ydd = new YddFile();
        try
        {
            ydd.Load(bytes);
        }
        catch (Exception error) when (error is not OutOfMemoryException)
        {
            throw new InvalidDataException("Модель педа не открывается заново: " + error.Message);
        }
        var drawables = ydd.DrawableDict?.Drawables?.data_items;
        var hashes = ydd.DrawableDict?.Hashes;
        if (!ydd.Loaded || drawables is null || hashes is null) throw new InvalidDataException("Модель педа после открытия заново: нет словаря вещей.");
        var checkedGeometries = 0;
        foreach (var item in report)
        {
            var at = Array.IndexOf(hashes, item.Hash);
            if (at < 0 || drawables[at] is not { } drawable) throw new InvalidDataException($"После открытия заново пропала вещь {item.Hash:x8}.");
            var bones = drawable.Skeleton?.Bones?.Items?.Length ?? 0;
            if (bones != item.Bones) throw new InvalidDataException($"Вещь {item.Hash:x8}: скелет изменился ({item.Bones} → {bones} костей).");
            foreach (var level in item.Levels)
            {
                var stock = level.Name switch { "high" => drawable.DrawableModels?.High, "medium" => drawable.DrawableModels?.Med, _ => drawable.DrawableModels?.Low };
                var geometries = stock?.FirstOrDefault()?.Geometries ?? [];
                if (geometries.Length != level.Geometries) throw new InvalidDataException($"Вещь {item.Hash:x8}, {level.Name}: геометрий {geometries.Length}, а собрано {level.Geometries}.");
                var vertices = 0;
                var triangles = 0;
                foreach (var geometry in geometries)
                {
                    vertices += geometry.VertexBuffer?.Data1?.VertexCount ?? geometry.VertexData?.VertexCount ?? 0;
                    triangles += (geometry.IndexBuffer?.Indices?.Length ?? 0) / 3;
                    if (geometry.VertexBuffer?.Info is not { } info || !Has(info, Weights) || !Has(info, Indices))
                        throw new InvalidDataException($"Вещь {item.Hash:x8}, {level.Name}: у геометрии пропали веса костей.");
                    checkedGeometries += 1;
                }
                if (vertices != level.Vertices || triangles != level.Triangles)
                    throw new InvalidDataException($"Вещь {item.Hash:x8}, {level.Name}: после открытия {vertices}/{triangles} вершин/треугольников, а собрано {level.Vertices}/{level.Triangles}.");
                if (item.Bones > 0 && level.MaxBone >= item.Bones)
                    throw new InvalidDataException($"Вещь {item.Hash:x8}, {level.Name}: номер кости {level.MaxBone} вне скелета из {item.Bones} костей.");
            }
        }
        return new { geometries = checkedGeometries };
    }

    /* ------------------------------------------------------------------ *
     * Мелочи записи вершин (те же правила, что у `combine-ped-drawable`).
     * ------------------------------------------------------------------ */

    private static Vector3[] ComputeTangents(float[] positions, float[] uvs, ushort[] indices)
    {
        var count = positions.Length / 3;
        var tangents = new Vector3[count];
        Vector3 P(int index) => new(positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2]);
        Vector2 T(int index) => new(uvs[index * 2], uvs[index * 2 + 1]);
        for (var at = 0; at + 2 < indices.Length; at += 3)
        {
            int a = indices[at], b = indices[at + 1], c = indices[at + 2];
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

    private static void WriteDirection(byte[] bytes, int offset, VertexComponentType type, Vector3 value, float w, string where)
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
                throw new InvalidDataException($"{where}: у образца направление в формате {type} — своя модель в нём не пишется.");
        }
    }

    private static Vector3 Normalized(Vector3 v)
    {
        var length = v.Length();
        return length > 1e-8f ? v / length : Vector3.UnitZ;
    }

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
     * Разбор JSON.
     * ------------------------------------------------------------------ */

    private sealed class PedRequest
    {
        public string? Format { get; set; }
        public int Version { get; set; }
        public string? Source { get; set; }
        public DrawableRequest[]? Drawables { get; set; }
    }

    private sealed class DrawableRequest
    {
        public uint Hash { get; set; }
        public bool Hide { get; set; }
        public Dictionary<string, GeometryRequest[]>? Lods { get; set; }
    }

    /* Массивы чисел идут base64 (float32 по порядку, у индексов — uint16, у костей и весов — байты). */
    private sealed class GeometryRequest
    {
        public byte[]? Positions { get; set; }
        public byte[]? Normals { get; set; }
        public byte[]? Uvs { get; set; }
        public ushort[]? Indices { get; set; }
        public byte[]? Joints { get; set; }
        public byte[]? Weights { get; set; }
    }
}
