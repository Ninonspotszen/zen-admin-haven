import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { StatutBadge, STATUTS } from "./abonnes.index";

export const Route = createFileRoute("/admin/abonnes/$id")({
  head: () => ({
    meta: [
      { title: "Fiche abonné — Spots Zen Admin" },
      { name: "description", content: "Détail et édition d'un abonné B2C Spots Zen." },
      { property: "og:title", content: "Fiche abonné — Spots Zen Admin" },
      { property: "og:description", content: "Détail et édition d'un abonné B2C Spots Zen." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AbonneDetail,
});

function AbonneDetail() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ["abonne", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("abonnes_b2c")
        .select("*, parrain:parrain_id(email)")
        .eq("id", id)
        .single();
      if (error) throw error;
      const row = data as typeof data & { date_fin_prevue?: string | null; stripe_subscription_id?: string | null; spot_origine_id?: string | null; date_renouvellement?: string | null };
      let spotLabel: string | null = null;
      if (row.spot_origine_id) {
        const { data: sp } = await supabase.from("spots").select("id, nom, client:client_id(nom)").eq("id", row.spot_origine_id).maybeSingle();
        if (sp) {
          const cn = (sp.client as { nom: string } | null)?.nom;
          spotLabel = [sp.nom, cn].filter(Boolean).join(" — ") || null;
        }
      }
      return { ...row, spot_label: spotLabel };
    },
  });
  const fmtFr = (v?: string | null) => { if (!v) return "—"; const [y, m, d] = v.slice(0, 10).split("-"); return `${d}/${m}/${y}`; };

  const [f, setF] = useState({ statut: "actif", formule: "", dateFin: "", note: "" });

  useEffect(() => {
    if (!data) return;
    setF({
      statut: data.statut ?? "actif",
      formule: data.formule ?? "",
      dateFin: data.date_fin_acces ?? "",
      note: data.note_interne ?? "",
    });
  }, [data]);

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("abonnes_b2c")
        .update({
          statut: f.statut,
          formule: f.formule || null,
          date_fin_acces: f.dateFin || null,
          note_interne: f.note || null,
        })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Modifications enregistrées");
      qc.invalidateQueries({ queryKey: ["abonne", id] });
      qc.invalidateQueries({ queryKey: ["abonnes"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // « STOP » reçu par email : plus d'emails d'accompagnement (les emails obligatoires continuent).
  const stop = useMutation({
    mutationFn: async (valeur: boolean) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await supabase.from("abonnes_b2c").update({ emails_stop: valeur } as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Préférence emails enregistrée");
      qc.invalidateQueries({ queryKey: ["abonne", id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  /* Arrêt anticipé d'un accès offert ou ambassadeur (26/11/2026).
     - date de fin = hier (en UTC, donc toujours passée pour le serveur, qui compare à current_date) : l'accès est coupé tout de suite ;
     - avec email : le statut reste « offert »/« ambassadeur » et le robot envoie l'email « accès terminé » à son prochain passage,
       comme pour une fin d'accès normale ;
     - sans email : statut « inactif », que le robot ignore ;
     - une ligne datée est ajoutée à la note interne ;
     - « Sauvegarder » est bloqué pendant l'arrêt et tant que la fiche n'est pas rechargée (sinon l'ancienne date de fin serait réécrite),
       et l'arrêt est bloqué tant que le formulaire a des modifications non enregistrées. */
  const [arret, setArret] = useState<{ email: boolean } | null>(null);
  const arreter = useMutation({
    mutationFn: async (avecEmail: boolean) => {
      if (!data) throw new Error("Abonné introuvable");
      const hier = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
      const jour = new Date().toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
      const trace = `[${jour}] Accès ${data.statut} arrêté avant terme (fin prévue le ${fmtFr(data.date_fin_acces)}) — email de fin : ${avecEmail ? "oui" : "non"}.`;
      const note = [data.note_interne?.trim(), trace].filter(Boolean).join("\n");
      const { data: maj, error } = await supabase
        .from("abonnes_b2c")
        .update({ date_fin_acces: hier, statut: avecEmail ? data.statut : "inactif", note_interne: note })
        .eq("id", id)
        .in("statut", ["offert", "ambassadeur"])
        .select("id");
      if (error) throw error;
      if (!maj || maj.length === 0) throw new Error("Rien n'a été modifié : l'abonné n'a plus un accès offert ou ambassadeur.");
    },
    onSuccess: () => {
      toast.success("Accès arrêté");
      setArret(null);
      qc.invalidateQueries({ queryKey: ["abonne", id] });
      qc.invalidateQueries({ queryKey: ["abonnes"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const input = "w-full rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring/30";
  const label = "mb-1 block text-xs font-semibold text-muted-foreground";

  if (isLoading) return <p className="py-10 text-center text-muted-foreground">Chargement…</p>;
  if (error || !data) return <p className="py-10 text-center text-destructive">Erreur : {(error as Error)?.message ?? "Abonné introuvable"}</p>;

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/admin/abonnes" className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Retour aux abonnés
      </Link>

      <div className="mb-8 flex flex-wrap items-center gap-3">
        <h1 className="font-serif text-3xl font-bold tracking-tight text-foreground">{data.email}</h1>
        <StatutBadge statut={data.statut} />
      </div>

      <div className="mb-6 grid gap-4 rounded-2xl border bg-card p-6 sm:grid-cols-2">
        <div>
          <span className={label}>Prénom</span>
          <p className="text-sm text-foreground">{data.prenom ?? "—"}</p>
        </div>
        <div>
          <span className={label}>Langue préférée</span>
          <p className="text-sm uppercase text-foreground">{data.langue_preferee ?? "fr"}</p>
        </div>
        <div>
          <span className={label}>Dernière connexion</span>
          <p className="text-sm text-foreground">
            {(() => {
              const v = (data as { derniere_connexion?: string | null }).derniere_connexion;
              return v ? new Date(v).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "medium", timeStyle: "short" }) : "—";
            })()}
          </p>
        </div>
        <div>
          <span className={label}>Newsletter</span>
          <p className="text-sm text-foreground">
            {(data as { newsletter_ok?: boolean }).newsletter_ok
              ? `Oui${(data as { newsletter_ok_le?: string | null }).newsletter_ok_le ? ` (depuis le ${fmtFr((data as { newsletter_ok_le?: string | null }).newsletter_ok_le)})` : ""}`
              : "Non"}
          </p>
        </div>
        <div className="sm:col-span-2">
          <label className="flex items-start gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4"
              checked={(data as { emails_stop?: boolean }).emails_stop === true}
              disabled={stop.isPending}
              onChange={(e) => stop.mutate(e.target.checked)}
            />
            <span>
              A répondu « STOP » : ne plus envoyer les emails d'accompagnement
              <span className="block text-xs text-muted-foreground">
                Accueil J+3, relance, fin d'accès offert. Les emails de paiement, de résiliation et le rappel annuel obligatoire continuent.
              </span>
            </span>
          </label>
        </div>
        <div>
          <span className={label}>Stripe customer ID</span>
          <p className="break-all text-sm text-foreground">{data.stripe_customer_id ?? "—"}</p>
        </div>
        <div>
          <span className={label}>Code parrainage</span>
          <p className="text-sm text-foreground">{data.code_parrainage ?? "—"}</p>
        </div>
        <div>
          <span className={label}>Spot d'origine</span>
          <p className="text-sm text-foreground">{data.spot_label ?? "—"}</p>
        </div>
        <div>
          <span className={label}>Stripe subscription ID</span>
          <p className="break-all text-sm text-foreground">{data.stripe_subscription_id ?? "—"}</p>
        </div>
        {(data.statut === "actif" || data.statut === "paiement_echoue") && (
          <>
            {!data.date_fin_prevue && (
              <div>
                <span className={label}>Prochain renouvellement</span>
                <p className="text-sm text-foreground">{fmtFr(data.date_renouvellement)}</p>
              </div>
            )}
            {data.date_fin_prevue && (
              <div>
                <span className={label}>Résiliation prévue le</span>
                <p className="text-sm font-semibold text-orange-700">{fmtFr(data.date_fin_prevue)}</p>
              </div>
            )}
          </>
        )}
        <div className="sm:col-span-2">
          <span className={label}>Parrain</span>
          <p className="text-sm text-foreground">
            {(data.parrain as { email: string } | null)?.email ?? "—"}
          </p>
        </div>
      </div>

      {(() => {
        // Date UTC, comme le serveur (get_library_catalog compare à current_date, en UTC).
        const aujourdhui = new Date().toISOString().slice(0, 10);
        const accesEnCours = (data.statut === "offert" || data.statut === "ambassadeur") && !!data.date_fin_acces && data.date_fin_acces >= aujourdhui;
        if (!accesEnCours) return null;
        const modifie = f.statut !== (data.statut ?? "actif") || f.formule !== (data.formule ?? "") || f.dateFin !== (data.date_fin_acces ?? "") || f.note !== (data.note_interne ?? "");
        const stopEmails = (data as { emails_stop?: boolean }).emails_stop === true;
        return (
          <div className="mb-6 rounded-2xl border bg-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-foreground">Accès {data.statut} en cours jusqu'au {fmtFr(data.date_fin_acces)}</p>
                <p className="text-xs text-muted-foreground">L'arrêter coupe l'accès à la bibliothèque tout de suite.</p>
              </div>
              {!arret && (
                <button
                  onClick={() => setArret({ email: false })}
                  disabled={modifie}
                  className="rounded-xl border border-destructive/40 px-4 py-2 text-sm font-semibold text-destructive transition hover:bg-destructive/5 disabled:opacity-50"
                >
                  Arrêter l'accès maintenant
                </button>
              )}
            </div>
            {modifie && <p className="mt-2 text-xs text-muted-foreground">Enregistrez ou annulez d'abord vos modifications ci-dessous.</p>}
            {arret && (
              <div className="mt-4 space-y-3 border-t pt-4">
                <label className="flex items-start gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4"
                    checked={arret.email && !stopEmails}
                    disabled={stopEmails || arreter.isPending}
                    onChange={(e) => setArret({ email: e.target.checked })}
                  />
                  <span>
                    Envoyer l'email « Votre accès est terminé » (invitation à s'abonner)
                    <span className="block text-xs text-muted-foreground">
                      {stopEmails
                        ? "Impossible : cette personne a répondu « STOP »."
                        : "Envoyé au prochain passage du robot d'emails. Sans email, le statut passe à « Inactif »."}
                    </span>
                  </span>
                </label>
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    onClick={() => setArret(null)}
                    disabled={arreter.isPending}
                    className="rounded-xl border px-4 py-2 text-sm font-semibold text-muted-foreground transition hover:bg-muted"
                  >
                    Annuler
                  </button>
                  <button
                    onClick={() => arreter.mutate(arret.email && !stopEmails)}
                    disabled={arreter.isPending || modifie}
                    className="rounded-xl bg-destructive px-4 py-2 text-sm font-semibold text-destructive-foreground transition hover:bg-destructive/90 disabled:opacity-60"
                  >
                    {arreter.isPending ? "Arrêt en cours…" : "Confirmer l'arrêt"}
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      <div className="grid gap-4 rounded-2xl border bg-card p-6 sm:grid-cols-2">
        <div>
          <label className={label}>Statut</label>
          <select className={input} value={f.statut} onChange={(e) => setF({ ...f, statut: e.target.value })}>
            {STATUTS.map((s) => (
              <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={label}>Formule</label>
          <input className={input} value={f.formule} onChange={(e) => setF({ ...f, formule: e.target.value })} />
        </div>
        {(f.statut === "offert" || f.statut === "ambassadeur") && (
          <div>
            <label className={label}>Date de fin d'accès</label>
            <input type="date" className={input} value={f.dateFin} onChange={(e) => setF({ ...f, dateFin: e.target.value })} />
          </div>
        )}
        <div className="sm:col-span-2">
          <label className={label}>Note interne</label>
          <textarea
            className={`${input} min-h-28 resize-y`}
            value={f.note}
            onChange={(e) => setF({ ...f, note: e.target.value })}
            placeholder="Note visible uniquement par l'admin…"
          />
        </div>
      </div>

      <div className="mt-6 flex justify-end">
        <button
          onClick={() => save.mutate()}
          disabled={save.isPending || arreter.isPending || isFetching}
          className="rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:opacity-60"
        >
          {save.isPending ? "Enregistrement…" : "Sauvegarder"}
        </button>
      </div>
    </div>
  );
}
