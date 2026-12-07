import { t } from "@lingui/core/macro";
import { useState } from "react";

import type { CardPriority, CustomerStatus } from "@kan/shared/constants";

import Button from "~/components/Button";
import { getPriorityLabel } from "~/components/PriorityBadge";
import { fieldClassName } from "~/views/domains/components/DomainAccountForm";
import { CUSTOMER_STATUSES, customerStatusLabel } from "../statuses";

export interface CustomerValues {
  name: string;
  code: string | null;
  status: CustomerStatus;
  priority: CardPriority | null;
  emails: string[];
  startDate: string | null;
  endDate: string | null;
  notes: string | null;
}

const PRIORITIES: CardPriority[] = ["high", "medium", "low"];

// Loose check; the API validates addresses properly
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const parseEmails = (value: string) =>
  value
    .split(/[\s,;]+/)
    .map((email) => email.trim())
    .filter(Boolean);

type FormState = Record<
  "name" | "code" | "status" | "priority" | "emails" | "startDate" | "endDate",
  string
> & { notes: string };

const toFormState = (values?: Partial<CustomerValues>): FormState => ({
  name: values?.name ?? "",
  code: values?.code ?? "",
  status: values?.status ?? "active",
  priority: values?.priority ?? "",
  emails: values?.emails?.join(", ") ?? "",
  startDate: values?.startDate ?? "",
  endDate: values?.endDate ?? "",
  notes: values?.notes ?? "",
});

const orNull = (value: string) => value.trim() || null;

export function CustomerForm({
  initialValues,
  showStatus = true,
  isSubmitting,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initialValues?: Partial<CustomerValues>;
  /** Status changes of existing customers go through drag & drop / move. */
  showStatus?: boolean;
  isSubmitting: boolean;
  submitLabel: string;
  onSubmit: (values: CustomerValues) => Promise<unknown>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<FormState>(() => toFormState(initialValues));

  const set = (field: keyof FormState) => (value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const emails = parseEmails(form.emails);
  const invalidEmails = emails.filter((email) => !EMAIL_PATTERN.test(email));
  const canSubmit = form.name.trim().length > 0 && invalidEmails.length === 0;

  const submit = async () => {
    if (!canSubmit || isSubmitting) return;
    try {
      await onSubmit({
        name: form.name.trim(),
        code: orNull(form.code),
        status: form.status as CustomerStatus,
        priority: (form.priority || null) as CardPriority | null,
        emails,
        startDate: orNull(form.startDate),
        endDate: orNull(form.endDate),
        notes: orNull(form.notes),
      });
    } catch {
      // Errors are surfaced by the mutation's onError popup
    }
  };

  const labelClassName =
    "flex flex-col gap-1 text-xs font-medium text-light-900 dark:text-dark-900";

  const textInput = (
    field: keyof FormState,
    label: string,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <label className={labelClassName}>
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
        if (e.key === "Escape") {
          e.stopPropagation();
          onCancel();
        }
      }}
      className="flex flex-col gap-4"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {textInput("name", t`Name`, {
          required: true,
          autoFocus: true,
          maxLength: 255,
        })}
        {textInput("code", t`Code`, { maxLength: 32 })}
        {showStatus && (
          <label className={labelClassName}>
            {t`Status`}
            <select
              value={form.status}
              onChange={(e) => set("status")(e.target.value)}
              className={fieldClassName}
            >
              {CUSTOMER_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {customerStatusLabel(status)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className={labelClassName}>
          {t`Priority`}
          <select
            value={form.priority}
            onChange={(e) => set("priority")(e.target.value)}
            className={fieldClassName}
          >
            <option value="">{t`No priority`}</option>
            {PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {getPriorityLabel(priority)}
              </option>
            ))}
          </select>
        </label>
        {textInput("startDate", t`Start date`, { type: "date" })}
        {textInput("endDate", t`End date`, { type: "date" })}
      </div>
      {textInput("emails", t`E-mail addresses`, {
        placeholder: t`Separate multiple addresses with commas`,
        "aria-invalid": invalidEmails.length > 0,
      })}
      {invalidEmails.length > 0 && (
        <span className="-mt-2 text-xs text-red-500">
          {t`Invalid e-mail address: ${invalidEmails.join(", ")}`}
        </span>
      )}
      <label className={labelClassName}>
        {t`Notes`}
        <textarea
          value={form.notes}
          onChange={(e) => set("notes")(e.target.value)}
          rows={4}
          maxLength={20000}
          className={`${fieldClassName} resize-y`}
        />
      </label>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
          {t`Cancel`}
        </Button>
        <Button
          type="submit"
          size="sm"
          isLoading={isSubmitting}
          disabled={!canSubmit}
        >
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
