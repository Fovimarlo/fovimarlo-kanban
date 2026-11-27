import { t } from "@lingui/core/macro";
import { useState } from "react";

import type { DomainAccountValues, DomainPaymentStatus } from "../utils";
import Button from "~/components/Button";
import { PAYMENT_STATUSES, paymentStatusLabel } from "./PaymentStatusBadge";

export const fieldClassName =
  "block w-full rounded-md border-0 bg-white/5 px-3 py-1.5 text-sm text-neutral-900 shadow-sm ring-1 ring-inset ring-light-600 placeholder:text-light-800 focus:ring-2 focus:ring-inset focus:ring-light-700 focus-visible:outline-none dark:text-dark-1000 dark:ring-dark-700 dark:placeholder:text-dark-800 dark:focus:ring-dark-700";

const PROVIDER_SUGGESTIONS = [
  "Hostinger",
  "Natro",
  "Vercel",
  "Vercel-AWS",
  "Framer",
  "Custom Server",
  "Bizde Değil",
];

type TextField =
  | "name"
  | "url"
  | "domainExpiresAt"
  | "domainProvider"
  | "hostingProvider"
  | "mailProvider"
  | "renewalDate"
  | "price"
  | "cost"
  | "paymentStatus"
  | "notes";

type FormState = Record<TextField, string>;

const toFormState = (values?: DomainAccountValues): FormState => ({
  name: values?.name ?? "",
  url: values?.url ?? "",
  domainExpiresAt: values?.domainExpiresAt ?? "",
  domainProvider: values?.domainProvider ?? "",
  hostingProvider: values?.hostingProvider ?? "",
  mailProvider: values?.mailProvider ?? "",
  renewalDate: values?.renewalDate ?? "",
  price: values?.price != null ? String(values.price) : "",
  cost: values?.cost != null ? String(values.cost) : "",
  paymentStatus: values?.paymentStatus ?? "",
  notes: values?.notes ?? "",
});

const parseAmount = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const amount = Number(trimmed);
  return Number.isInteger(amount) && amount >= 0 ? amount : undefined;
};

const orNull = (value: string) => value.trim() || null;

export function DomainAccountForm({
  initialValues,
  isSubmitting,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initialValues?: DomainAccountValues;
  isSubmitting: boolean;
  submitLabel: string;
  onSubmit: (values: DomainAccountValues) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<FormState>(() => toFormState(initialValues));

  const set = (field: TextField) => (value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const price = parseAmount(form.price);
  const cost = parseAmount(form.cost);
  const canSubmit =
    form.name.trim().length > 0 && price !== undefined && cost !== undefined;

  const submit = async () => {
    if (!canSubmit || isSubmitting) return;
    try {
      await onSubmit({
        name: form.name.trim(),
        url: orNull(form.url),
        domainExpiresAt: orNull(form.domainExpiresAt),
        domainProvider: orNull(form.domainProvider),
        hostingProvider: orNull(form.hostingProvider),
        mailProvider: orNull(form.mailProvider),
        renewalDate: orNull(form.renewalDate),
        price: price ?? null,
        cost: cost ?? null,
        paymentStatus: (form.paymentStatus ||
          null) as DomainPaymentStatus | null,
        notes: orNull(form.notes),
      });
    } catch {
      // Errors are surfaced by the mutation's onError popup
    }
  };

  const textInput = (
    field: TextField,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <label className="flex flex-col gap-1 text-xs font-medium text-light-900 dark:text-dark-900">
      {label}
      <input
        value={form[field]}
        onChange={(e) => set(field)(e.target.value)}
        className={fieldClassName}
        {...props}
      />
    </label>
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
      className="flex flex-col gap-4"
    >
      <datalist id="domain-provider-suggestions">
        {PROVIDER_SUGGESTIONS.map((provider) => (
          <option key={provider} value={provider} />
        ))}
      </datalist>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {textInput("name", t`Name`, {
          required: true,
          autoFocus: true,
          maxLength: 255,
        })}
        {textInput("url", t`Website`, {
          type: "text",
          inputMode: "url",
          placeholder: "https://",
          maxLength: 2048,
        })}
        {textInput("domainExpiresAt", t`Domain expiry`, { type: "date" })}
        {textInput("renewalDate", t`Renewal date`, { type: "date" })}
        {textInput("domainProvider", t`Domain`, {
          list: "domain-provider-suggestions",
          maxLength: 100,
        })}
        {textInput("hostingProvider", t`Hosting`, {
          list: "domain-provider-suggestions",
          maxLength: 100,
        })}
        {textInput("mailProvider", t`Mail`, {
          list: "domain-provider-suggestions",
          maxLength: 100,
        })}
        <label className="flex flex-col gap-1 text-xs font-medium text-light-900 dark:text-dark-900">
          {t`Payment status`}
          <select
            value={form.paymentStatus}
            onChange={(e) => set("paymentStatus")(e.target.value)}
            className={fieldClassName}
          >
            <option value="">{t`No status`}</option>
            {PAYMENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {paymentStatusLabel(status)}
              </option>
            ))}
          </select>
        </label>
        {textInput("price", t`Price (₺)`, {
          inputMode: "numeric",
          "aria-invalid": price === undefined,
        })}
        {textInput("cost", t`Cost (₺)`, {
          inputMode: "numeric",
          "aria-invalid": cost === undefined,
        })}
      </div>
      <label className="flex flex-col gap-1 text-xs font-medium text-light-900 dark:text-dark-900">
        {t`Notes`}
        <textarea
          value={form.notes}
          onChange={(e) => set("notes")(e.target.value)}
          rows={2}
          maxLength={5000}
          className={`${fieldClassName} resize-y`}
        />
      </label>
      {(price === undefined || cost === undefined) && (
        <span className="text-xs text-red-500">
          {t`Amounts must be whole numbers, e.g. 6000`}
        </span>
      )}
      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
          {t`Cancel`}
        </Button>
        <Button
          type="submit"
          size="sm"
          isLoading={isSubmitting}
          disabled={!canSubmit || isSubmitting}
        >
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
