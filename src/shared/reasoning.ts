import { chatModel } from "./conversation";
import type { Candidate, Catalog, Assignment } from "./delegation";

export interface ReasoningProvider {
  models(catalogs: Catalog[]): Candidate[];
  select(models: Candidate[], choice?: Assignment): Candidate | undefined;
}
export const personalReasoning: ReasoningProvider = {
  models: (catalogs) =>
    catalogs
      .filter((c) => !c.backend)
      .flatMap((c) => c.models.filter((m) => chatModel(c, m.id))),
  select(models, choice) {
    if (choice)
      return models.find(
        (m) => m.id === choice.id && m.provider === choice.provider,
      );
    const preferred = models.filter((m) => m.provider === "Antigravity");
    return (
      preferred.find((m) => /Hydrogen.*\(High\)/i.test(m.label)) ??
      preferred.find((m) => /Hydrogen|Helium/i.test(m.label)) ??
      preferred[0] ??
      models[0]
    );
  },
};
