"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MapPin, Briefcase, ChevronDown } from "lucide-react";
import { useLocale } from "@/lib/i18n/locale-context";
import { localizedName, localizedText } from "@/lib/i18n";
import Footer from "@/app/components/store/footer";
import { api } from "@/lib/api";
import toast from "react-hot-toast";
import { hasAppliedToJob } from "@/lib/applied-jobs";
import type { StoreJobPost } from "@/lib/load-jobs";

const KOROLEV = "font-[family-name:var(--font-korolev),Korolev,sans-serif]";
const INTER = "font-[family-name:var(--font-inter),Inter,sans-serif]";

const INPUT =
  "w-full rounded-[18px] border border-[#C4C4C4] bg-white px-5 py-4 text-[15px] text-black placeholder-black/30 outline-none transition-colors focus:border-[#FF0931]";

type CareerPageProps = {
  jobs: StoreJobPost[];
  /** False when the API could not be reached, so the copy can say so. */
  reachable: boolean;
};

export default function CareerPage({ jobs, reachable }: CareerPageProps) {
  const { t } = useLocale();
  const [branch, setBranch] = useState<string>("all");
  const [appliedIds, setAppliedIds] = useState<string[]>([]);
  // localStorage has no server value, so the applied badges can only resolve
  // after mount. The update is deferred to a microtask to keep it out of the
  // effect body: a synchronous setState here would render twice and the React
  // lint rule rejects it. Same shape as the menu page branch auto-select.
  useEffect(() => {
    let live = true;
    queueMicrotask(() => {
      if (!live) return;
      setAppliedIds(jobs.filter((job) => hasAppliedToJob(job.id)).map((job) => job.id));
    });
    return () => {
      live = false;
    };
  }, [jobs]);

  /**
   * Branch options come from the roles themselves rather than the branch list.
   * A branch with nothing open would otherwise be offered and then return
   * nothing, which reads as a broken filter.
   */
  const branchOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const job of jobs) {
      if (job.location_id) seen.set(job.location_id, job.location);
    }
    return [...seen.entries()].map(([id, name]) => ({ id, name }));
  }, [jobs]);

  const visible = branch === "all" ? jobs : jobs.filter((job) => job.location_id === branch);

  return (
    <>
      {/* 1. Hero */}
      <section className="w-full bg-white">
        <div className="px-6 py-20 sm:px-10 sm:py-24 md:px-12 xl:px-25">
          <h1
            className={`m-0 capitalize ${KOROLEV}`}
            style={{ fontSize: "clamp(48px, 11vw, 150px)", fontWeight: 900, lineHeight: "100%" }}
          >
            <span className="block text-black">{t("career.heroLine")}</span>
            <span className="block text-[#FF0931]">{t("career.heroAccent")}</span>
          </h1>
          <p
            className={`m-0 mt-8 max-w-[720px] capitalize text-black ${INTER}`}
            style={{ fontSize: "clamp(14px, 1.6vw, 24px)", fontWeight: 400, lineHeight: "140%" }}
          >
            {t("career.intro")}
          </p>
        </div>
      </section>

      {/* 2. Open roles */}
      <section className="w-full bg-black">
        <div className="px-6 py-20 sm:px-10 sm:py-24 md:px-12 xl:px-25">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <h2
              className={`m-0 uppercase ${KOROLEV} text-white`}
              style={{ fontSize: "clamp(36px, 7vw, 96px)", fontWeight: 900, lineHeight: "100%" }}
            >
              {t("career.openRoles")}
            </h2>

            {branchOptions.length > 1 && (
              <div className="relative shrink-0">
                <label className={`mb-2 block text-[13px] font-semibold text-white/60 ${INTER}`} htmlFor="career-branch">
                  {t("career.branch")}
                </label>
                {/* appearance-none removes the native arrow, so a chevron has to
                    replace it or the control stops reading as a dropdown. */}
                <select
                  id="career-branch"
                  value={branch}
                  onChange={(event) => setBranch(event.target.value)}
                  className={`h-[52px] min-w-[220px] appearance-none rounded-[12px] border border-white/15 bg-[#161616] pe-12 ps-5 text-[15px] text-white outline-none transition-colors focus:border-[#FF0931] ${INTER}`}
                >
                  <option value="all">{t("career.allBranches")}</option>
                  {branchOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute end-5 bottom-[18px] h-4 w-4 text-white/50"
                  strokeWidth={2}
                  aria-hidden
                />
              </div>
            )}
          </div>

          {!reachable ? (
            <p role="alert" className={`mt-12 text-[15px] text-[#FF0931] ${INTER}`}>
              {t("career.loadError")}
            </p>
          ) : visible.length === 0 ? (
            <div className="mt-12 rounded-[20px] border border-white/10 bg-white/5 px-6 py-14 text-center">
              <h3 className={`m-0 uppercase text-white ${KOROLEV}`} style={{ fontSize: "clamp(24px, 3vw, 40px)", fontWeight: 900, lineHeight: "100%" }}>
                {t("career.noRolesTitle")}
              </h3>
              <p className={`m-0 mx-auto mt-4 max-w-[520px] text-[15px] leading-[150%] text-white/60 ${INTER}`}>
                {t("career.noRolesBody")}
              </p>
            </div>
          ) : (
            <ul className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-2">
              {visible.map((job) => (
                <li key={job.id}>
                  <JobCard
                    job={job}
                    label={t("career.viewRole")}
                    appliedLabel={t("career.alreadyApplied")}
                    applied={appliedIds.includes(job.id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* 3. Join Us — always shown, whether or not roles are open. */}
      <section className="w-full bg-white">
        <div className="px-6 py-6 sm:px-10 sm:py-8 md:px-12 xl:px-25">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start lg:gap-6">
            {/* Left: heading + description */}
            <div className="flex flex-col gap-4">
              <h2
                className={`m-0 uppercase ${KOROLEV} text-black`}
                style={{ fontSize: "clamp(60px, 11vw, 150px)", fontWeight: 900, lineHeight: "100%" }}
              >
                {(() => {
                  const words = t("career.generalTitle").split(/\s+/);
                  const accent = words[words.length - 1];
                  const lead = words.slice(0, -1).join(" ");
                  return (
                    <>
                      {lead}{lead ? " " : ""}
                      <span className="text-[#FF0931]">{accent}</span>
                    </>
                  );
                })()}
              </h2>
              <p className={`m-0 max-w-[520px] text-[15px] leading-[150%] text-black/60 ${INTER}`}>
                {t("career.generalBody")}
              </p>
            </div>
            {/* Right: form */}
            <div className="w-full h-full">
              <GeneralEnquiryForm />
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </>
  );
}

export function JobCard({
  job,
  label,
  appliedLabel,
  applied = false,
}: {
  job: StoreJobPost;
  label: string;
  appliedLabel: string;
  applied?: boolean;
}) {
  // Job content carries Arabic columns with an English fallback, the same as
  // menu items; the type is free text and goes through the phrase map instead.
  const { locale } = useLocale();
  return (
    <Link
      href={`/career/${job.id}`}
      className="group card-hover flex h-full flex-col gap-4 rounded-[20px] border border-white/10 bg-white/5 p-7 transition-colors hover:border-white/25 sm:p-8"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className={`inline-flex items-center gap-2 rounded-full bg-[#FF0931] px-4 py-1.5 text-[13px] font-semibold text-white ${INTER}`}>
          {localizedText(locale, job.type)}
        </span>
        {applied && (
          <span className={`inline-flex items-center rounded-full bg-white/10 px-4 py-1.5 text-[13px] font-semibold text-white/70 ${INTER}`}>
            {appliedLabel}
          </span>
        )}
      </div>

      <h3 className={`m-0 uppercase text-white ${KOROLEV}`} style={{ fontSize: "clamp(24px, 2.6vw, 34px)", fontWeight: 900, lineHeight: "100%" }}>
        {localizedName(locale, job.title, job.title_ar)}
      </h3>

      <div className={`flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px] text-white/50 ${INTER}`}>
        <span className="inline-flex items-center gap-2">
          <MapPin className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden />
          {localizedText(locale, job.location)}
        </span>
        <span className="inline-flex items-center gap-2">
          <Briefcase className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden />
          {job.salary}
        </span>
      </div>

      <p className={`m-0 line-clamp-2 text-[15px] leading-[150%] text-white/50 ${INTER}`}>
        {localizedName(locale, job.description, job.description_ar)}
      </p>

      <span className={`mt-auto inline-flex items-center gap-2 pt-2 text-[15px] font-semibold text-[#FF0931] ${INTER}`}>
        {label}
        <span aria-hidden className="transition-transform duration-200 group-hover:translate-x-1 rtl:group-hover:-translate-x-1">
          &rarr;
        </span>
      </span>
    </Link>
  );
}

type Branch = { id: string; name: string };

type EnquiryStatus = "idle" | "sending" | "sent";

function GeneralEnquiryForm() {
  const { t } = useLocale();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [status, setStatus] = useState<EnquiryStatus>("idle");
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    branch: "",
    about: "",
    cvUrl: "",
  });
  const [cvUploading, setCvUploading] = useState(false);
  const [cvFileName, setCvFileName] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.get<Branch[]>("/store/locations").then((rows) => {
      if (active) setBranches(rows);
    });
    return () => {
      active = false;
    };
  }, []);

  const update = (key: keyof typeof form, value: string) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    if (error) setError(null);
  };

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const name = form.name.trim();
    const email = form.email.trim();

    if (!name || !email) {
      setError(t("career.errorRequired"));
      return;
    }

    setStatus("sending");
    setError(null);
    try {
      await api.post("/api/contact", {
        name,
        email,
        phone: form.phone.trim(),
        subject: t("career.generalTitle"),
        branch: form.branch,
        message: form.about.trim(),
        cvUrl: form.cvUrl,
        type: "careers",
      });
      setStatus("sent");
      setForm({ name: "", email: "", phone: "", branch: "", about: "", cvUrl: "" });
      toast(t("career.generalSent"));
    } catch {
      setStatus("idle");
      setError(t("career.errorGeneric"));
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto mt-4 max-w-[520px] h-full grid grid-cols-1 gap-6 rounded-[24px] border border-[#C4C4C4] bg-white p-6 sm:grid-cols-2 sm:gap-8 sm:p-8"
    >
      <Field label={t("career.nameLabel")} id="enquiry-name">
        <input
          id="enquiry-name"
          value={form.name}
          onChange={(event) => update("name", event.target.value)}
          className={INPUT}
        />
      </Field>
      <Field label={t("career.emailLabel")} id="enquiry-email">
        <input
          id="enquiry-email"
          type="email"
          value={form.email}
          onChange={(event) => update("email", event.target.value)}
          className={INPUT}
        />
      </Field>
      <Field label={t("career.phoneLabel")} id="enquiry-phone">
        <input
          id="enquiry-phone"
          value={form.phone}
          onChange={(event) => update("phone", event.target.value)}
          className={INPUT}
        />
      </Field>
      <Field label={t("career.generalBranch")} id="enquiry-branch">
        <div className="relative">
          <select
            id="enquiry-branch"
            value={form.branch}
            onChange={(event) => update("branch", event.target.value)}
            className={`${INPUT} appearance-none pe-12 cursor-pointer font-medium`}
          >
            <option value="">{t("career.generalBranchAny")}</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.name}>
                {branch.name}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute end-5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#FF0931]"
            strokeWidth={2.5}
            aria-hidden
          />
        </div>
      </Field>
      <Field label={t("career.generalAbout")} id="enquiry-about" hint={t("career.generalAboutPlaceholder")} wrapperClassName="col-span-2 sm:col-span-2">
        <textarea
          id="enquiry-about"
          rows={4}
          value={form.about}
          onChange={(event) => update("about", event.target.value)}
          className={INPUT}
        />
      </Field>
      <Field label="CV" id="enquiry-cv" wrapperClassName="col-span-2 sm:col-span-2">
        <input
          type="file"
          id="enquiry-cv"
          accept="application/pdf, application/msword, application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setCvFileName(file.name);
            setCvUploading(true);
            const formData = new FormData();
            formData.append("file", file);
            api.upload<{ url: string }>("/jobs/cv", formData).then((result) => {
              setForm((prev) => ({ ...prev, cvUrl: result.url }));
              setCvUploading(false);
              setCvFileName("");
            });
          }}
          className={`${INPUT} cursor-pointer`}
        />
      </Field>
      {cvFileName && (
        <p className={`mt-2 text-sm text-gray-400 capitalize capitalize:text-[13px] text-black/60 ${INTER}`}>
          Selected: {cvFileName}
        </p>
      )}
      {cvUploading && (
        <p className={`mt-2 text-sm text-gray-400 capitalize capitalize:text-[13px] text-black/60 ${INTER}`}>
          Uploading CV…
        </p>
      )}
      {error && (
        <p role="alert" className={`col-span-2 sm:col-span-2 m-0 rounded-[10px] border border-[#FF0931]/30 bg-[#FF0931]/10 px-4 py-3 text-[14px] text-[#C4001F] ${INTER}`}>
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={status === "sending"}
        className={`col-span-2 sm:col-span-2 mt-2 flex w-full items-center justify-between gap-4 rounded-[14px] px-7 py-5 text-white transition-colors ${
          status === "sending" ? "cursor-not-allowed bg-[#B8B8B8]" : "cursor-pointer bg-[#FF0931] hover:bg-[#E0082C]"
        }`}
      >
        <span className={`text-[16px] font-semibold uppercase ${INTER}`}>
          {status === "sending" ? t("career.generalSending") : t("career.generalSubmit")}
        </span>
        <span aria-hidden>&rarr;</span>
      </button>
    </form>
  );
}

function Field({
  label,
  id,
  hint,
  children,
  wrapperClassName,
}: {
  label: string;
  id: string;
  hint?: string | undefined;
  children: React.ReactNode;
  wrapperClassName?: string | undefined;
}) {
  return (
    <div className={wrapperClassName || ""}>
      <label htmlFor={id} className={`mb-2 block text-[14px] font-semibold text-black ${INTER}`}>
        {label}
      </label>
      {children}
      {hint && <p className={`mt-2 text-[13px] leading-[140%] text-black/45 ${INTER}`}>{hint}</p>}
    </div>
  );
}
