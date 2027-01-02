import type { TFunction } from "i18next";
import type { SetupV1, Catalog } from "../../../core";
import { hasFields } from "./propertyKeys";

export function objectNames(setup: SetupV1, catalog: Catalog, t: TFunction) {
  const labels = setup.objects.map(
    (obj) =>
      obj.label ??
      (hasFields(obj.type)
        ? t(`objects.${obj.type}`)
        : catalog.objectTypes.get(obj.catalogId)?.name.en),
  );
  const names = new Map<string, string>();
  const reserved = new Set(labels);
  const counts = new Map<string, number>();
  setup.objects.forEach((obj, i) => {
    const name = labels[i] ?? obj.type;
    if (labels.indexOf(name) === labels.lastIndexOf(name)) {
      names.set(obj.id, name);
      return;
    }
    let index = counts.get(name) ?? 0;
    let candidate: string;
    do {
      candidate = t("properties.numbered", { name, index: ++index });
    } while (reserved.has(candidate));
    counts.set(name, index);
    reserved.add(candidate);
    names.set(obj.id, candidate);
  });
  return names;
}
