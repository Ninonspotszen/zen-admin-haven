import i18n from "@/i18n/index";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppLegalFooter } from "@/components/app-legal-footer";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAudioStatus, useListenLog } from "@/lib/player-hooks";
import { AudioStatusNotice } from "@/components/audio-status-notice";
import { z } from "zod";

export const Route = createFileRoute("/spots/$id")({
  ssr: false,
  head: () => ({
    meta: [
      { title: i18n.t("spot.meta.title") },
      { name: "description", content: i18n.t("spot.meta.description") },
      { property: "og:title", content: i18n.t("spot.meta.title") },
      { property: "og:description", content: i18n.t("spot.meta.og.description") },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;600&family=Plus+Jakarta+Sans:wght@400;600&display=swap",
      },
    ],
  }),
  component: SpotPage,
});

type Spot = { id: string; nom: string | null; description: string | null; photo_url: string | null; adresse: string | null; client_nom: string | null; mode_acces: string | null; domaine_email: string | null; pin_requis: boolean | null };
type Trad = { langue: string; voix: string | null; titre: string; description: string | null; cloudinary_url: string | null };
type Audio = { id: string; slug: string | null; ordre: number | null; type: string | null; moment: string | null; public_cible: string | null; image_url: string | null; duree_secondes: number | null; musique_suite_id?: string | null; titre_fr: string | null; mis_en_avant: boolean | null; mis_en_avant_moment: string | null; traductions: Trad[] | null };

const LOGO_LIGHT = "https://jgfwbyxxozkymyvkgihg.supabase.co/storage/v1/object/public/Images/SpotsZen-logo-transparent-clair.png";
const LOGO_DARK = "https://jgfwbyxxozkymyvkgihg.supabase.co/storage/v1/object/public/Images/SpotsZen-logo-transparent-fonce.png";
const LANGS = ["fr", "en", "de", "nl", "es"] as const;

/* Palette scoped to this page (Spots Zen B2C brand), light + dark via .dark on <html>. */
const PAGE_CSS = `
html:has(.sz),.sz{--sz-bg:#F8F6F2;--sz-fg:#1C2E1E;--sz-muted:#5A6B5C;--sz-brand:#2D5A27;--sz-on-brand:#F8F6F2;--sz-chip:transparent;--sz-chip-fg:#1C2E1E;--sz-chip-border:#D8D2C5;--sz-hair:#D8D2C5;--sz-card:#F8F6F2;--sz-card-border:rgba(195,185,156,0.35);--sz-menu:#F8F6F2;--sz-menu-hover:#E8E4DC;--sz-bar:rgba(248,246,242,0.85);--sz-player:#F8F6F2;--sz-thumb:#EAF3E6;
font-family:"Plus Jakarta Sans",ui-sans-serif,system-ui,sans-serif;background:var(--sz-bg);color:var(--sz-fg)}
html.dark:has(.sz),html.dark .sz{--sz-bg:#0F1410;--sz-fg:#F0EDE8;--sz-muted:#8B9B8B;--sz-chip:transparent;--sz-chip-fg:#F8F6F2;--sz-chip-border:rgba(45,90,39,0.35);--sz-menu:#0F1410;--sz-menu-hover:#0F1410;--sz-hair:rgba(45,90,39,0.25);--sz-card:#0F1410;--sz-card-border:rgba(45,90,39,0.20);--sz-bar:rgba(15,20,16,0.85);--sz-player:#0F1410;--sz-thumb:rgba(45,90,39,0.25)}
.sz .serif{font-family:"Playfair Display",Georgia,serif}
.sz .noscroll{scrollbar-width:none}.sz .noscroll::-webkit-scrollbar{display:none}
html:has(.sz),.sz{--background:var(--sz-bg);--muted:var(--sz-bg);--secondary:var(--sz-bg);--accent:var(--sz-bg);--card:var(--sz-bg);--popover:var(--sz-bg);--foreground:var(--sz-fg);--card-foreground:var(--sz-fg);--popover-foreground:var(--sz-fg);--muted-foreground:var(--sz-muted);--secondary-foreground:var(--sz-fg);--accent-foreground:var(--sz-fg);--sz-play:#1C2E1E;--sz-photo-play:#FFFFFF;--sz-placeholder:#C8C4BC}
html.dark:has(.sz),html.dark .sz{--sz-play:#FFFFFF}
body:has(.sz),.sz main,.sz section,.sz ul,.sz li,.sz header,.sz main > div,.sz section > div{background:var(--sz-bg)}
.sz .audio-card,.sz .audio-copy{background:transparent}
.sz .audio-title{color:var(--sz-fg)}
.sz .audio-duration{color:var(--sz-muted)}
.sz .play-control{display:inline-flex;width:44px;height:44px;min-width:44px;flex-shrink:0;align-items:center;justify-content:center;border:1px solid var(--sz-play);border-radius:50%;background:transparent!important;color:var(--sz-play);padding:0;box-shadow:none}
.sz .play-control.play-on-photo{border-color:var(--sz-photo-play);color:var(--sz-photo-play)}
.sz .logo-for-dark{display:none}
html.dark .sz .logo-for-light{display:none}
html.dark .sz .logo-for-dark{display:block}
.sz .play-control svg{width:20px;height:20px}
.sz .missing-image{display:flex;width:64px;height:64px;flex-shrink:0;align-items:center;justify-content:center;border-radius:50%;background:var(--sz-placeholder);color:var(--sz-fg);font-size:24px}
.sz .missing-thumb{width:48px;height:48px;font-size:20px}
.sz .tag{background:rgba(15,20,16,0.65);color:#F0EDE8}
.sz input[type=range]{accent-color:var(--sz-brand)}
`;

const MOMENT_KEY_MAP: Record<string, string> = {
  "Matin": "common.moment.morning",
  "Journée": "common.moment.day",
  "Soir": "common.moment.evening",
  "Nuit": "common.moment.night",
  "Tous moments": "common.moment.anytime",
};
const IP = { interpolation: { prefix: "{", suffix: "}" } };

function currentMoment() {
  const h = new Date().getHours();
  if (h >= 6 && h < 12) return "Matin";
  if (h >= 12 && h < 17) return "Journée";
  if (h >= 17 && h < 22) return "Soir";
  return "Nuit";
}
const fmt = (s: number | null) => (s ? `${Math.round(s / 60)} min` : "");
const isMusic = (a: Audio) => a.type === "Musique";
const voiceLabel = (v: string | null) => (v === "feminine" || v === "F" ? "Voix féminine" : v === "masculine" || v === "M" ? "Voix masculine" : "Sans voix");

/* Rows that carry a playable file, in the selected language (FR fallback). */
function tradsFor(a: Audio, lang: string) {
  const all = (a.traductions ?? []).filter((t) => t.cloudinary_url);
  const inLang = all.filter((t) => t.langue === lang);
  return inLang.length ? inLang : all.filter((t) => t.langue === "fr");
}
/* Title/description come from audios_traductions for the selected language (FR fallback). */
function rowsInLang(a: Audio, lang: string) {
  const all = a.traductions ?? [];
  const inLang = all.filter((t) => t.langue === lang);
  return inLang.length ? inLang : all.filter((t) => t.langue === "fr");
}
const firstText = (...vals: (string | null | undefined)[]) => vals.find((v) => v && v.trim()) ?? null;
function textOf(a: Audio, lang: string, field: "titre" | "description") {
  const rows = rowsInLang(a, lang);
  return firstText(...rows.map((t) => t[field]), ...rows.map((t) => (t[field] ?? "").trim() || null));
}
function titleOf(a: Audio, lang: string) {
  return textOf(a, lang, "titre") ?? a.titre_fr ?? "";
}

function PlayIcon({ size = 18, color = "currentColor" }: { size?: number; color?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill={color} aria-hidden><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>;
}

function SpotPage() {
  const { t } = useTranslation();
  const { id } = Route.useParams();
  const [state, setState] = useState<"loading" | "notfound" | "expired" | "pin" | "email" | "email_code" | "email_wrong_account" | "catalog">("loading");
  const [spot, setSpot] = useState<Spot | null>(null);
  const [days, setDays] = useState<number | null>(null);
  const [audios, setAudios] = useState<Audio[]>([]);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [checking, setChecking] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [emailError, setEmailError] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [sessionEmail, setSessionEmail] = useState("");
  const [lang, setLang] = useState(() => ((LANGS as readonly string[]).includes(i18n.language) ? i18n.language : "fr"));
  const [filter, setFilter] = useState("Tous");
  const [selected, setSelected] = useState<Audio | null>(null);
  /* Audio language follows the active i18n language (FR fallback) and reloads on change. */
  useEffect(() => {
    setLang((LANGS as readonly string[]).includes(i18n.language) ? i18n.language : "fr");
  }, [i18n.language]);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.rpc("get_spot_public", { p_id: id });
      const s = (data as Spot[] | null)?.[0];
      if (!s) return setState("notfound");
      setSpot(s);
      let visitor = localStorage.getItem("sz_visitor");
      if (!visitor) { visitor = crypto.randomUUID(); localStorage.setItem("sz_visitor", visitor); }
      const { data: v } = await supabase.rpc("register_spot_visit", { p_id: id, p_visitor: visitor });
      const visit = v as { ok: boolean; reason?: string; premiere_visite?: string; duree_acces_jours?: number } | null;
      if (visit && !visit.ok) return setState(visit.reason === "acces_expire" ? "expired" : "notfound");
      if (visit?.duree_acces_jours) setDays(visit.duree_acces_jours);
      if (s.mode_acces === "email_domaine") {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          if ((await loadCatalog(null)) === true) return;
          setSessionEmail(session.user.email ?? "");
          return setState("email_wrong_account");
        }
        return setState("email");
      }
      if (s.pin_requis === false) {
        if ((await loadCatalog(null)) === true) return;
        return setState("notfound");
      }
      const saved = sessionStorage.getItem(`sz_pin_${id}`);
      if (saved && (await loadCatalog(saved)) === true) return;
      setState("pin");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function loadCatalog(p: string | null) {
    /* Access is checked server-side: NULL = refused, [] or list = catalogue. */
    const { data, error } = await supabase.rpc("get_spot_catalog", { p_id: id, p_pin: p as string });
    if (error?.message?.includes("trop_de_tentatives")) return "bloque" as const;
    if (data === null || data === undefined) return false;
    const rows = (data as unknown as (Omit<Audio, "slug"> & { slug?: string | null })[] | null) ?? [];
    setAudios(
      [...rows]
        .sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0))
        .map((r) => ({
          id: r.id, slug: r.slug ?? null, ordre: r.ordre, titre_fr: r.titre_fr, type: r.type, moment: r.moment, public_cible: r.public_cible ?? null,
          image_url: r.image_url, duree_secondes: r.duree_secondes,
          mis_en_avant: r.mis_en_avant ?? null,
          mis_en_avant_moment: r.mis_en_avant_moment ?? null,
          traductions: r.traductions ?? null,
        })),
    );
    if (p !== null) sessionStorage.setItem(`sz_pin_${id}`, p);
    setState("catalog");
    return true;
  }

  async function submitPin(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{4}$/.test(pin)) return setPinError(t("spot.pin.error.format"));
    setChecking(true); setPinError("");
    const ok = await loadCatalog(pin);
    setChecking(false);
    if (ok === "bloque") setPinError(t("spot.pin.error.tooMany"));
    else if (!ok) setPinError(t("spot.pin.error.wrong"));
  }

  const domaine = spot?.domaine_email ?? "";
  useEffect(() => {
    if (resendIn <= 0) return;
    const tm = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(tm);
  }, [resendIn]);

  async function sendOtp(addr: string) {
    const { error } = await supabase.auth.signInWithOtp({ email: addr, options: { emailRedirectTo: `${window.location.origin}/spots/${id}` } });
    if (error) return error.status === 429 ? t("spot.email.error.rateLimit") : t("spot.email.error.send");
    return null;
  }

  async function submitEmail(e: React.FormEvent) {
    e.preventDefault();
    setEmailError("");
    const parsed = z.string().trim().toLowerCase().email().max(255).safeParse(emailInput);
    const domainMsg = t("spot.email.error.domain", { domaine, ...IP });
    if (!parsed.success || !domaine || !parsed.data.endsWith(`@${domaine}`)) return setEmailError(domainMsg);
    const addr = parsed.data;
    setChecking(true);
    const { data: ok } = await supabase.rpc("check_spot_email_domain", { p_id: id, p_email: addr });
    if (ok !== true) { setChecking(false); return setEmailError(domainMsg); }
    const err = await sendOtp(addr);
    setChecking(false);
    if (err) return setEmailError(err);
    setEmail(addr); setCode(""); setResendIn(60); setState("email_code");
  }

  async function submitCode(e: React.FormEvent) {
    e.preventDefault();
    setEmailError("");
    if (!/^\d{8}$/.test(code)) return setEmailError(t("spot.email.error.code"));
    setChecking(true);
    const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
    if (error || (await loadCatalog(null)) !== true) setEmailError(t("spot.email.error.code"));
    setChecking(false);
  }

  async function resend() {
    setEmailError("");
    const err = await sendOtp(email);
    if (err) setEmailError(err); else setResendIn(60);
  }

  async function useOther() {
    await supabase.auth.signOut({ scope: "local" });
    setEmailError(""); setEmailInput(""); setState("email");
  }

  const moment = currentMoment();
  const playable = audios.filter((a) => tradsFor(a, lang).length > 0);
  const hero = playable.find((a) => a.mis_en_avant && a.mis_en_avant_moment === moment) ?? playable[0];
  const categories = [
    { slug: "Tous", key: "common.filter.all" },
    { slug: "Méditation", key: "common.filter.meditation" },
    { slug: "Respiration", key: "common.filter.respiration" },
    { slug: "Musique", key: "common.filter.musique" },
    { slug: "Visualisation", key: "common.filter.visualisation" },
    { slug: "Enfant", key: "common.filter.enfant" },
  ];
  const match = (a: Audio) =>
    filter === "Tous" ? true : filter === "Enfant" ? a.public_cible === "enfant" : a.type === filter;
  const guided = audios.filter((a) => !isMusic(a) && match(a));
  const music = audios.filter((a) => isMusic(a) && match(a));

  return (
    <div className="sz min-h-screen pb-[env(safe-area-inset-bottom)]">
      <style>{PAGE_CSS}</style>

      {/* TOP BAR */}
      <header className="sticky top-0 z-30 border-b border-[rgba(195,185,156,0.25)] bg-[var(--sz-bar)] pt-[env(safe-area-inset-top)] backdrop-blur-[12px]">
        <div className="mx-auto flex h-14 max-w-md items-center justify-between px-5 md:max-w-3xl lg:max-w-6xl md:px-8">
          <img src={LOGO_DARK} alt="Spots Zen" className="logo-for-light h-8 w-auto object-contain" />
          <img src={LOGO_LIGHT} alt="Spots Zen" className="logo-for-dark h-8 w-auto object-contain" />
          <span className="w-9" aria-hidden />
        </div>
      </header>

      <main className={`mx-auto max-w-md px-5 pb-10 ${state === "catalog" || state === "loading" ? "md:max-w-3xl lg:max-w-6xl md:px-8" : ""}`}>
        {state === "loading" && (
          <div className="mt-6 space-y-4">
            <div className="aspect-video animate-pulse rounded-2xl bg-[var(--sz-hair)]" />
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">{[0, 1].map((i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-2xl bg-[var(--sz-hair)]" />)}</div>
          </div>
        )}
        {state === "notfound" && <Message title={t("spot.state.notfound.title")} text={t("spot.state.notfound.text")} />}
        {state === "expired" && (
          <div className="mt-10 rounded-2xl border border-[var(--sz-card-border)] bg-[var(--sz-card)] p-6 text-center">
            <h2 className="serif text-xl font-medium">{t("spot.expired.title")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--sz-muted)]">{t("spot.expired.text", { nom: spot?.client_nom ?? spot?.nom ?? "", ...IP })}</p>
            <a href={`/offres?spot_origine_id=${id}`} className="mt-5 flex h-12 w-full items-center justify-center rounded-full bg-[var(--sz-brand)] text-sm font-semibold text-[var(--sz-on-brand)]">
              {t("spot.expired.cta")}
            </a>
          </div>
        )}

        {spot && ["pin", "email", "email_code", "email_wrong_account", "catalog"].includes(state) && (
          <p className="mt-4 text-xs leading-relaxed text-[var(--sz-muted)]">
            <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#2D5A27] align-middle" />
            {t("spot.sponsor.badge", { nom: spot.client_nom ?? spot.nom, ...IP })}
            {spot.mode_acces === "email_domaine"
              ? ` ${t("spot.sponsor.unlimited", IP)}`
              : days ? ` ${t("spot.sponsor.days", { n: days, ...IP })}` : ""}
          </p>
        )}

        {state === "pin" && (
          <form onSubmit={submitPin} className="mt-10 rounded-2xl border border-[var(--sz-card-border)] bg-[var(--sz-card)] p-6 text-center">
            <h2 className="serif text-xl font-medium">{t("spot.pin.title")}</h2>
            <p className="mt-1 text-xs text-[var(--sz-muted)]">{t("spot.pin.hint")}</p>
            <input
              inputMode="numeric" maxLength={4} value={pin} autoFocus aria-label={t("spot.pin.inputAriaLabel")}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              className="mx-auto mt-5 block w-40 rounded-2xl bg-[var(--sz-bg)] py-3 text-center text-2xl tracking-[0.5em] outline-none ring-1 ring-[var(--sz-hair)] focus:ring-2 focus:ring-[var(--sz-brand)]"
            />
            {pinError && <p className="mt-3 text-xs text-[#B3402A]">{pinError}</p>}
            <button disabled={checking} className="mt-5 h-12 w-full rounded-full bg-[var(--sz-brand)] text-sm font-semibold text-[var(--sz-on-brand)] disabled:opacity-60">
              {checking ? t("spot.pin.cta.checking") : t("spot.pin.cta.idle")}
            </button>
          </form>
        )}

        {state === "email" && (
          <form onSubmit={submitEmail} className="mt-10 rounded-2xl border border-[var(--sz-card-border)] bg-[var(--sz-card)] p-6 text-center">
            <h2 className="serif text-xl font-medium">{t("spot.email.title")}</h2>
            <p className="mt-1 text-xs text-[var(--sz-muted)]">{t("spot.email.hint", { domaine, ...IP })}</p>
            <input
              type="email" autoComplete="email" value={emailInput} autoFocus
              placeholder={t("spot.email.placeholder", { domaine, ...IP })} aria-label={t("spot.email.title")}
              onChange={(e) => setEmailInput(e.target.value)}
              className="mx-auto mt-5 block w-full rounded-2xl bg-[var(--sz-bg)] px-4 py-3 text-center text-base outline-none ring-1 ring-[var(--sz-hair)] focus:ring-2 focus:ring-[var(--sz-brand)]"
            />
            {emailError && <p className="mt-3 text-xs text-[#B3402A]">{emailError}</p>}
            <button disabled={checking} className="mt-5 h-12 w-full rounded-full bg-[var(--sz-brand)] text-sm font-semibold text-[var(--sz-on-brand)] disabled:opacity-60">
              {checking ? t("spot.email.cta.sending") : t("spot.email.cta.idle")}
            </button>
          </form>
        )}

        {state === "email_code" && (
          <form onSubmit={submitCode} className="mt-10 rounded-2xl border border-[var(--sz-card-border)] bg-[var(--sz-card)] p-6 text-center">
            <h2 className="serif text-xl font-medium">{t("spot.email.title")}</h2>
            <p className="mt-1 text-xs text-[var(--sz-muted)]">{t("spot.email.codeSent", { email, ...IP })}</p>
            <input
              inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} autoFocus aria-label={t("spot.email.codeLabel")}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
              className="mx-auto mt-5 block w-56 rounded-2xl bg-[var(--sz-bg)] py-3 text-center text-2xl tracking-[0.3em] outline-none ring-1 ring-[var(--sz-hair)] focus:ring-2 focus:ring-[var(--sz-brand)]"
            />
            {emailError && <p className="mt-3 text-xs text-[#B3402A]">{emailError}</p>}
            <button disabled={checking} className="mt-5 h-12 w-full rounded-full bg-[var(--sz-brand)] text-sm font-semibold text-[var(--sz-on-brand)] disabled:opacity-60">
              {checking ? t("spot.email.codeCta.checking") : t("spot.email.codeCta.idle")}
            </button>
            <button type="button" onClick={resend} disabled={resendIn > 0} className="mt-3 h-11 w-full rounded-full border border-[var(--sz-hair)] text-sm text-[var(--sz-fg)] disabled:opacity-60">
              {resendIn > 0 ? t("spot.email.resendIn", { n: resendIn, ...IP }) : t("spot.email.resend")}
            </button>
            <button type="button" onClick={() => { setEmailError(""); setState("email"); }} className="mt-3 text-xs text-[var(--sz-muted)] underline">
              {t("spot.email.changeEmail")}
            </button>
          </form>
        )}

        {state === "email_wrong_account" && (
          <div className="mt-10 rounded-2xl border border-[var(--sz-card-border)] bg-[var(--sz-card)] p-6 text-center">
            <h2 className="serif text-xl font-medium">{t("spot.email.title")}</h2>
            <p className="mt-2 text-sm text-[var(--sz-muted)]">{t("spot.email.wrongAccount", { email: sessionEmail, domaine, ...IP })}</p>
            <button onClick={useOther} className="mt-5 h-12 w-full rounded-full bg-[var(--sz-brand)] text-sm font-semibold text-[var(--sz-on-brand)]">
              {t("spot.email.useOther")}
            </button>
          </div>
        )}

        {state === "catalog" && (
          <>
            {/* HERO */}
            {hero && (
              <button onClick={() => setSelected(hero)} className="relative mt-5 block aspect-video w-full overflow-hidden rounded-2xl text-left lg:aspect-[21/8]" aria-label={t("common.listen.ariaLabel", { titre: titleOf(hero, lang), ...IP })}>
                {hero.image_url ? <img src={hero.image_url} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <div className="absolute inset-0 flex items-center justify-center"><span className="missing-image" aria-hidden>♪</span></div>}
                {hero.image_url && <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_40%,rgba(15,20,16,0.85)_100%)]" />}
                {hero.mis_en_avant_moment && <span className="tag absolute left-3 top-3 rounded-full px-3 py-1 text-[11px] font-semibold">⏱ {t(MOMENT_KEY_MAP[hero.mis_en_avant_moment] ?? "common.moment.day")}</span>}
                <span className={`play-control absolute right-3 top-3 ${hero.image_url ? "play-on-photo" : ""}`}><PlayIcon /></span>
                <div className="absolute inset-x-0 bottom-0 p-4 md:p-6 lg:p-8">
                  <p className={`serif text-[22px] font-medium leading-tight md:text-[28px] lg:text-[34px] ${hero.image_url ? "text-[var(--sz-on-brand)]" : "audio-title"}`}>{titleOf(hero, lang)}</p>
                  <p className={`text-xs ${hero.image_url ? "text-[var(--sz-on-brand)]" : "audio-duration"}`}>{[fmt(hero.duree_secondes), hero.type].filter(Boolean).join(" · ")}</p>
                </div>
              </button>
            )}

            {/* FILTRES */}
            <div className="mt-10 flex flex-wrap gap-2">
              {categories.map((c) => (
                <button key={c.slug} onClick={() => setFilter(c.slug)}
                  className={`shrink-0 rounded-full border px-5 py-2 text-xs font-semibold ${c.slug === filter ? "border-[var(--sz-brand)] bg-[var(--sz-brand)] text-[var(--sz-on-brand)]" : "border-[var(--sz-chip-border)] bg-transparent text-[var(--sz-chip-fg)]"}`}>
                  {t(c.key)}
                </button>
              ))}
            </div>

            {/* IMMERSIONS */}
            {guided.length > 0 && (
              <section className="mt-10">
                <Eyebrow>{t("common.section.guided")}</Eyebrow>
                <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
                  {guided.map((a) => (
                    <button key={a.id} onClick={() => setSelected(a)} className="audio-card rounded-2xl text-left">
                      <div className="relative aspect-[4/5] overflow-hidden rounded-2xl">
                        {a.image_url ? <img src={a.image_url} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <div className="absolute inset-0 flex items-center justify-center"><span className="missing-image" aria-hidden>♪</span></div>}
                        
                        {a.moment && MOMENT_KEY_MAP[a.moment] && <span className="tag absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-semibold">{t(MOMENT_KEY_MAP[a.moment] ?? "")}</span>}
                        <span className={`play-control absolute bottom-3 right-3 ${a.image_url ? "play-on-photo" : ""}`}><PlayIcon /></span>
                      </div>
                      <p className="audio-copy audio-title serif mt-2 line-clamp-2 px-1 text-sm font-medium leading-tight">{titleOf(a, lang)}</p>
                      <p className="audio-copy audio-duration mt-0.5 px-1 pb-1 text-xs">{[fmt(a.duree_secondes), a.type].filter(Boolean).join(" · ")}</p>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* MUSIQUES */}
            {music.length > 0 && (
              <section className="mt-10">
                <Eyebrow>{t("common.section.music")}</Eyebrow>
                <p className="mt-1 text-xs text-[var(--sz-muted)]">{t("common.section.musicSubtitle")}</p>
                <ul className="mt-3 md:grid md:grid-cols-2 md:gap-x-8">
                  {music.map((a) => (
                    <li key={a.id} className="flex items-center gap-3 border-b border-[var(--sz-hair)] py-3 last:border-b-0">
                      <Thumb audio={a} />
                      <div className="audio-copy min-w-0 flex-1">
                        <p className="audio-title truncate text-sm font-semibold">{titleOf(a, lang)}</p>
                        <p className="audio-duration text-xs">{fmt(a.duree_secondes)}</p>
                      </div>
                      <Button variant="ghost" size="icon" onClick={() => setSelected(a)} aria-label={t("common.listen.ariaLabel", { titre: titleOf(a, lang), ...IP })} className="play-control"><PlayIcon /></Button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {guided.length === 0 && music.length === 0 && <p className="mt-10 text-center text-sm text-[var(--sz-muted)]">{t("common.empty")}</p>}
          </>
        )}
      </main>

      {/* LIGHT ISLAND */}
      {state === "catalog" && (
        <div className="mx-auto max-w-md px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:max-w-xl"><section className="rounded-3xl bg-[var(--sz-bg)] px-5 py-8 text-center">
          <p className="serif whitespace-nowrap text-lg font-medium text-[var(--sz-fg)]">{t("common.cta.home")}</p>
          <ChezMoi spotId={id} />
          <div className="mt-6 flex justify-center"><LanguageSwitcher /></div>
          </section></div>
      )}

      <div className="text-[var(--sz-muted)]"><AppLegalFooter /></div>

      {selected && <Player key={selected.id} audio={selected} list={playable} sponsor={spot?.client_nom ?? spot?.nom ?? ""} lang={lang}
        onLang={(l) => { setLang(l); localStorage.setItem("sz-lang", l); i18n.changeLanguage(l); }} spotId={id} onClose={() => setSelected(null)} onSelect={setSelected} />}
    </div>
  );
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <h2 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--sz-muted)]">{children}</h2>;
}

function Thumb({ audio }: { audio: Audio }) {
  return audio.image_url
    ? <img src={audio.image_url} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />
    : <span className="missing-image missing-thumb" aria-hidden>♪</span>;
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <div className="mt-20 text-center">
      <h1 className="serif text-2xl font-medium">{title}</h1>
      <p className="mt-2 text-sm text-[var(--sz-muted)]">{text}</p>
    </div>
  );
}

const PLAYER_CSS = `
.szp{--background:#1A1F1A;--card:#1A1F1A;--popover:#1A1F1A;--muted:#1A1F1A;--secondary:#1A1F1A;--accent:#1A1F1A;background:#1A1F1A;color:#F0EDE8;font-family:"Plus Jakarta Sans",ui-sans-serif,system-ui,sans-serif}
.szp,.szp *{box-sizing:border-box}
.szp .serif{font-family:"Playfair Display",Georgia,serif}
.szp .seek{-webkit-appearance:none;appearance:none;width:100%;height:14px;background:transparent;cursor:pointer}
.szp .seek::-webkit-slider-runnable-track{height:3px;border-radius:3px;background:linear-gradient(90deg,#4A7A43 var(--p),rgba(255,255,255,0.20) var(--p))}
.szp .seek::-moz-range-track{height:3px;border-radius:3px;background:linear-gradient(90deg,#4A7A43 var(--p),rgba(255,255,255,0.20) var(--p))}
.szp .seek::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;border-radius:50%;background:#F0EDE8;margin-top:-5.5px;border:0}
.szp .seek::-moz-range-thumb{width:14px;height:14px;border-radius:50%;background:#F0EDE8;border:0}
`;

function SkipIcon({ forward }: { forward?: boolean }) {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#F0EDE8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={forward ? { transform: "scaleX(-1)" } : undefined}>
      <path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" />
    </svg>
  );
}

function Player({ audio, list, sponsor, lang, onLang, spotId, onClose, onSelect }: {
  audio: Audio; list: Audio[]; sponsor: string; lang: string; onLang: (l: string) => void; spotId: string; onClose: () => void; onSelect: (a: Audio) => void;
}) {
  const { t: tr } = useTranslation();
  const trads = tradsFor(audio, lang);
  const voiced = trads.filter((t) => t.voix && t.voix !== "aucune");
  const hasVoices = voiced.length > 0;
  const [voice, setVoice] = useState<string>(() => localStorage.getItem("sz_voice") || "feminine");
  const trad = hasVoices ? (voiced.find((t) => t.voix === voice) ?? voiced[0]) : trads[0] ?? null;
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(audio.duree_secondes ?? 0);
  const [langOpen, setLangOpen] = useState(false);
  const idx = list.findIndex((a) => a.id === audio.id);
  // Audio enchaîné à la fin d'une écoute : toujours une musique sans voix (14/12/2026). Une voix pourrait
  // réveiller quelqu'un qui s'est endormi, et l'ordre du catalogue proposait parfois un audio pour enfants.
  // En priorité la musique associée à l'audio guidé (audios.musique_suite_id) ; sinon (musique, ou musique
  // associée absente du catalogue de ce spot) la musique suivante du catalogue.
  const associee = audio.musique_suite_id ? list.find((a) => a.id === audio.musique_suite_id && isMusic(a)) : undefined;
  const next = associee ?? [...list.slice(idx + 1), ...list.slice(0, Math.max(idx, 0))].find((a) => isMusic(a) && a.id !== audio.id) ?? null;

  useEffect(() => {
    const prev = document.body.style.overflow;
    const prevBg = document.body.style.backgroundColor;
    document.body.style.overflow = "hidden";
    document.body.style.backgroundColor = "#1A1F1A";
    return () => { document.body.style.overflow = prev; document.body.style.backgroundColor = prevBg; };
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || !trad) return;
    // L'écoute est enregistrée par useListenLog (durée réelle, écoute anonyme).
    const onTime = () => { setTime(el.currentTime); };
    const onEnd = () => { if (next) onSelect(next); };
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("ended", onEnd);
    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: trad.titre, artist: "Spots Zen", artwork: audio.image_url ? [{ src: audio.image_url }] : [] });
      navigator.mediaSession.setActionHandler("seekbackward", () => { el.currentTime = Math.max(0, el.currentTime - 15); });
      navigator.mediaSession.setActionHandler("seekforward", () => { el.currentTime = Math.min(el.duration || 0, el.currentTime + 15); });
    }
    return () => { el.removeEventListener("timeupdate", onTime); el.removeEventListener("ended", onEnd); };
  }, [audio.id, audio.image_url, trad, next, onSelect]);

  useListenLog(ref, { audioId: audio.id, spotId, langue: trad?.langue, voix: trad?.voix });
  const { status: netStatus, retry } = useAudioStatus(ref, trad?.cloudinary_url);

  const close = () => { ref.current?.pause(); onClose(); };
  const toggle = () => { const el = ref.current; if (!el) return; if (el.paused) void el.play(); else el.pause(); };
  const skip = (d: number) => { const el = ref.current; if (el) el.currentTime = Math.max(0, Math.min(Number.isFinite(el.duration) && el.duration > 0 ? el.duration : dur, el.currentTime + d)); };
  const pickVoice = (v: string) => {
    const t = ref.current?.currentTime ?? 0;
    localStorage.setItem("sz_voice", v); setVoice(v);
    requestAnimationFrame(() => { if (ref.current) ref.current.currentTime = t; });
  };
  const mmss = (s: number) => !Number.isFinite(s) ? "--:--" : `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const title = firstText(trad?.titre, textOf(audio, lang, "titre"), audio.titre_fr) ?? "";
  const desc = firstText(trad?.description, textOf(audio, lang, "description"));
  const meta = [audio.type, audio.moment ?? audio.mis_en_avant_moment, fmt(audio.duree_secondes)].filter(Boolean).join(" · ").toUpperCase();
  const pct = dur ? Math.min(100, (time / dur) * 100) : 0;

  return (
    <div className="szp fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true" aria-label={title || tr("player.ariaLabel")}>
      <style>{PLAYER_CSS}</style>
      {audio.image_url && (
        <div className="fixed inset-0 z-0 overflow-hidden" aria-hidden>
          <img src={audio.image_url} alt="" className="absolute inset-0 h-full w-full object-cover" style={{ filter: "brightness(0.20) saturate(0.3)" }} />
          <div className="absolute inset-0" style={{ background: "rgba(15,20,15,0.80)" }} />
        </div>
      )}
      <div className="relative z-[1] mx-auto flex min-h-full max-w-md flex-col px-5 md:max-w-xl pb-[env(safe-area-inset-bottom)] pt-[calc(1rem+env(safe-area-inset-top))]">
        {/* HEADER */}
        <div className="flex items-center justify-end gap-2">
          <div className="relative">
            <button onClick={() => setLangOpen((o) => !o)} className="flex h-9 items-center gap-1 rounded-full px-4 text-sm font-semibold" style={{ background: "rgba(255,255,255,0.15)", color: "#F0EDE8" }} aria-haspopup="listbox" aria-expanded={langOpen}>
              {lang.toUpperCase()} <span aria-hidden>▾</span>
            </button>
            {langOpen && (
              <ul role="listbox" className="absolute right-0 z-10 mt-2 w-24 overflow-hidden rounded-xl py-1" style={{ background: "#3A4236" }}>
                {LANGS.map((l) => (
                  <li key={l}><button onClick={() => { onLang(l); setLangOpen(false); }} className="block h-10 w-full px-4 text-left text-sm font-semibold" style={{ color: l === lang ? "#8FBF86" : "#F0EDE8" }}>{l.toUpperCase()}</button></li>
                ))}
              </ul>
            )}
          </div>
          <button onClick={close} aria-label={tr("player.back")} className="flex h-9 w-9 items-center justify-center rounded-full" style={{ background: "rgba(255,255,255,0.15)" }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F0EDE8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 18l-6-6 6-6" /></svg>
          </button>
        </div>

        {/* SPONSOR */}
        {sponsor && (
          <p className="mt-4 flex items-center justify-center gap-2 text-[13px]" style={{ color: "#F0EDE8" }}>
            <span className="flex h-4 w-4 items-center justify-center rounded-full text-[10px]" style={{ background: "#2D5A27", color: "#F0EDE8" }}>✓</span>
            {tr("spot.sponsor.badge", { nom: sponsor, ...IP })}
          </p>
        )}

        {/* META */}
        {meta && (
          <span className="mx-auto mt-6 rounded-full px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.20)", color: "#F0EDE8" }}>{meta}</span>
        )}

        <h1 className="serif mx-auto my-4 max-w-[320px] text-center text-[36px] font-semibold leading-tight" style={{ color: "#FFFFFF" }}>{title}</h1>
        {desc && <p className="serif mx-auto max-w-[300px] text-center text-[15px] italic leading-[1.6]" style={{ color: "#C8C8C0" }}>« {desc} »</p>}

        {/* VOIX */}
        {hasVoices && voiced.length > 1 && (
          <div className="mt-8 flex justify-center gap-2">
            {voiced.map((t) => {
              const active = t.voix === trad?.voix;
              return (
                <button key={t.voix} onClick={() => pickVoice(t.voix!)} className="h-10 rounded-full px-5 text-sm font-medium"
                  style={active ? { background: "#2D5A27", color: "#F0EDE8" } : { background: "transparent", color: "rgba(240,237,232,0.50)" }}>
                  {active && <span style={{ color: "#8FBF86" }}>• </span>}{t.voix === "masculine" || t.voix === "M" ? tr("common.voice.masculine") : tr("common.voice.feminine")}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex-1 min-h-8" />

        {/* PROGRESSION */}
        {trad && <audio ref={ref} src={trad.cloudinary_url ?? undefined} autoPlay preload="auto"
          onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
          onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) setDur(d); }}
          /* Fichier converti à la volée par Cloudinary : la durée peut être inconnue (Infinity) au premier chargement ;
             on garde alors la durée enregistrée en base, puis on prend la vraie dès qu'elle arrive. */
          onDurationChange={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) setDur(d); }} />}
        <div className="mt-8">
          <input type="range" min={0} max={dur || 1} step={0.5} value={time} aria-label={tr("player.progress")} className="seek"
            style={{ ["--p" as string]: `${pct}%` }}
            onChange={(e) => { const v = Number(e.target.value); setTime(v); if (ref.current) ref.current.currentTime = v; }} />
          <div className="mt-2 flex justify-between text-xs" style={{ color: "#9AA09A" }}><span>{mmss(time)}</span><span>{mmss(dur)}</span></div>
          <AudioStatusNotice status={netStatus} onRetry={retry} />
        </div>

        {/* CONTROLES */}
        <div className="mt-6 flex items-center justify-center gap-10">
          <button onClick={() => skip(-15)} aria-label={tr("player.skip.back")} className="flex flex-col items-center">
            <SkipIcon /><span className="text-[10px]" style={{ color: "#9AA09A" }}>15s</span>
          </button>
          <button onClick={toggle} aria-label={playing ? tr("player.pause") : tr("player.play")} className="flex h-[72px] w-[72px] items-center justify-center rounded-full"
            style={{ background: "#2D5A27", boxShadow: "0 8px 24px rgba(45,90,39,0.40)" }}>
            {playing
              ? <svg width="24" height="24" viewBox="0 0 24 24" fill="#FFFFFF" aria-hidden><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
              : <PlayIcon size={24} color="#FFFFFF" />}
          </button>
          <button onClick={() => skip(15)} aria-label={tr("player.skip.fwd")} className="flex flex-col items-center">
            <SkipIcon forward /><span className="text-[10px]" style={{ color: "#9AA09A" }}>15s</span>
          </button>
        </div>

        <p className="mt-6 text-center text-xs leading-relaxed" style={{ color: "#9AA09A" }}>
          <svg className="mr-1 inline-block align-[-2px]" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9AA09A" strokeWidth="2" aria-hidden><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
          Vous pouvez verrouiller votre écran ♡<br />L'audio continuera à jouer.
        </p>

        {/* EN SUITE */}
        {next && (
          <div className="mt-8 flex items-center gap-3 rounded-2xl p-4" style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.10)" }}>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px]" style={{ background: "rgba(255,255,255,0.10)" }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#9AA09A" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2" /></svg>
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em]" style={{ color: "#4A7A43" }}>En suite</p>
              <p className="serif truncate text-base" style={{ color: "#F0EDE8" }}>{titleOf(next, lang)}</p>
              <p className="text-xs" style={{ color: "#9AA09A" }}>{[next.type, fmt(next.duree_secondes)].filter(Boolean).join(" · ")}</p>
            </div>
            <button onClick={() => onSelect(next)} aria-label={tr("common.listen.ariaLabel", { titre: titleOf(next, lang), ...IP })} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={{ background: "rgba(255,255,255,0.15)" }}>
              <PlayIcon size={14} color="#F0EDE8" />
            </button>
          </div>
        )}

        {/* CTA */}
        <section className="mt-6 rounded-3xl p-6 text-center" style={{ background: "#F0EDE8" }}>
          <p className="serif text-xl" style={{ color: "#1C2E1E" }}>{tr("player.cta.home")}</p>
          <p className="mt-2 text-sm" style={{ color: "#5A6B5C" }}>{tr("player.cta.calm")}</p>
          <a href={`/offres?spot_origine_id=${spotId}`} className="mt-4 flex h-[52px] w-full items-center justify-center rounded-full text-sm font-semibold" style={{ background: "#2D5A27", color: "#F0EDE8" }}>
            {tr("player.cta.subscribe")}
          </a>
        </section>

        <p className="mx-auto mb-8 mt-6 flex items-center gap-1.5 text-[11px]" style={{ color: "#9AA09A" }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="#9AA09A" aria-hidden><path d="M20 4C10 4 4 10 4 18c0 .7.1 1.4.2 2C6 14 10 10 16 8c-5 3-8 7-9.5 12C14 20 20 14 20 4z" /></svg>
          Spots Zen · Immersions bien-être
        </p>
      </div>
    </div>
  );
}

/** « Prolonger l'expérience chez moi » (30/11/2026) : un seul bouton sur la page du spot, qui ouvre un écran plein écran
    réunissant les choix : s'abonner, ou recevoir le lien par email (avec ou sans les nouvelles de Spots Zen).
    - Deux boutons au lieu d'une case à cocher + un bouton : 1 clic de moins pour qui veut les nouvelles, et l'accord reste
      un geste séparé et volontaire (la touche Entrée envoie le lien seul, sans les nouvelles).
    - L'email est prérempli quand le visiteur est connecté (accès par email pro ou compte Spots Zen). */
function ChezMoi({ spotId }: { spotId: string }) {
  const { t, i18n } = useTranslation();
  const [ouvert, setOuvert] = useState(false);
  const [etat, setEtat] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [email, setEmail] = useState("");
  const boutonRef = useRef<HTMLButtonElement>(null);
  const titreRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!ouvert) return;
    let actif = true;
    supabase.auth.getSession().then(({ data }) => {
      const e = data.session?.user?.email;
      if (actif && e) setEmail((v) => v || e);
    });
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    titreRef.current?.focus();
    const echap = (ev: KeyboardEvent) => { if (ev.key === "Escape") setOuvert(false); };
    window.addEventListener("keydown", echap);
    return () => {
      actif = false;
      document.body.style.overflow = avant;
      window.removeEventListener("keydown", echap);
      boutonRef.current?.focus();
    };
  }, [ouvert]);

  async function envoyer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    setEtat("sending");
    try {
      const { enregistrerVisiteurSpot } = await import("@/lib/crm.functions");
      await enregistrerVisiteurSpot({ data: {
        email: email.trim(),
        spotId,
        langue: (i18n.language || "fr").slice(0, 2),
        newsletter: submitter?.value === "avec-nouvelles",
        site_web: String(fd.get("site_web") ?? ""),
      } });
      setEtat("done");
    } catch {
      setEtat("error");
    }
  }

  const bouton = "flex min-h-12 w-full items-center justify-center rounded-full px-5 py-3 text-center text-sm font-semibold disabled:opacity-60";
  return (
    <>
      <button ref={boutonRef} type="button" onClick={() => setOuvert(true)}
        className="mt-5 flex h-[52px] w-full items-center justify-center rounded-full bg-[#2D5A27] text-sm font-semibold text-[#F0EDE8]">
        {t("spot.lead.open")}
      </button>
      {ouvert && (
        <div role="dialog" aria-modal="true" aria-labelledby="chez-moi-titre"
          className="fixed inset-0 z-[60] overflow-y-auto bg-[var(--sz-bg)] px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))]">
          <div className="mx-auto max-w-md text-left md:max-w-xl">
            <button type="button" onClick={() => setOuvert(false)}
              className="flex min-h-11 items-center gap-1 text-sm text-[var(--sz-muted)]">
              ← {t("spot.lead.back")}
            </button>
            <h2 id="chez-moi-titre" ref={titreRef} tabIndex={-1} className="serif mt-4 text-2xl font-medium text-[var(--sz-fg)] outline-none">
              {t("spot.lead.open")}
            </h2>

            <a href={`/offres?spot_origine_id=${spotId}`} className={`${bouton} mt-6 bg-[#2D5A27] text-[#F0EDE8]`}>
              {t("common.cta.subscribe")}
            </a>

            <div className="my-6 flex items-center gap-3 text-xs text-[var(--sz-muted)]">
              <span className="h-px flex-1 bg-[var(--sz-hair)]" />{t("spot.lead.or")}<span className="h-px flex-1 bg-[var(--sz-hair)]" />
            </div>

            {etat === "done" ? (
              <p role="status" className="text-sm text-[var(--sz-fg)]">{t("spot.lead.done")}</p>
            ) : (
              <form onSubmit={envoyer}>
                <label htmlFor="spot-lead-email" className="block text-sm text-[var(--sz-fg)]">{t("spot.lead.short")}</label>
                <input id="spot-lead-email" name="email" type="email" required autoComplete="email" placeholder={t("spot.lead.placeholder")}
                  value={email} onChange={(ev) => setEmail(ev.target.value)}
                  className="mt-3 h-12 w-full rounded-full border border-[var(--sz-card-border)] bg-transparent px-5 text-sm text-[var(--sz-fg)]" />
                <input type="text" name="site_web" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute left-[-9999px] h-0 w-0 opacity-0" />
                <button type="submit" value="lien" disabled={etat === "sending"}
                  className={`${bouton} mt-4 border border-[#2D5A27] text-[var(--sz-fg)]`}>
                  {etat === "sending" ? t("spot.lead.sending") : t("spot.lead.ctaLink")}
                </button>
                <button type="submit" value="avec-nouvelles" disabled={etat === "sending"}
                  className={`${bouton} mt-3 border border-[#2D5A27] text-[var(--sz-fg)]`}>
                  {t("spot.lead.ctaLinkNews")}
                </button>
                {etat === "error" && <p role="alert" className="mt-2 text-xs text-[var(--sz-fg)]">{t("spot.lead.error")}</p>}
                <p className="mt-4 text-[11px] leading-relaxed text-[var(--sz-muted)]">
                  {t("spot.lead.privacyChoice")} <a href="/politique-confidentialite" className="underline">{t("spot.lead.privacyLink")}</a>
                </p>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
