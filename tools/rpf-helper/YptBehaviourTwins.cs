using System.Reflection;
using CodeWalker.GameFiles;

namespace Modovik.RpfHelper;

/*
 * Раздвоенные поведения частиц (17.12.2026).
 *
 * У правила частиц пять списков поведений: «все», «запуск», «обновление»,
 * «конец обновления», «рисование». Последние четыре ссылаются на те же
 * объекты, что первый. У списка свойств поведения записана ёмкость 16, хотя
 * места в файле бывает только на сами записи (так пишет и наш помощник, и
 * инструменты авторов). Чтение идёт по ёмкости, за край списка, и если там
 * случайно лежит адрес списка свойств другого поведения, это поведение
 * читается дважды: список «все» держит один экземпляр, остальные — второй,
 * а свойства первого указывают внутрь второго. С записанным так ядром
 * игра падала на загрузке сюжета во всех четырёх заходах (P4, P4b, P4c, P4r);
 * в прошедших заходах раздвоений в ядре нет.
 *
 * Здесь экземпляры сводятся обратно в один сразу после чтения, до любой
 * правки: у всех списков снова один объект, у объекта — свои свойства.
 * Ядро без раздвоений не меняется.
 */
internal static class YptBehaviourTwins
{
    /// <summary>Сводит раздвоенные поведения всех правил ядра; отдаёт, сколько поведений исправлено.</summary>
    internal static int Join(ParticleEffectsList? list)
    {
        if (list is null) return 0;
        var rules = new HashSet<ParticleRule>(ReferenceEqualityComparer.Instance);
        foreach (var rule in list.ParticleRuleDictionary?.ParticleRules?.data_items ?? [])
            if (rule is not null) rules.Add(rule);
        // У временного ресурса с копией донора словаря частиц нет: правила видны только из событий.
        foreach (var effect in list.EffectRuleDictionary?.EffectRules?.data_items ?? [])
            foreach (var item in effect?.EventEmitters?.data_items ?? [])
                if (item?.ParticleRule is { } rule) rules.Add(rule);
        return rules.Sum(Join);
    }

    private static int Join(ParticleRule rule)
    {
        var all = rule.AllBehaviours?.data_items ?? [];
        var rest = Phases(rule);
        var joined = 0;
        foreach (var listed in all.ToArray())
        {
            if (listed is null) continue;
            // Два поведения одного вида у правила: чей экземпляр чей, по виду не решить — такие остаются проверке графа.
            if (all.Count(item => item?.GetType() == listed.GetType()) != 1) continue;
            var twins = rest
                .SelectMany(items => items)
                .Where(item => item is not null && !ReferenceEquals(item, listed) && item.GetType() == listed.GetType())
                .Distinct(ReferenceEqualityComparer.Instance)
                .Cast<ParticleBehaviour>()
                .ToArray();
            if (twins.Length == 0 && OwnsProps(listed)) continue;
            var kept = twins.Prepend(listed).FirstOrDefault(OwnsProps) ?? listed;
            if (!OwnsProps(kept) && !TakeProps(kept)) continue;
            if (twins.Length > 0)
                foreach (var items in rest.Prepend(all))
                    for (var index = 0; index < items.Length; index += 1)
                        if (items[index]?.GetType() == listed.GetType()) items[index] = kept;
            joined += 1;
        }
        return joined;
    }

    /// <summary>
    /// Поведения правила, с которыми игра не справится: стоят в списке этапа, но не в списке «все», или держат свойства
    /// чужого экземпляра.
    /// </summary>
    internal static bool Broken(ParticleRule rule)
    {
        var all = new HashSet<ParticleBehaviour>(
            (rule.AllBehaviours?.data_items ?? []).Where(item => item is not null), ReferenceEqualityComparer.Instance);
        return Phases(rule).SelectMany(items => items).Any(item => item is not null && !all.Contains(item)) ||
            !all.All(OwnsProps);
    }

    private static ParticleBehaviour[][] Phases(ParticleRule rule) =>
    [
        rule.InitBehaviours?.data_items ?? [],
        rule.UpdateBehaviours?.data_items ?? [],
        rule.UpdateFinalizeBehaviours?.data_items ?? [],
        rule.DrawBehaviours?.data_items ?? [],
    ];

    /// <summary>Свойства, которые лежат в самом поведении: поля и свойства этого вида у его типа.</summary>
    private static ParticleKeyframeProp[] Inside(ParticleBehaviour behaviour)
    {
        const BindingFlags Members = BindingFlags.Instance | BindingFlags.Public;
        var type = behaviour.GetType();
        return type.GetProperties(Members)
            .Where(item => item.PropertyType == typeof(ParticleKeyframeProp) && item.GetIndexParameters().Length == 0)
            .Select(item => item.GetValue(behaviour))
            .Concat(type.GetFields(Members)
                .Where(item => item.FieldType == typeof(ParticleKeyframeProp))
                .Select(item => item.GetValue(behaviour)))
            .OfType<ParticleKeyframeProp>()
            .Distinct(ReferenceEqualityComparer.Instance)
            .Cast<ParticleKeyframeProp>()
            .ToArray();
    }

    private static bool OwnsProps(ParticleBehaviour behaviour)
    {
        var listed = (behaviour.KeyframeProps?.data_items ?? []).Where(item => item is not null).ToArray();
        if (listed.Length == 0) return true;
        var inside = Inside(behaviour);
        // Вид, у которого свойств внутри мы не видим, судить нечем.
        return inside.Length == 0 || listed.All(item => inside.Any(own => ReferenceEquals(own, item)));
    }

    /// <summary>Возвращает списку свойств поведения его собственные свойства, поимённо; не сошлись имена — ничего не меняет.</summary>
    private static bool TakeProps(ParticleBehaviour behaviour)
    {
        var listed = behaviour.KeyframeProps!.data_items;
        var inside = Inside(behaviour).ToLookup(item => item.Name.Hash);
        if (listed.Any(item => item is not null && inside[item.Name.Hash].Count() != 1)) return false;
        for (var index = 0; index < listed.Length; index += 1)
            if (listed[index] is { } item) listed[index] = inside[item.Name.Hash].Single();
        return true;
    }

    /*
     * Самопроверка (--self-test): правило, у которого список «все» держит один
     * экземпляр размера, «запуск» и «обновление» — второй, а свойства первого
     * указывают внутрь второго. После сведения экземпляр один и свойства свои;
     * здоровое правило рядом остаётся нетронутым.
     */
    internal static bool SelfTest()
    {
        static ParticleBehaviourSize Size()
        {
            var size = new ParticleBehaviourSize();
            const BindingFlags Members = BindingFlags.Instance | BindingFlags.Public;
            foreach (var item in typeof(ParticleBehaviourSize).GetProperties(Members))
                if (item.PropertyType == typeof(ParticleKeyframeProp) && item.CanWrite)
                    item.SetValue(size, new ParticleKeyframeProp());
            foreach (var item in typeof(ParticleBehaviourSize).GetFields(Members))
                if (item.FieldType == typeof(ParticleKeyframeProp))
                    item.SetValue(size, new ParticleKeyframeProp());
            size.KeyframeProps = new ResourcePointerList64<ParticleKeyframeProp> { data_items = Inside(size) };
            return size;
        }
        static ParticleRule Rule(ParticleBehaviour all, ParticleBehaviour init, ParticleBehaviour update) =>
            new()
            {
                AllBehaviours = new ResourcePointerList64<ParticleBehaviour> { data_items = [all] },
                InitBehaviours = new ResourcePointerList64<ParticleBehaviour> { data_items = [init] },
                UpdateBehaviours = new ResourcePointerList64<ParticleBehaviour> { data_items = [update] },
            };
        var first = Size();
        var second = Size();
        // Свойства первого экземпляра ведут внутрь второго, как в ядре, с которым падала игра.
        first.KeyframeProps!.data_items = Inside(second);
        var torn = Rule(first, second, second);
        var healthy = Size();
        var whole = Rule(healthy, healthy, healthy);
        var seen = Broken(torn) && !Broken(whole);
        var fixedCount = Join(new ParticleEffectsList
        {
            ParticleRuleDictionary = new ParticleRuleDictionary
            {
                ParticleRules = new ResourcePointerList64<ParticleRule> { data_items = [torn, whole] },
            },
        });
        return seen && fixedCount == 1 && Inside(second).Length == 4 && ReferenceEquals(torn.AllBehaviours!.data_items[0], second) && !Broken(torn) && !Broken(whole) &&
            ReferenceEquals(torn.AllBehaviours!.data_items[0], torn.InitBehaviours!.data_items[0]) &&
            ReferenceEquals(whole.AllBehaviours!.data_items[0], healthy);
    }
}
